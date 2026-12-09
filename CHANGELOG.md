# Changelog

## Unreleased

### 右侧三视图检查面板

- 修改文件：`src/components/BlocklySection.jsx`、`src/components/BlocklyInspectorPanel.jsx`、`src/App.jsx`、`src/index.css`、`src/lib/i18n.jsx`、`tests/e2e/portal.spec.js`
- 将积木编辑区底部终端移入右侧检查面板，与 Python 源代码统一管理。
- 新增“Python 源代码 / 终端交互窗 / 串口数据显示”三个可选页签，并按当前视图切换复制、编辑、清空等操作。
- 右侧检查面板统一使用浅色背景；Python 编辑器增加与代码滚动同步的行号栏。
- 右侧检查面板默认宽度调整为 500px，并将中间空白分隔带压缩约 30px；“转为积木”改为图标按钮。
- 积木工具箱默认保持 150px，分类文字超长时按内容自动扩宽，避免二级分类名称被截断。
- 串口数据从设备输出中单独收集并保留去重、噪声过滤和自动滚动；清空日志时同步重置过滤窗口。
- 移动端默认保持积木画布，通过“展开右侧面板”覆盖显示检查面板，并可从右上角关闭。
- 验证：ESLint、全量单元测试、生产构建、Playwright 页签切换测试、桌面与移动端截图检查。

### 新增应用广场匿名分享

- 修改文件：`src/App.jsx`、`src/components/AppSquarePage.jsx`、`src/components/AppSquareShareModal.jsx`、`src/components/AppSquareAdminPage.jsx`、`src/components/BlocklySection.jsx`、`src/lib/appSquare.js`、`src/data/squareApps.js`、`server/appSquare.js`、`server/appSquareStore.js`、`server/appSquareModeration.js`、`server/index.js`、`server/vercelHandler.js`、`vite.config.js`、`nginx.conf`、`nginx.https.conf.example`、`tests/appSquare.test.js`、`tests/appSquareServer.test.js`、`tests/e2e/portal.spec.js`
- 新增“应用广场”一级导航和示例应用卡片，支持搜索、分类筛选、详情、下载 XML/Python 和载入积木编辑区。
- 新增匿名分享弹窗，一键发布当前 Blockly 程序与 Python 代码，不要求账号。
- 新增服务端持久化、匿名管理凭证、自动敏感信息/危险操作检查、待审核状态和管理员批准/拒绝入口。
- 自托管支持原子 JSON 存储，生产环境可配置 PostgreSQL；Vercel 部署要求 PostgreSQL。
- 应用导入沿用 Blockly XML/Python 转换链路，可直接二次编辑，且不会自动在设备上运行。
- 验证：服务端存储与审核单测、匿名提交、管理员批准、应用下载和导入二编 Playwright、生产构建。

### 修复相机与电源控制及分类首次加载

- 修改文件：`maixcam2-block-kit/blocks/maixcam2_power.js`、`src/lib/maixcam2Kit.js`、`src/lib/maixRuntime.js`、`src/components/BlocklySection.jsx`、`tests/maixcam2Kit.test.js`、`tests/maixRuntime.test.js`、`tests/e2e/portal.spec.js`
- 舵机和电机改为在对应积木执行位置懒加载 `CocoPi` 与 PCA9685，不再在文件顶部抢在相机初始化前占用硬件。
- 修正六路电机映射：M1/M2 使用 `0x41` 的 `F/E`，M3–M6 使用 `0x40` 的 `C/D/E/F`，方向通过速度正负控制。
- 物联网、扩展模块、文件和串口源码增加动态导入重试，并在编辑器就绪后后台预热，避免首次点击提示加载失败。
- AI 视觉、LLM、4G 和 AI 听觉改为按二级分类加载所需模块；修复旧拼音语音积木调用已移除的 `Blockly.Mutator`、`Field.setText` 和 `appendInput_` 导致的“功能加载失败”。
- 移除 AI 听觉中的语音转拼音初始化、拼音词表、声调、开始、停止、暂停和结果共 7 块积木，工具箱类型总数调整为 460。
- 移除物联网中的“IFTTT 与 ThingSpeak”二级分类及 6 块积木；移除基础硬件“其他”分类中的画布尺寸独立入口，作为内部子积木保留。工具箱类型总数调整为 453。
- 验证：单元测试、首次点击分类 Playwright、相机后接舵机/电机代码顺序 Playwright、真机 `CocoPi` API 探测。
- 生成程序启动时增加设备级单实例锁；每次新运行会先通过锁文件定位并终止旧进程，再启动新程序。
- 若启动瞬间仍发生锁竞争，部署脚本会再次清理持锁进程并重试新程序；只有旧进程无法终止时才阻止新启动，避免两个舵机/电机控制循环同时写角度。

### 补齐参考项目工具箱缺失积木

- 修改文件：`maixcam2-block-kit/toolbox.json`、`maixcam2-block-kit/manifest.json`、`maixcam2-block-kit/blocks/maixcam2_extension.js`、`src/lib/maixcam2Kit.js`、`src/lib/maixcam2Groups.js`、`src/lib/maixcam2CategoryStyles.js`、`src/components/BlocklySection.jsx`、`tests/maixcam2Kit.test.js`、`tests/maixcam2Groups.test.js`、`tests/e2e/portal.spec.js`
- 对比参考 CocoBlockly 左侧工具箱后补齐 90 个缺失 block type，工具箱由 377 个类型扩展到 467 个。
- 新增“文件”“物联网”“扩展模块”一级分类，并把串口分类扩展为完整“串口通信”。
- 基础硬件新增输入/输出、运动传感器、屏幕和系统分组；人工智能新增边缘检测、NumPy 神经网络和旧拼音语音积木。
- 物联网拆分为 Wi-Fi、Web 服务、云端，扩展模块拆分为灯带、蜂鸣器与时钟，避免长飞出层在 Blockly 13 中触发分类切换异常。
- 修复 Blockly 13 长飞出层逐块销毁时的兼容问题，并移除云端、ThingSpeak 与串口多值积木中不兼容的旧 mutator 初始化。
- 新增串口、文件、灯带等积木资产，并验证 467 个工具箱类型均有积木定义和 Python 生成器。
- 验证：`npm test`、`npm run lint`、`npm run build`、Playwright 新增分类与生成器测试。

### 使用说明页接入完整平台手册

- 修改文件：`src/components/UsageGuidePage.jsx`、`src/components/DetailedUsageGuidePage.jsx`、`src/lib/simpleMarkdown.js`、`docs/cocopi-platform-complete-user-guide.md`、`public/guide-assets/cocopi-platform-user-guide/`、`tests/simpleMarkdown.test.js`、`tests/usageGuideContent.test.js`、`tests/e2e/portal.spec.js`
- 简体中文使用说明页直接读取并渲染完整 Markdown 手册，避免网页与本地文档重复维护。
- 新增桌面侧边目录、移动端固定目录面板、章节锚点、代码复制、表格横向滚动和 9 张平台截图。
- 统一详细使用说明页左右两栏的底部留白，并让桌面目录在视口内独立滚动到最后一个章节。
- 繁体中文和英文继续保留原有本地化简明指南。
- 验证：Markdown 解析测试、内容与图片完整性测试、桌面和移动端 Playwright、`npm test`、`npm run build`。

### 新增 cocopi2 蓝牙数据积木

- 修改文件：`maixcam2-block-kit/blocks/maixcam2_bluetooth.js`、`maixcam2-block-kit/toolbox.json`、`maixcam2-block-kit/manifest.json`、`src/lib/maixcam2Groups.js`、`src/lib/maixcam2CategoryStyles.js`、`src/lib/maixcam2Kit.js`、`src/components/BlocklySection.jsx`、积木三语言消息、`tests/maixcam2Kit.test.js`、`tests/maixcam2Groups.test.js`、`tests/e2e/portal.spec.js`
- 在“基础硬件”下新增“蓝牙”二级分类。
- 提供蓝牙使能、设备扫描、设备数量/地址、BLE 连接、断开、UTF-8 文本发送、通知接收、接收清空和连接状态积木。
- 默认使用 Nordic UART 服务 UUID，也允许在连接积木中填写目标设备的服务、写入和通知 UUID。
- Bleak 的 asyncio 事件循环运行在后台线程，积木生成的同步主循环不会被阻塞。
- 新增“蓝牙发送”和“蓝牙接收”两个样例，展示扫描、连接、连接判断、文本发送、通知读取和接收清空。
- 新增 BLE GATT 服务端积木，支持广播 Nordic UART 服务、等待客户端连接、接收写入数据和发送通知；新增“双机蓝牙服务端”样例。
- 真机验证：`bleak 3.1.0`、`bluetoothctl` 控制器开启、3 秒扫描发现 40 个 BLE 设备；伪客户端验证发送、通知接收和清空链路。
- 验证：`npm test`、`npm run build`、Playwright 蓝牙分类与积木交互测试。

### 新增书包与 AI 代码转积木

- 修改文件：`src/components/BlocklySection.jsx`、`src/components/BlocklyBackpack.jsx`、`src/lib/blocklyBackpack.js`、`src/lib/pythonToBlocks.js`、`src/lib/maixcam2Kit.js`、`src/App.jsx`、`src/lib/i18n.jsx`、`tests/blocklyBackpack.test.js`、`tests/pythonToBlocks.test.js`、`tests/e2e/portal.spec.js`
- 新增书包面板，可保存完整程序，也可通过积木右键菜单保存积木片段。
- 书包使用 IndexedDB 持久化，并保留 localStorage 降级。
- AI 生成的 Python 会同步转换为 Blockly 工作区。
- 变量赋值、数学表达式、比较、`if/else`、`while`、函数定义/调用、相机、画布、屏幕、绘图、延时和打印会转换为原生积木。
- 无法无损映射为原生积木的语句或表达式使用自定义 Python 积木保存，生成时保留原始 Python。
- 自动吸收屏幕初始化已负责的显示常量、字体和标准显示包装函数，减少 AI 模板重复积木。
- 自动删除原生积木已覆盖且后续未使用的 `maix`、`os`、`base64`、`time` 等导入积木。
- 支持通用 for-each、人脸检测/字段、range 循环、列表追加、随机数和多行绘图调用映射，并将顶层积木自动串联。
- 验证：`npm test`、`npm run lint`、`npm run build`、Playwright 桌面与移动端交互测试。

## v1.0.22 - 2026-11-26

### 全站品牌统一为 cocopi2

- 修改文件：`src/lib/brandText.js`、`src/lib/aiClient.js`、`src/lib/debugLog.js`、`src/App.jsx`、`src/lib/i18n.jsx`、`src/lib/maixBlocks.js`、`src/data/usageGuideContent.js`、`src/lib/maixcam2Kit.js`、积木 locale、样例与工具箱配置
- 用户可见的 `MaixCAM2`、`MaixCam2`、`MaixCAM 2` 文本统一替换为 `cocopi2`。
- 覆盖首页、使用说明、设备面板、样例弹窗、积木名称、启动积木、提示语和错误信息。
- AI 返回、设备日志、导入代码和运行错误在显示前统一做品牌归一化。
- 不修改小写 `maixcam2_*` 代码标识、文件路径或设备 API。
- 验证：源码级品牌扫描、动态品牌归一化测试、浏览器逐页检查、`npm test`、`npm run build`。
- 回退方式：恢复 `v1.0.22-*` 之前的版本快照。

## v1.0.21 - 2026-11-26

### 性能优化与生产构建稳定性修复

- 修改文件：`src/lib/legacyLocale.js`、`src/lib/maixcam2Kit.js`、`src/components/BlocklySection.jsx`、`src/lib/debugLog.js`、`src/App.jsx`、`src/components/DeferredHardwareViewer.jsx`、`src/components/HardwareViewer.jsx`、`src/components/OverviewSection.jsx`、`src/components/UsageGuidePage.jsx`、`server/deviceSsh.js`、`nginx.conf`、`nginx.https.conf.example`
- 修复生产构建中 Blockly 模块 Proxy 不变量导致的创作台加载失败。
- MaixCAM2 初始化增加同语言幂等缓存，工具箱 DOM 按语言缓存；分类侧栏改为轻量元数据生成。
- 首次首屏先显示 CocoPi2 静态海报，浏览器空闲后再加载 Three.js 三维模型。
- 移除重型 PMREM 环境贴图生成并降低高 DPI 渲染倍率。
- 终端日志改为批量 React 更新，本地日志持久化改为 300ms 防抖。
- SSH 代理增加 30 秒短连接池，避免连续命令重复握手。
- 带 hash 的静态资源改为一年 immutable 缓存，并完善 gzip 参数。
- 验证：生产构建、生产预览、桌面/移动端浏览器检查、`npm test`。
- 回退方式：恢复 `v1.0.21-*` 之前的版本快照。

## v1.0.20 - 2026-11-26

### 调整 CocoPi2 使用说明页面配色

- 修改文件：`src/components/UsageGuidePage.jsx`
- 深色首屏改为浅蓝灰背景，正文与操作按钮改为深浅平衡的常规配色。
- 三维模型下方的部件说明改为浅色浮层，保留可读性和层次。
- 移除首屏装饰性蓝色光晕。
- 验证：桌面与移动端截图、内部滚动、控制台检查、`npm test`、`npm run build`。
- 回退方式：恢复 `v1.0.20-*` 之前的版本快照。

## v1.0.19 - 2026-11-26

### 新增 CocoPi2 使用说明页面

- 修改文件：`src/data/usageGuideContent.js`、`src/components/UsageGuidePage.jsx`、`src/components/OverviewSection.jsx`、`src/App.jsx`、`src/lib/i18n.jsx`、`tests/usageGuideContent.test.js`
- 在硬件仿真的“开始体验”旁新增“使用说明”入口。
- 使用说明独立页面包含 CocoPi2 产品介绍、六面硬件功能、首次使用步骤、接口速查、网站工作流、安全事项和常见问题。
- 复用 CocoPi2 三维模型作为产品视觉，并支持点击部件查看说明。
- 支持简体中文、繁体中文和英文，页面地址使用 `#guide`，浏览器返回可恢复原页面。
- 验证：内容完整性测试、响应式浏览器检查、`npm test`、`npm run build`。
- 回退方式：恢复 `v1.0.19-*` 之前的版本快照。

## v1.0.18 - 2026-11-23

### 为基础硬件、媒体处理和人工智能增加二级积木分类

- 修改文件：`src/lib/maixcam2Groups.js`、`src/lib/maixcam2Kit.js`、`src/components/BlocklySection.jsx`、`tests/maixcam2Groups.test.js`
- 基础硬件拆分为基础、输入/输出、传感器、屏幕、摄像头、麦克风和扬声器。
- 媒体处理拆分为图形处理和视频处理。
- 人工智能拆分为 AI 视觉、LLM 大模型、大模型（需 4G）和 AI 听觉。
- 点击一级分类后在当前侧栏下方展开二级分类，再选择二级分类打开对应积木。
- 保证原有 48/28/148 个积木全部归类且无重复。
- 验证：分类映射测试、浏览器交互截图、`npm test`、`npm run build`。
- 回退方式：恢复 `v1.0.18-*` 之前的版本快照。

## v1.0.17 - 2026-11-23

### 修复完整 locale 导致的创作台加载失败

- 修改文件：`src/lib/legacyLocale.js`、`src/lib/maixcam2Kit.js`、`tests/legacyLocale.test.js`
- 兼容旧版 locale 脚本对只读 Blockly ES 模块 `Categories` 属性的写入。
- 保留完整中英文积木消息加载，同时恢复创作台正常进入。
- 浏览器实测时间、基础硬件、人工智能 AI 三类积木均显示简体中文。
- 验证：无头 Chrome 截图、控制台无异常、`npm test`、`npm run build`。
- 回退方式：恢复 `v1.0.17-*` 之前的版本快照。

## v1.0.16 - 2026-11-23

### 修复简体中文页面中的英文积木

- 修改文件：`src/lib/maixcam2Kit.js`、`src/components/BlocklySection.jsx`、`tests/maixcam2Kit.test.js`
- 运行时改为加载完整的 `zh-hans.js`、`zh-hant.js` 和 `en.js` Blockly locale，而不是只加载不完整的 `messages.json`。
- 调整 locale 初始化顺序，避免基础 Blockly locale 覆盖 MaixCAM2 自定义积木消息。
- 覆盖时间、基础硬件、人工智能 AI 三类中缺失的中文积木消息。
- 验证：`npm test`、`npm run build`。
- 回退方式：恢复 `v1.0.16-*` 之前的版本快照。

## v1.0.15 - 2026-11-23

### 自动保存调试日志并调整 AI 未连接交互

- 修改文件：`src/lib/debugLog.js`、`src/App.jsx`、`src/components/BlocklySection.jsx`、`src/lib/i18n.jsx`、`server/debugLog.js`、`server/index.js`、`vite.config.js`、`nginx.conf`、`nginx.https.conf.example`、`tests/debugLog.test.js`、`tests/debugLogServer.test.js`
- 终端日志自动批量写入 `logs/debug/日期_会话.jsonl`，不需要用户手动导出。
- 浏览器本地存储继续作为服务端不可用时的兜底。
- 移除终端手动导出按钮。
- AI 编程模式页签与生成按钮在未连接时保持可点击，点击后显示“请先连接设备”提示。
- 验证：`npm test`、`npm run build`。
- 回退方式：恢复 `v1.0.15-*` 之前的版本快照。

## v1.0.14 - 2026-11-23

### 修复 USB ADB 断开后无法重连，并增加调试日志与版本快照

- 修改文件：`src/lib/yaWebAdbClient.js`、`src/lib/debugLog.js`、`src/App.jsx`、`src/components/BlocklySection.jsx`、`src/lib/i18n.jsx`、`tests/yaWebAdbClient.test.js`、`tests/debugLog.test.js`、`scripts/version-snapshot.mjs`
- 有线断开前通过设备端 `systemd-run` 安排重启 `usb-gadget.service`，强制重建 FunctionFS、`adbd` 和 USB 端点。
- 重连时等待设备重新枚举，避免在 USB 重建期间提前进入认证。
- 所有终端输出（包括未显示的 debug 日志）持久化到浏览器本地，并支持导出 JSON。
- 新增 `npm run version:snapshot`，每次修改后将当前源码保存到 `.versions/v版本号-时间/`。
- 新增 `VERSIONS.md`，记录版本快照与恢复命令。
- 验证：运行两次真机 USB gadget 重建检查、`npm test`、`npm run build`。
- 回退方式：恢复 `.versions/v1.0.14-*` 之前的版本快照，或恢复上一版本源码。

## v1.0.13 - 2026-11-16

### 严格按照原型重构创作台

- 修改文件：`src/App.jsx`、`src/components/BlocklySection.jsx`、`src/components/DeviceDrawer.jsx`、`src/index.css`、`package.json`、`package-lock.json`
- 顶部只保留“创作台 / 硬件仿真”两个入口。
- 默认创作台直接显示设备条和三栏积木工作区，不再出现多余区块标题。
- 左侧改为可调宽度的独立积木工具箱，点击分类打开 Blockly 积木列表。
- 中央可在“积木编程 / AI 编程”间切换，AI 助手只在中央显示。
- 右侧只显示 Python 源码，默认只读，通过开关切换编辑状态。
- Python 源码可直接编辑、复制、运行和停止。
- 连通底部 SSH 终端、快捷命令和命令行输入，并支持拖动调整高度。
- 工作区左、中、右三栏支持拖动调整宽度。
- 设备连接改为顶部设备条和右侧抽屉，保留 USB、Wi-Fi、二维码、断开和停止功能。
- 原 Python 示例保留在左侧“快速开始”区域。
- 积木状态自动保存，切换到硬件仿真后返回仍可恢复。
- 未修改 MaixPy 生成规则、USB、无线、停止恢复和 AI 接口。
- 验证：`npm test`、`npm run build`、桌面/移动端截图、积木分类、设备抽屉、硬件切换、状态恢复、左右拖拽、终端拖拽、浏览器异常检查
- 回退方式：恢复原四页导航、BlocklySection Section 卡片布局和 ConnectSection 独立连接页。

## v1.0.12 - 2026-11-16

### 正式实现积木工作区 v3 布局

- 修改文件：`src/App.jsx`、`src/components/BlocklySection.jsx`、`src/index.css`、`package.json`、`package-lock.json`
- 取消 Python 模式页签，Python 源码固定在右侧编辑区。
- AI 助手移动到中央 AI 编程模式，左侧只保留积木工具箱。
- 右侧取消 AI 和设备页签，只保留 Python 源码。
- Python 源码默认只读，通过开关才能切换为可编辑。
- 自定义左侧积木分类面板，点击分类会打开对应 Blockly 积木。
- 左侧、中央和右侧支持拖动调整宽度。
- 积木可编辑区和底部 SSH/运行输出支持拖动调整高度。
- 底部终端、快捷命令和命令行输入仍复用原设备终端功能。
- 设备连接管理保留在工作区右下角。
- 积木工作区状态继续自动保存，切换到其他功能页后可恢复。
- 未修改 MaixPy 生成规则、USB、无线、停止恢复和 AI 接口。
- 验证：`npm test`、`npm run build`、桌面截图、AI 模式检查、编辑开关检查、左右拖拽、终端拖拽、浏览器异常检查
- 回退方式：恢复 BlocklySection 双栏布局、Python 模式页签和右侧 AI/设备面板。

## v1.0.11 - 2026-11-16

### 按 CocoBlockly 样式合并精简工作区

- 修改文件：`src/App.jsx`、`src/components/BlocklySection.jsx`、`src/index.css`、`package.json`、`package-lock.json`
- 页面从纵向堆叠改为单工作区切换，硬件仿真、设备连接、Python 沙盒和积木编程全部保留。
- 默认打开积木编程工作区，顶部导航负责功能切换。
- 页面品牌调整为 CocoBlockly / COCOPI MODULE，并扩大桌面工作区宽度。
- 积木页合并为左侧积木画布、右侧 Python 源码与设备连接面板。
- 运行、停止、复制、恢复示例和设备管理入口均保留。
- 积木工作区自动保存到浏览器本地存储，切换页面后重新进入可恢复。
- 代码生成继续使用防抖，空工作区不同步残留代码。
- 修复 Blockly 容器定位、确认弹窗、滚动条残留和性能问题。
- 新增 Blockly 主积木和 Python 代码同步测试。
- 未修改 MaixPy 生成规则、USB、无线、停止恢复和 AI 流程。
- 验证：`npm test`、`npm run build`、桌面截图、移动端截图、功能页切换、积木状态恢复、浏览器控制台检查
- 回退方式：恢复 App 的纵向区块布局、BlocklySection 右侧控制面板和原始导航样式。

## v1.0.10 - 2026-11-16

### 修复图形化编程区块布局、性能与代码同步

- 修改文件：`src/App.jsx`、`src/components/BlocklySection.jsx`、`src/lib/maixBlocks.js`、`src/index.css`、`tests/maixBlocks.test.js`
- 积木工作区限制在自身卡片内，不再与顶部导航重叠。
- Blockly 确认弹窗改为居中、带遮罩、圆角和统一按钮样式。
- 关闭 Blockly 工作区滚动条，消除未操作时的滚动条残留。
- Blockly 区块仅在接近视口时加载并保持挂载，避免首屏和普通页面滚动被积木引擎拖慢。
- 积木变更后的代码生成改为 120 毫秒防抖，避免拖动时持续重生成 Python。
- 初始积木加载后自动缩放到完整程序范围。
- 没有“启动”主积木或工作区为空时，Python 预览同步为空，运行按钮同步禁用。
- 未修改 MaixPy 生成规则、设备连接、无线运行、停止恢复或 AI 流程。
- 验证：`npm test`、`npm run build`、桌面截图、弹窗居中检查、滚动条检查、清空积木同步检查、浏览器控制台检查
- 回退方式：恢复 Blockly 容器 CSS、变更监听、空工作区生成逻辑和区块挂载方式。

## v1.0.9 - 2026-11-14

### 新增 MaixCAM2 图形化编程积木

- 修改文件：`src/App.jsx`、`src/components/BlocklySection.jsx`、`src/lib/maixBlocks.js`、`src/index.css`、`vite.config.js`、`README.md`、`tests/maixBlocks.test.js`、`package.json`、`package-lock.json`
- 接入 Blockly 13.4.0，新增可拖拽的 MaixCAM2 图形化编程区块。
- 提供程序、摄像头、屏幕显示、文字与矩形绘制、触摸、延时、逻辑、数学、文本和变量积木。
- 生成代码使用 `app.need_exit()` 安全循环、`camera.Camera()`、`display.Display()` 和触摸屏 API。
- 生成代码不会访问 `/dev/fb*`，不会生成不可退出的 `while True`。
- 积木程序可以直接复用当前 USB 或 Wi-Fi 真机运行流程。
- 桌面端使用双栏积木与代码预览，移动端采用窄屏缩放并保持页面无横向溢出。
- 新增 Blockly 资源文件和生成器测试。
- 验证：`npm test`、`npm run build`、桌面/移动端截图、浏览器控制台检查
- 回退方式：移除 Blockly 区块、Blockly 依赖和媒体资源，并恢复 `App.jsx` 导航与页面渲染。

## v1.0.8 - 2026-11-11

### 修正右视图接口结构

- 修改文件：`src/components/HardwareViewer.jsx`
- USB-C 改为深色内嵌腔体，增加外壳、金属圈、黑色内壁和中心舌片。
- 电池接口改为凹入式结构，浅色内框包住深色槽体，两枚金色触点位于槽内。
- 白色电源开关改为外部竖直滑轨，白色拨片带横向防滑纹，强化上下拨动效果。
- 调整三个部件的相对位置和前后层次，使其更接近参考实物。
- 未修改相机、灯光、页面结构或其他业务功能。
- 验证：`npm test`、`npm run build`、右视图截图、浏览器控制台检查
- 回退方式：恢复 `HardwareViewer.jsx` 中 `rightGroup` 的几何创建代码。

## v1.0.7 - 2026-11-11

### 重新优化右视图接口

- 修改文件：`src/components/HardwareViewer.jsx`
- 左侧凹槽改为内嵌式 USB-C 接口，增加金属边框、黑色内腔和中心舌片。
- 右上方电池接口改为圆角金属框、黑色内腔和两枚金色触点。
- 右下方扩展开关改为黑色凹槽、浅色底座和白色拨动开关。
- 按实物参考调整三个部件的相对位置与朝向。
- 未修改 3D 相机、灯光、页面结构或其他业务功能。
- 验证：`npm test`、`npm run build`、右视图截图、浏览器控制台检查
- 回退方式：恢复 `HardwareViewer.jsx` 的 `rightGroup` 几何创建代码。

## v1.0.6 - 2026-11-11

### 优化硬件实体仿真模型显示

- 修改文件：`src/components/HardwareViewer.jsx`
- 增加环境贴图、冷色轮廓光和暖色补光，改善塑料、金属和屏幕材质的真实感。
- 主光源启用高分辨率阴影，并加入接触阴影，使设备与背景之间更有空间层次。
- 黑色外壳改为带清漆的物理材质，降低噪点并增强细腻高光。
- 屏幕增加玻璃反射层，金属接口和摄像头镜片增强环境反射。
- 调整相机、FOV 和移动端画布高度，窄屏下可完整显示模型。
- 未修改页面结构、设备连接、运行、停止或其他业务逻辑。
- 验证：`npm test`、`npm run build`、桌面/移动端截图、画布像素分布检查、浏览器控制台检查
- 回退方式：恢复 `HardwareViewer.jsx` 的灯光、材质、环境贴图和相机参数。

## v1.0.5 - 2026-11-11

### 优化页面显示

- 修改文件：`src/App.jsx`、`src/components/ui.jsx`、`src/components/OverviewSection.jsx`、`src/components/HardwareViewer.jsx`、`src/index.css`
- 参考界面统一为白色卡片、浅蓝背景和蓝色强调色。
- 顶部导航增加功能图标，并扩大页面内容宽度。
- 区块标题改为编号圆标，增强层级识别。
- 重构 3D 硬件区，增加产品说明、功能要点、开始体验入口、选中部件信息和底部视图工具条。
- 3D 画布改为浅蓝背景并扩大展示高度。
- 连接区与沙盒区通过共享区块样式同步获得新的视觉层级。
- 未修改连接、运行、停止、无线、终端过滤和 AI 业务逻辑。
- 验证：`npm test`、`npm run build`、320–1440 px 响应式检查、浏览器控制台检查
- 回退方式：恢复 `Section`、`OverviewSection`、`HardwareViewer`、`App` 头部和 `index.css` 的旧版样式。

## v1.0.4 - 2026-11-11

### 优化点击运行到设备运行的速度

- 修改文件：`src/App.jsx`、`src/lib/maixRuntime.js`、`tests/maixRuntime.test.js`
- 无线源码分块从 256 字符提升到 512 字符，压缩后单条消息仍小于 1 KB。
- 无线分块改为每 4 条批量发送，同时保留索引和逐块确认，避免乱序写入。
- 支持板端将多个分块确认合并在同一条返回消息中。
- USB 首次运行不再固定等待 2 秒显示释放，改为等待 0.5 秒。
- USB 运行新程序替换旧程序时仍保留完整 2 秒显示释放等待。
- 未修改停止恢复、无线启动方式、AI 和其他设备行为。
- 验证：`npm test`、`npm run build`
- 回退方式：恢复 256 字符分块与逐块等待，并恢复 USB 固定 2 秒等待。

## v1.0.3 - 2026-11-11

### 隐藏终端运行过程信息

- 修改文件：`src/App.jsx`、`package.json`、`package-lock.json`
- `[静态检查]` 普通警告不再显示。
- 断开前检测到运行程序、停止过程提示不再显示。
- launcher 恢复成功及其完整系统命令不再显示。
- 程序正常结束后恢复 launcher 的提示不再显示。
- 停止失败、运行失败、程序已停止等关键结果继续显示。
- 未修改停止流程、USB、无线、AI 或其他设备行为。
- 验证：`npm test`、`npm run build`
- 回退方式：将 `appendLog` 的 `debug` 类型过滤移除，并恢复上述日志类型为 `info`。

## v1.0.2 - 2026-11-11

### 终端信息分级

- 修改文件：`src/App.jsx`、`src/lib/terminalLog.js`、`tests/terminalLog.test.js`
- 平台普通进度信息不再全部显示。
- 设备日志只保留错误、异常、应用启动标记和关键运行信息。
- Shell 命令输出使用独立类型，仍完整显示，避免影响终端使用。
- 验证：`npm test`、`npm run build`
- 回退方式：恢复 `App.jsx` 的 `appendLog` 与 `appendShellOutput`，并移除 `isImportantDeviceOutput`。

## v1.0.1 - 2026-11-11

### 断开连接前停止运行程序

- 修改文件：`src/App.jsx`
- 断开连接时检查 `programState` 和 `runningPidRef`。
- 检测到运行中程序时先执行停止，并等待停止结果。
- 25 秒内未确认停止时取消断开，保留设备连接。
- 未修改无线运行、USB 启动、停止桌面恢复和 AI 流程。
- 验证：`npm test`、`npm run build`
- 回退方式：恢复 `handleDisconnect` 为直接关闭 WebSocket/ADB 的版本。
