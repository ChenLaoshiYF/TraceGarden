# TraceGarden 0.3 · 迹光 EDA

[Windows 安装包](packages/TraceGarden-0.3-Windows-x64-Setup.msi) · [Android 安装包](packages/TraceGarden-0.3-Android.apk) · [安装验收与 12 轮复测](docs/rounds.md) · [0.2 兼容性说明](docs/0.2.md) · [150 项提案](docs/ideas.md)

![工程界面](docs/images/workbench.png)

---

## 0.1 历史记录

# 迹光 TraceGarden

**0.1 本地审阅版** · 中文电路编辑器 · Windows x64 / 离线 HTML / HarmonyOS 工程

![演示电路](docs/images/editor.png)

打开随包的 `TraceGarden.html` 即可使用。Windows 上也可双击同目录的 `迹光 TraceGarden.exe`，它会尝试用 Edge 打开独立窗口。无需安装运行时，无需启动服务。使用新式 Chromium 内核可获得完整的本版本功能。源码包内 `harmony/entry/src/main/resources/rawfile/index.html` 含相同的应用。

本版对照 [Fritzing](https://github.com/fritzing/fritzing-app) 重新实现常用操作。**目前未达到原版全功能、全内容等价。** 文件交换与 PCB 输出供审阅和学习，不能作为生产制板依据。鸿蒙端已交付 ArkTS 工程和共享页面，尚无编译、签名或真机验收结果。详细范围见[逐项对照](docs/review.md)。

## 三分钟试用

1. 进入「双色指示灯」。点右上角「仿真」，选中 D1，检查器应显示约 4.977 mA。双击 SW1 观察两灯熄灭，再双击闭合。触屏上也可用检查器中的开关按钮。
2. 选择 R1，把阻值从 220 Ω 改成 1 kΩ。再次选择 D1，电流降至约 1.10 mA。撤销后，点左上工程名称 → 参数扫描，拖动曲线下的滑块比较不同阻值。
3. 切换到原理图，移动元件，再切到 PCB。点闪电图标重新布线，用检查器底部查看问题。自动布线会重置手工折点，可撤销。
4. 点「保存」下载 `.tgarden`，然后打开文件，确认三种布局、参数和代码都在。自动草稿只保留当前工程，切换示例前请另存重要工作。
5. 点工程名称 → Fritzing 示例，搜索 `Button.fzz`，阅读导入告警。选「自动整理面包板布局」减少重叠。切到「代码」查看随附程序。原始文件可从导出菜单找回。

![参数扫描](docs/images/sweep.png)

## 操作

- 点击库中元件，或将它拖至画布。点星标收藏，点「+」建立引脚列表。元件的名称、位号、参数和位置可在检查器中修改。选中通用元件后还能编辑引脚名称。
- 点击元件库标题旁的方盒图标，选择 28 个上游元件箱之一，或打开自己的 FZB / FZBZ。当前分组只在本次会话保留。进入「代码」→「示例代码」可查阅 50 份独立程序。
- 点一个引脚接线，依次点空白处放折点，再点目标引脚结束。双击导线加折点，拖圆点调整。按 Esc 取消。面包板启用时，同一列的 a–e、f–j 各自导通，四条水平电源轨各自导通。
- V 选择，H 平移，W 接线，T 注释，R 旋转，Delete 删除，0 适配画布，滚轮或双指缩放。按住 Alt 拖动可跳过网格吸附。Ctrl+D 复制，Ctrl+Z / Y 撤销与重做，Ctrl+S 另存工程。
- 窄屏下，左上方元件按钮和右上方检查器按钮打开抽屉，点击画布收起。鸿蒙原生文件桥请求系统文件选择器，不向网页提供磁盘路径。
- 输入文件限制为 16 MiB。8 MiB 以内的 FZ/FZZ 会保留原始副本，随工程一同保存。原件包含所有随附资料，分享工程时请注意。例程与用户导入的代码都不会自动运行。

## 工程结构

| 目录 | 职责 |
| --- | --- |
| `core/` | Rust 并查集、直流工作点求解和两层正交 A* 布线，编译为 WebAssembly |
| `desktop/` | Rust Windows 窗口启动器、图标和资源文件 |
| `web/` | 原生 JavaScript、CSS 和 SVG 编辑器，格式交换、布局、规则检查与图表 |
| `harmony/` | ArkTS Stage 应用、ArkWeb、本地文件桥及打包的页面 |
| `data/` | 元件元数据、原版示例与归属信息 |
| `tools/` | Python 标准库构建脚本 |
| `tests/` | Rust 核心以外的联调与回归测试 |

## 本地构建

准备含 `wasm32-unknown-unknown` 标准库的 Rust 工具链和 Python 3.11+。本次验证使用 Rust 1.100.1、Python 3.12、Node 24 与 Windows x64。构建不会访问网络，也不会创建远端仓库。从本目录执行以下命令。

```powershell
cargo test --manifest-path core/Cargo.toml --offline
python tools/build.py
```

脚本默认生成上一级目录的 `TraceGarden.html`，同时更新鸿蒙工程内的 `rawfile/index.html`。`--out` 可指定桌面页面路径，`--wasm` 可复用已编译的 Rust 模块。仅当需要重建元数据时，运行 `python tools/index_parts.py <fritzing-parts 本地根目录>`。Windows 启动器的独立构建见[桌面说明](docs/desktop.md)，应用入口及鸿蒙构建见[鸿蒙说明](harmony/README.md)。

### 复测

Node.js 22.13+ 可运行内置测试。浏览器测试还需可用的 Playwright 和 Edge，使用临时浏览器配置。测试读取随包的数据，下载仅保存在测试浏览器的临时目录。

```powershell
$env:TRACE_CHECK_BUNDLE='1'
node --test harmony/tests/bridge.test.mjs tests/fab.mjs tests/compat-layout.cjs
node tests/engine.mjs
node tests/editor.cjs
node tests/sweep.cjs
node tests/compat.cjs data/sketches
node tests/compat-bin.cjs data/bins
```

另见[直流引擎](docs/engine.md)、[参数扫描](docs/sweep.md)、[工程交换与损失统计](docs/compat.md)、[PCB 输出](docs/pcb-preview.md)和[上游来源](NOTICE.md)。本地审阅包不含 GitHub 仓库、上传脚本、账号或签名材料。

