# Fritzing 主窗口命令对照

对照 [上游主窗口源码](https://github.com/fritzing/fritzing-app/blob/develop/src/mainwindow/mainwindow_menu.cpp) 与迹光 0.14。取本地 develop 快照内匹配 `m_…Act = new …` 的成员，按首次出现顺序去重，共 128 条。文件原始 SHA-256 为 `76c614cc652249b18c59eee976489fb9e4c20b7b8593f86ca88bd82bbfeee1a8`。上游分支可能继续变化，行号以该快照为准。

对应 19、部分 60、平台 9、缺口 30、待验 10。对应表示找到了实现入口，部分表示仅覆盖部分行为，平台表示交给本机外壳或与原版技术栈关联。没有把入口数量当成功能完成率。对照未包括动态创建的子菜单、继承动作、快捷键差异、各平台导出器、语言包、部件编辑器内部行为或全部错误分支。尚未完成逐个命令在两款软件上的同输入交互回放。

## 独立核验路径

- [文件格式和已知损失](formats.md) 与 [真实工程基线](corpus08.json) 记录载入、求解与走线边界。原始文件随工程保留不能证明往返编辑无损。
- [0.14 验收](14.md) 单独记录芯片针脚、物理插孔、表计、识图和安装包。端口负载不涉及烧录或运行固件。
- 优先补齐物理镜像、指定层筛选、板底观察、对齐与原位粘贴。逐条记录输入工程、菜单路径、输出文件与差异。

| 源码行 | 动作成员 | 状态 | 可复查内容或缺口 |
|---|---|---|---|
| 659 | `m_raiseWindowAct` | 平台 | 使用各系统原生外壳。调试与项目入口不同 |
| 666 | `m_newAct` | 对应 | 文件菜单和 124 个示例。见 tests/editor.cjs、corpus.cjs，格式保真度另查 formats.md |
| 671 | `m_openAct` | 对应 | 文件菜单和 124 个示例。见 tests/editor.cjs、corpus.cjs，格式保真度另查 formats.md |
| 676 | `m_revertAct` | 部分 | 本地自动草稿、撤销与版本工具，尚无完整最近文件和磁盘回退流程 |
| 690 | `m_launchExternalProcessAct` | 平台 | 使用各系统原生外壳。调试与项目入口不同 |
| 696 | `m_exceptionAct` | 平台 | 使用各系统原生外壳。调试与项目入口不同 |
| 701 | `m_quitAct` | 平台 | 使用各系统原生外壳。调试与项目入口不同 |
| 862 | `m_openRecentFileAct` | 部分 | 本地自动草稿、撤销与版本工具，尚无完整最近文件和磁盘回退流程 |
| 922 | `m_cutAct` | 部分 | 框选子电路和复制命令，缺系统剪贴板与原位粘贴对照 |
| 927 | `m_copyAct` | 部分 | 框选子电路和复制命令，缺系统剪贴板与原位粘贴对照 |
| 932 | `m_pasteAct` | 部分 | 框选子电路和复制命令，缺系统剪贴板与原位粘贴对照 |
| 937 | `m_pasteInPlaceAct` | 部分 | 框选子电路和复制命令，缺系统剪贴板与原位粘贴对照 |
| 942 | `m_duplicateAct` | 对应 | 编辑命令与画布操作。旋转以 90° 为单位 |
| 947 | `m_deleteAct` | 对应 | 编辑命令与画布操作。旋转以 90° 为单位 |
| 956 | `m_deleteMinusAct` | 待验 | 未确认独立对应入口，需操作原版录制输入和预期结果 |
| 963 | `m_deleteWireAct` | 对应 | 编辑命令与画布操作。旋转以 90° 为单位 |
| 967 | `m_deleteWireMinusAct` | 待验 | 未确认独立对应入口，需操作原版录制输入和预期结果 |
| 971 | `m_selectAllAct` | 部分 | 框选子电路和复制命令，缺系统剪贴板与原位粘贴对照 |
| 976 | `m_deselectAct` | 部分 | 框选子电路和复制命令，缺系统剪贴板与原位粘贴对照 |
| 980 | `m_addNoteAct` | 对应 | 编辑命令与画布操作。旋转以 90° 为单位 |
| 984 | `m_preferencesAct` | 部分 | 主题与侧栏选项。缺独立视图配色和完整首选项 |
| 991 | `m_openInPartsEditorNewAct` | 部分 | 自建脚名、封装对照、交叉探查。缺完整 SVG 端子编辑器 |
| 995 | `m_disconnectAllAct` | 待验 | 未确认独立对应入口，需操作原版录制输入和预期结果 |
| 1023 | `m_rotate45cwAct` | 缺口 | 缺镜像、45° 器件旋转或板底观察的等效命令 |
| 1027 | `m_rotate90cwAct` | 对应 | 编辑命令与画布操作。旋转以 90° 为单位 |
| 1032 | `m_rotate180Act` | 部分 | 重复执行旋转，缺独立菜单和快捷键 |
| 1036 | `m_rotate90ccwAct` | 部分 | 重复执行旋转，缺独立菜单和快捷键 |
| 1041 | `m_rotate45ccwAct` | 缺口 | 缺镜像、45° 器件旋转或板底观察的等效命令 |
| 1045 | `m_flipHorizontalAct` | 缺口 | 缺镜像、45° 器件旋转或板底观察的等效命令 |
| 1050 | `m_flipVerticalAct` | 缺口 | 缺镜像、45° 器件旋转或板底观察的等效命令 |
| 1054 | `m_bringToFrontAct` | 缺口 | 缺逐对象与逐线 Z 序命令 |
| 1058 | `m_bringToFrontWireAct` | 缺口 | 缺逐对象与逐线 Z 序命令 |
| 1061 | `m_bringForwardAct` | 缺口 | 缺逐对象与逐线 Z 序命令 |
| 1065 | `m_bringForwardWireAct` | 缺口 | 缺逐对象与逐线 Z 序命令 |
| 1068 | `m_sendBackwardAct` | 缺口 | 缺逐对象与逐线 Z 序命令 |
| 1072 | `m_sendBackwardWireAct` | 缺口 | 缺逐对象与逐线 Z 序命令 |
| 1075 | `m_sendToBackAct` | 缺口 | 缺逐对象与逐线 Z 序命令 |
| 1079 | `m_sendToBackWireAct` | 缺口 | 缺逐对象与逐线 Z 序命令 |
| 1082 | `m_alignLeftAct` | 缺口 | 缺按多选边或中心对齐的一组命令 |
| 1086 | `m_alignHorizontalCenterAct` | 缺口 | 缺按多选边或中心对齐的一组命令 |
| 1090 | `m_alignRightAct` | 缺口 | 缺按多选边或中心对齐的一组命令 |
| 1094 | `m_alignTopAct` | 缺口 | 缺按多选边或中心对齐的一组命令 |
| 1098 | `m_alignVerticalCenterAct` | 缺口 | 缺按多选边或中心对齐的一组命令 |
| 1102 | `m_alignBottomAct` | 缺口 | 缺按多选边或中心对齐的一组命令 |
| 1106 | `m_moveLockAct` | 部分 | 布局约束和锁定。参见 tests/locks.cjs，缺全局按锁筛选 |
| 1111 | `m_stickyAct` | 待验 | 未确认独立对应入口，需操作原版录制输入和预期结果 |
| 1116 | `m_selectMoveLockAct` | 部分 | 布局约束和锁定。参见 tests/locks.cjs，缺全局按锁筛选 |
| 1120 | `m_showPartLabelAct` | 部分 | 图纸标注与制造层分别生成，未对照逐件可见性 |
| 1128 | `m_addBendpointAct` | 对应 | 连线折点。见 tests/routing.cjs |
| 1132 | `m_convertToViaAct` | 部分 | 支持 PCB 过孔和换层，未核验任意点双向转换 |
| 1136 | `m_convertToBendpointAct` | 部分 | 支持 PCB 过孔和换层，未核验任意点双向转换 |
| 1140 | `m_flattenCurveAct` | 待验 | 未确认独立对应入口，需操作原版录制输入和预期结果 |
| 1144 | `m_selectAllObsoleteAct` | 部分 | 旧件编号映射和独立库版本管理。见 tests/revisions.cjs |
| 1148 | `m_swapObsoleteAct` | 部分 | 旧件编号映射和独立库版本管理。见 tests/revisions.cjs |
| 1152 | `m_findPartInSketchAct` | 部分 | 自建脚名、封装对照、交叉探查。缺完整 SVG 端子编辑器 |
| 1157 | `m_hidePartSilkscreenAct` | 部分 | 图纸标注与制造层分别生成，未对照逐件可见性 |
| 1161 | `m_regeneratePartsDatabaseAct` | 部分 | 旧件编号映射和独立库版本管理。见 tests/revisions.cjs |
| 1168 | `m_zoomInAct` | 对应 | 缩放、适合画布、网格和四个工作视图。见 web/canvas.js、web/ui.js |
| 1180 | `m_zoomOutAct` | 对应 | 缩放、适合画布、网格和四个工作视图。见 web/canvas.js、web/ui.js |
| 1185 | `m_fitInWindowAct` | 对应 | 缩放、适合画布、网格和四个工作视图。见 web/canvas.js、web/ui.js |
| 1190 | `m_actualSizeAct` | 部分 | 实际尺寸命令和分视图吸附，缺显示器毫米校准 |
| 1194 | `m_100PercentSizeAct` | 部分 | 实际尺寸命令和分视图吸附，缺显示器毫米校准 |
| 1199 | `m_alignToGridAct` | 部分 | 实际尺寸命令和分视图吸附，缺显示器毫米校准 |
| 1204 | `m_colorWiresByLengthAct` | 待验 | 未确认独立对应入口，需操作原版录制输入和预期结果 |
| 1209 | `m_startSimulatorAct` | 对应 | 仿真按钮可启停。数值算法和模型范围不同，见 tests/advanced.cjs |
| 1213 | `m_stopSimulatorAct` | 对应 | 仿真按钮可启停。数值算法和模型范围不同，见 tests/advanced.cjs |
| 1217 | `m_showGridAct` | 对应 | 缩放、适合画布、网格和四个工作视图。见 web/canvas.js、web/ui.js |
| 1222 | `m_setGridSizeAct` | 部分 | 实际尺寸命令和分视图吸附，缺显示器毫米校准 |
| 1226 | `m_setBackgroundColorAct` | 部分 | 主题与侧栏选项。缺独立视图配色和完整首选项 |
| 1234 | `m_showWelcomeAct` | 待验 | 未确认独立对应入口，需操作原版录制输入和预期结果 |
| 1241 | `m_showBreadboardAct` | 对应 | 缩放、适合画布、网格和四个工作视图。见 web/canvas.js、web/ui.js |
| 1247 | `m_showSchematicAct` | 对应 | 缩放、适合画布、网格和四个工作视图。见 web/canvas.js、web/ui.js |
| 1253 | `m_showPCBAct` | 对应 | 缩放、适合画布、网格和四个工作视图。见 web/canvas.js、web/ui.js |
| 1260 | `m_showProgramAct` | 对应 | 缩放、适合画布、网格和四个工作视图。见 web/canvas.js、web/ui.js |
| 1271 | `m_showPartsBinIconViewAct` | 部分 | 器件库带缩略图、筛选和引脚表。见 web/catalog.js |
| 1276 | `m_showPartsBinListViewAct` | 部分 | 器件库带缩略图、筛选和引脚表。见 web/catalog.js |
| 1281 | `m_showAllLayersAct` | 部分 | PCB 独立层可见性，未覆盖原版全部图层 |
| 1285 | `m_hideAllLayersAct` | 部分 | PCB 独立层可见性，未覆盖原版全部图层 |
| 1292 | `m_minimizeAct` | 平台 | 使用各系统原生外壳。调试与项目入口不同 |
| 1298 | `m_toggleToolbarAct` | 部分 | 主题与侧栏选项。缺独立视图配色和完整首选项 |
| 1306 | `m_toggleDebuggerOutputAct` | 平台 | 使用各系统原生外壳。调试与项目入口不同 |
| 1310 | `m_openProgramWindowAct` | 待验 | 未确认独立对应入口，需操作原版录制输入和预期结果 |
| 1316 | `m_openHelpAct` | 部分 | 工作区指南和应用信息。缺逐步入门 |
| 1321 | `m_examplesAct` | 对应 | 文件菜单和 124 个示例。见 tests/editor.cjs、corpus.cjs，格式保真度另查 formats.md |
| 1325 | `m_partsRefAct` | 部分 | 器件库带缩略图、筛选和引脚表。见 web/catalog.js |
| 1329 | `m_visitFritzingDotOrgAct` | 平台 | 使用各系统原生外壳。调试与项目入口不同 |
| 1333 | `m_checkForUpdatesAct` | 待验 | 未确认独立对应入口，需操作原版录制输入和预期结果 |
| 1337 | `m_aboutAct` | 部分 | 工作区指南和应用信息。缺逐步入门 |
| 1342 | `m_tipsAndTricksAct` | 部分 | 工作区指南和应用信息。缺逐步入门 |
| 1346 | `m_firstTimeHelpAct` | 部分 | 工作区指南和应用信息。缺逐步入门 |
| 1350 | `m_aboutQtAct` | 平台 | 使用各系统原生外壳。调试与项目入口不同 |
| 1354 | `m_reportBugAct` | 待验 | 未确认独立对应入口，需操作原版录制输入和预期结果 |
| 1358 | `m_enableDebugAct` | 平台 | 使用各系统原生外壳。调试与项目入口不同 |
| 1364 | `m_partsEditorHelpAct` | 部分 | 自建脚名、封装对照、交叉探查。缺完整 SVG 端子编辑器 |
| 2831 | `m_newAutorouteAct` | 部分 | 双层候选布线、手动走线与飞线统计。算法不同，见 tests/routing.cjs、zones.cjs |
| 2841 | `m_createTraceWireAct` | 部分 | 双层候选布线、手动走线与飞线统计。算法不同，见 tests/routing.cjs、zones.cjs |
| 2845 | `m_createWireWireAct` | 部分 | 双层候选布线、手动走线与飞线统计。算法不同，见 tests/routing.cjs、zones.cjs |
| 2848 | `m_excludeFromAutorouteAct` | 部分 | 保留锁线、切换层和过孔。需逐一对照布线器排除语义 |
| 2852 | `m_excludeFromAutorouteWireAct` | 部分 | 保留锁线、切换层和过孔。需逐一对照布线器排除语义 |
| 2855 | `m_changeTraceLayerAct` | 部分 | 保留锁线、切换层和过孔。需逐一对照布线器排除语义 |
| 2858 | `m_changeTraceLayerWireAct` | 部分 | 保留锁线、切换层和过孔。需逐一对照布线器排除语义 |
| 2861 | `m_showUnroutedAct` | 部分 | 双层候选布线、手动走线与飞线统计。算法不同，见 tests/routing.cjs、zones.cjs |
| 2865 | `m_selectAllTracesAct` | 缺口 | 缺按布线对象类型批量选取的对应命令 |
| 2869 | `m_selectAllWiresAct` | 缺口 | 缺按布线对象类型批量选取的对应命令 |
| 2873 | `m_selectAllCopperFillAct` | 缺口 | 缺按布线对象类型批量选取的对应命令 |
| 2877 | `m_updateRoutingStatusAct` | 部分 | 双层候选布线、手动走线与飞线统计。算法不同，见 tests/routing.cjs、zones.cjs |
| 2881 | `m_selectAllExcludedTracesAct` | 缺口 | 缺按布线对象类型批量选取的对应命令 |
| 2885 | `m_selectAllIncludedTracesAct` | 缺口 | 缺按布线对象类型批量选取的对应命令 |
| 2889 | `m_selectAllJumperItemsAct` | 缺口 | 缺按布线对象类型批量选取的对应命令 |
| 2893 | `m_selectAllViasAct` | 缺口 | 缺按布线对象类型批量选取的对应命令 |
| 2897 | `m_tidyWiresAct` | 部分 | 双层候选布线、手动走线与飞线统计。算法不同，见 tests/routing.cjs、zones.cjs |
| 2901 | `m_groundFillAct` | 部分 | 区域铜、网名和间距。见 tests/zones.cjs，未证明种子操作相同 |
| 2905 | `m_copperFillAct` | 部分 | 区域铜、网名和间距。见 tests/zones.cjs，未证明种子操作相同 |
| 2909 | `m_removeGroundFillAct` | 部分 | 区域铜、网名和间距。见 tests/zones.cjs，未证明种子操作相同 |
| 2913 | `m_setGroundFillSeedsAct` | 部分 | 区域铜、网名和间距。见 tests/zones.cjs，未证明种子操作相同 |
| 2917 | `m_setOneGroundFillSeedAct` | 部分 | 区域铜、网名和间距。见 tests/zones.cjs，未证明种子操作相同 |
| 2922 | `m_clearGroundFillSeedsAct` | 部分 | 区域铜、网名和间距。见 tests/zones.cjs，未证明种子操作相同 |
| 2926 | `m_setGroundFillKeepoutAct` | 部分 | 区域铜、网名和间距。见 tests/zones.cjs，未证明种子操作相同 |
| 2930 | `m_newDesignRulesCheckAct` | 部分 | 设计检查、约束和候选路线。规则集与原版不同 |
| 2935 | `m_autorouterSettingsAct` | 部分 | 设计检查、约束和候选路线。规则集与原版不同 |
| 2939 | `m_fabQuoteAct` | 缺口 | 离线导出制造包，未实现在线报价与下单 |
| 2947 | `m_viewFromBelowToggleAct` | 缺口 | 缺镜像、45° 器件旋转或板底观察的等效命令 |
| 2953 | `m_viewFromBelowAct` | 缺口 | 缺镜像、45° 器件旋转或板底观察的等效命令 |
| 2958 | `m_viewFromAboveAct` | 缺口 | 缺镜像、45° 器件旋转或板底观察的等效命令 |
| 2963 | `m_activeLayerBothAct` | 部分 | 双层显示和单层绘制。见 web/canvas.js |
| 2969 | `m_activeLayerTopAct` | 部分 | 双层显示和单层绘制。见 web/canvas.js |
| 2975 | `m_activeLayerBottomAct` | 部分 | 双层显示和单层绘制。见 web/canvas.js |
| 3049 | `m_orderFabAct` | 缺口 | 离线导出制造包，未实现在线报价与下单 |
