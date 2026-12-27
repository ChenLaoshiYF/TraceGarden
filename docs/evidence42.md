# PDF 对照与直流激励副本

## 从 PDF 进入原厂板图核对

在识图窗口打开「跨页器件清单」。同页的同名证据合并，点标识查看首个原图位置。扫描上限为 16 页，超出或读页失败会提示。图注、功能方框、订货号和同名信号不作为确认装配的依据。

选择「对照原厂板图」，载入对应修订的 EAGLE BRD、KiCad PCB 或 XML NET。对照表按带网位号列出接点和 PDF 页号。可导出逐脚对照 CSV，也可另存板图工程。请核查相同位号在不同页是否表示相同器件。重名信号、仅板图记录和未对应项都不用于推断 PDF 连线。导出的工程使用外部 CAD 提供的网络，保留原工程不变。覆铜、内层、非标准焊盘和生产规则需回原始 CAD 核查。

## 另存带电源的副本

对满足供电检查的 Fritzing Uno 原理图，在 USB 电源与负载试算中选择「另存标称激励副本」。程序在工程副本中给已核实的供电轨写入理想直流电源，并关闭隐式供电。数字口保持高阻，不包含固件，也不会写入当前试验电平。若工程缺少回流地、存在电源冲突或不能通过电流校验，导出会被拒绝。

## 本地复核

在仓库根目录运行。需要 Node、Playwright 和浏览器，PDF 与原厂资料需自行持有。

```powershell
node tests/supply42.cjs ./test-output/rails
node tests/stimulus42.cjs ./test-output/fixtures
node tests/inventory41.cjs <语料目录> ./test-output/inventory.json
node tests/pair42.cjs <板图目录> ./test-output/inventory.json ./test-output/paired.json
```

前两条的输出目录可省略。独立激励副本只用于给定试验。后者含固定工作点、单像素、外接夹具等局部模型，不能作为原文件自带电源、整图模拟精度或硬件验证的数据。PDF 目录按 benchmark32.json 中的分组在 set32 和 fresh32 下提供原件。板图按相同料号命名，例如 A000057.brd。PDF 和板图都不会发送给外部服务。
