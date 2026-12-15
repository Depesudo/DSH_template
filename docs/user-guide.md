# 企业模板中心使用手册

适用于 0.4.0-alpha.3（包含 M1 Word 成稿派生、M2 PDF 正文骨架，以及 M3 版式实测、规则持久化和受控 DOCX 修正）。插件首页仅保留快速指南；此手册提供详细步骤、参数与限制。以下带旧版本号的回退示例用于历史包，不是本版下载文件名。

- [安装与升级](#1-安装与升级) · [运行配置和健康检查](#2-运行配置和健康检查)
- [模板管理](#3-模板管理) · [批量新增](#4-批量新增) · [批量替换](#5-批量替换)
- [使用通用 Skill 生成文档](#6-使用通用-skill-生成文档) · [M3 版式验证](#8-m3-版式验证) · [常见问题](#7-常见问题)
- 高级操作见后文的分类浏览、智能模板审核、Word/Excel、PPT/PDF 与质量报告章节。

## 1. 安装与升级

适用宿主：官方 DeepSeek Harness Desktop 0.2.2-rc.3 / 0.2.2-rc.5；DataElement DSH Desktop 0.15.0（Harness 0.2.3-alpha.3）；以上精确版本的独立 Harness CLI/Web。宿主与模型需独立准备，不授权未知脚本或兼容豁免。

### Windows x64

1. 在可信联网电脑下载完整离线套件，转移到目标电脑后完整解压。备份模板库、输出文件和宿主配置，按组织要求断开外网。
2. 运行 tools/check-offline.cmd，确认完整性；运行 tools/install-offline.cmd，推荐模式 1。按提示确认可信来源和备份。
3. 安装器输出持久版本目录下 plugin.tgz 的绝对路径。打开实际目标 DSH 左侧「插件」→「添加插件」，粘贴本地路径并安装启用；也可使用标准 Agent 的 plugin_manager install_bundle。设置页的只读插件列表不是安装入口。
4. Windows 完整套件包含 Node/npm/pnpm/Python，不需要额外安装这些插件侧运行时。若选择模式 2，仅限明确选定的官方 Harness CLI；先完全退出官方 Desktop，选择正确宿主、profile 和启动器。DataElement Desktop 使用模式 1。
5. 新版本保存到独立持久目录，升级时经宿主确认移除旧插件并从新 TGZ 安装。保留旧目录和模板数据。回退时运行 tools/rollback-offline.cmd，选择历史版本，使用其输出路径在宿主恢复。不要降低兼容要求。

CMD 启动器校验套件后使用进程级 PowerShell 执行策略，不修改系统全局策略。企业组策略强制签名时请由 IT 签署或批准，不规避组织策略。宿主插件管理器可能探测 registry 或依赖已有 profile 缓存；隔离设备须保持断网。

### Linux

#### 已有运行环境：轻量包（推荐，保持原安装方式）

下载唯一的 Linux 通用轻量 ZIP（linux-preinstalled-preview），无需判断或选择 CPU 架构；使用本机 Node >=24.9.0、Python >=3.10 和宿主已有包管理器。完整解压，不混用旧目录。首次安装可直接通过原生插件页选择本地可信 TGZ。正常安装和升级只运行一个入口：

~~~bash
sh tools/install-offline.sh
~~~

按提示选择实际非 desktop profile；已明确目标可直接执行 sh tools/install-offline.sh web。第二个参数仍可提供 Python 3.10+ 的绝对路径，留空自动识别，无须执行独立校验或修复脚本。安装器打印目标 profile、实际 DSH launcher 及核验版本，要求确认可信来源、已停止同一宿主、备份配置/模板、断外网，然后自动修复自身的历史来源、调用原宿主离线安装并核对实际安装版本及依赖路径。

dsh 不在 PATH 时，安装器只读查找常见用户安装目录、官方安装目录、同用户进程显式 CLI 路径，列出候选；由用户选择实际宿主的绝对路径，不自动运行未经选择的候选，不借用另一个产品的 CLI。如果真实 CLI 不在候选中，可输入其绝对路径；高级用户也可设置 DSH_CLI_PATH（若仅有可验证的 @deepseek-ai/dsh/lib/bin.js，需使用兼容的实际宿主 Node，可设置 DSH_HOST_NODE）。无可调用 CLI 时可输入 native 或直接使用 sh tools/install-offline.sh --native web（web 换成实际 profile）。必须从实际宿主确认精确 Harness 版本，停止该宿主、备份及断外网后确认。脚本持久准备本版套件、备份并重绑定本插件的旧源；重新打开同一宿主，在原生管理器选择打印的本地 TGZ，返回终端输入 y 核验。如果退出或未安装完成，只报告 pending；使用打印的同一脚本 --verify-native 命令核验。无兼容版本或取消时不改变 profile，不安装另一个 DSH。原生管理器是否能成功协调锁文件需现场验证。保持宿主原有 pnpm store 路径；若报 ERR_PNPM_UNEXPECTED_STORE，不更改全局 store、不删除 node_modules 或锁文件，保留当前包和备份，通过同一宿主支持的离线依赖重新安装/维护入口处理；若没有相应原生入口，请管理员协助。安装器不自动迁移整个宿主的依赖存储。

轻量 CLI 不强制复制套件，沿用原模板目录及包管理器。显式 Python 偏好尽力安全保存，失败只提示。首次安装可直接从原生界面选 TGZ；已有历史源缺失时优先使用统一安装器的 CLI 或 native 修复分支，不直接重复 add。--prepare 为高级原生准备选项，不是正常安装升级前提。

#### 缺少运行时：可选完整包

完整包适用 Linux x86_64 glibc（不承诺 musl/Alpine、ARM 或所有发行版）；已有运行时的设备直接选择通用轻量包；宿主及模型独立准备，内置 Node/npm/pnpm/Python。

GitHub 完整包下载 ZIP 解开后还有一个 .tar.gz，须使用 tar 保留 Linux 执行权限。在新目录解压，不要用 ZIP 工具直接拆散运行时：

~~~bash
mkdir dsh-template-kit
tar -xzf dsh-template-center-0.4.0-alpha.3-linux-x64.tar.gz -C dsh-template-kit
cd dsh-template-kit
sh tools/install-offline.sh
~~~

选择实际 CLI profile，确认可信来源、停止宿主、备份及断外网后，脚本保存套件到用户数据目录下 versions/<version>/<kind>，调用原宿主离线安装并核验。显式选择 --prepare 时仅打印本地 plugin.tgz 路径，供原生桌面插件页安装启用。完整包不需要填写 pythonPath，安装后的 TGZ 内置解释器，不依赖原传输目录。

如需可选的轻量包持久准备（不适用于只想沿用旧安装方式的用户），自定义环境可显式指定：

~~~bash
sh tools/check-offline.sh --python /opt/approved/python3
sh tools/install-offline.sh --prepare /opt/approved/python3
~~~

请换成实际绝对路径。经确认的安装参数保存为当前用户、当前版本的 Python 选择，不修改 DSH profile；运行配置中的非空显式路径优先。独立非 desktop CLI profile 可使用 sh tools/install-offline.sh default，default 换成实际 profile；轻量包直接安装，完整包走持久准备。完整包原生桌面使用 --prepare；轻量包原生桌面直接选择 TGZ。完整包 CLI 安装会为该次宿主进程临时加入私有 pnpm 入口，不覆盖宿主 Node；轻量包沿用宿主已配置的包管理器；若宿主确实要求外部 pnpm，应由管理员预先准备。若已安装的 Linux 桌面宿主提示 pnpm not found，请先完全退出宿主并从持久完整包目录执行 sh tools/run-dsh-offline.sh /absolute/path/to/your/dsh-launcher（换成实际已确认兼容的宿主启动器绝对路径），再通过插件页安装本地 TGZ。该辅助入口校验套件并仅设置子进程 PATH 和离线包管理器环境，不修改系统全局配置，不替代宿主版本检查。

回退：轻量包直接使用备份的旧 plugin.tgz 在原 DSH 管理器中恢复。已持久准备的完整包可运行 sh tools/rollback-offline.sh 0.1.0-alpha.15.2 self-contained（已持久准备的轻量包改为 preinstalled-preview；可选第三参数为 Python 绝对路径），按输出路径选择历史包。保留旧版本与模板库备份。

### 独立安装与旧本地路径失效修复（Windows / Linux）

每个版本包含自己的插件代码、通用 Skill 和已捆绑依赖。完整包自带插件运行时；Linux 轻量包使用已有运行环境。安装新版不需要下载旧版或把新版伪装成旧版 TGZ。历史包仅为可选回退材料。

如果 DSH 的 pnpm 输出 ENOENT 且指向旧版 dsh-template-center/plugin.tgz，说明选定 profile 的本地依赖引用可能仍指向已删除文件。先完全停止实际 DSH 宿主和该 profile 的其他写入进程，备份配置和模板库，按企业规则断外网，并确认当前宿主版本受支持。

正常 Linux 用户只执行 sh tools/install-offline.sh（选择真实 profile），或 sh tools/install-offline.sh web（web 换成真实 profile；可选 Python 绝对路径）。没有全局 dsh 时在同一入口选择实际已安装 launcher。脚本通过当前可信套件验证后，只针对 dependencies 中 dsh-template-center 的本地 tarball 引用执行检测与必要的重绑定，保留原 package.json 和 pnpm-lock.yaml 的备份，然后由相同宿主执行 offline install，更新其锁文件。首次安装仍走 add。Windows 明确选择 Harness CLI 模式时同样处理；Native 准备模式不擅自选择或编辑 profile。

以下仅为高级管理员的独立诊断入口，不是常规安装步骤。原生管理器用户若遇到旧引用失效且没有可调用的实际 CLI，应先与管理员核对宿主维护入口；只读检查可使用本次套件的修复工具（路径和宿主版本必须为实际值，dsh 不在 PATH 时不能使用命令替换获取版本）：

~~~bash
sh tools/repair-offline.sh --profile-dir /home/user/.dsh/profiles/web --host-version 0.2.2-rc.5
~~~

检查 newPath、oldPath、oldState 和 unrelated。确认宿主已停止、配置已备份、目标 profile 正确后，以相同命令加 --apply 才会修改。Windows 完整包入口为 tools/repair-offline.cmd，参数相同，路径必须为当前实际 profile 的绝对路径，例如 "C:/Users/user/.dsh/profiles/desktop"。

工具只更新自身的直接本地 tarball 依赖，保留其他依赖、配置和 patch，不编辑或删除 pnpm-lock.yaml、node_modules 和模板文件。备份目录在对应 profile 下，输出 backup 位置。它不等于安装完成。对已确认的独立 CLI profile，使用原宿主执行 dsh plugin --profile web install --offline --no-frozen-lockfile（保持网络隔离，并使用原来可信的包管理器）。完整包 CLI 优先通过安装脚本执行，自动使用私有包管理器入口。原生桌面无匹配 CLI 时由该产品自己的插件管理器/维护入口完成依赖协调；不借用另一产品的 CLI。实际桌面行为需要现场验证。

如果 unrelated 报告其他插件的本地文件缺失，停止处理并由其管理员修复；本插件不修改其他插件。遇到 profile 锁、权限异常或并发修改时停止，不能删除锁、不能删除全部 lockfile。宿主安装失败时保留备份及本次 TGZ、核对日志，不能声称安装或回退已完成。建议将当前 TGZ 放在稳定路径以减少将来其他宿主操作遇到失效引用；后续升级不要求以前的 TGZ 存在。

## 2. 运行配置和健康检查

在 DSH 左栏「插件」→「已安装」→ dsh-template-center 详情页，选择「运行配置」。

| 配置 | 说明 |
|---|---|
| 模板目录 | 本地可信模板库绝对路径 |
| 输出目录 | 独立于模板目录，不可重叠 |
| Python 路径 | 完整包留空；Linux 轻量包自动检测或使用已确认安装路径，可手动指定绝对路径 |
| PDF 字体路径 | 可选；中文表单使用已批准可嵌入的 TTF/OTF 字体绝对路径，不随包附带字体 |

默认目录 Windows 为 %LOCALAPPDATA%/DSH-Template-Center 下的 templates 和 output；Linux 为 $XDG_DATA_HOME/DSH-Template-Center（未设置时 ~/.local/share/DSH-Template-Center）下的 templates 和 output。已有模板库继续使用原路径。

保存后回到「模板管理」，点击「健康检查」，或在对话调用 template_health。预期 core_ready=true、office_ready=true、python.ready=true；使用 PDF 表单时还应核对 pdf_ready=true。完整包 python.source=bundled；轻量包自动识别为 system、安装时指定为 installer、手动配置为 configured。显式配置无效或内置运行时损坏时不会静默回退。

## 3. 模板管理

模板库显示注册模板及文件夹直读模板，可搜索、筛选和下载。直接放入文件夹的模板不会自动登记版本；通过插件上传并发布的模板才具有独立 ID、元数据及历史版本。

点击「新建模板」，选择文件，填写分类、别名、用途和更新说明，点击「解析模板」。核对字段后发布。已有注册模板点击「编辑 / 历史」，可仅更新元数据、修改字段定义或上传同格式文件；每次发布创建新版本。选择历史版本并恢复时，同样追加新版本而非删除当前版本。

字段可设置名称、类型、必填和填写要求。标准占位符例如 {{topic}}、{{date}}；字段键使用英文、数字、下划线且不能以数字开头。Word 简单多列标签与空白对、正文冒号留空和连续下划线，以及 Excel 非合并区域中左侧标签与已有相邻空白单元格可以识别为候选；须点击「添加字段」并审核发布后才可填写。普通日期使用有效 YYYY-MM-DD，普通数字使用纯数字文本，两者仍以文本写入。Excel 原生数据类型、动态行、PPT 媒体/动态页和 PDF 表单请按后文高级章节显式审核发布。

## 4. 批量新增

打开「批量新增」，设置默认分类，再多选文件。解析成功项进入待审核列表；失败或未解析项不提交。可统一应用分类，并逐项修改登记文件名（格式不变）、分类、别名、用途及字段。在确认所选模板字段后点击「确认批量新增」。

每个新模板独立从版本 1 开始。同分类同名注册模板默认不选中，服务端再次检查（忽略大小写及 Unicode 兼容差异）。不同分类允许同名；未匹配文件夹直读模板不会被覆盖或自动登记。

## 5. 批量替换

打开「批量替换」，多选新版文件。唯一同名、同格式的注册模板自动匹配；其他文件手动指定同格式目标或跳过。同一目标不能重复选择。核对目标、当前版本和统一更新说明后确认发布。

原名称、分类、别名、用途、ID 与历史保留。占位符变化或已绑定空白区域的文件需回到单模板编辑页重新解析确认，不自动迁移。可停止后续，正在处理的文件会完成。新增和替换均为逐项操作，不保证整批原子提交；单文件 25 MiB、每批 50 个及合计 250 MiB。连接中断时先刷新核对，不盲目重试。期间勿切换模板库或关闭页面。

## 6. 使用通用 Skill 生成文档

在启用了技能服务的 DSH 中，enterprise-template 随插件注册。直接描述文件用途、需要的模板和实际内容即可，不需要逐份模板安装技能。例如：“按照公司会议纪要模板，依据下面的会议记录生成 Word 文件；缺少信息请先确认。”

智能体可调用：

| 工具 | 用途 |
|---|---|
| template_health | 检查本地目录、Python 和 PDF 依赖 |
| template_search | 按名称、分类、别名、用途和字段标签检索；受控同义词或短语匹配须确认 |
| template_detail | 读取当前版本、哈希、已确认字段、生成模式 |
| template_analyze | 查看受限结构导航、候选区域及高级字段建议 |
| template_generate | 按固定模板哈希及注册版本生成新文件，附质量报告和风险提示 |

生成输出写入独立任务目录，不覆盖模板原文件。未确认候选位置不会自动写入。模型由 DSH 管理，插件不连接外部模型服务；请按企业数据规则使用模型。

当前功能以首页支持格式及后文高级章节为准：DOCX 支持受支持的正文、页眉页脚及表格、简单跨 run 替换与软换行、明确标记的动态表格；XLSX 支持共享/内联文本、符合规则的空白候选、明确审核的原生数值/日期/布尔和受限末行扩展；PPTX 支持普通幻灯片文本、明确标记的复制页、独立图片替换及固定点数简单图表；MD/TXT 支持 UTF-8 占位符；PDF 支持已审核的 AcroForm 文本、复选框和单选选项，静态/扫描 PDF 仅复制，可选本地 OCR 只读预览。复杂公式引用迁移、插件内公式计算、任意合并目标、任意动态排版、静态/扫描 PDF 自动填表及完整 AI 语义理解仍有边界。复制模式不扫描恶意内容，仅使用可信模板。生成后请查看质量报告，并在实际 Office/WPS/PDF 阅读器核对格式与业务内容。

## 7. 常见问题

| 现象 | 处理方式 |
|---|---|
| 核心未就绪 | 检查目录绝对路径、访问权限和是否重叠 |
| Office / Python 未就绪 | 检查 Python 3.10+、绝对路径及执行权限；完整包检查内置运行时 |
| 完整性校验失败 | 重新下载完整 ZIP 并在新目录解压，不编辑清单 |
| 脚本未签名或被组织阻止 | 使用新版 CMD 入口；企业组策略请由 IT 批准 |
| 找不到 dsh.cmd | Windows 优先模式 1，原生插件页安装 |
| 宿主版本不兼容 | 核对实际精确版本，不绕过兼容策略 |
| 字段变化 / 版本冲突 | 刷新模板，重新解析并确认后发布 |
| 生成格式不符合预期 | 确认模板格式和支持范围，核对字段后生成并在 Office/WPS 复核 |
| 插件要求重启 | 按宿主提示重启，再进行健康检查 |

Python 标准库自检（Linux）：

~~~bash
python3 -I -B -c 'import sys, zipfile, zlib, xml.dom.minidom; assert sys.version_info >= (3,10); print(sys.version)'
~~~

不需要额外安装 python-docx、openpyxl 或 python-pptx。Windows 备用本地管理工具位于持久版本目录 tools/start-admin.cmd；优先使用插件详情页，不共享临时管理 URL。


## Linux 安装便利性与模板删除（alpha.15.10）
首次安装保持 alpha.14：原生插件页直接选择可信轻量 plugin.tgz。有旧 TGZ 缺失时执行 `sh tools/install-offline.sh --native web`；确认实际版本、停止宿主、备份、断网及所有组可写 profile 的写入者可信。普通升级由宿主 add。新版持久化路径为 `$XDG_DATA_HOME/DSH-Template-Center-Install/versions`（未设置时 ~/.local/share 下），不可安全使用时回退到 `~/.dsh-template-center-install/versions`。不迁移业务数据或改变现有目录权限。旧业务目录软链接或权限不阻断安装；运行配置和健康检查处理业务路径。当前用户拥有且组可信的组可写 profile 保留原权限与组；外部所有或其他用户可写时不直接写入，列出 uid/gid/mode，由同一宿主原生移除旧插件后安装本版；宿主拒绝则停止，不手删锁或改全局权限。保持本版 TGZ 和备份。

模板管理列表中每个已注册模板提供「删除」按钮。核对名称、分类和版本后确认移入回收站；删除后智能体不再检索/生成此模板，批量替换不再匹配。点击「模板回收站」查看已删除记录并选择「恢复」。恢复保留所有历史版本但分配新模板 ID，旧引用需重新搜索；如已存在同分类同名注册模板，先改名或调整分类。回收站最多1000项且注册表整体受16MiB限制，不提供永久清除。文件夹直读模板继续只读，原始文件和已生成文件不删除，其他模板及插件不受影响。独立本机备用管理页也支持同样的删除/恢复，仍要求会话令牌。旧版本读取活动 records 不显示 trash；回退前保留注册表和对象备份。


## 分类浏览与组合检索（alpha.15.11）
进入 DSH 的「模板管理」后先看到分类卡片，每张显示该类匹配模板数及已注册/直读数量，分类每页12项。点击分类进入模板列表，每页20项；「返回分类」保留已经应用的筛选；「查看全部模板」显式显示全部分类的匹配结果，仍分页。名称、别名、分类、用途关键词可与 DOCX/XLSX/PPTX/PDF/MD/TXT 格式、已注册/文件夹直读来源组合，点击「搜索」应用。当前分类内搜索只匹配该类；需要全库检索时返回分类或查看全部，再输入关键词。「清除筛选」返回无条件分类概览。已有分类来自注册元数据或原始文件夹顶层目录，根目录文件归未分类，无需重新导入。新增模板默认使用当前分类；发布、回退后打开新版本所属分类。删除与恢复后刷新统计，回收站条目不计入活动分类。原始直读模板依然只读。


## P1 智能模板审核（0.3.0-alpha.1）
选择企业现有 DOCX/XLSX 文件，点击解析模板。在「查看结构导航」核对标题、段落、表格行和单元格；这是结构预览，不是 Office 视觉页面。候选列表显示业务标签、位置和规则建议类型。Word 简单标签冒号留空、连续下划线（同一末尾文本节点）、偶数列标签/空白对，以及原两列标签表格；Excel 左侧标签与已有相邻非合并空白单元格，即使同一工作表其他区域合并。已存在内容、公式、合并目标、复杂嵌套结构不作为新候选。逐个添加并编辑字段名称、键、类型、必填及填写要求，确认发布。候选最多80，既有占位符及批准字段总计不超过200；旧候选编号优先，不需重新导入旧模板。

可选使用模型：展开「可选：使用 DSH 模型辅助审核」，仅手工复制审核材料到组织批准的本地/内网 DSH 模型对话（包含业务结构与标签，按数据保密要求确认）。模型输出纯 JSON schema=1、sha256、fields，每项包含真实未绑定 candidate、唯一英文 key、label、type、required、instructions。粘贴并点击「导入为待审核字段」，核对每一项，再主动发布。未知/重复/已绑定位置、重复字段键、陈旧哈希、非法类型等拒绝；不自动访问任何模型、外部接口或发布。已存在字段不会被导入覆盖。管理员亦可只用本地规则，不使用模型。数字和日期在本阶段只校验，仍按文本写入。

智能体 template_search 精确关键词优先，受控同义词（如会议记录/会议纪要、项目申报/项目立项）和元数据短语补充自然语言检索，返回 searchMatch.method/requiresConfirmation。回退匹配须确认；这不是向量语义检索。分类管理页关键词还可按已批准字段标签查找。PDF 仍仅复制。


## 高级 Word / Excel 字段（0.3.0-alpha.2）
在模板字段审核中选择 Excel 原生数值、原生日期、原生布尔（仅 XLSX）；已有 number/date 保持文本语义，显式发布新版本才改变。原生类型要求整个文本占位符独占单元格，或已审核的空白候选；支持共享字符串引用，原生值禁止公式注入，数值最多15位有效数字；日期为 ISO 1900年及以后，保留单元格原样式。Excel 生成后标记自动重算，插件不执行公式；需在实际 Office/WPS 查看数值、日期显示及计算结果。Word 普通纯文本段落的相邻 run 可跨节点，首 run 样式继承，换行生成软换行。复杂字段边界拒绝。
动态行使用独占第一单元格的 `{{items}}`（实际键名任意合法键），其余空白单元格保留原样式，2—20列；解析显示位置/列数，字段类型选择 rows，模型传 JSON 二维字符串数组，1—100行且列数准确。Word 仅主文档简单顶层表格行，Excel 仅简单无公式、无命名范围、无表格/绘图且末行连续已有单元格。所有填充值仍为文本；不自动重写复杂公式、命名范围和分页。


## PPT / PDF 高级操作（0.3.0-alpha.3）
动态幻灯片：普通、无图表/注释/外链/复杂关系的幻灯片中放独立占位符，审核类型 slides；输入 JSON 字符串数组 1–30 项，其他字段共享，页面按原位置顺序复制。图片形状 Alt Text 描述 `template-image:logo`，字段 pptx_image，输入同格式 PNG/JPEG 标准 Base64（最大1MiB，4096像素）；新关系与媒体对象独立，不改共享原图。图表形状描述 `template-chart:sales`，字段 pptx_chart，JSON 示例 `{"categories":["A","B"],"series":[{"name":"销售额","values":[10,20]}]}`，保持原类别点数、系列数量、样式与引用范围，更新图表缓存及唯一嵌入 XLSX；仅支持简单柱/线/饼图及固定连续范围，复杂/共享/外部引用拒绝。不能自动增加图表系列/数据点。
AcroForm 表单：解析 PDF 后显示可编辑字段，逐项人工确认（只读、签名、XFA、脚本、外部操作等排除）；文本/单选/复选框可填写，复选框 true/false，选项严格匹配，单选/复选框须必填；未绑定字段保持。默认 Helvetica 只支持相应字符；需要中文时在运行配置填写已审核并获准嵌入的 TTF/OTF 字体绝对路径，缺字拒绝；插件不提供字体。保持原始 PDF，生成后重新读取核对页数和字段值。静态或扫描件仍仅复制。
可选本地 OCR：管理员独立批准安装 Poppler 和 Tesseract（语言包 chi_sim、eng 等），在隔离环境中执行 `node tools/ocr-pdf.mjs /absolute/form.pdf /absolute/pdftoppm /absolute/tesseract chi_sim+eng 3`（Windows 使用实际 exe 绝对路径，完整套件可用私有 Node）。只预览前1–5页，每页限制栅格尺寸；不自动填写、定位或修改 PDF，不随包分发这些额外二进制或语言数据。OCR 结果不可信，须人工核对。


## 文档生成质量报告（0.3.0-alpha.4）
每次成功生成附 quality-report.json，包含模板 ID、版本、输入/输出 SHA256、输出大小、提交字段数、结构检查状态、部件修改/新增/保留统计、公式定义检查、重算请求、PPT 可能溢出位置与提示；PDF 表单读回记录页数和未改字段数。报告不包含字段值。structural_pass 仅表示结构检查通过，byte_copy_verified 仅表示字节复制一致，不能代替内容审核、恶意文件扫描、Office/WPS 视觉确认或财务公式核算。失败不发布任务；写入异常清理本次任务目录。

可选视觉对照：管理员使用经批准的 LibreOffice/Poppler（独立安装）执行 `node tools/visual-review.mjs /absolute/source.docx /absolute/output.docx /absolute/review-parent /absolute/soffice /absolute/pdftoppm /absolute/pdfinfo 5`。PDF 时 soffice 参数可用 `-`；两份文档类型一致。独立临时 Office profile、只读源件、预览前1–20页，保存原始与生成页 PNG 及 visual-review.json，报告页数/尺寸变化及文件哈希，始终标记 manual_review_required。需在实际 WPS/Office 核对页面、字体、分页、表格/图表和公式显示。OCR 与视觉工具只使用可信源件及批准的本地程序，不自动安装或联网。


## 原文档派生与版式（M1，0.4.0-alpha.3）

适合已有完整报告、申请书等 DOCX 底稿，不必先添加占位符。单份导入/编辑后点击「解析模板」，展开「原文档派生与版式」→「查看版式及字体」，对照原文档识别固定区域与业务正文。默认没有选中的可编辑区域；逐项勾选要改写的纯文本段落，填写区域名称及要求，再确认发布。每个选中区域都必须显式提供替换内容，未选中区域保留原文，因此管理员必须识别所有变化的业务内容，包括旧姓名、日期、编号、结论等。原文预览最长240字，过长时必须打开原件核对。

派生只适用于已登记并发布派生白名单的无占位符 DOCX；与已审核字段填充模式互斥。最多80个候选；每个替换文本非空、最多10000字符、总计最多200000字符，只接受单段普通文本，不接受换行、控制字符或新模板标记。支持正文简单段落及简单顶层表格单元格的纯文本段落。同段落有多个相同直接 run 格式时保留 run 结构，替换文本沿用首个非空 run；混合直接格式、域、修订、图形、嵌套/合并单元格、分节边界、文档/写入保护等不开放。M1 不插入或删除段落、不自动扩展章节、不改页眉页脚或图片，不提供页面级坐标定位。

智能体先用 template_detail 读取 modes、sha256、version、derivePolicy 和 requiredFonts，只有 modes 包含 derive 才能调用 template_generate。传 mode: "derive"、当前 id、sha256、version、edits；每项 location 与 sourceSha256 必须精确来自已审核的 regions，text 为新业务内容，全部审核区域一次提交；不能同时传 values。例（实际标识及哈希均使用工具返回值，不使用示例文字）：

```json
{"id":"<实际模板ID>","sha256":"<实际模板SHA256>","version":1,"mode":"derive","edits":[{"location":"word/document.xml#paragraph:2","sourceSha256":"<实际原文SHA256>","text":"依据确认事实生成的正文"}]}
```

原样复制可明确 mode: "copy"，填充可明确 mode: "fill"；原有省略 mode 的 copy/fill 调用保持兼容。未审核的原始目录文件不会自动启用派生。模板更新文件后必须重新审核位置；同一文件的元数据更新保留策略，历史恢复可恢复对应版本策略。仅单份管理页支持审核派生，批量不能自动授权。回退旧插件时先备份库；旧版不支持 derive，可能在重新发布元数据时丢弃新增策略，不要在旧版修改已启用派生的模板。

styleProfile.schema=1 提供节尺寸、页边距（pt）、段落/字符原始属性、有限继承估计、段落边框和表格宽度等；最多80个段落、24个表格、32个节、每段8个 run、64KiB。未知值不推断成真实页面坐标，coordinates 为 not_measured。主题字体脚本回退、样式 toggle、表格条件样式等未完全求值。字体探测采用 Linux fontconfig 或 Windows GDI 系统清单，60秒缓存；requiredFonts.installed true/false/null 分别表示清单匹配、未匹配、探测未知，不证明实际渲染器的字体选择或字形覆盖。缺字体发 font_not_detected，未知/未完整解析发 font_inventory_incomplete；不自动安装、替换或分发字体。实际排版及分页需在企业 Office/WPS 确认。

生成器只改 word/document.xml 中批准文本节点，并独立读回核对所有其他 XML 标记及非目标归档部件。质量报告标记 structural_pass / protected_markup_preserved，不是视觉通过；每次提醒核对未映射旧内容，同值替换另告警。只允许实际支持的模式，copy-only 文件不得由智能体凭空仿造后宣称原模板生成。M2 已支持 PDF 正文提取及待审核的可编辑 Word 骨架；M3 的文本几何验证与管理员受控 DOCX 段落格式修正见下文。复杂图形、表格视觉、字体度量和完整 Office/WPS 页面一致性仍须人工复核。


## 8. M3 版式验证

M3 版式验证仅适用于已注册的 DOCX/PDF 模板。管理员先在插件详情页打开「M3 版式验证与差异检查」，从「保存规则所属模板」选择模板，上传与该模板文件内容完全一致的原稿及生成稿，点击「测量并读取版式证据」。原稿 SHA256 必须与模板当前版本一致。

管理员按原稿审核固定锚点、流动内容锚点、页数、相对间距及禁止残留文本；核对第一页并排预览（如已配置 pdftocairo）后，点击「保存为模板版式规则」并确认。规则保存到所选模板版本，带独立修订号和保存时间。之后可点击「读取该模板已保存规则」查看或复用。模板文件内容变化后，旧规则不会自动迁移，须重新测量审核；元数据更新且文件摘要不变时规则保留。

智能体使用时先调用 template_detail 读取当前模板的 id、sha256、version 及 layoutPolicy，再调用 template_generate。随后调用 template_verify，只需传入同一模板的 id、sha256、version 和生成结果的绝对 outputPath；工具会自动读取该模板版本已保存的规则，并检查同一输出任务目录中的 quality-report.json 是否与模板版本、源摘要和输出文件 SHA256 匹配。不要让智能体自行编造锚点或容差。

验证结果 pass 仅表示已配置的文本层规则通过，不代表视觉或业务验收。最终仍需在企业实际 Office/WPS 和 PDF 阅读器中检查分页、字体、图形、表格、裁切和遮挡。完整操作及限制见 [M3 版式验证指南](m3-layout-verification.md)。
