# TraceGarden · 迹光 EDA

**0.8.0**　离线电路设计工作台　｜　Rust / WebAssembly　｜　中文界面

[下载 Windows x64 安装包](packages/TraceGarden-0.8-Windows-x64-Setup.msi?raw=true)　·　[macOS 0.7.1 通用 DMG](https://github.com/ChenLaoshiYF/TraceGarden/raw/04be99a9fa9b13eb1c76dd284049865cc305e4f2/packages/TraceGarden-0.7-macOS.dmg)　·　[下载 Android APK](packages/TraceGarden-0.8-Android.apk?raw=true)　·　[版本验收](docs/08.md)　·　[格式支持](docs/formats.md)

![原理图与实接双通道探头](docs/images/bench07.png)

## 连线与仪器

拖动引脚直接接线，拉到线中间建立分支。也可逐点留折，空格换拐向，退格撤上段。切换直角、45° 和直线，拖动线段调整路径。PCB 属性面板可固定元件、锁定已有网络、单线重布和只补缺线。

元件库提供 19 个分类，常用页可直接放置 220 Ω、330 Ω、1 kΩ、10 kΩ 电阻。在属性面板点选规格即可替换。

打开「示波器 / 信号源 → 示波器示例」，比较 RC 输入和输出。选择正弦、方波、三角或锯齿，读取两路峰峰值、有效值并导出 CSV。小屏从工程名进入仪器。

![正弦激励与输入输出](docs/images/scope07.png)

支持导入 Multisim 压缩 XML 的部分元件和网络。实测 118 个 .ms14 样例，116 个恢复了逻辑连线，1 个取得了无未知器件的直流解。格式转换、仿真和制板各有适用范围。

## 选型与识图

选中器件，从「选型替代 · 库存与实测」对照同系列封装、引脚与电气读数。电阻可按库存、封装和偏差找替代值，应用之前先预演。

![选型替代](docs/images/replace08.png)

在「AI 设计助手」里检索丝印，或导入符号图片，分区、纠偏并确认后放置。可选用本机纠正样本训练分类器。MCP 提供 8 个只读工具，包括脚本改动预演、按方向评分和示波器测量。

## 信号分析

选择「信号分析 → 载入 RC 示例」，用游标读取增益和相位，切到上电响应对比不同电容值。示例库中的 555_IC_astable 和 oscilloscope_pulse_test 分别提供无稳态振荡器与脉冲整流案例。全部 150 项提案中，[100 项已有范围明确的实现](docs/ideas.md)，50 项待完成。

![幅相与实测曲线](docs/images/signals06.png)

「交叉探查」在原理图和板图上同步标注所选引脚及同网端点。点工程名进入「文件迁移」，可先看版本、路径风险，再分批转换，不覆盖当前画布。

![引脚与双视图联动](docs/images/linked06.png)

## 工程分析

在命令栏或工程菜单打开「工程分析」。十一个工作页覆盖原型接线、板图、公差仿真、测试巡检、采购备料、网络审查、器件核对、实验诊断、孔位备料、信号完整性和板厂约束。先在「网络审查」查看候选板框尺寸和未布线数，再决定是否应用。巡检与采购数据需点「记录到工程」并另存工程文件。

[0.5 构建环境](docs/build05.md) · [逐项功能边界](docs/08.md) · [124 份原件批量审查结果](docs/corpus08.json)

## 从电路到双层板

通过「示例库」搜索 simple_led.fzz。导入后选择 R1，将阻值从 35 Ω 改为 470 Ω，启动直流仿真并查看 LED 电流。切到 PCB，点击工程名选择自动整理布局，然后点闪电图标布线。运行设计检查后，在「导出」中选择双层通孔 CAM。

![面包板工作区](docs/images/desktop04.png)

| 工作区 | 用途 |
| --- | --- |
| 面包板 | 器件检索、引脚连线、孔组连接、开关与 LED 状态 |
| [原理图](docs/images/sch04.png) | 网络高亮、直流工作点、参数扫描、符号与封装对照 |
| PCB | 顶底铜线与飞线显示、五档网格、毫米坐标、板边净距、自动布线 |
| 代码 | 读写 INO，随工程保存，不含编译和烧录 |

Windows 需 WebView2，Android 包已通过签名校验。[小屏界面](docs/images/android07.png) 使用可收起的元件库和检查器。macOS 双架构镜像已通过运行器自测，使用临时签名，未公证。HarmonyOS 提供工程源码，尚未完成原生安装验收。

**制造边界**　双层通孔 CAM 仅适用于指定的轴向电阻、LED、电源端子和接地测试孔。导入的图形与器件可能被简化。请在打样前校验封装、极性和板厂规则。

## 项目资料

[Windows](docs/windows.md) · [其他平台](docs/platforms.md) · [仿真内核](docs/engine.md) · [制板回归](docs/rounds.md) · [150 项提案](docs/ideas.md) · [持续验收与未完成目标](docs/continuity.md) · [材料及许可](NOTICE.md) · [早期记录](docs/history01.md)
