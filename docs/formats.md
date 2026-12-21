# EDA 文件交换与制造图预览

打开工程后，请先读转换提示。建议保留原件，将修改后的工作副本存成 `.tgarden`。Fritzing 的工程、元件包及元件箱请看[交换说明](compat.md)。下表给出额外格式的实际转换范围。

| 文件 | 方向 | 读取和转换范围 | 需要复核或补齐 |
| --- | --- | --- | --- |
| NI Multisim 压缩 XML | 读取，保留原件 | 按端口号和同电路的同名节点重建网络，映射部分 RLC、直流、正弦源、受控源、地和运放。实测 .ms14。文件选择器也接受 .ms10 至 .ms19，其他版本尚未逐一验证 | 不回写原生格式，不还原原始坐标、层次、仪器状态或厂商模型。原件自动嵌入上限 8 MiB，解压总量上限 24 MiB。请复核共地、网络别名与引脚方向 |
| KiCad `.kicad_pcb` | 读、写 | 顶底铜层、线宽、过孔、焊盘、钻孔、部分丝印、板框、位号及网络 | 铜皮、阻焊开窗、内层、间距规则、尺寸、材料叠层、机械件及 3D 模型。异形焊盘、偏心孔及盲孔有简化 |
| KiCad `.kicad_sch` | 读、写 | 当前页嵌入符号的基础图形、引脚位置、导线、连接点和网络标签 | 无引脚或缺少嵌入定义的符号会跳过。多单元拆分为独立位号。层次子页和总线须在源软件复核 |
| KiCad `.net` | 读 S 表达式或 XML、写 S 表达式 | 按元件位号、引脚号与网络成员重建逻辑连接 | 只保留网表内列出的引脚。没有网络节点的元件可能丢失。无图形或可直接生产的封装 |
| EAGLE XML `.brd` | 读 | 读取内嵌库、元件、封装、网络接点、两层走线、过孔和部分轮廓 | 不读取旧二进制文件。孔环尺寸、镜像、异形焊盘、弧线、覆铜和工艺规则需复核 |
| EAGLE XML `.sch` | 读 | 从 gate、pinref、符号和封装映射读取逻辑连接、引脚、线条及标注 | 多页并入单页，同名网络合并。多焊盘引脚仅保留首个焊盘号。忽略图框和总线 |
| EasyEDA 标准版 `.json` | 读 | 单页 `shape` 数据，识别基础图块、引脚、导线、焊盘、走线及过孔 | 不支持专业版工程、压缩包和多页项目。曲线、填充和复杂图层可能缺失 |
| SPICE `.cir`、`.sp`、`.spice`、`.net` | 读 | 电阻、电容、电感、独立直流电压和电流源、四端线性压控电压源、NPN/PNP 的 BF、简化二极管和节点 0。识别迹光导出的部分分段线性二极管表达式，展开无参数局部 .SUBCKT 与嵌套 X，支持标准八脚 NE555、LM555、TLC555 的简化定时分析 | 不执行控制命令，不读取外部模型。参数化实例、未知器件与表达式可能被跳过。内部节点按实例隔离，地节点 0 始终共用。请核对导入诊断。SPICE 中 `M` 表示毫，`MEG` 表示兆 |
| LTspice `.asc` | 读 | 按内置电阻、电容、电感、直流电源、二极管及 LED 的典型端点重建 WIRE 和 FLAG | 无法读取外部 ASY 库或还原模型。不同符号库的方向、锚点和电源参数需手动检查 |
| Gerber RS-274X `.gbr`、`.gtl`、`.gbl`、`.gko`、`.gm1`、`.gts`、`.gbs`、`.gto`、`.gbo` | 单层预览 | 绝对坐标，公制或英制，圆、矩形、长圆光圈，直线、多象限圆弧、简单区域及极性 | 多边形光圈近似为圆，非圆描线和复杂挖空有简化。宏、光圈块、步进重复、负片、变换与单象限圆弧会被拒绝 |
| Excellon `.drl` | 单层预览 | 公制或英制绝对坐标、刀具直径及单孔，可读取显式小数点或格式声明 | 忽略工艺信息。铣槽、增量和重复钻孔不予转换。未声明位数的整数按公制 3.3 或英制 2.4 暂读，须核对比例 |

## 布线与图层

- PCB 视图的红、蓝色线条分别表示读取到的顶、底层走线，黄铜色表示焊盘。网络由焊盘的网络标注建立。N 个引脚的同一网络在编辑器内用 N − 1 条逻辑连线表达。缺失的铜皮、内层和跳线可能影响真实导通。
- 来源图形与编辑记录分开保留。更改当前视图的位置、旋转、布线、元件数量或 PCB 板框后，原始线路可能不再对应当前元件。此时隐藏线路底图，保留逻辑连接。还原到原布局后可再次显示。PCB 使用每格 0.254 mm 的内部坐标比例，板框按外接矩形管理，圆弧会转换为分段直线。
- 原理图识别线端、T 形接点、显式连接点与同名标签。单纯交叉的两条线没有连接点时各自独立。`PWR_FLAG` 不作为同名供电网络合并。无仿真模型的通用元件按开路处理。
- 导出 `.kicad_pcb` 时，若原线路底图仍然有效，会写回能识别的外层线段和过孔。布局改变后仅写入已布的显式走线。无已知焊盘尺寸的元件使用 1.7272 mm 圆焊盘和 0.8 mm 孔径，编辑器新走线采用 0.3556 mm 线宽。
- 导出 `.kicad_sch` 时，在一张 A3 图上重新排列通用方框符号，以相同标签连接引脚。原符号造型、走线形状、引脚电气类型和页面布局不会写回。大型电路可能超出图框。新生成的 KiCad 封装和符号使用 TraceGarden 名称。
- Gerber 或钻孔图一次只查看一个文件。显示边界是图形的外接范围，无法据此恢复元件或网表。制造图导出 ZIP 的另行限制见[PCB 几何预览](pcb-preview.md)。

**转换稿仅供设计交流。** 投产前请在目标 EDA 中用器件手册检查尺寸、孔径、网络、间距、阻焊及板框，补齐缺失图层，完成电气与设计规则检查。

## 数据和测试

解析在本机完成。输入上限 16 MiB，工程最多 1,000 件、每件 1,200 脚、合计 16,000 脚、5,000 条逻辑连线。另有限制约束嵌套深度、曲线分段及连接分析开销。禁用任意 DTD 与实体声明，不载入来源文件中的可执行内容、外部路径或外链图像。

在安装了 Node.js、Playwright 和相应浏览器的开发环境中，从仓库根目录运行以下命令。Windows 默认用无头 Edge，其他平台默认用 Playwright Chromium，也可指定环境变量 `BROWSER_CHANNEL`。测试无需联网。

```powershell
node tests/formats.cjs
```

可将本地工程文件路径作为命令行参数传入以增加真实样本。将 `FORMAT_TEST_OUT` 环境变量设置为已有的临时目录后，脚本会另存演示电路的三个导出文件供独立解析器检查。以下样本来自 [KiCad pic_programmer](https://github.com/KiCad/kicad-source-mirror/tree/master/demos/pic_programmer) 和 [Adafruit BME280](https://github.com/adafruit/Adafruit-BME280-Breakout-PCB)，未随本项目分发。

| 本地抽测样本 | 载入元件 | 引脚 | 逻辑连线 | 读取线段 | 过孔 |
| --- | ---: | ---: | ---: | ---: | ---: |
| pic_programmer.kicad_pcb | 63 | 247 | 125 | 370 | 6 |
| pic_programmer.kicad_sch | 99 | 182 | 142 | 131 | 0 |
| Adafruit BME280.brd | 17 | 46 | 31 | 105 | 4 |
| Adafruit BME280.sch | 28 | 56 | 45 | 58 | 0 |

上述样本首次导入后再导出为 KiCad 格式并回读，按位号和引脚索引比对的网络分组一致。该测试只覆盖首次转换后已识别的连接。另以 kiutils 独立读取演示电路导出的 PCB 和原理图，分别读到 6 个封装与 6 个符号。尚未在原厂桌面软件中逐项核对。

## 格式资料

KiCad 的单位、坐标与图元参考[公共 S 表达式](https://dev-docs.kicad.org/en/file-formats/sexpr-intro/)、[板文件](https://dev-docs.kicad.org/en/file-formats/sexpr-pcb/)与[原理图文件](https://dev-docs.kicad.org/en/file-formats/sexpr-schematic/)。EAGLE 的库和信号关系参考 [EAGLE XML DTD](https://github.com/p12tic/eagle-brd-merge/blob/master/dtd/eagle-7.7.dtd)。EasyEDA 的图元字段参考[标准版 PCB](https://docs.easyeda.com/en/DocumentFormat/3-EasyEDA-PCB-File-Format/)和[标准版原理图](https://docs.easyeda.com/en/DocumentFormat/2-EasyEDA-Schematic-File-Format/)。制造图层的坐标、光圈和钻孔参考 [Ucamco Gerber 规范](https://www.ucamco.com/files/downloads/file_en/456/gerber-layer-format-specification-revision-2024-05_en.pdf)与 [FlatCAM 格式说明](https://flatcam.org/fileformats)。
