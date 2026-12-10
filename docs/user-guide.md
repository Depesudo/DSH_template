# 企业模板中心使用手册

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

下载轻量 ZIP，完整解压。在原有 DSH 插件管理器中选择本地 plugin.tgz 安装，沿用原来的宿主、profile 和模板目录。无需准备持久套件、无需修改宿主启动器。可先用 sh tools/check-offline.sh --integrity-only 核对整个解压套件；Python 未就绪时可在安装后的运行配置中修复。

原有非 desktop CLI 用户继续使用原命令：

~~~bash
sh tools/install-offline.sh default "$(command -v python3)"
~~~

default 换成实际 profile，第二参数是本机 Python 3.10+ 绝对路径，也可留空自动检测。脚本验证、确认备份及断外网后直接将解压目录的 plugin.tgz 交给原 DSH，沿用原宿主包管理器，不强制复制套件或要求旧模板目录满足新的私有版本目录限制。安装时显式指定 Python 会尝试保存安全的用户级版本偏好；无法保存只提示，仍按旧流程安装，可手动填写 pythonPath。保留之前成功的 TGZ 供回退。旧的 --prepare 持久准备仍可选，不是轻量包安装前提。

#### 缺少运行时：可选完整包

完整包适用 Linux x86_64 glibc（不承诺 musl/Alpine、ARM 或所有发行版）；宿主及模型独立准备，内置 Node/npm/pnpm/Python。

GitHub 完整包下载 ZIP 解开后还有一个 .tar.gz，须使用 tar 保留 Linux 执行权限。在新目录解压，不要用 ZIP 工具直接拆散运行时：

~~~bash
mkdir dsh-template-kit
tar -xzf dsh-template-center-0.1.0-alpha.15.2-linux-x64.tar.gz -C dsh-template-kit
cd dsh-template-kit
sh tools/check-offline.sh
sh tools/install-offline.sh --prepare
~~~

确认可信来源、备份及断外网后，脚本保存套件到用户数据目录下 versions/<version>/<kind>，打印本地 plugin.tgz 路径。原生桌面插件页从该路径安装启用。完整包不需要填写 pythonPath，安装后的 TGZ 内置解释器，不依赖原传输目录。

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

已有 CLI 用户仍使用 sh tools/install-offline.sh web（web 换成真实 profile；可选 Python 绝对路径）。脚本通过当前可信套件验证后，只针对 dependencies 中 dsh-template-center 的本地 tarball 引用执行检测与必要的重绑定，保留原 package.json 和 pnpm-lock.yaml 的备份，然后由相同宿主执行 offline install，更新其锁文件。首次安装仍走 add。Windows 明确选择 Harness CLI 模式时同样处理；Native 准备模式不擅自选择或编辑 profile。

原生管理器用户若遇到旧引用失效，可用本次套件的修复工具先只读检查（路径和宿主版本必须为实际值）：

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

默认目录 Windows 为 %LOCALAPPDATA%/DSH-Template-Center 下的 templates 和 output；Linux 为 $XDG_DATA_HOME/DSH-Template-Center（未设置时 ~/.local/share/DSH-Template-Center）下的 templates 和 output。已有模板库继续使用原路径。

保存后回到「模板管理」，点击「健康检查」，或在对话调用 template_health。预期 core_ready=true、office_ready=true、python.ready=true。完整包 python.source=bundled；轻量包自动识别为 system、安装时指定为 installer、手动配置为 configured。显式配置无效或内置运行时损坏时不会静默回退。

## 3. 模板管理

模板库显示注册模板及文件夹直读模板，可搜索、筛选和下载。直接放入文件夹的模板不会自动登记版本；通过插件上传并发布的模板才具有独立 ID、元数据及历史版本。

点击「新建模板」，选择文件，填写分类、别名、用途和更新说明，点击「解析模板」。核对字段后发布。已有注册模板点击「编辑 / 历史」，可仅更新元数据、修改字段定义或上传同格式文件；每次发布创建新版本。选择历史版本并恢复时，同样追加新版本而非删除当前版本。

字段可设置名称、文本/长文本/数字/日期类型、必填和填写要求。标准占位符例如 {{topic}}、{{date}}；字段键使用英文、数字、下划线且不能以数字开头。Word 简单两列标签与空白单元格、Excel 左侧标签及已存在的相邻空白单元格可识别为候选；点击「添加字段」后才会填写。日期使用有效 YYYY-MM-DD，数字使用纯数字文本；两者均以文本写入。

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
| template_health | 检查本地目录和 Python |
| template_search | 按名称、分类、别名、用途搜索 |
| template_detail | 读取当前版本、哈希、已确认字段、生成模式 |
| template_analyze | 查看受限结构片段及候选区域 |
| template_generate | 按固定模板哈希及注册版本生成新文件 |

生成输出写入独立任务目录，不覆盖模板原文件。未确认候选位置不会自动写入。模型由 DSH 管理，插件不连接外部模型服务；请按企业数据规则使用模型。

DOCX 支持正文、普通页眉页脚和表格的受支持文本节点及简单空白表格候选；XLSX 支持共享/内联文本及符合规则的已有空白单元格；PPTX 支持普通幻灯片文本；MD/TXT 支持 UTF-8 占位符；PDF 仅复制。复杂合并表格、动态图表、动态行、公式重算、PPT 母版、PDF 填表、任意空白区域及完整 AI 语义理解不在当前范围。复制模式不扫描恶意内容，仅使用可信模板。请在实际 Office/WPS 打开并检查格式。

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
