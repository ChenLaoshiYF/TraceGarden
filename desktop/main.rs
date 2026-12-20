//! Windows launcher for the adjacent offline HTML distribution.
#![cfg_attr(not(test), windows_subsystem = "windows")]

use std::ffi::{c_void, OsStr, OsString};
use std::os::windows::ffi::{OsStrExt, OsStringExt};
use std::path::{Path, PathBuf};
use std::process::{Command, ExitCode};
use std::ptr::{null, null_mut};

const HTML: &str = "TraceGarden.html";
const TITLE: &str = "迹光 · TraceGarden";

/// Only a local drive path can become a browser argument. Encode its UTF-8 bytes
/// rather than invoking a shell or interpreting '#', '%' and spaces as URL syntax.
fn file_url(path: &Path) -> Option<String> {
    use std::fmt::Write;
    let raw = path.to_str()?;
    let local = raw.strip_prefix(r"\\?\").unwrap_or(raw);
    let bytes = local.as_bytes();
    if bytes.len() < 3
        || !bytes[0].is_ascii_alphabetic()
        || bytes[1] != b':'
        || !matches!(bytes[2], b'\\' | b'/')
    {
        return None;
    }
    let mut url = format!("file:///{}:", bytes[0] as char);
    for &b in &bytes[2..] {
        match b {
            b'\\' | b'/' => url.push('/'),
            b'a'..=b'z' | b'A'..=b'Z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                url.push(b as char)
            }
            _ => write!(&mut url, "%{b:02X}").ok()?,
        }
    }
    Some(url)
}

fn launch(
    exe: &Path,
    exists: impl Fn(&Path) -> bool,
    edge: impl FnOnce(&str) -> bool,
    default: impl FnOnce(&Path) -> bool,
) -> Result<(), String> {
    let file = exe.with_file_name(HTML);
    let url =
        file_url(&file).ok_or("请将启动器和 TraceGarden.html 一起放在本机磁盘的同一文件夹中。")?;
    if !exists(&file) {
        return Err(format!(
            "未找到 {HTML}。请完整解压下载包，并让网页与启动器位于同一文件夹。\n\n{}",
            file.display()
        ));
    }
    if edge(&format!("--app={url}")) || default(&file) {
        return Ok(());
    }
    Err(format!(
        "无法启动浏览器。请用支持 WebAssembly 的浏览器打开以下文件。\n\n{}",
        file.display()
    ))
}

#[repr(C)]
struct Guid(u32, u16, u16, [u8; 8]);

impl Guid {
    const fn new(n: u128) -> Self {
        Self(
            (n >> 96) as u32,
            (n >> 80) as u16,
            (n >> 64) as u16,
            (n as u64).to_be_bytes(),
        )
    }
}

#[link(name = "shell32")]
extern "system" {
    fn SHGetKnownFolderPath(
        id: *const Guid,
        flags: u32,
        token: *mut c_void,
        result: *mut *mut u16,
    ) -> i32;
    fn ShellExecuteW(
        hwnd: *mut c_void,
        verb: *const u16,
        file: *const u16,
        args: *const u16,
        dir: *const u16,
        show: i32,
    ) -> isize;
}
#[link(name = "ole32")]
extern "system" {
    fn CoTaskMemFree(p: *mut c_void);
    fn CoInitializeEx(reserved: *mut c_void, flags: u32) -> i32;
    fn CoUninitialize();
}
#[link(name = "kernel32")]
extern "system" {
    fn lstrlenW(text: *const u16) -> i32;
}
#[link(name = "user32")]
extern "system" {
    fn MessageBoxW(hwnd: *mut c_void, message: *const u16, title: *const u16, kind: u32) -> i32;
}

fn known_folder(id: &Guid) -> Option<PathBuf> {
    let mut name = null_mut();
    // SAFETY: a successful call returns an allocated, NUL-terminated UTF-16
    // string. Copy it before releasing the allocation on either return path.
    unsafe {
        let status = SHGetKnownFolderPath(id, 0, null_mut(), &mut name);
        if name.is_null() {
            return None;
        }
        let path = (status >= 0).then(|| {
            let data = std::slice::from_raw_parts(name, lstrlenW(name) as usize);
            PathBuf::from(OsString::from_wide(data))
        });
        CoTaskMemFree(name.cast());
        path
    }
}

fn edge_candidates() -> impl Iterator<Item = PathBuf> {
    // FOLDERID_ProgramFilesX86, FOLDERID_ProgramFiles, FOLDERID_LocalAppData.
    const ROOTS: [Guid; 3] = [
        Guid::new(0x7C5A40EF_A0FB_4BFC_874A_C0F2E0B9FA8E),
        Guid::new(0x905E63B6_C1BF_494E_B29C_65B732D3D21A),
        Guid::new(0xF1B32785_6FBA_4FCF_9D55_7B8E7F157091),
    ];
    ROOTS
        .iter()
        .filter_map(known_folder)
        .map(|base| base.join(r"Microsoft\Edge\Application\msedge.exe"))
        .filter(|file| file.is_absolute() && file.is_file())
}

fn open_edge(argument: &str) -> bool {
    edge_candidates().any(|exe| Command::new(exe).arg(argument).spawn().is_ok())
}

fn wide(s: impl AsRef<OsStr>) -> Vec<u16> {
    s.as_ref().encode_wide().chain([0]).collect()
}

fn open_default(file: &Path) -> bool {
    let verb = wide("open");
    let file = wide(file);
    // SAFETY: both NUL-terminated strings stay alive for the duration of the
    // call. The shell opens the file using its existing HTML association.
    unsafe {
        let init = CoInitializeEx(null_mut(), 0x2 | 0x4);
        let result = ShellExecuteW(null_mut(), verb.as_ptr(), file.as_ptr(), null(), null(), 1);
        if init >= 0 {
            CoUninitialize();
        }
        result > 32
    }
}

fn main() -> ExitCode {
    let result = std::env::current_exe()
        .map_err(|e| format!("无法读取启动器所在路径。\n{e}"))
        .and_then(|exe| launch(&exe, Path::is_file, open_edge, open_default));
    match result {
        Ok(()) => ExitCode::SUCCESS,
        Err(message) => {
            let (text, caption) = (wide(message), wide(TITLE));
            // SAFETY: the dialog copies or reads these strings synchronously.
            unsafe {
                MessageBoxW(null_mut(), text.as_ptr(), caption.as_ptr(), 0x10);
            }
            ExitCode::FAILURE
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn utf8_path_becomes_one_file_url() {
        let path = Path::new(r"D:\迹光 & #1\100% + A\TraceGarden.html");
        assert_eq!(
            file_url(path).unwrap(),
            "file:///D:/%E8%BF%B9%E5%85%89%20%26%20%231/100%25%20%2B%20A/TraceGarden.html"
        );
    }

    #[test]
    fn local_verbatim_path_and_emoji() {
        assert_eq!(
            file_url(Path::new(r"\\?\C:\🌿\x.html")).unwrap(),
            "file:///C:/%F0%9F%8C%BF/x.html"
        );
    }

    #[test]
    fn reject_nonlocal_and_relative_inputs_before_lookup() {
        for path in [
            r"\\server\share\a.exe",
            r"\\?\UNC\host\share\a.exe",
            r"D:relative.exe",
            r"relative.exe",
        ] {
            assert!(launch(Path::new(path), |_| panic!(), |_| panic!(), |_| panic!()).is_err());
        }
    }

    #[test]
    fn prefers_edge_and_resolves_sibling_from_exe() {
        let result = launch(
            Path::new(r"C:\Demo 1\renamed.exe"),
            |file| file == Path::new(r"C:\Demo 1\TraceGarden.html"),
            |arg| arg == "--app=file:///C:/Demo%201/TraceGarden.html",
            |_| panic!(),
        );
        assert!(result.is_ok());
    }

    #[test]
    fn falls_back_to_html_association() {
        let exe = Path::new(r"C:\电路\迹光.exe");
        assert!(launch(
            exe,
            |_| true,
            |_| false,
            |f| f == Path::new(r"C:\电路\TraceGarden.html")
        )
        .is_ok());
        assert!(launch(exe, |_| true, |_| false, |_| false)
            .unwrap_err()
            .contains("浏览器"));
    }

    #[test]
    fn missing_page_never_launches() {
        let error = launch(
            Path::new(r"C:\a.exe"),
            |_| false,
            |_| panic!(),
            |_| panic!(),
        )
        .unwrap_err();
        assert!(error.contains(HTML) && error.contains("未找到"));
    }

    #[test]
    fn windows_folder_api_returns_absolute_install_directory() {
        let directory = known_folder(&Guid::new(0x905E63B6_C1BF_494E_B29C_65B732D3D21A)).unwrap();
        assert!(directory.is_absolute() && directory.is_dir());
        for exe in edge_candidates() {
            assert!(exe.ends_with(r"Microsoft\Edge\Application\msedge.exe"));
        }
    }
}
