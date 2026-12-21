# 迹光 TraceGarden · HarmonyOS 工程

这是面向手机、平板与二合一设备的 ArkTS Stage 工程，最低兼容 HarmonyOS 5.0.0（API 12）。原生部分负责窗口、软键盘避让、横竖屏与文件读写。编辑界面和计算模块与桌面端共用，通过 ArkWeb 加载应用包中的本地页面。没有申请网络、公共目录或长期文件访问权限。

## OpenHarmony 7.0 实测

![二合一虚拟机上的双色指示灯仿真](../docs/images/openharmony16.png)

0.16.1 在 [OpenHarmony 社区镜像 v20261213](https://github.com/harmony-contrib/ohos-qemu/releases/tag/v20261213) 的 x86_64 二合一设备上完成调试安装。系统版本 7.0.0.39，Windows WHPX 加速，4 核、4096 MiB，1280 × 800。限制来宾外网访问，仅使用本机环回地址进行调试。每次启动都有 WHPX 寄存器警告，仍能进入桌面。冷启动时请等 `hdc shell param get bootevent.boot.completed` 返回 true。

在设备上切换面包板和原理图，保存「双色指示灯.tgarden」，通过系统文件选择器打开，启动仿真后两灯点亮。将 R1 改为 470 Ω 后保存到 Documents，再改回 220 Ω，重新打开该文件后核对为 470 Ω。同名保存有替换确认。虚拟机重启后仍能启动应用。已修复 ArkTS 的缓冲区类型错误，以及系统栏遮挡保存和仿真按钮的问题。手机竖屏、物理外设、华为 HarmonyOS 真机及商店发布未验证。

[下载未签名调试 HAP](../packages/TraceGarden-0.16.1-OpenHarmony-unsigned.hap?raw=true)。安装前必须按目标环境签名。本机使用 OpenHarmony SDK 的测试证书和仅针对测试设备的调试描述文件。仓库不含设备标识、描述文件、签名密钥或已绑定设备的包。

### 鼠标拖放

在 OpenHarmony 的 ArkWeb 中，元件库使用指针捕获。拖过画布时，青色圆圈标出吸附点。在画布外松开或按 Esc 可取消。点击元件库仍可直接添加。测试使用 QEMU 的可见 SDL 窗口与系统鼠标事件，覆盖电阻从库中拖出、移动、从引脚接到 B1.B+27、空孔之间拉线和撤销。测试使用二合一设备，未验证手机触屏拖放。虚拟机下连续操作可能延迟，请观察底栏计数。

`node tests/ark-drag.cjs` 在桌面自动化中为三视图启用相同的输入逻辑，检查落点、撤销、Esc、画布外释放和单击添加。

### 独立构建 OpenHarmony 版本

使用 [OpenHarmony SDK 7.0 Release](https://repo.huaweicloud.com/openharmony/os/7.0-Release/) 的 Windows 组件，解到同一个 SDK 根目录下的 `26.0.0` 子目录。实测 Node 24、JBR 和 Hvigor 6.26.22。在仓库根目录执行以下命令，已有构建工具时复用对应目录。使用空的 HAP 目标路径。

```powershell
npm install --prefix D:/app/OpenHarmony/hvigor --ignore-scripts --registry=https://repo.harmonyos.com/npm/ @ohos/hvigor@6.26.22 @ohos/hvigor-ohos-plugin@6.26.22
python tools/build-openharmony.py --sdk D:/app/OpenHarmony/sdk --hvigor D:/app/OpenHarmony/hvigor --out D:/TraceGarden/build-unsigned.hap
```

脚本在独立目录将设备类型映射为 default、tablet、2in1，并使用 API 26 编译。保留原 HarmonyOS 工程配置。用目标设备合法的调试签名签署后，使用 `hdc install -r signed.hap` 与 `hdc shell aa start -a EntryAbility -b org.tracegarden.editor` 验证。

## 在 DevEco Studio 中构建

1. 将完整项目解压到较短的本地路径。确认 `harmony/entry/src/main/resources/rawfile/index.html` 已生成。如果改动网页、Rust 或 `harmony/bridge.js`，先按仓库根目录的说明重新打包共享页面。
2. 用带 HarmonyOS SDK 的 [DevEco Studio](https://developer.huawei.com/consumer/cn/download/) 打开包含本文件的 `harmony` 目录，等待工程同步。选择 `default` 产品和 `entry` 模块。工程模型为 5.0.0，目标 API 12。
3. 在 Build 菜单中选择 Build Hap(s)，先检查未签名的调试构建。已配置 [华为命令行工具](https://developer.huawei.com/consumer/cn/doc/harmonyos-guides/ide-command-line-building-app/) 的终端也可以在此目录运行下列命令。

```text
ohpm install
hvigorw --mode module -p module=entry@default -p product=default -p buildMode=debug assembleHap
```

默认产物目录为 `entry/build/default/outputs/default/`。本项目未附证书、私钥或调试授权文件。真机测试需要开发者在本机配置签名。暂用包名 `org.tracegarden.editor`，对外发布前需核对包名归属与签名配置。请勿提交本地签名凭据或含密码的构建配置。

## 文件范围

原生侧使用 [DocumentViewPicker](https://developer.huawei.com/consumer/cn/doc/harmonyos-references/js-apis-file-picker/) 请求用户选择文件。网页只接收文件名称和内容，无法指定本地文件路径。临时 URI 在 ArkTS 内部打开，文件句柄在读写后关闭。以 24 KiB 为单位进行 Base64 传输，单个文件上限为 16 MiB。保存时建议选择新文件名。存储不足或系统中断可能留下部分写入的文件。

| 方向 | 文件桥支持的扩展名 |
| --- | --- |
| 打开 | .tgarden、.json、.fz、.fzz、.fzp、.fzpz、.fzb、.fzbz、.ino |
| 保存 | .tgarden、.svg、.csv、.json、.zip、.fz、.fzz、.fzpz、.ino、.png、.cir |

具体可选项和转换范围取决于编辑器。未通过鸿蒙端验收前，建议用工程副本测试。页面仅从 `resource://rawfile/index.html` 加载。[ArkWeb 原生方法](https://developer.huawei.com/consumer/cn/doc/HarmonyOS-guides/web-in-page-app-function-invoking/) 限制为内置资源地址，并阻止外部导航和网络加载。WebAssembly、DOM Storage 和文件压缩格式需要在目标 ArkWeb 版本上验证。

## 检查方法

使用 Node 22.13 以上版本，在本目录运行以下 PowerShell 命令。测试从实际 ArkTS 文件去除类型标注，用模拟的系统选择器和文件 API 检查 JS 与原生适配器。它可发现分块损坏、空文件、短读写、非法路径、超限、操作取消及并发问题。启用 `TRACE_CHECK_BUNDLE` 后还会检查应用包中的共享页面。

```powershell
$env:TRACE_CHECK_BUNDLE = '1'
node --test tests/bridge.test.mjs
```

### 待设备验收

- 断网首次启动。检查示例的三个视图、元件库、中文字体和图标。确认 Rust 求解器可以工作。
- 在手机竖屏和平板横屏下拖动元件，接线，缩放，撤销。旋转屏幕后检查画布和选中状态。弹出软键盘后应能修改参数并收起键盘。
- 修改工程后另存为中文文件名，再次打开并比较连线、元件参数、角度与程序文本。取消选择和取消保存都应保留当前设计。
- 分别打开与保存 .fzpz 和 .fzz 示例。导出 PNG 与 ZIP，用桌面工具独立打开。确认超过 16 MiB 的文件触发提示。
- 验证切到后台、恢复及冷启动后的数据。确认离线状态下没有请求网络、目录或媒体权限。
