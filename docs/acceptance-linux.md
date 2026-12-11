# Linux 实机验收清单（alpha.15）

完整包适用 x86_64 glibc；轻量包只提供单一通用版本，x64/ARM64 原生 CI 验收同一产物，记录实际发行版、glibc、Node 架构与版本、宿主版本及模型运行方式；兼容性仍限定 0.2.2-rc.3、0.2.2-rc.5、0.2.3-alpha.3。不执行企业真实敏感文件外传。

- [ ] 记录设备 OS、CPU、DSH 版本、安装包 SHA256、模式，备份原配置与模板库、输出。
- [ ] 完整包：解开外层 ZIP 后用 tar 解开 .tar.gz，保留执行位；无需额外 Node/Python/pnpm。隔离外网后运行 check-offline.sh，确认成功。
- [ ] 运行 install-offline.sh --prepare，通过原生插件管理页选择输出本地 TGZ，启用并重启，删除传输目录后复查（保留持久目录）。
- [ ] template_health 检查核心、Office、Python；完整包 source=bundled、轻量包 source=system/installer/configured。轻量包测试默认检测、非标准路径安装选择、错误显式配置及恢复。
- [ ] 验证目录保存、原模板库及历史不丢失；管理页上传、批量新增、批量替换、字段变更保护、历史恢复、下载。
- [ ] 通过通用 Skill 使用脱敏真实 Word/Excel/PPT 样本，检查字段、字体、表格、公式、图形及页边距；PDF 仅复制。Office/WPS 实际打开并人工验收。
- [ ] 检查在企业实际 profile 断外网时安装、重启、检索、生成与回退；不绕过组织策略；记录是否存在外网 DNS/HTTP 尝试。
- [ ] 检查重复安装不覆盖、停止批量后结果、错误字段、旧版本冲突、输出目录隔离。使用 rollback-offline.sh 选择旧版并在宿主恢复。
- [ ] 记录失败日志（去除企业秘密），提交测试结果与缺陷清单；未确认项不得标为通过。

CI 的组件、隔离 PATH、不可达 registry、OOXML 读回不等同以上现场验收。实际 ARM/musl 不支持本完整包；请单独开发适配。

- [ ] 若实际 Linux 桌面宿主需要外部 pnpm，完全退出后从持久套件用 run-dsh-offline.sh 选择已确认兼容的实际启动器，验证本地包安装；确认宿主 Node 未被覆盖，系统 PATH 未变化。

### alpha.15.1 轻量包旧安装流程
- [ ] 既有 DSH/模板目录不变，直接从解压目录选择 plugin.tgz；不执行 --prepare，不更换宿主启动器。
- [ ] 非 desktop CLI 执行旧命令 sh tools/install-offline.sh default "$(command -v python3)"，确认实际 TGZ 路径为解压路径；已有数据目录不强制复制或迁移。手动配置 Python 或自动识别，健康检查就绪。
- [ ] 升级失败时保留错误原文、实际宿主版本、profile、包类型及安装方式；不要跳过兼容检查。

### alpha.15.2 独立升级实机验收
- [ ] 已安装旧版后删除其原始 TGZ（仅在备份环境中）；仅转移当前完整包/轻量包，验证相同宿主升级无需旧发行文件。
- [ ] 只读检查准确 profile、旧源和当前 TGZ；确认完全停止宿主后修复。保留 manifest、lock 备份及其他插件、原配置和模板数据。
- [ ] 原生管理器与 CLI 各自验证，检查最终版本、健康检查、插件功能及未变更的其他插件；不要以 CLI 测试替代真实原生 GUI。

### alpha.15.3 单入口与无全局 CLI
- [ ] 无需分别执行 check/repair，执行 sh tools/install-offline.sh，选择实际 web profile；自动校验、修复及离线安装。
- [ ] dsh 不在 PATH 时，仅选择属于实际宿主的已安装 launcher；实际兼容版本核验通过。无可用 CLI 时明确停止、不改 profile、不自动下载其他宿主。
- [ ] 旧中文目录 TGZ 已删；安装后当前依赖来源、锁文件、已装版本正确，其他插件及模板数据保留。原生 GUI-only 环境另验实际产品维护入口。

### alpha.15.5 无可发现 CLI 的原生修复
- [ ] 实际 launcher 检测为空时通过同一安装脚本选择 native，确认实际 Harness 版本、准确 web profile、停止宿主及备份；不支持版本或取消不改变 profile。
- [ ] 持久保留当前套件、仅重绑定本插件依赖并备份旧 manifest/lock；原生宿主完成锁协调后同一脚本核验实际版本及来源。安装未完成不得显示成功。
- [ ] 使用现场 pnpm 11.22.0 和实际原生管理页复现安装、重启、健康检查；检查旧 TGZ 不再引用，其他插件与模板数据保留。CI 真实 host add 后端不等同 GUI 验收。

### alpha.15.6 pnpm 11.22.0 store 专项
- [ ] 旧 TGZ 缺失但 store 路径不变时，原生修复后由真实管理页完成升级；分别在原缓存存在、同路径缓存缺失的隔离备份环境验证。
- [ ] 若 store 位置变更，记录 ERR_PNPM_UNEXPECTED_STORE 后由同一宿主支持的离线依赖维护恢复；不能用测试 fixture 的 CLI 路径等同现场无 CLI 的 GUI 能力。禁止在真实用户 profile 自动删除锁、node_modules、全局 store 或改变供应链策略。

### alpha.15.8 单一 Linux 通用轻量包实机专项
- [ ] 使用同一个 linux-preinstalled-preview ZIP，无须用户选择 CPU 架构；记录现场 Node/Python/pnpm 仅用于验收。确认轻量包 arch=any 和审计策略、完整性均通过；完整运行时包仍不得跨架构混用。
- [ ] 无 CLI 使用 `sh tools/install-offline.sh --native web`，亦验证显式 `/usr/bin/python3`；同一 profile、已确认宿主版本、停止/备份/断网。验证旧 TGZ 缺失重绑定、持久源、原生管理器安装、返回核验及 template_health。
- [ ] 首次安装保留原生页面直接 TGZ；验证模板管理、批量导入/替换和 Office 生成。CI 使用同一产物的 x64/ARM64 后端测试不等同实际 GUI。

### alpha.15.10 安装便利性和模板删除验收
- [ ] 业务根软链接/组可写，首装、native 修复不被业务目录阻塞，独立持久存储可复用。
- [ ] 可信组可写 profile 保持 775/664 和组，修复缺旧 TGZ；其他用户可写/外部所有 profile 不直接修改，显示实际权限和宿主维护指引。
- [ ] 已注册模板删除确认、取消、移出检索/生成/批量列表、回收站恢复完整历史和新 ID；同名冲突、旧 ID/版本、非 owner、原始直读文件删除拒绝。验证其他模板、原始文件和输出保留，插件不被卸载。实际 GUI 未验收前 P0 不闭环。

### alpha.15.11 分类浏览
- [ ] 默认分类统计无文件行，12类/20文件分页，原分类无需迁移；按分类/关键词/格式/来源组合检索跨页正确。
- [ ] 发布/变更分类/回退后定位正确分类，删除/恢复统计更新；批量、历史、原始文件及安装兼容回归保持。
