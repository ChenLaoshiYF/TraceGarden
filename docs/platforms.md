# Android 与 macOS 客户端

两端都随应用安装编辑器、Rust/Wasm 内核、器件索引与示例。Android 使用原生 Activity 和系统 WebView，macOS 使用 AppKit 和 WKWebView。它们不启动本地服务器，也不需要另行打开浏览器。界面和计算引擎与桌面版共用。小屏设备把器件库和检查器收进抽屉，大屏可同时查看画布和侧栏。

## Android 安装包

将 `TraceGarden-0.16.1-Android.apk` 放到 Android 手机或平板并使用系统安装器打开。安装标识为 `org.tracegarden.editor`，要求 Android 8.0 或更高版本和可用的 Android System WebView。建议使用设备可用的最新 WebView。已为老式 WebView 83 测试了兼容路径，但不同厂商的系统组件可能有差异。

- 点工程名进入「打开 / 导入」。点保存按钮会显示系统文件选择器，请保留文件扩展名。项目交换使用 `.tgarden`，自动草稿只在当前应用和设备内可见。
- Android 返回键依次关闭对话框、菜单、侧栏或连线工具。在主画布按返回会把应用切到后台。
- 应用未申请网络或共享存储读写权限。0.13 增加可选相机权限，仅在扫码或拍照时请求视频，仍可直接导入照片。朗读选择本机离线中文语音。原生层拦截内部资源地址，只加载随包编辑器。文件访问经系统选择器限定到用户选择的单个文档，应用请求仅显示本地文件。设计参考 [Android 本地内容加载](https://developer.android.com/develop/ui/views/layout/webapps/load-local-content) 和 [Storage Access Framework](https://developer.android.com/training/data-storage/shared/documents-files)。
- 原生文件桥每次传输 48 KiB，单文件最大 16 MiB。编辑器对压缩包解压、层数和对象数量另有限制。扩展名通过文件桥检查不代表支持该格式全部语义，详见 [格式说明](formats.md)。
- 本地测试签名仅供直接安装。换签名时旧包不能直接覆盖安装，卸载应用会删除私有草稿，请先导出工程。正式发行需要单独管理发布密钥。

### 重建 APK

从源代码根目录运行。准备 Python 3.10+、Rust 与 `wasm32-unknown-unknown` 目标、JDK、Android SDK platform 34 和 build-tools 34.0.0。此版本使用 JDK 21 和独立 R8 8.7.18 验证。若使用其他 JDK，可先试用 SDK 内置 D8，省略 `--r8`。构建脚本仅调用本机工具。

以下 PowerShell 示例假设已设置 `ANDROID_SDK_ROOT`、`JAVA_HOME`，并在 SDK 根目录放置了 `r8.jar`。指定 `--work` 的目录必须位于源码树以外，并仅限本机开发者访问。脚本在其中创建或复用本地试用密钥 `review.p12` 及其口令文件 `review.password`。两者都不得打包、上传或提交到版本库。

```powershell
python tools/build.py
$env:CARGO_TARGET_DIR = "$PWD/../../work/platforms/wasm-compat"
$env:RUSTFLAGS = "-C target-feature=-reference-types,-multivalue -C link-arg=--compress-relocations -C link-arg=--strip-debug"
cargo build --manifest-path core/Cargo.toml --offline --release --target wasm32-unknown-unknown
python native/android/build.py --work ../../work/platforms/android-build --r8 "$env:ANDROID_SDK_ROOT/r8.jar" --wasm "$env:CARGO_TARGET_DIR/wasm32-unknown-unknown/release/trace_engine.wasm"
```

请在独立的终端中运行，以便关闭后恢复原有 Rust 构建环境。`--wasm` 指定同一份内核源码的兼容构建，用于较旧 WebView。APK 生成过程还会加入文件桥、异步加载、部分旧版 JS 和 CSS 适配、压缩格式兼容以及内联脚本摘要检查。构建脚本验证 APK 签名、对齐、ZIP 完整性、随包编辑器和许可声明后，输出到源码根目录的上一级。可用 `--editor` 和 `--output` 单独指定输入和输出。

## macOS 工程

目前提供 Swift 源码和打包脚本。Windows 上完成了 Swift 语法解析、plist 和 shell 语法检查，尚未在 macOS 上编译、运行或公证，因此没有已验证的 Mac 安装包。

目标为 macOS 14 及更高版本，使用 [WKWebView 限定本地文件读取](https://developer.apple.com/documentation/webkit/wkwebview/loadfileurl(_:allowingreadaccessto:)) 和 [WKScriptMessageHandlerWithReply](https://developer.apple.com/documentation/webkit/wkscriptmessagehandlerwithreply) 通信。只允许应用自带的主文档发送文件请求。通过 NSOpenPanel 和 NSSavePanel 选择文档，App Sandbox 仅声明用户选中文件的读写能力。文件上限同 Android。

在配有 Xcode 命令行工具和 macOS 14 或更新 SDK 的 Mac 上，从源代码根目录运行。已有同版本 `../TraceGarden.html` 时可省略首行。

```sh
python3 tools/build.py
bash native/macos/build.sh ../TraceGarden.html ../TraceGarden-0.16.1-macOS.dmg
```

macOS 应用保留沙盒与用户选中文件读写权限。WebKit 子进程在运行器中需要网络客户端权限才能启动。编辑器内容安全策略禁用网络连接，主框架导航仅允许随应用安装的本地入口。

脚本分别编译 Apple Silicon 与 Intel 版本，使用 `lipo` 合并、生成图标、验证本机临时签名并创建和校验磁盘映像。脚本会打印临时 `.app` 路径和目标 `.dmg` 路径。目标文件已存在时请传入另一个文件名。磁盘映像应包含应用和 Applications 快捷方式。公开分发前仍需正式签名、公证及在两类 Mac 上验证。

## 0.14.0 客户端实测

[macOS 26 构建与运行](https://github.com/ChenLaoshiYF/TraceGarden/actions/runs/50726142666) 通过 arm64 和 x86_64 切片、临时签名、DMG 挂载、资源比对和复制后应用启动。应用内验证包含 23 个控制器条目、插孔数和定位器加载。临时签名未获 Developer ID 公证，未分别在两种实体 Mac 上验证。Android 11 独立模拟器升级到 0.14.0，保留旧草稿，冷启动后经工程菜单打开单片机列表与引脚表。鸿蒙资源和声明同步，未生成已签名可安装包。

## 0.13.0 镜像验证

[macOS 26 构建与运行](https://github.com/ChenLaoshiYF/TraceGarden/actions/runs/50716208581) 通过 arm64 和 x86_64 切片、临时签名、DMG 挂载及复制后启动检查。新增物料二维码生成与读取、双点对齐比例自测。未完成公证和分别在两种架构真机上验收。

## 0.12.1 镜像验证

[macOS 26 构建与运行](https://github.com/ChenLaoshiYF/TraceGarden/actions/runs/50711562739) 通过 arm64 和 x86_64 切片、临时签名、DMG 挂载及复制后启动检查。新增条板连通性、制造图层后缀、环路面积自测。未完成公证和分别在两种架构真机上验收。

## 0.11.0 镜像验证

[macOS 26 构建与运行](https://github.com/ChenLaoshiYF/TraceGarden/actions/runs/50708957900) 通过 arm64 和 x86_64 切片、临时签名、DMG 挂载及复制后启动检查，新增板框、四孔、治具与装配窗口自测。尚未公证、未分别在两种架构真机验收。

## 0.10.1 镜像验证

[macOS 26 构建与运行](https://github.com/ChenLaoshiYF/TraceGarden/actions/runs/50706990064) 已检查 arm64 和 x86_64 切片、临时签名、DMG 挂载及复制后启动，包内测试增加了差分对和蛇形补偿。应用尚未公证、未分别在两种架构真机验收。

## 0.9.1 镜像验证

[macOS 26 构建与运行](https://github.com/ChenLaoshiYF/TraceGarden/actions/runs/50659393134) 已检查 arm64 和 x86_64 切片、签名、DMG 挂载及复制后启动，包内测试增加了分压器多通道复制的隔离检查。此处验证限运行器。应用使用临时签名，尚未公证。

## 0.8.0 镜像验证

[macOS 26 构建与验证](https://github.com/ChenLaoshiYF/TraceGarden/actions/runs/50657354863) 已在运行器上验证通用二进制的两个架构和签名，从挂载镜像复制应用后启动，在 WKWebView 加载实际包内资源，验算 Fritzing、RC 和示波器读数，并验证丝印检索及信号流分列。镜像仍使用临时签名，未公证，未分别在两种架构的实体设备上验收。

## 0.7.1 镜像验证

[macOS 26 构建与自测](https://github.com/ChenLaoshiYF/TraceGarden/actions/runs/50656000716) 通过。挂载 DMG 后检查 arm64 和 x86_64 两个切片、签名及内置资源，复制到运行器的临时应用目录并经 Launch Services 启动。由原生 WKWebView 加载 Rust 核心，验算低通幅相、示波器数据和 simple_led.fzz 调阻后的电流。仅在该运行器上启动，尚未分别在两种实体 Mac 上验证。使用临时签名，没有 Developer ID 公证，系统可能阻止运行。

## 验证记录与边界

- 共享文件桥测试使用 `node --test native/android/tests/bridge.mjs`。7 项通过，覆盖空文件、跨块往返、中文文件名、取消、并发、超限、截断和非本地页面。JS 测试使用模拟的消息端口和 WebKit 处理器。
- 0.7.1 在 Android 11 模拟器上升级后，测试了拖动重接 COM、共地双通道波形和窄屏标注。较早的独立 Android 11 x86_64 模拟器试验覆盖安装、冷启动、手机竖屏、平板横屏、原理图与 PCB 切换。双灯示例仿真结果分别显示 4.977 mA 和 2.719 mA。经系统保存的中文名工程可重新打开，恢复 6 个元件、7 条导线、5 个网络。内置 `555TouchSwitch.fzz` 导入后显示 7 个对象、14 条导线及转换提示。
- Android 系统文档选择器导入 `data/sketches/core/Timer.fzz`，再通过「还原导入时的原件」保存 `Timer-original.fzz`，两者长度均为 64,250 字节，SHA-256 均为 `17607b1efd74c79c19d76ffc823f9f109fa0b986371903cf77b4d078c28fb55c`。该测试验证了跨块传输和原件保留，编辑后重新生成的 Fritzing 文件另受转换限制。
- 以上是开发期间的抽样验证，未覆盖全部格式、全部系统版本或真实手机与平板。应用商店审核、macOS 实机测试及正式签名仍需另行完成。

## 0.15.0 客户端实测

Windows 安装镜像解包、嵌入式 WebView2 运行和制造包回读见[实测报告](15.md)。Android 11 独立模拟器覆盖安装 versionCode 1500，确认冷启动和原有 simple_led 草稿。平板和手机真机待测。鸿蒙同步离线编辑器与版本清单，静态检查加载 179 个声明文件，未构建签名 HAP 或在设备运行。

[macOS 26 双架构构建及自测](https://github.com/ChenLaoshiYF/TraceGarden/actions/runs/50808622742) 已通过。运行器挂载 DMG，核验资源、临时签名与双架构，复制应用后启动原生自测。下载产物 ZIP 后比对 GitHub 的 SHA-256，提取 DMG 原文件。没有 Developer ID 公证，未逐一在两种实体 Mac 上验证。

[安卓 11 模拟器中的 PCB 装配预览](images/android15.png)采用原生安装包。旧版 WebView 在首轮中忽略部分选择器，推挤按钮与布线约束文字相挤。已补兼容样式，重新打包覆盖安装后再次进入同一工程核对。

## 0.16.0 客户端实测

[macOS 26 构建](https://github.com/ChenLaoshiYF/TraceGarden/actions/runs/50816446618) 已验证双架构、临时签名、挂载、复制和应用启动。Windows、安卓与鸿蒙见[版本记录](16.md)。
