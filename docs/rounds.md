# 0.3 制板与安装验收

## Windows x64

从 0.2 升级安装 0.3，MSI 和安装目录程序的 `--self-test` 退出码均为 0。自测在独立临时配置中调用实际导入、编辑、仿真、布线、导出代码和本机文件桥，跳过系统文件对话框。输入为上游原件 [simple_led.fzz](../data/sketches/core/Simulator/EN/simple_led.fzz)。

R1 从 35 Ω 改为 470 Ω，3 V 直流工作点下 LED 电流从 27.778 mA 降至 2.123 mA。原 20 mA 提醒消失。自动整理并布线后 4 条连接通过编辑器规则检查。独立使用 Gerbonara 1.6.3 读取 40.64 mm 方板的板框、双铜层、双阻焊层和钻孔，7 个孔均与焊盘对齐。按铜线宽度和焊盘直径重建出 3 个网络，与仿真结果逐脚吻合。此独立检测脚本只针对本例的正交线段。

在导出菜单选择“双层通孔 CAM”可获得 ZIP。限定轴向电阻 10.16 mm、LED 2.54 mm、电源端子 5.08 mm、接地测试孔，圆盘直径 1.7272 mm，孔径 1 mm，线宽 0.3556 mm。引脚从零编号。电源与 LED 的 0 脚为正。双面阻焊单边扩展 0.05 mm。未核对实物引脚直径、器件外形、板厂公差或完成打样。普通封装仍使用原有预览路径。

## 12 轮导出模块回归

每轮先在 [board.cjs](../tests/board.cjs) 添加新断言并记录失败，再修改导出器，重跑至当轮的全部用例。前两项与飞线在 UI 已有保护，本次补足模块直接调用。第 11、12 项为缺失的文件。这里使用边界样本，完整 Windows 安装流程单独验证。

|轮次|改动|首次失败摘要|修复后|
|---|---|---|---|
|1|禁止空板生成钻孔文件|Missing expected rejection.|前 1 项通过|
|2|禁止将外部自定义封装降级成圆焊盘|Missing expected rejection.|前 2 项通过|
|3|拒绝无引脚的非注释器件|The input did not match the regular expression /引脚/. Input:|前 3 项通过|
|4|拦截中心在板内但铜盘越界的孔|Missing expected rejection.|前 4 项通过|
|5|阻止不同中心的铜盘相交|Missing expected rejection.|前 5 项通过|
|6|提示阻焊桥低于 0.10 mm，标出两个引脚|Missing expected rejection.|前 6 项通过|
|7|拒绝把飞线当作铜线|Missing expected rejection.|前 7 项通过|
|8|拦截同引脚自连|Missing expected rejection.|前 8 项通过|
|9|拒绝重复线号导致走线覆盖|Missing expected rejection.|前 9 项通过|
|10|拦截弯折处走线外缘越界|Missing expected rejection.|前 10 项通过|
|11|补齐双面阻焊开窗与负极性声明|GTS polarity|前 11 项通过|
|12|增加钻孔坐标与引脚对应表|missing hole map|前 12 项通过|

## 复测

运行 `node tests/board.cjs` 和 `node --test tests/fab.mjs`。在 Windows 运行安装目录内的 `TraceGarden.exe --self-test`。以下以临时目录中 TraceGarden-Test-进程号 的完整路径为 PREFIX。

- `python tests/cam.py PREFIX` 使用 Gerbonara 解析并比对 CAM 与网表。
- `node tests/reopen.cjs PREFIX.tgarden` 使用 Playwright 和 Edge 复查原始文件、脚距不符拦截、再次导出的文件。在 390、1024、1600 px 三种宽度得到相同 ZIP。
- 124 份上游 FZZ 均完成导入检查。只有上述 LED 工程经过本轮安装版完整流程。
- Android APK 完成构建、签名验证和桥接测试。macOS 运行了共享桥接测试。鸿蒙工程更新了离线编辑器。三者均未进行本轮真机测试。
