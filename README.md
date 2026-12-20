# TraceGarden · 迹光 EDA

**0.6**　离线电路设计工作台　｜　Rust / WebAssembly　｜　中文界面

[下载 Windows x64 安装包](packages/TraceGarden-0.6-Windows-x64-Setup.msi?raw=true)　·　[下载 Android APK](packages/TraceGarden-0.6-Android.apk?raw=true)　·　[版本验收](docs/06.md)　·　[格式支持](docs/formats.md)

![布线层、网格、属性与设计检查](docs/images/pcb04.png)

## 信号分析

选择「信号分析 → 载入 RC 示例」，用游标读取增益和相位，切到上电响应对比不同电容值。示例库中的 555_IC_astable 和 oscilloscope_pulse_test 分别提供无稳态振荡器与脉冲整流案例。全部 150 项提案中，[60 项已有范围明确的实现](docs/ideas.md)，90 项待完成。

![幅相与实测曲线](docs/images/signals06.png)

「交叉探查」在原理图和板图上同步标注所选引脚及同网端点。点工程名进入「文件迁移」，可先看版本、路径风险，再分批转换，不覆盖当前画布。

![引脚与双视图联动](docs/images/linked06.png)

## 工程分析

在命令栏或工程菜单打开「工程分析」。七个工作页覆盖原型接线、板图、公差仿真、测试巡检、采购备料、网络审查和器件核对。先在「网络审查」查看候选板框尺寸和未布线数，再决定是否应用。巡检与采购数据需点「记录到工程」并另存工程文件。

[0.5 构建环境](docs/build05.md) · [逐项功能边界](docs/06.md) · [124 份原件批量审查结果](docs/corpus06.json)

## 从电路到双层板

通过「示例库」搜索 simple_led.fzz。导入后选择 R1，将阻值从 35 Ω 改为 470 Ω，启动直流仿真并查看 LED 电流。切到 PCB，点击工程名选择自动整理布局，然后点闪电图标布线。运行设计检查后，在「导出」中选择双层通孔 CAM。

![面包板工作区](docs/images/desktop04.png)

| 工作区 | 用途 |
| --- | --- |
| 面包板 | 器件检索、引脚连线、孔组连接、开关与 LED 状态 |
| [原理图](docs/images/sch04.png) | 网络高亮、直流工作点、参数扫描、符号与封装对照 |
| PCB | 顶底铜线与飞线显示、五档网格、毫米坐标、板边净距、自动布线 |
| 代码 | 读写 INO，随工程保存，不含编译和烧录 |

Windows 需 WebView2，Android 包已通过签名校验。[小屏界面](docs/images/mobile04.png) 使用可收起的元件库和检查器。macOS 和 HarmonyOS 提供工程源码，尚未完成原生安装验收。

**制造边界**　双层通孔 CAM 仅适用于指定的轴向电阻、LED、电源端子和接地测试孔。导入的图形与器件可能被简化。请在打样前校验封装、极性和板厂规则。

## 项目资料

[Windows](docs/windows.md) · [其他平台](docs/platforms.md) · [仿真内核](docs/engine.md) · [制板回归](docs/rounds.md) · [150 项提案](docs/ideas.md) · [材料及许可](NOTICE.md) · [早期记录](docs/history01.md)
