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

Linux 包为预装运行环境版，不内置 Node.js、Python 或 DSH。预先准备符合宿主要求的 Node.js（插件最低 24.9.0）、Python 3.10+ 和兼容 DSH。使用实际 Python 可执行路径：

~~~bash
command -v python3
python3 --version
~~~

独立非 desktop CLI profile，在解压后的套件根目录执行：

~~~bash
sh tools/install-offline.sh default "$(command -v python3)"
~~~

将 default 换成实际非 desktop profile。原生桌面可在插件页选择本地 plugin.tgz 安装。启用插件后在「运行配置」填写上面查询到的 Python 绝对路径；安装脚本的 Python 参数用于校验，不会自动写入宿主配置。

## 2. 运行配置和健康检查

在 DSH 左栏「插件」→「已安装」→ dsh-template-center 详情页，选择「运行配置」。

| 配置 | 说明 |
|---|---|
| 模板目录 | 本地可信模板库绝对路径 |
| 输出目录 | 独立于模板目录，不可重叠 |
| Python 路径 | Windows 完整包留空；Linux 或预装环境填写绝对路径 |

默认目录 Windows 为 %LOCALAPPDATA%/DSH-Template-Center 下的 templates 和 output；Linux 为 $XDG_DATA_HOME/DSH-Template-Center（未设置时 ~/.local/share/DSH-Template-Center）下的 templates 和 output。已有模板库继续使用原路径。

保存后回到「模板管理」，点击「健康检查」，或在对话调用 template_health。预期 core_ready=true、office_ready=true、python.ready=true。Windows 完整包 python.source=bundled；Linux 显式配置 python.source=configured。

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
| Office / Python 未就绪 | 检查 Python 3.10+ 绝对路径与执行权限；Windows 完整包检查内置运行时 |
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
