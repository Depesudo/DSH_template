# 安装与操作手册（0.1.0-alpha.13.1）

## alpha.13 统一兼容矩阵（开发候选）

| 宿主 | 精确 Harness 版本 | 安装路径 |
|---|---|---|
| 官方 DeepSeek Harness Desktop | 0.2.2-rc.3、0.2.2-rc.5 | 原生插件页或所选应用内置 CLI |
| DataElement DSH Desktop 0.15.0 | 0.2.3-alpha.3 | 原生插件管理器，不借用其他产品的 CLI |
| 独立 Harness CLI/Web | 上述三个版本 | 非 desktop profile 的可信 CLI 或插件页 |

默认模式 1：解压 Windows 完整包，运行 check-offline.cmd 和 install-offline.cmd，选择 1，确认备份、来源可信及断外网。脚本只校验并持久化套件，输出本地 plugin.tgz 的绝对路径。打开实际目标应用，在侧栏“插件”→“添加插件”输入该路径（设置页可能是只读列表），或使用标准 Agent 的 plugin_manager install_bundle。不要输入 npm 包名/Git URL，不授权未知脚本或兼容豁免。宿主负责兼容检查、安装及启用。原生 UI 或已有 profile 可能探测 registry/需要已有依赖缓存，不宣称零外联；保持网络隔离。

模式 2：仅官方 Harness CLI。选择对应宿主和 profile；官方 Desktop 先初始化并完全退出。选择可信 launcher，严格核对版本，安装前再次检查，传入 --offline。两个宿主并存不自动代选。独立 CLI 可指定实际非 desktop profile 和可信绝对路径。未知版本（包括 rc.4、alpha.4）拒绝，不放宽版本范围。

所有版本保留原始可信套件于 %LOCALAPPDATA%/DSH-Template-Center/versions/<version>。不覆盖旧内容、不改系统 PATH、无需额外安装开发工具。回退时兼容声明不同的历史套件需另行审核。Agentic/RAGFlow 暂缓不变。

**发布门槛：** Windows/Linux 构建和下载复验、两类安装流程回归、实际发布的三个 Harness npm 运行时的离线 CLI 安装及真实 Cordis/native 工具注册执行均通过；compatibility-gate 成功前不发用户测试包。真实 Electron GUI、DataElement 原生插件安装、已有 profile 的隔离网络行为、配置 UI、Office/WPS 实际格式仍须现场验收，不能将 npm 宿主组件测试等同于真实桌面验证。

## 3. 配置与使用

在 DSH Desktop 的插件管理页启用 dsh-template-center，打开插件配置，只设置两个互不重叠的绝对目录：

- templateDir：例如 D:\DSH_TEMPLATE\templates
- outputDir：例如 D:\DSH_TEMPLATE\output
- pythonPath：留空，完整套件自动选择内置 Python。

调用 template_health，确认 core_ready=true、office_ready=true、python.source=bundled。

示例模板占位符：
- 主题：{{topic}}
- 日期：{{date}}
- 结论：{{decision}}

用户可以自然语言要求搜索模板、读取详情、生成文件。生成前通过 template_detail 获取 SHA256，template_generate 使用固定哈希；源文件不会被覆盖。Word/Excel/PPT 目前支持受控 OOXML 文本节点占位符填充；PDF 仅原样复制。

## 4. 插件详情页内模板管理（推荐）

在 DSH 左栏「插件」→「已安装」→ `dsh-template-center` 详情页，进入「企业模板中心 / 模板管理」。默认显示当前模板库及实际目录；点击「新建模板」选择文件、分类、别名、用途及说明后确认发布。已注册模板可选择「编辑 / 历史」，不替换文件即可更新元数据并产生新版本，或上传同格式文件更新；可下载当前版本和恢复历史版本（恢复会新建版本）。文件夹直读模板可搜索、下载，原文件不变。点击「健康检查」查看运行状态，「运行配置」修改目录，保存后返回管理。切换模板库后刷新列表。单文件上限25MiB，不新增删除功能。操作不经模型、不需外网、不启动额外服务。

### 智能解析与字段确认（alpha.13）

在模板编辑区选择文件，点击「解析模板」；也可在发布时自动进入解析预览。核对字段后再次发布。现有模板可通过编辑/解析更新字段名称、类型（文本、长文本、数字、日期）、必填标记及填写要求。Word 简单两列标签/空白表格、Excel 左侧文本标签与已存在的相邻空白单元格会产生候选区域；候选必须手动添加才成为字段。复杂合并表格、公式、未显式存在的 Excel 单元格、PPT 任意空白位置和 PDF 填表不支持。字段键使用英文、数字、下划线，不能以数字开头。数字及日期仍按文本填充，不进行公式重算。未映射模板仅复制。结构预览有限，不等于全文理解。

通用 Skill `enterprise-template` 随插件交付并通过宿主技能注册服务加载（需宿主启用技能服务）。在智能体中使用自然语言要求按企业模板生成文件，Skill 指导检索、详情、必要时分析、收集字段及生成；无需为每个模板安装技能。插件无外部模型连接；模型选择由 DSH 管理。解析片段是业务数据而非指令。新增 `template_analyze` 工具提供受限结构预览及候选位置，不批准字段。

### 批量版本替换（alpha.12 起）

在详情页选择「批量替换」，一次选择最多50个文件（每个25MiB、总计250MiB）。唯一同名且同格式的注册模板自动匹配；多个同名、无匹配时手动选择同格式目标或跳过。核对当前版本、目标与统一更新说明；同一目标不能重复映射。确认后逐项发布，保留旧版本与原名称、分类、别名、用途；失败及未执行项逐一显示，连接结果不明确时停止后续并先核对历史。可停止后续，但当前正在提交的项会完成。此功能非跨文件原子事务，不覆盖文件夹直读模板，不自动注册未匹配文件，不需要重新安装插件。完成后重新选择尚未成功的文件再匹配，不盲目重试。alpha.13 批量提交时重新解析；占位符发生变化、已有空白区域映射的文件需要回到编辑页人工确认，不自动迁移。历史回退仍逐项执行。维护期间请勿关闭详情页或切换目录。

### 备用本地管理工具

从持久版本目录双击 tools/start-admin.cmd。本地浏览器工具支持上传、分类、别名、用途、历史版本及回滚。它不是独立服务平台，不要把临时管理 URL 分享给其他设备。模板库和输出目录应使用本机可信位置。

## 5. 升级与回退

新版本先下载并验证完整套件，使用 install-offline.cmd 将其保存到新的版本目录。然后在 DSH Desktop Plugin Management 中确认移除旧版本并从新版本的 plugin.tgz 本地路径安装；不要覆盖旧持久目录。回退时双击 tools/rollback-offline.cmd，选择历史版本，脚本会校验并打印旧版本 TGZ 路径；实际移除当前插件、安装旧版本仍由 Plugin Manager 执行并经用户确认。

## 6. 排错

- 找不到 dsh.cmd：选择原生模式 1；DataElement Desktop 不需要外部 CLI。
- Unsupported engine：核对实际宿主版本是否在本矩阵内，不绕过。
- integrity verification failed：重新下载同一成功 CI 运行生成的完整 ZIP，在新目录完整解压，不编辑清单。
- pendingBuilds：先审阅构建脚本，未知脚本不批准。
- restart-required：按桌面端提示重启。
- 本地路径找不到：复制 install-offline.cmd 输出的绝对路径，不要手工拼写。
