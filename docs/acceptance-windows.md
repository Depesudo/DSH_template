# Windows x64 实机验收（alpha.12）

## alpha.12 统一兼容矩阵（开发候选）

| 宿主 | 精确 Harness 版本 | 安装路径 |
|---|---|---|
| 官方 DeepSeek Harness Desktop | 0.2.2-rc.3、0.2.2-rc.5 | 原生插件页或所选应用内置 CLI |
| DataElement DSH Desktop 0.15.0 | 0.2.3-alpha.3 | 原生插件管理器，不借用其他产品的 CLI |
| 独立 Harness CLI/Web | 上述三个版本 | 非 desktop profile 的可信 CLI 或插件页 |

默认模式 1：解压 Windows 完整包，运行 check-offline.cmd 和 install-offline.cmd，选择 1，确认备份、来源可信及断外网。脚本只校验并持久化套件，输出本地 plugin.tgz 的绝对路径。打开实际目标应用，在侧栏“插件”→“添加插件”输入该路径（设置页可能是只读列表），或使用标准 Agent 的 plugin_manager install_bundle。不要输入 npm 包名/Git URL，不授权未知脚本或兼容豁免。宿主负责兼容检查、安装及启用。原生 UI 或已有 profile 可能探测 registry/需要已有依赖缓存，不宣称零外联；保持网络隔离。

模式 2：仅官方 Harness CLI。选择对应宿主和 profile；官方 Desktop 先初始化并完全退出。选择可信 launcher，严格核对版本，安装前再次检查，传入 --offline。两个宿主并存不自动代选。独立 CLI 可指定实际非 desktop profile 和可信绝对路径。未知版本（包括 rc.4、alpha.4）拒绝，不放宽版本范围。

所有版本保留原始可信套件于 %LOCALAPPDATA%/DSH-Template-Center/versions/<version>。不覆盖旧内容、不改系统 PATH、无需额外安装开发工具。回退时兼容声明不同的历史套件需另行审核。Agentic/RAGFlow 暂缓不变。

**发布门槛：** Windows/Linux 构建和下载复验、两类安装流程回归、实际发布的三个 Harness npm 运行时的离线 CLI 安装及真实 Cordis/native 工具注册执行均通过；compatibility-gate 成功前不发用户测试包。真实 Electron GUI、DataElement 原生插件安装、已有 profile 的隔离网络行为、配置 UI、Office/WPS 实际格式仍须现场验收，不能将 npm 宿主组件测试等同于真实桌面验证。

## 实机验收清单（alpha.12）

确认实际产品、准确宿主版本、已备份且断外网。使用上述两种适配方式之一。安装准备后必须存在 `%LOCALAPPDATA%\\DSH-Template-Center\\templates` 和 `output` 两个目录；在插件管理器的 `dsh-template-center` 详情页必须看到企业模板中心配置区。检查默认路径可直接使用，或修改为两个不重叠的绝对路径。调用 template_health，核对 storage.template_dir、storage.output_dir、core_ready/office_ready=true 和 python.source=bundled。测试搜索、详情、Markdown/Word/Excel/PPT 填充及 PDF 复制；实际 Office/WPS 格式、本机管理页上传和历史回退、移除原传输目录后复验、升级与回退。错误日志需遮盖账号、密钥、企业内容。开发侧完成门禁前不要求用户调试。


### 插件详情页管理专项

分别在实际官方 DeepSeek Harness Desktop 和 DataElement Desktop 原生 GUI 中打开插件详情页。确认无需 CMD 即可显示管理页；实际验证默认目录、搜索、格式筛选、上传一个虚构模板、元数据更新、同格式文件新版本、下载字节一致、历史回退生成新版本、切换目录后的旧操作拒绝、健康检查、保存配置及重启持久化。禁用插件后管理入口/接口应消失。非 owner 请求拒绝，保持外网隔离。此前自动测试仅证明核心及真实 Connection 注册/分发，不能代替原生 Electron GUI 验收。

### alpha.12 新增实机验收

- 测试窄/宽详情页及浅色/深色宿主，键盘焦点、可读性、搜索和表单无横向溢出。
- 批量选取两个已注册模板的新文件及一个无匹配文件，核对预览、映射、跳过、发布结果、历史和下载字节。
- 选择两个文件指向同一目标应禁用发布；目录变化、过期版本、连接中断不得覆盖旧模板。关闭页面后先核对历史。

### alpha.14 批量新增专项
选取一组新模板、一个同分类同名的模板和一个损坏文件，核对解析、统一分类、逐项改名、字段修改、确认及逐项登记为版本1。确认同名拒绝、历史不变、原文件保留、重试不重复登记。Office/WPS 实机格式验收仍需完成。

### alpha.15 P0 补充验收
- [ ] 安装 alpha.15，确认原版受限 PowerShell 安装/回退、模板及配置保留。
- [ ] 对实际脱敏 Word/Excel/PPT 文件进行生成并用 Office/WPS 检查真实排版、字体、空白区域及未修改公式。CI 真实 OOXML 读回不能替代视觉检查。
- [ ] 在实际企业断网 profile 中验证 GUI 安装、配置重启、通用 Skill、批量新增和替换、历史回退并记录日志；真实 GUI 尚待确认。

### alpha.15.2 独立升级实机验收
- [ ] 已安装旧版后删除其原始 TGZ（仅在备份环境中）；仅转移当前完整包/轻量包，验证相同宿主升级无需旧发行文件。
- [ ] 只读检查准确 profile、旧源和当前 TGZ；确认完全停止宿主后修复。保留 manifest、lock 备份及其他插件、原配置和模板数据。
- [ ] 原生管理器与 CLI 各自验证，检查最终版本、健康检查、插件功能及未变更的其他插件；不要以 CLI 测试替代真实原生 GUI。
