# Windows 桌面启动器

把 `迹光 TraceGarden.exe` 和 `TraceGarden.html` 保存在同一个本机文件夹中。双击启动器时，它会请求 Microsoft Edge 以独立应用窗口显示本地页面。也可以直接用支持 WebAssembly 的浏览器打开 HTML 文件。

启动器以自身所在位置查找网页，无需安装、运行本地服务器或更改文件关联。它不会解压资源或创建浏览器配置文件。启动器本身不请求网络，浏览器自身的更新、扩展和同步设置仍由浏览器管理。

## 使用须知

- 下载压缩包后请先完整解压。若移动文件夹、切换浏览器或清理浏览器数据，请先在应用中保存工程文件。浏览器可能按本地文件路径和配置文件区分草稿。
- 找不到 Edge 或无法创建进程时，启动器会调用 Windows 当前的 HTML 文件打开方式。若电脑将 HTML 关联到编辑器，可直接在浏览器中打开网页。
- 启动器只接受本地盘符路径。中文、空格、百分号、井号和表情字符都会按 UTF-8 编码为文件 URL。程序不会把路径拼成命令行交给命令解释器执行。
- 该本地审阅版本面向 Windows x64，未签名。即使不使用启动器，HTML 仍包含完整的编辑器和 Rust 计算核心。

## 构建与测试

在 Windows 上从源码目录运行。基本构建只需 Rust 工具链，无第三方 crate。

```powershell
rustc --edition=2021 --test desktop/main.rs -o launcher-tests.exe
.\launcher-tests.exe
rustc --edition=2021 -C opt-level=s -C strip=symbols -C panic=abort -C lto desktop/main.rs -o '迹光 TraceGarden.exe'
```

附带图标和版本资源的构建使用 GNU Windows 工具链与 MinGW-w64 的 `windres`。图标复用鸿蒙版的叶形电路标志，包含从 16 到 256 像素的七档尺寸。

```powershell
windres -I desktop -i desktop/TraceGarden.rc -O coff -o launcher.o
rustc --edition=2021 -C opt-level=s -C strip=symbols -C panic=abort -C lto -C link-arg=launcher.o desktop/main.rs -o '迹光 TraceGarden.exe'
```

自动化测试验证目录定位、Unicode 路径、特殊字符、浏览器选择、回退、缺失网页和 Windows 安装目录查询。测试通过模拟启动回调避免弹出窗口，无法代替各个 Edge 版本和企业策略下的人工试开。

实现参考 [Windows 已知文件夹](https://learn.microsoft.com/en-us/windows/win32/shell/knownfolderid)、[ShellExecuteW 文件关联调用](https://learn.microsoft.com/en-us/windows/win32/api/shellapi/nf-shellapi-shellexecutew) 和 [RFC 8089 文件 URI](https://datatracker.ietf.org/doc/html/rfc8089)。
