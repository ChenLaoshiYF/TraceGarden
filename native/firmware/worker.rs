//! TraceGarden single-sketch worker. No command strings, project-provided build flags or scripts.
//! The desktop host creates an empty job directory, records output hashes, checks the physical
//! port and asks for confirmation before requesting a no-build upload from that same job.
use std::env;
use std::fs;
use std::io::{self, Read};
use std::path::{Path, PathBuf};
use std::process::{self, Command, Stdio};

const TARGETS: &str = include_str!("targets.tsv");
const MAX: usize = 512 * 1024;
type Result<T> = std::result::Result<T, String>;

#[derive(Debug)]
struct Target {
    id: &'static str,
    platform: &'static str,
    method: &'static str,
    chip: &'static str,
    title: &'static str,
}

fn target(id: &str) -> Result<Target> {
    for row in TARGETS.lines() {
        let f: Vec<_> = row.split('\t').collect();
        if f.len() == 5 && f[0] == id {
            return Ok(Target {
                id: f[0],
                platform: f[1],
                method: f[2],
                chip: f[3],
                title: f[4],
            });
        }
    }
    Err("请从开发板列表选择烧录型号。".into())
}

fn config(t: &Target) -> String {
    format!("[env:tracegarden]\nplatform = {}\nboard = {}\nframework = arduino\nupload_protocol = {}\nmonitor_speed = 115200\n", t.platform,t.id,t.method)
}

fn valid_port(t: &Target, port: &str) -> bool {
    if t.method == "stlink" {
        return port == "STLINK";
    }
    if cfg!(windows) {
        return port.strip_prefix("COM").is_some_and(|s| {
            (1..=4).contains(&s.len())
                && !s.starts_with('0')
                && s.bytes().all(|c| c.is_ascii_digit())
        });
    }
    ["/dev/cu.", "/dev/ttyUSB", "/dev/ttyACM"]
        .iter()
        .any(|prefix| {
            port.strip_prefix(prefix).is_some_and(|s| {
                !s.is_empty()
                    && s.len() <= 120
                    && s.bytes()
                        .all(|c| c.is_ascii_alphanumeric() || b"-_.".contains(&c))
            })
        })
}

fn pio() -> Result<PathBuf> {
    let path = env::var_os("PATH").unwrap_or_default();
    let mut dirs: Vec<_> = env::split_paths(&path).collect();
    if let Some(home) = env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" }) {
        dirs.push(
            PathBuf::from(home)
                .join(".platformio/penv")
                .join(if cfg!(windows) { "Scripts" } else { "bin" }),
        );
    }
    for dir in dirs {
        if !dir.is_absolute() {
            continue;
        }
        for name in ["pio", "platformio"] {
            let file = dir.join(name).with_extension(env::consts::EXE_EXTENSION);
            if file.is_file() {
                return Ok(file);
            }
        }
    }
    Err("未找到 PlatformIO Core。请安装后重启迹光，或导出 PlatformIO 工程在开发电脑上编译。".into())
}

fn source() -> Result<Vec<u8>> {
    let mut buf = Vec::new();
    io::stdin()
        .take((MAX + 1) as u64)
        .read_to_end(&mut buf)
        .map_err(|e| e.to_string())?;
    let text = std::str::from_utf8(&buf).map_err(|_| "代码应为 UTF-8")?;
    if text.trim().is_empty() || buf.contains(&0) || buf.len() > MAX {
        return Err("代码为空、含 NUL 或超过 512 KiB。".into());
    }
    Ok(buf)
}

fn regular(path: &Path) -> bool {
    path.symlink_metadata()
        .is_ok_and(|m| m.is_file() && m.len() > 0)
}

fn prepare(t: &Target, sketch: &[u8], upload: bool) -> Result<()> {
    let ino = Path::new("src/main.ino");
    let ini = Path::new("platformio.ini");
    if upload {
        if !regular(ini)
            || !regular(ino)
            || fs::read(ini).ok().as_deref() != Some(config(t).as_bytes())
            || fs::read(ino).ok().as_deref() != Some(sketch)
        {
            return Err("代码或型号已变化，请重新编译。".into());
        }
        return artifacts(t);
    }
    if fs::read_dir(".")
        .map_err(|e| e.to_string())?
        .next()
        .is_some()
    {
        return Err("编译目录必须为空。".into());
    }
    fs::create_dir("src")
        .and_then(|_| fs::write(ino, sketch))
        .and_then(|_| fs::write(ini, config(t)))
        .map_err(|e| e.to_string())
}

fn artifacts(t: &Target) -> Result<()> {
    let dir = Path::new(".pio/build/tracegarden");
    let files: &[&str] = match t.method {
        "arduino" | "wiring" => &["firmware.hex"],
        "esptool" => &["firmware.bin", "bootloader.bin", "partitions.bin"],
        _ => &["firmware.bin"],
    };
    for f in files {
        if !regular(&dir.join(f)) {
            return Err(format!("缺少有效产物 {f}，禁止写入。"));
        }
    }
    Ok(())
}

fn args_for(t: &Target, port: Option<&str>) -> Result<Vec<String>> {
    let workers = std::thread::available_parallelism()
        .map(|n| n.get())
        .unwrap_or(2)
        .min(6);
    let mut args = vec!["run".into(), "--jobs".into(), workers.to_string()];
    if let Some(p) = port {
        if !valid_port(t, p) {
            return Err("请选择与目标板匹配的串口或 ST-LINK。".into());
        }
        args.extend(["-t", "nobuild", "-t", "upload"].map(String::from));
        if t.method != "stlink" {
            args.extend(["--upload-port", p].map(String::from));
        }
    }
    Ok(args)
}

fn run(a: &[String]) -> Result<()> {
    if a == ["status"] {
        let mut cmd = Command::new(pio()?);
        let status = cmd
            .arg("--version")
            .stdin(Stdio::null())
            .status()
            .map_err(|e| e.to_string())?;
        if !status.success() {
            return Err("无法运行 PlatformIO，请检查安装。".into());
        }
        return Ok(());
    }
    let (id, port) = match a {
        [op, id] if op == "plan" => {
            print!("{}", config(&target(id)?));
            return Ok(());
        }
        [op, id] if op == "compile" => (id, None),
        [op, id, port, approval] if op == "upload" && approval == "--confirmed-replace" => {
            (id, Some(port.as_str()))
        }
        _ => {
            return Err(
                "Use status, plan <board>, or compile <board> in an empty job directory.".into(),
            )
        }
    };
    let t = target(id)?;
    let args = args_for(&t, port)?;
    let sketch = source()?;
    let exe = pio()?;
    prepare(&t, &sketch, port.is_some())?;
    println!("{} · {} · {}", t.title, t.chip, t.method);
    let mut cmd = Command::new(exe);
    // Do not inherit project flags, alternate source folders or upload commands.
    for (k, _) in env::vars_os() {
        if k.to_string_lossy()
            .to_ascii_uppercase()
            .starts_with("PLATFORMIO_")
        {
            cmd.env_remove(k);
        }
    }
    cmd.env("PYTHONUTF8", "1")
        .env("PYTHONIOENCODING", "utf-8")
        .env("PLATFORMIO_DISABLE_PROGRESSBAR", "true")
        .env("PLATFORMIO_SETTING_ENABLE_TELEMETRY", "false");
    let status = cmd
        .args(args)
        .stdin(Stdio::null())
        .status()
        .map_err(|e| e.to_string())?;
    if !status.success() {
        return Err(if port.is_some() {
            "写入命令失败，请核对板型、端口、驱动和接线。"
        } else {
            "编译失败，请检查上方首个错误。"
        }
        .into());
    }
    artifacts(&t)
}
fn main() {
    if let Err(e) = run(&env::args().skip(1).collect::<Vec<_>>()) {
        eprintln!("{e}");
        process::exit(1)
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn all_targets_have_pinned_platforms_and_explicit_transport() {
        let mut ids = std::collections::HashSet::new();
        for line in TARGETS.lines() {
            let id = line.split('\t').next().unwrap();
            assert!(ids.insert(id));
            assert!(id
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b"_-".contains(&b)));
            let t = target(id).unwrap();
            assert!(t.platform.starts_with("platformio/") && t.platform.contains('@'));
            assert!(matches!(
                t.method,
                "arduino" | "wiring" | "esptool" | "stlink"
            ));
            let args = args_for(&t, None).unwrap();
            assert!(!args.iter().any(|a| a.contains("upload")));
            let serial = if cfg!(windows) {
                "COM13"
            } else {
                "/dev/cu.usb-13"
            };
            let valid = if t.method == "stlink" {
                "STLINK"
            } else {
                serial
            };
            let other = if t.method == "stlink" {
                serial
            } else {
                "STLINK"
            };
            let flash = args_for(&t, Some(valid)).unwrap();
            assert!(
                flash.ends_with(&["-t".to_string(), "upload".to_string()])
                    || flash.ends_with(&["--upload-port".to_string(), valid.to_string()])
            );
            assert!(flash.iter().any(|s| s == "nobuild"));
            assert!(args_for(&t, Some(other)).is_err());
        }
        assert!(ids.len() >= 40);
    }
    #[test]
    fn reject_unknown_boards_and_ambiguous_ports() {
        for bad in [
            "fake",
            "esp32dev\nextra_scripts = hack",
            "../uno",
            "",
            "esp32dev ",
        ] {
            assert!(target(bad).is_err());
        }
        for bad in [
            "",
            "COM0",
            "COM1;rm",
            "COM22\n",
            "COM1 -t erase",
            "*",
            "/dev/ttyUSB*",
            "/dev/cu.x/../p",
            "--upload-port",
            "COM01",
        ] {
            assert!(!valid_port(&target("esp32dev").unwrap(), bad));
        }
    }
    #[test]
    fn never_upload_on_a_bare_request() {
        assert!(run(&["upload".into(), "uno".into(), "COM8".into()]).is_err());
        assert!(run(&["upload".into(), "uno".into(), "COM8".into(), "true".into()]).is_err());
    }
}
