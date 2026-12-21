# TraceGarden EDA 0.16.1 · Windows x64

本版是使用 Windows Installer 安装的桌面应用。主程序为 WinForms 窗口，菜单和文件选择器由 Windows 提供。电路编辑器、元件索引和 Rust 编译的 WebAssembly 包含在 EXE 的资源中。程序通过系统 WebView2 控件绘制界面，无需外部浏览器、HTML 文件或本地服务器。

## 装配与共享

「装配」支持本地中文语音、物料标签和照片标定。相机须经系统授权，也可以直接读图。「视图 → 只读投屏」默认关闭。开始后只共享主动选择的 PNG 图纸，后续更新需另点一次，关闭投屏面板仍会继续共享。应用退出、手动停止或满 10 分钟会关闭监听。仅在可信内网使用，HTTP 明文传送，持有链接的人可以保存图片。没有自动配置防火墙。

## 安装与使用

1. 在 Windows 10/11 x64 上确认已安装 .NET Framework 4.8 和 [Microsoft Edge WebView2 Runtime x64](https://developer.microsoft.com/microsoft-edge/webview2/)。安装包内含 WebView2 接口库和加载器，渲染引擎由系统提供。缺少运行库的离线电脑可从微软官网另行获取离线安装程序。
2. 双击 `TraceGarden-0.16.1-Windows-x64-Setup.msi`，点击 Install。安装向导为英文，编辑器及原生菜单为中文。安装限当前用户，位于 `%LOCALAPPDATA%\Programs\TraceGarden`。开始菜单有 TraceGarden EDA 入口，桌面快捷方式默认关闭，可在安装时选择。本地构建的安装包和 EXE 尚未代码签名。
3. 从开始菜单进入编辑器。用「文件 → 打开或导入」选择项目，修改后用「另存工程」保存。也可把支持的文件作为启动参数，或使用系统「打开方式」选择安装目录中的 `TraceGarden.exe`。安装程序不会更改默认文件关联。
4. 旧版浏览器草稿不会自动迁移。请先在旧版另存 `.tgarden`，然后在新版打开。新版本地草稿保存在独立的 `%LOCALAPPDATA%\TraceGarden\WebView2` 配置中。重要工程请单独保存到项目目录。
5. 升级前关闭旧窗口，再运行版本号更高的新 MSI。卸载通过 Windows「设置 → 应用 → 已安装的应用 → TraceGarden EDA」进行，保留工程及草稿。升级与卸载均不会扫描用户项目目录。

## 本地运行与文件边界

- 宿主将 `https://tracegarden.invalid/editor` 的唯一文档请求拦截到 EXE 内存资源。这是 WebView2 本地存储使用的固定来源，不需要域名解析或监听网络端口。阻止外部导航、弹窗、外部协议、直接下载和其他网络资源。WebView2 Runtime 自身由微软维护。
- 文件桥验证来源、文件名、后缀和传输长度。页面只能给出建议文件名。由系统对话框决定实际路径，未传回页面。打开单个文件上限 16 MiB，保存上限 64 MiB。导入后缀对应的具体功能以编辑器支持范围为准。
- 保存时先在目标目录创建唯一临时文件，完整写入后再替换目标。若磁盘或文件系统不支持替换，请选择新文件名。不会在失败后回退到直接截断原文件。
- 工程和制板输出仍有兼容性限制，请先进行独立检查。

## 构建

在源码根目录使用 PowerShell。Windows 需 .NET Framework 4.8、64 位 CPython 3.11 或 3.12，以及已经构建好的共享编辑器。Python 3.13 移除了本脚本使用的 `msilib`。目标机器运行应用无需 Python。

```powershell
python tools/build.py
& ./native/windows/build.ps1 -Python python
python native/windows/validate.py ../TraceGarden-0.16.1-Windows-x64-Setup.msi
& ./native/windows/test.ps1
```

`build.ps1` 默认读取 `../TraceGarden.html`，生成 `../TraceGarden-0.16.1-Windows-x64-Setup.msi`，构建缓存位于 `build/windows`。可使用 `-Editor`、`-Output` 和 `-Work` 修改路径。测试脚本需使用相同的 `-Work` 和对应的 `-Package`。可通过 `-SdkPackage` 指定本地 [Microsoft.Web.WebView2 1.0.4402.50](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.4402.50) 原包。首次构建若无缓存将访问 NuGet，构建前校验 SHA-256。SDK 许可证和声明随程序安装。

对外发布新版本时应同时更新 `App.cs`、`App.manifest`、`package.py` 中的版本号和安装包文件名。保留 UpgradeCode，使用递增的三段 MSI 版本。复用版本号的测试构建不能用作自动升级。

## 已验证范围

- 构建脚本复读 MSI 的文件、快捷方式、升级、注册表与内置 CAB 表，确认没有自定义安装动作。
- `validate.py` 调用系统 Windows Installer 执行启动条件与成本计算，核对当前用户的目标目录、开始菜单和桌面目录解析及本地功能选择。测试止于成本计算。
- `test.ps1` 使用 Windows Installer 的 `/a` 模式在独立目录创建管理映像，将 10 个文件与构建产物逐一比较 SHA-256，再用隐藏窗口从解出的 EXE 运行 `--self-test`。程序使用独立的临时 WebView2 配置，验证离线文档、Rust 直流计算、三视图切换、文件桥分块收发、覆盖写入与无效扩展名拒绝。测试记录和临时配置保留在验证目录。
- 实测环境为 Windows x64 与 WebView2 159.0.4402.55。为保持现有系统设置不变，未在当前用户配置中执行正式安装。双击安装向导、真实快捷方式、菜单操作、升级、回滚及卸载仍需在独立 Windows 环境进行用户验收。

实现依据包括微软的 [WebView2 本地内容](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/working-with-local-content)、[宿主安全建议](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/security)、[安装上下文](https://learn.microsoft.com/en-us/windows/win32/msi/installation-context) 和 [RemoveExistingProducts](https://learn.microsoft.com/en-us/windows/win32/msi/removeexistingproducts-action)。
