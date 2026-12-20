# PCB 几何预览

**导出的 ZIP 只能用于目视与坐标核对，不可用于生产或自动贴装。** 本版使用抽象圆焊盘替代真实封装，缺少阻焊、钢网、丝印、铣槽和铺铜信息。板框、钻孔和走线不包含板厂公差。通过编辑器检查也不能证明文件可投产。

## 查看文件

先在编辑器中运行 PCB 检查并处理问题。导出后解压 ZIP，将以下四个图层一起载入 Gerber 查看器。两层铜都以俯视方向输出，底层无镜像。将钻孔层叠加到铜层上，孔中心应与两层焊盘重合。

| 文件 | 内容 |
| --- | --- |
| preview.GTL | 顶层铜，带圆形通孔焊盘与顶层线段 |
| preview.GBL | 底层铜，带相同焊盘和底层线段 |
| preview.GKO | 矩形板框，使用 0.1 mm 宽度的中心线 |
| preview.DRL | Excellon 公制绝对坐标，孔径统一为 0.8 mm |
| placement.csv | 位号、类别、名称、数值、插入点和顺时针角度。注释不计入元件，假定元件位于正面 |
| README.txt | 当前板框尺寸、数量和限制说明 |

所有坐标以板框左下角为原点，X 向右、Y 向上。编辑器 10 个坐标单位对应 2.54 mm。Gerber 使用 4 位整数和 6 位小数，省略前导零。每个引脚对应外径 1.7272 mm 的圆焊盘。走线宽 0.3556 mm，按折点连线。两个引脚之间没有折点时按直线处理。布线前应检查面包板隐式连接是否已转换为明确的 PCB 走线。

## 开发与验证

加载 `web/compat.js` 与 `web/fab.js` 后，调用 `await window.Fab.write(project, positions)` 获取 ZIP Blob。`positions` 按 `位号:从零开始的引脚序号` 索引，保存已旋转后的 PCB 坐标。导出器检查不支持的层、重合孔、断开的端点、范围错误和传入的隐式连接。间距与异网相交检查由编辑器执行。

从项目根目录运行 `node --test tests/fab.mjs`。测试独立读取 ZIP 头、条目与 CRC，核对两层线段、折点、坐标翻转、钻孔对齐、闭合板框及 CSV 转义。本版另用 Gerbonara 1.6.3 独立解析三组示例的四层几何文件，每组将第一条连线移至底层，三组分别包含 12、6、8 个孔。解析成功只说明该查看器能读取这些样例。

格式参考 [Ucamco Gerber 规范](https://www.ucamco.com/files/downloads/file_en/456/gerber-layer-format-specification-revision-2024-05_en.pdf) 与 [KiCad Excellon 读取器](https://docs.kicad.org/doxygen/excellon__read__drill__file_8cpp_source.html)。
