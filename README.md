# <img src="web/mark.svg" width="42" height="42" align="absmiddle" alt=""> TraceGarden · 迹光 EDA

**Windows 0.40.4**　离线电路设计工作台　｜　Rust / WebAssembly　｜　中文界面

[下载 Windows x64 安装包](packages/TraceGarden-0.40.4-Windows-x64-Setup.msi?raw=true)　·　[下载 macOS 0.40.0 通用 DMG](packages/TraceGarden-0.40.0-macOS.dmg?raw=true)　·　[下载 Android 0.40.4 APK](packages/TraceGarden-0.40.4-Android.apk?raw=true)　·　[共地与分块识别](docs/21.md)　·　[嵌图与跨页复核](docs/20.md)　·　[逐图复核与盲测](docs/19.md)　·　[多引脚识图](docs/18.md)　·　[印刷图导入与验收范围](docs/17.md)　·　[格式支持](docs/formats.md)

[0.40.4 使用说明](docs/51.md) · 机械安装孔自动推挤、原板禁布检查、器件工作点、频谱和移动端计算后端，Windows MCP 支持预演与撤销。

打开 Arduino Nano V3.3 原始矢量原理图 PDF，选择「Nano 自动接线 · 双面包板」。若已有整块 Nano，选「Nano 整板插接」可直接使用 30 针，无需拆成独立元件。MCP 调用 `tg_pdf` 时传入 `file` 和 `placement: "balanced"`，省略页码，返回工程和孔位核对结果，不会覆盖当前工程。

双板视图使用转接座。样本中 85 根跳线不含外置转接引线。贴片件不能直接插入面包板，裸焊盘 IC3.33 在转接板上接 3 脚。当前核对范围为静态连通性，未验证实物、时钟和 USB 信号质量。可用 `node tests/assembly43.cjs <PDF路径>` 验证取消、接线、错孔拦截和撤销。

多页 PDF 可在图纸检查中查看逐页引脚数、图例和端口歧义。MCP 使用 `tg_pdf` 加 `reviewPages: true` 单独调用。返回的 `draft` 仅供复核，`partial` 始终为真。应用资料按图例隔离，订货目录不能生成接线。

Uno 试算面板支持另存静态端口等效副本。独立激励或标称电源假设、端口电阻和外设工作点可从副本查看。该功能不执行固件，不预测舵机机械运动或传感器动态响应。

[0.40 控制器和固件工作台](docs/40.md) · [56 个四线按键实验](examples/controllers/README.md) · [官网与更新](https://chenlaoshiyf.github.io/TraceGarden/#download)

[0.39 实物面包板导入与 MCP 操作](docs/39.md) · 打开 FZ / FZZ 后可按原图插孔生成装配副本。遇到占孔冲突先列出调整，保留逻辑图可继续检查 PCB。

[双层布线、六板示波器和 AI 预演](docs/38.md) · 从「布线 → 过孔换层练习」开始，预览后可保留原图或应用候选。可直接打开[练习工程](examples/layer-swap38.tgarden)。

[面包板留孔、斜插引线与六板时序](docs/37.md) · 拖元件本体移动元件，拖插头换孔，拖线身调整形状。按 Shift 拖电阻或二极管的一只脚，另一只脚留在原孔。

[双层布线优化工具与 MCP 读取示例](integrations/routing/README.md) · 扩展命令可读入 Windows 当前工程或本地 FZZ，按原网表复核，候选另存。应用内已接入 Rust 双层布线，独立扩展保留旧搜索流程以便对照。

[异形板与铣槽、交互实验、Windows MCP 工具](docs/36.md) · [下载三个可编辑教学工程](packages/TraceGarden-0.40.0-Tutorials.zip?raw=true) · [分压器](examples/tutorial36/divider.tgarden) · [U 形电桥板](examples/tutorial36/bridge.tgarden) · [环形 LED 板](examples/tutorial36/led.tgarden)

[矢量 PDF 导入、双板试排与端口扫描](docs/34.md) · [标称供电与原图复核](docs/33.md) · [六板六型号联调工程](examples/duplex32.tgarden) · [换孔、实时 MCP 与识图检查](docs/32.md)

[工作台、混合仿真和 PDF 识别验证](docs/31.md) · [三架构 MCU 与 LED 联调工程](examples/led31.tgarden) · [OpenHarmony 0.40.4 未签名包](packages/TraceGarden-0.40.4-OpenHarmony-unsigned.hap?raw=true)

[跨页供电表、ADC 与直角布线](docs/30.md) · [电压转换器识图及 MCU/运放联合仿真](docs/29.md) · [隔离比较器与跨线复核](docs/28.md) · [DAC 模拟端与反馈复核](docs/27.md) · [跨页阻值预填和独立盲测](docs/26.md)

## 三架构联合采样

[8051 → PIC16 → AVR → RC 工程](examples/mixed25.tgarden) · [操作步骤、PDF 复测与限制](docs/25.md)

## 8051 与 AVR 混合仿真

[联调工程](examples/mixed24.tgarden) · [使用说明与已验证范围](docs/24.md)。可在同一个时钟下运行两种架构，观察数字信号经过 RC 网络后的响应。

## AVR 多板联合仿真

打开[四板转发工程](examples/relay.tgarden)，选择设计 → 多通道电表 / 联合仿真。U1 选 PB0 方波，其余三颗选 PB1 → PB0 转发。点击“四路输出测量”，再运行固件。见[示例与边界](docs/23.md)。

## 多通道实验台

「设计 → 多通道电表 / 联合直流试验」打开电源、台式表、信号源和四通道示波器。可直接打开[四板四控制器示例](examples/four-boards.tgarden)，详见[接线和模型边界](docs/22.md)。

## PDF 转面包板

打开 PDF 或图片，核查印刷符号、数值和端点，再生成紧凑排板。小型电阻、二极管和三极管组合可搜索零跳线方案。外接电源与仪器单列。尚未实现通用整图自动转换。

## 直接编辑

右键元件、引脚或导线，菜单会显示删除范围。可用 Ctrl+Z 恢复。键盘用 Shift+F10，触屏用属性栏底部的删除按钮。正在接线时，右键先取消接线。见 [鼠标操作与 42 份 PDF 复测](docs/16.md)。

![右键删除与关联连线数](docs/images/context16.png)

## 工作区与实物核对

打开「双色指示灯」，点选元件切换实物、符号和焊盘。手选跳线孔默认固定，点选跳线可解锁。按 F8 收起或恢复面板。PCB 底栏可切换装配预览，示波器可查看 X–Y 图与波峰因数。[界面、测量与已知限制](docs/15.md)

[上一版工作区](docs/images/bb15.png)

## 插接与测量

在「布线 → 单片机与开发板」按型号或引脚搜索。提供 56 个控制器条目，支持 GPIO 外接负载试算。面包板可拼装，针脚和跳线分孔，插孔清单可导出。纸图可以在人工核对后生成面包板，暂不支持自动完整还原。参见[实测和边界](docs/14.md)与[原版命令差异](docs/fritzing-audit.md)。

[下载单片机练习包](packages/TraceGarden-0.40.0-MCU.zip?raw=true)　·　[按型号选择单个工程](examples/controllers/README.md)　·　[1,000 条改进目标与已核对细节](docs/improvements.md)

![测量工程](docs/images/meter15.png)

## 从图纸到装配

从「文件」按图纸追踪网络、迁移旧模块、合并工程。选择「装配」载入 [STEP 样件](tests/fixtures/shell.step)、生成物料标签或对齐维修照片。手机在工程名菜单中读取标签，核对后定位 PCB。Windows 可选手动共享一张只读图纸。详见[用法和限制](docs/13.md)。

![装配与外壳](docs/images/shell13.png)

## 从面包板到制板文件

在「制造 → 条形洞洞板」中选择排布和翻面，导出铜条切断图与跳线清单。打开 CAM ZIP 后可将 Gerber、钻孔与当前设计逐层比对。「布线」菜单增加跨分割、开关环路投影和弯折估算。见[操作与测试](docs/12.md)。

![制板文件差异](docs/images/offset12.png)

## 机械与装配

在「制造」中调整板框、安装孔、拼板和定位治具，或打开毫米、英寸制矩形 DXF。选元件可设置高度、散热区、晶振禁布区、插拔和弯折空间。导出通孔 CAM 时，安装孔列入独立的非金属化钻孔文件。详见[支持范围和工程复测](docs/11.md)。

![安装孔与螺柱](docs/images/board11.png)

## PCB 布线

在「布线 → 双线布线练习」中按 L，设置差分对铜边间距。移动中段后选「等长补偿 → 自动给短线补齐长度」，查看补偿结果。导线可以推挤同层平行线。换层比较可按孔数和板厚预览六种层序列，回流与锐角检查可以跳转至板上位置。详见 [几何限制与真实工程回归](docs/10.md)。

![双线长度补偿](docs/images/tuning12.png)

左侧工具栏切换元件库、工程结构、网络和设计问题，Ctrl+K 查找命令。拖动侧栏分隔线可调宽度，双击恢复。支持浅色和深色工作区。

## 连线与仪器

拖动引脚直接接线，拉到线中间建立分支。也可逐点留折，空格换拐向，退格撤上段。切换直角、45° 和直线，拖动线段调整路径。PCB 属性面板可固定元件、锁定已有网络、单线重布和只补缺线。

元件库提供 19 个分类，常用页可直接放置 220 Ω、330 Ω、1 kΩ、10 kΩ 电阻。在属性面板点选规格即可替换。

打开「示波器 / 信号源 → 示波器示例」，比较 RC 输入和输出。选择正弦、方波、三角或锯齿，读取两路峰峰值、有效值并导出 CSV。小屏从工程名进入仪器。

![正弦激励与输入输出](docs/images/scope07.png)

支持导入 Multisim 压缩 XML 的部分元件和网络。实测 118 个 .ms14 样例，116 个恢复了逻辑连线，1 个取得了无未知器件的直流解。格式转换、仿真和制板各有适用范围。

## 重复电路与评审

按 B 框选元件中心，选择「直接展开多份」或「存入本机模块库」。每个通道有独立网络。共地和其他跨界端口需要重新接线，PCB 新增连线需要重新布设。用 P 在当前视图做手写批注，按 Esc 退出。手机和平板还可从工程名进入子电路库和批注图层。

在面包板空白处点击，展开属性，按实物选择要在 15 / 16 孔间断开的电源轨。两段都有接点时会检查是否用跳线跨接。

## 选型与识图

选中器件，从「选型替代 · 库存与实测」对照同系列封装、引脚与电气读数。电阻可按库存、封装和偏差找替代值，应用之前先预演。

![选型替代](docs/images/replace08.png)

在「AI 设计助手」里检索丝印，或导入符号图片，分区、纠偏并确认后放置。可选用本机纠正样本训练分类器。MCP 提供 14 个只读工具，支持预演装配和双层走线、重放多板采样，包括单片机引脚查询、插孔核对、手绘符号分类、脚本改动预演、按方向评分和示波器测量。

## 信号分析

选择「信号分析 → 载入 RC 示例」，用游标读取增益和相位，切到上电响应对比不同电容值。示例库中的 555_IC_astable 和 oscilloscope_pulse_test 分别提供无稳态振荡器与脉冲整流案例。[150 项提案](docs/ideas.md)均已有分项验收记录，限定输入、近似模型和待实测项见各版本说明。查看[项目目标与连续验收](docs/continuity.md)了解回归方法和后续重点。

![幅相与实测曲线](docs/images/signals06.png)

「交叉探查」在原理图和板图上同步标注所选引脚及同网端点。点工程名进入「文件迁移」，可先看版本、路径风险，再分批转换，不覆盖当前画布。

![引脚与双视图联动](docs/images/linked06.png)

## 工程分析

在命令栏或工程菜单打开「工程分析」。十一个工作页覆盖原型接线、板图、公差仿真、测试巡检、采购备料、网络审查、器件核对、实验诊断、孔位备料、信号完整性和板厂约束。先在「网络审查」查看候选板框尺寸和未布线数，再决定是否应用。巡检与采购数据需点「记录到工程」并另存工程文件。

[0.5 构建环境](docs/build05.md) · [逐项功能边界](docs/08.md) · [124 份原件批量审查结果](docs/corpus08.json)

## 从电路到双层板

通过「示例库」搜索 simple_led.fzz。导入后选择 R1，将阻值从 35 Ω 改为 470 Ω，启动直流仿真并查看 LED 电流。切到 PCB，点击工程名选择自动整理布局，然后点闪电图标布线。运行设计检查后，在「导出」中选择双层通孔 CAM。

![双层板与过孔方案](docs/images/vias12.png)

| 工作区 | 用途 |
| --- | --- |
| 面包板 | 器件检索、引脚连线、孔组连接、开关与 LED 状态 |
| [原理图](docs/images/sch04.png) | 网络高亮、直流工作点、参数扫描、符号与封装对照 |
| PCB | 顶底铜线与飞线显示、五档网格、毫米坐标、板边净距、自动布线 |
| 代码 | 工程与单片机独立草图，编辑、导出 PlatformIO 工程。Windows 安装版支持编译、串口监视和确认后烧录 |

Windows 需 WebView2，Android 包已通过签名校验。[小屏界面](docs/images/android07.png) 使用可收起的元件库和检查器。macOS 双架构镜像已通过运行器自测，使用临时签名，未公证。[OpenHarmony 7.0 模拟器实测](harmony/README.md) 已覆盖调试签名安装、冷启动、仿真和工程读写。华为 HarmonyOS 真机仍待验证。

**制造边界**　双层通孔 CAM 仅适用于指定的轴向电阻、LED、电源端子和接地测试孔。导入的图形与器件可能被简化。请在打样前校验封装、极性和板厂规则。

## 项目资料

[Windows](docs/windows.md) · [其他平台](docs/platforms.md) · [仿真内核](docs/engine.md) · [制板回归](docs/rounds.md) · [150 项提案](docs/ideas.md) · [持续验收与未完成目标](docs/continuity.md) · [材料及许可](NOTICE.md) · [早期记录](docs/history01.md)
