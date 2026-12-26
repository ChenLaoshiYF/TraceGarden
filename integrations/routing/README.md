# 双层 PCB 布线优化

这是 0.36.1 的独立命令行扩展。它在本机用随仓库提供的编辑器和 Rust 内核试排，在新文件中保存候选。从 0.38 起，应用内的布线命令使用 [Rust 双层布线核心](../../docs/38.md)，以下扩展仍可做独立搜索。当前支持矩形板和普通双层布线。对带锁定、异形板框、差分约束、特殊 EDA 数据或依赖面包板铜条导通的工程，优化工具会退出。请在编辑器内保留这些约束继续设计。

## 试排一个工程

使用完整源码仓库、Node.js 24、可用的 Playwright 和 Edge。在仓库根目录运行。默认使用无头 Edge，设置 BROWSER_CHANNEL 可选择现有的兼容浏览器通道。离线运行，输入文件和当前窗口保持原状。

```powershell
node integrations/routing/optimize.cjs --input "D:\boards\sample.fzz" --depth 300 --output "D:\boards\sample-routed.tgarden"
```

命令接受普通的 .fzz 或 .tgarden，文件上限 4 MB，最多 128 个器件及 128 条显式连线。输出目录须存在。若候选需扩大板框，第一次仅报告结果，明确允许改变板框时加 `--grow`。已存在的文件不会被覆盖。候选可能改变器件位置、旋转和铜层，面包板孔组导通会在 PCB 副本中关闭。请对照实际针脚、安装孔、器件外形和接插件方向。

## 从 Windows 编辑器读取

用现有 MCP 工具 `tg_windows` 找到目标 PID，也可以通过 PowerShell 查看窗口。把下列 12345 换为目标进程号。

```powershell
Get-Process TraceGarden | Select-Object Id,MainWindowTitle
node integrations/routing/optimize.cjs --pid 12345 --depth 300 --output "D:\boards\trial.tgarden"
```

命令通过 `tg_project` 读取快照，写出前用 `tg_state` 比对修订号。期间工程发生变化会退出。扩展不自动执行打开、保存当前工程或替换操作。接受候选后可用独立窗口打开输出文件，再用 `tg_drc` 看未连接项。自动化调用方读取标准输出的一行 JSON。

| 字段 | 含义 |
|---|---|
| original、before、after | 原始 PCB、常规修复候选、扩展搜索选中的候选 |
| checks、open、missing | 规则问题数、未布通数和对应的线号 |
| chosen | 首次取得最终结果的尝试下标，从 0 起计，−1 代表常规修复 |
| expanded、output | 是否需要扩大板框及输出文件。未写文件时 output 为 null |

搜索上限为 1 至 512，默认 144。优先调整连线顺序和器件方向，再尝试铜层和反向寻路，超过 144 次时尝试优先给阻塞网络预留路径。每次对照原网络。仅在规则问题和飞线都没有增加、且至少一项减少时更新最佳方案。即便规则检查为零，仍要单独核对飞线数。

## 回归与适用范围

以下命令需要空的 `route-audit` 目录或未使用的同名路径，并使用 Python 3 运行最后一步。

```powershell
node integrations/routing/check.cjs
node integrations/routing/benchmark.cjs 300 route-audit
node integrations/routing/copper.cjs route-audit
python integrations/routing/verify.py route-audit
```

- 同一组 124 个内置 Fritzing 样例有 122 个带连接。对比口径统一成关闭孔组导通的 PCB 试排，并允许常规布局扩大板框。扩展搜索不会进一步放大常规候选板框。基准用样本索引确定伪随机种子，单文件命令用相同的固定起始种子，结果可能有差异。
- 零飞线且规则检查为零的样本从 62 份增至 99 份。未布通的连线从 284 条降至 84 条，集中在余下 23 份工程。60 个有改善的副本写入测试目录。没有连线的 2 份不计入试布分母。
- 从 99 份导出的双层铜图和钻孔文件中独立重建网络，包含 5,161 个通孔焊盘、7,544 段走线和 3,082 组网络。以第一个样本注入断路和短路再验，两个变异都须被拦截。该校验只解析本编辑器生成的公制 Gerber 子集。
- 样本包含相似设计，使用通用圆形焊盘和简化封装。以上是固定回归集结果。未核对所有器件的实物尺寸、封装和板厂生产要求。带 PREVIEW 标识的文件仅供复查。
