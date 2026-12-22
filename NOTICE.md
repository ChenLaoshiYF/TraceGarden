# 来源及许可记录

迹光 TraceGarden 是独立的本地审阅工程，未获 Fritzing 官方背书。下列声明记录各项材料来源。新实现的授权范围尚未另行指定。

| 材料 | 来源与处理 |
| --- | --- |
| 功能与文件兼容对照 | [fritzing-app](https://github.com/fritzing/fritzing-app/tree/5aa56a510183c23084990a6b4481708cad24c15b) 的源码、格式说明和测试样本。原版 C++ / Qt 程序未作为本软件运行时分发 |
| `data/sketches/` | 保留上述提交的 [sketches](https://github.com/fritzing/fritzing-app/tree/5aa56a510183c23084990a6b4481708cad24c15b/sketches) 目录和原有署名，含 124 份 FZZ 及配套程序与资源。HTML 嵌入 FZZ 和 INO/PDE 的原文件字节 |
| `data/parts.json` | 从 [fritzing-parts develop](https://github.com/fritzing/fritzing-parts/tree/develop) 本次可读取的 1,796 份 core、375 份 contrib 和 397 份 obsolete 元件定义生成。保留源文件名、作者字段、模块 ID、引脚、部分属性和总线。实际图形由迹光用 SVG 重新绘制，不附上游完整图库 |
| `data/bins/` | [上游元件箱](https://github.com/fritzing/fritzing-parts/tree/develop/bins) 的 28 份 FZB。保留文件名及原始 XML |
| 新实现 | Rust 内核和启动器、ArkTS 外壳、JavaScript 编辑器、界面图形、构建脚本和测试均随审阅包提供。本地运行不依赖云端接口 |

Fritzing 与各元件、示例作者保留其材料的署名和权利。上游 [README 的许可说明](https://github.com/fritzing/fritzing-app/tree/5aa56a510183c23084990a6b4481708cad24c15b#licensing) 将源代码列为 GNU GPL v3，文档与元件设计列为 CC BY-SA 3.0 Unported。上游材料保留各自的许可和声明。请参阅随包的 [GPL v3](LICENSE.GPL3)、[CC BY-SA 3.0](LICENSE.CC-BY-SA) 与 [元件库原始声明](data/LICENSE.parts.txt)。

正式发布之前，应逐项复核示例内嵌程序、素材及第三方声明的再分发条件，确认新代码的发布许可、名称与包名。当前包中的上游许可证用于保留既有材料的条款。

The PKWARE DCL tables in web/multisim.js come from [node-pkware 5.9.1](https://github.com/arx-tools/node-pkware) under the MIT license. The copyright and license text are embedded in that source and the offline editor. NI example projects and proprietary device libraries are not distributed.

## Offline matrix labels

The bundled editor contains [qrcode-generator 1.4.4](https://www.npmjs.com/package/qrcode-generator/v/1.4.4) by Kazuhiko Arase under the MIT License and [jsQR 1.4.0](https://www.npmjs.com/package/jsqr/v/1.4.0) by Cosmo Wolfe and contributors under Apache-2.0. The corresponding notices, license texts, npm source URLs and integrity digests appear at the start of data/vendor/qrcode.js and data/vendor/jsQR.js, also included in the editor. QR Code is a registered trademark of DENSO WAVE INCORPORATED.

## 手绘符号与定位模型

离线权重基于 Felix Thoma、Johannes Bayer、Yakun Li、Andreas Dengel 的 [A Public Ground-Truth Dataset for Handwritten Circuit Diagram Images](https://zenodo.org/records/10056817)（2023，CGHD，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）。训练对原照片和标注进行了裁剪、重采样、灰度归一化、类别合并与旋转等变换。发布内容为独立训练得到的分类和两套定位参数、联合定位分类参数及实现，不含原照片。原作者未对本软件提供背书。

PDF.js 5.7.284, Mozilla and contributors, Apache License 2.0. Unmodified minified modules from pdfjs-dist. See data/vendor/pdfjs.LICENSE and the embedded license in the editor.


AVR 指令与 GPIO 来自 [avr8js 0.21.1](https://www.npmjs.com/package/avr8js/v/0.21.1)，Uri Shaked and contributors，MIT 许可。选取 CPU、指令、中断与端口模块，打包为本地脚本，许可全文保留在 data/vendor/avr23.js。
