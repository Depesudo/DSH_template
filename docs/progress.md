# 开发进度

## 2026-12-15 | M4.2 模板族生成闭环（CI #236 已通过）

- 从已通过 CI #232 的 M4.1 提交 ce2d93e 创建 feat/0.4.0-alpha.5-m4-family-generation；版本 0.4.0-alpha.5，保留 M1/M2/M3/M4.1。
- M4.2：template_generate 可选接收 familyId/familyRevision；只允许使用未过期模板族中固定来源 ID/版本/SHA256 的注册模板；生成质量报告附模板族来源与修订号、必需章节/关键块结构检查、缺失项和来源限定例外。生成前及质量报告提交前重新检查族状态，阻止并发更新后误用旧规范。未传模板族参数时保持旧生成行为。
- CI #236（提交 1e8bbe0，17/17 成功，最终 compatibility-gate 通过）；72/72 Node 单测通过。Windows x64、Linux x64、Linux ARM64 的三个真实宿主平台，分别验证 DSH 0.2.2-rc.3、0.2.2-rc.5、0.2.3-alpha.3；M4 分析/管理员审核/生成 family_check/修订及成员保护/来源过期检查均通过。Windows/Linux Office 互操作、Chromium 和三类离线包均通过。
- alpha.5 离线包已上传并下载回验：Windows x64 自包含 artifact 16851805729（SHA256 b20cf78f3e2909a9a766b238731a03344b736417392044a65cd1fc6df31c56a）；Linux x64 自包含 artifact 16849184957（SHA256 69305d170d2d7dc6091458094ac232b85aec1eb22dd04751c28c1c0a23b2a915）；Linux 通用轻量 artifact 16851610325（SHA256 d4e9e695b323a20d882579f0ee847d5bb594100306a1ccef47bfde0d0e9aa3e6）。包为 Actions workflow artifacts，正式 GitHub Release/Tag 尚待归档。
- M4.2 只核验现有解析器可识别的标题/段落/表格行，不声称语义正确、视觉一致或业务合规；缺少解析证据时返回 not_verified。企业真实样本与 Office/WPS 现场验收仍独立。


## 2026-12-15 | M3 完整验证通过，M4 模板族第一阶段启动

- M3 并发保护加固已完成。CI #222（提交 6669b4b4c41a383f0392d4ac229554306866183e）17/17 成功；Windows x64、Linux x64、Linux 通用轻量包、Linux ARM64、Windows/Linux Office 互操作、Chromium、三个 Harness 精确版本矩阵及 compatibility-gate 全部通过。
- 三个 CI #222 离线套件均已构建、上传并在 CI 中下载回验：Windows x64 自包含 artifact 16836844328（SHA256 96196782241c338c9c0ca9cc4850687d3ac71b2161eabb8c0dd888370911b325）；Linux x64 自包含 artifact 16835853470（SHA256 8fed4b9f336ebec8b9e086e142d763872f72272c587d5c081526b65f50fbc470）；Linux 通用轻量 artifact 16835923087（SHA256 ead7b468473a634cfdb053a655444451863efb48e9a22e5b66ec62e070b76577）。
- 正式 Release v0.4.0-alpha.3 仍指向旧提交 5961bec，未包含 CI #222 的并发保护最终源码；不得把旧 Release 附件当作当前最新安装包。正式 Release/Tag 归档仍待处理；真实桌面 GUI 与企业 Office/WPS 视觉/业务验收仍待现场。
- CI #231 首轮 M4 候选验证发现真实 Harness 集成 fixture 的 M3 保存调用仍缺 expectedRevision: 0；该旧 fixture 现已修复，并把 M4 模板族 owner-only 分析/保存、只读工具和来源过期检查加入真实 Harness 三版本矩阵，待新 CI 验收。
- M4 第一阶段已在 feat/0.4.0-alpha.4-m4-template-families 启动：新增模板族与分类分离、2–20份 DOCX/MD/TXT 参考模板分析、章节/关键块/变体/频率候选、管理员审核必需项/例外、来源 ID/版本/SHA256 固定、来源变化 stale 检查、family 修订号并发保护、管理 UI 与只读 family 工具。公文/技术报告预设仅为检查提示；不自动推广为法定或行业标准。新版本和完整 CI 尚待完成。
- M4 首阶段不纳入 PDF/XLSX/PPTX；PDF 需先经 M2 生成并审核为 DOCX。企业真实模板样本验收与现场 Office/WPS 仍独立记录。


## 2026-12-11 | M1 0.4.0-alpha.1 原生派生与版式（候选）
- 依据用户实际模板技能反馈及 M1—M5 路线继续，alpha.5 Windows CRLF 修复 c0538a2f1e40d07ce9fe20bb34ee36f61df21fff，#95 全17项成功及三包生成；以该源码为新基线。保留旧版本、原安装机制、首页长度门禁与 P1-P4。
- 实现 Word styleProfile 声明/有限继承估计、字体清单、owner 审核白名单、源/原文哈希绑定、显式 derive 模式、纯文本段落改写、非目标标记/归档读回及报告风险。未选区域保持原文；全部批准区域明确提交。只支持无占位符、无已审核填充字段、无保护的 DOCX；混合格式、插入/删除、实际坐标不在 M1 范围。列表仅策略计数；registry schema1 不变；全 profile 按需返回不持久化。
- 新增独立 Word 文件、策略/字体/版本/权限/旧行为、真实 Chromium 和实际安装/宿主派生回归。待新 CI 及企业原始脱敏模板/WPS 视觉验收。M2-M5 路线见 docs/layout-capability-roadmap.md；未启动后续阶段。

## 2026-12-11 | 0.3.0-alpha.5 插件首页精简（候选）
- #94 Windows 失败：标题校验按 LF 切分导致 CRLF 行尾不匹配；其余已运行的 Linux/ARM64、浏览器及真实 Office 测试通过。修正为兼容 LF/CRLF 的精确标题匹配，不降低门禁，#95 已17/17通过。
- 基线 alpha.4 / 9f0e0861a26b3de8b758fed11daeac0fc27fba0c，[CI #93](https://github.com/Depesudo/DSH_template/actions/runs/48731621269) 17/17、三个包及最终门禁通过；用户要求首页简洁易懂。
- README 重写为短定位、三步快速开始、四个入口、格式能力、一个示例、关键限制及简短安装排错；技术细节保留于用户手册。修正手册中早期 PDF 仅复制、Excel 仅文本等已过时总览及本版解压示例。短描述同步精简。打包增加长度、必要章节和离线手册链接检查。P1-P4 业务代码、插件配置、依赖、安装脚本及原兼容门禁不变。新候选待 CI；实际 DSH 首页呈现待现场确认。

## 2026-12-11 | P4 0.3.0-alpha.4 候选
- 首轮 #92 新增归档二次读取时发现 Python ZipFile.writestr 会改变原 ZipInfo.header_offset/CRC/size，触发重叠条目检查。复制 ZipInfo 后写入，保持原档读取元数据及所有安全检查，重新验收；不交付首轮产物。P3 #91 全部17/17已通过。
P2 #90 17/17 已通过。P3 #91 双平台真实 PPTX 页/图/图表工作簿测试、Chromium、Linux 通用轻量包与 ARM64 包复验通过（其余以实际 #91 为准）。P4 增加 OOXML 部件读回、CRC、非目标部件/新增关系与公式定义检查、PDF 页数及可读受支持字段与权限读回；成功生成附 quality-report.json，失败清理任务，不保存字段值。新增 PPT 溢出风险、可选本地视觉对照和 Poppler/Tesseract 真实 CI 回归。三个套件、原17项门禁及历史保持；企业脱敏样本、中文字体/语言包及实际 Office/WPS 视觉验收仍需现场。候选待 CI。

## 2026-12-11 | P3 0.3.0-alpha.3 候选
P2 实现基础上新增显式幻灯片复制、图片 copy-on-write、固定点数简单图表缓存及嵌入表格同步、PDF AcroForm 解析/审核填写（锁定 pdf-lib/fontkit、worker 限时限额）、可选字体、独立本地只读 OCR。新增实际 PPTX 与 PDF 回归，原17门禁保留。OCR 运行时/语言包由管理员独立提供；无任意静态/扫描 PDF 写入、无全自动复杂图表排版，视觉验收仍待实际 Office/WPS。候选待 CI。

## 2026-12-11 | P2 0.3.0-alpha.2（候选）
P1 #89 17/17、三种离线包已验收；用户授权自主逐阶段开发 P2-P4。P2 实现安全跨 Word run、软换行、明确审核的 Excel 原生数值/日期/布尔、重算请求、受限动态行；保留旧类型文本语义与安装机制。复杂公式重写、动态行与公式/图表的组合、精确视觉分页不自动处理。新增回归后独立 CI 验收；不将候选视为已交付。

## 2026-12-11 | P1 0.3.0-alpha.1 智能模板解析（候选）
- 首轮 [CI #88](https://github.com/Depesudo/DSH_template/actions/runs/48723597590)：真实 Chromium 审核/生成与 Windows/Linux Office 读回均通过；Linux Node 48/48，Windows 46 通过、2 平台条件跳过、0 失败，Python Office 测试通过。三个包在既有 README 用户说明专用校验处失败（新增标题含“开发候选”），未上传产物，宿主矩阵及最终门禁跳过。已将 README 改为纯使用说明，开发路线仍留在独立文档；不修改 verify-package.mjs 或降低门禁。第二轮待验收。
- 基线 [v0.1.0-alpha.15.11](https://github.com/Depesudo/DSH_template/releases/tag/v0.1.0-alpha.15.11)，#86 17/17、三个离线包正式预发布，用户此前确认 alpha.15.10 现场可用。新版不变更安装机制和原发布 Tag。
- 用户批准文档能力 P1—P4 顺序。P1：有界标题/段落/表格/工作表/单元格/幻灯片结构预览；Word 主体简单冒号留空/下划线、多对标签空白单元格；Excel 仅在确认不落入合并区的相邻已有空单元格内增加候选，真实工作表名称；旧候选 ID 及全库80候选优先级不变。规则建议和显式人工模型审核/JSON导入不写注册表；最终发布按原 owner、哈希、字段位置和版本校验。智能体搜索精确优先、受控同义词和短语、字段标签及证据，回退匹配需确认。
- 已加结构、混合表单、真实 Office 读回、旧候选上限、无关字段不写、Chromium 模型建议篡改/过期拒绝与显式发布、真实宿主搜索与预览回归；原17项门禁保留，待新 CI 和实际样本验收。可选模型辅助为明确人工交互，不新增联网模型接口或自动模型调用。P2-P4 未实现，不承诺任意文档自动理解或视觉保真。

## 2026-12-11 | alpha.15.11 分类优先模板浏览（候选）
- alpha.15.10 [CI #85](https://github.com/Depesudo/DSH_template/actions/runs/48693613969) 17/17、双架构 18/18 native 修复、三包下载复验及最终门禁均通过；用户反馈现场验证可以。本轮不再修改安装机制；用户未明确核验全部桌面环境和 Office/WPS 视觉效果，仍单独记录。
- 用户要求不再平铺模板。DSH 集成模板库默认分类统计，每页12类，实际分类才加载模板每页20项；统计及关键词/类别/格式/来源过滤都基于当前完整活动库，非当前页。显式全库检索及查看全部仍分页。分类来自现有元数据/目录，不改注册表或原文件；回收站、模板生成、批量、历史及 owner gate 不变。发布、回退后打开目标分类，删除恢复刷新当前视图；旧 list 无 view 仍50项、batch-candidates 仍全注册快照。备用本机管理 UI 不变。
- 新增服务端、Chromium 和真实宿主分类浏览测试，原17作业兼容性门禁保持。新 CI/现场浏览验收待完成。

## 2026-12-11 | alpha.15.10 模板删除及便利安装（候选）
- 用户更正：需要模板删除，而非插件卸载。alpha.15.9 #84（48691451204）7 个构建、界面及基础作业成功，9 个宿主作业在误加的 CLI 插件移除测试失败，最终门禁跳过；候选包不交付。撤回误加的卸载控制与该测试，保留全部此前安装兼容回归（含真实共享 profile 和链接业务目录）；不宣称被中断的专项通过。
- 注册模板使用同一 registry 写锁移出 records 到 trash；保留所有历史和对象文件，旧版只读取 records 时也不重新显示回收站。删除/恢复仅接受当前库、精确管理 ID/版本、显式确认，owner-only；备用 loopback 管理仍要求会话令牌。搜索/生成/下载/批量候选不再包含已删除模板。恢复保留历史、分配新 ID、同名冲突拒绝，防止旧选择误写。回收站 1000 条及注册表 16MiB 限制保留，不自动永久清除；直读源文件仍只读。测试包含非 owner 拒绝、旧版本/旧库/路径注入拒绝、取消、恢复、共享对象和输出不变。新 CI、真实设备待验收。

## 2026-12-11 | alpha.15.9 安装便利性与卸载入口（候选）
- alpha.15.8 [CI 48510460823](https://github.com/Depesudo/DSH_template/actions/runs/48510460823) 17/17 成功、双架构 18/18 原生修复专项，同一通用包。现场旧源仍未重绑定：首次 native 版本留空；确认 rc.3 后业务根目录校验拒绝；独立临时数据路径成功准备，但 profile 所有权/写权限拒绝。实机 uid/mode 尚未知。
- 安装存储分离、稳定私有回退、Python 选择兼容旧位置、回退查找新旧路径。业务目录初始化仅尽力，普通安装不进入直接修改权限门禁，旧源确实缺失才修复。组可写且当前用户拥有、组成员、明确可信组授权时保留权限；外部所有或其他用户可写则不改 profile，由宿主维护。保留锁、备份、原子替换、其他插件/patch，不手改 lockfile。测试含 775/664、业务软链接和不安全 profile 拒绝。
- 插件详情新增卸载，固定宿主 removeBundle('dsh-template-center')、明确确认及结果处理、无接口/写权限时禁用，不主动删除业务数据或包。Chromium 验证模拟 Remote 结果，真实上游 CLI/接口检查不等同实际桌面 GUI；新 CI/现场待验收。

## 2026-12-10 | alpha.15.8 单一 Linux 通用轻量包（候选）

- [alpha.15.7 CI 48506555526](https://github.com/Depesudo/DSH_template/actions/runs/48506555526)：17/17 及最终门禁通过，x64、ARM64 轻量及两 x64 完整包构建通过；用户明确不想按 CPU 架构选包，希望恢复 alpha.14 安装便利性。
- 取消分别构建/上传两种轻量包：x64 runner 仅构建一次 Linux 通用轻量 ZIP，ARM64 原生 runner 下载同一 artifact ID，执行安装脚本、Node 26.8.2、三个实际宿主及 pnpm 11.22.0 九项回归；x64 宿主使用同一产物。只允许受审计的无内置运行时 Linux 轻量包 arch=any，其他包严格匹配；审计展开 TGZ 文件、捆绑依赖、元数据及安装钩子，绑定 TGZ SHA256；安装校验文件哈希、外层源码/数据及实际运行环境。不代表安全签名或所有 CPU 的现场兼容承诺。
- 首次安装仍可直接使用可信 TGZ；已有失效源使用统一脚本 native web 或 CLI 自动重绑定；保留完整包、管理 UI、Skill、独立升级、数据保护和宿主精确版本要求。原门禁保留，新增便携元数据/二进制/架构限定/安装钩子拒绝测试。新 CI 和实际 GUI 验收待完成。

## 2026-12-10 | alpha.15.7 ARM64 轻量离线包（候选）

- [alpha.15.6 CI 48502327587](https://github.com/Depesudo/DSH_template/actions/runs/48502327587) 13/13 与最终门禁通过，pnpm 11.22.0 的三真实 Linux x64 宿主 × 原 store/同路径冷缓存/迁移恢复 9/9；三种包生成并下载复验。现场曾误在 alpha.15.4 目录执行 --native web，被当作 Python 路径。更正到 alpha.15.6 后报 Offline kit OS/architecture mismatch。用户实测 Node linux/arm64 v26.8.2，而当前清单 linux/x64 preinstalled-preview。alpha.14 已有同一架构检查，用户同机旧版可安装，先前实际原生直接 TGZ 或 shell 入口未完全确认，不能断言新版新增架构限制。
- 新增 ubuntu-24.04-arm 原生轻量构建、原生 ARM64 三精确宿主矩阵、空 store/真实插件工具/模板管理验证、pnpm 11.22.0 的三种 store 专项；下载回验后用现场 Node v26.8.2 和 /usr/bin/python3 验证公共脚本（含自动 Python）；验证 x64 错包拒绝。现有 x64 轻量包文件名加 x64，ARM64 文件名加 arm64，完整包仍 x64。错误打印期望与实际运行时架构。无 CLI 旧源备份重绑定、持久保存、原生管理安装后核验、直接 TGZ 首次安装及模板功能不变。不将 x64 包伪装为 ARM64，不将轻量包描述为 ARM64 全自包含运行时。
- P0 新门禁要求 ARM64 真实构建及宿主专项和原 x64/Windows/Office/Chromium 全部成功。Node v26.8.2 回归为 ARM64 安装器运行时验证，不代表用户实际宿主内部 Node 版本。真实宿主后端通过不等同用户 GUI 验收；ARM runner 可用性、上游包 ARM64 支持和新 CI 结果仍待验证。

## 2026-12-10 | alpha.15.6 Linux store 场景拆分与真实宿主恢复（候选）

- [alpha.15.5 CI 48499238876](https://github.com/Depesudo/DSH_template/actions/runs/48499238876)：9 成功、3 失败、最终门禁跳过。三包生成并下载复验，原 pnpm 11.28.5 三 Linux 宿主、Windows 三宿主、OOXML、Chromium 和 shell 无 CLI 修复通过；新增 11.22.0 三宿主首次安装及 native 持久保存、旧 TGZ 缺失重绑定/备份均成功，实际 add 因人为删除旧 store 后指向另一新 store，而 node_modules 仍关联旧 store，报 ERR_PNPM_UNEXPECTED_STORE。并非已经证明现场同样发生 store 迁移；不能交付 alpha.15.5。
- 将新增真实宿主专项拆为原 store 保留、原 store 路径缓存清空、不同 store 路径三种独立 fixture（每种均删除旧 TGZ、保留其他可用本地 TGZ；原测试的跨 store 失败保留为负向回归，并验证同一宿主的 offline install/no-frozen-lockfile 重新协调及 add）。三版本均执行全部专项，继续要求锁文件、实际版本、其他插件和 patch 核验。原 11.28.5 和 Windows 门禁不变。
- 生产 native 模式增加明确的 store 安全提示及失败后保留当前套件/备份的指引；不自动修改全局 pnpm 配置、删除锁或 node_modules、不直接运行 pnpm 绕过宿主策略。无 CLI 且 store 位置变更时需真实宿主支持的原生维护能力或管理员协助，后端测试不等同 GUI 迁移能力。现场 store 是否异常尚未知，新 CI 及实机验收待完成。

## 2026-12-10 | alpha.15.5 Linux 无可发现 CLI 的原生修复（候选）

- [alpha.15.4 CI 48493926283](https://github.com/Depesudo/DSH_template/actions/runs/48493926283) 13/13 通过，但现场再次出现同一 ENOENT。用户只读证据：套件版本 0.1.0-alpha.15.4；/home/zs/.dsh/profiles/web/package.json 和 pnpm-lock.yaml 均引用缺失 alpha.14 中文下载路径，修复备份目录与 launcher 检测均无输出；现场 pnpm 11.22.0。未观察到重绑定成功，不能认定宿主恢复或锁协调失败；实际产品、宿主版本及本次安装入口仍未确认。CI 旧测试有可调用的 off-PATH CLI，不能覆盖无候选原生场景。
- 新增统一 install-offline.sh 的 native 选择及显式 --native web；用户从实际宿主确认精确兼容版本并停止宿主，校验并持久保留本版套件后只重绑定指定 profile 的本插件依赖（原 manifest/lock 备份）；由原生宿主协调锁文件和安装；交互核验或同一脚本 --verify-native，未完成时明确 pending。无版本/取消不改 profile。保留旧 CLI、--prepare 和 Windows 流程，不引入历史 TGZ、不手工修改锁文件或绕过供应链策略。
- 新增无 CLI、缺参/不兼容版本、取消、实际版本核验前后、中文旧路径的 shell 回归；在原 pnpm 11.28.5 实际宿主矩阵之外增加 11.22.0 的三个真实宿主 add 后端回归。后端回归不是原生 GUI 验收。新 CI 未完成、实机仍待验证，P1/P2 暂停。

## 2026-12-10 | alpha.15.4 修复 CI fixture 误发现（候选）

- [alpha.15.3 CI 48491051822](https://github.com/Depesudo/DSH_template/actions/runs/48491051822)：9 个作业，3 成功、3 失败、3 跳过，无产物。两平台真实 OOXML 与 Chromium 通过；三种离线包在 npm test 阶段均失败，原因是 test/mock-linux-installed.mjs 被 Node 默认自动发现并无参数执行，join 收到 undefined。Linux 39 通过/1 失败，Windows 38 通过/1 失败/1 跳过。
- 将模拟安装 fixture 移至 ci/fixtures，更新两个 Linux shell 回归的引用。fixture 必须显式指定绝对 DSH_HOME、合法 profile、绝对 TGZ，禁止缺参时回退真实 HOME；保留现有安装、中文旧路径、无全局 CLI、取消不写入及真实三宿主回归，未修改生产安装逻辑或测试门禁。
- 隔离本地 Node 22 验证自动测试发现、缺参拒绝、模拟首次安装及保留无关依赖的旧源替换通过；实际要求 Node >=24.9.0，全量构建及实际宿主检查由新 CI 验证。现场 launcher 尚未确认，未宣称 Linux 实机闭环。

## 2026-12-10 | alpha.15.3 Linux 单入口与无全局 DSH CLI 兼容（候选）

- 用户提供现场日志：sh tools/repair-offline.sh --profile-dir .../web --host-version "$(dsh --version)" 返回 bash: dsh: 未找到命令，随后 Explicit profile and supported host version required。此前旧 file: 依赖确认未变，新的证据说明此次修复在版本参数获取阶段退出，未进行重绑定。尚未确认实际宿主的安装位置、产品与是否存在可调用 CLI；不得假定用户缺少整个宿主。
- 用户要求只执行一个安装脚本。Linux 统一 install-offline.sh 入口，默认选择现有非 desktop profile，原 CLI 参数兼容，校验、Python 自动定位、准确 profile/宿主路径、版本、旧来源修复、离线安装和安装后实际版本/来源核验由内部完成。dsh 不在 PATH 时，受限只读发现已安装候选，用户确认路径；支持明确 DSH_CLI_PATH。没有可调用兼容 CLI 时停止，不自动联网装宿主、不改 profile、不假报成功。--prepare 仅为显式原生准备，独立工具保留高级诊断用途。
- 新增模拟中文旧下载目录、web profile、无全局 dsh 的单入口回归及取消不改配置；实际三 Linux 宿主轻量包测试改走公共安装入口并明确选用真实 off-PATH CLI、新 store，验证已装版本和旧锁引用。完整包/Windows 原门禁保留。未取得现场 launcher，不能认定原生 GUI-only 无 CLI 情况已解决；本轮待 CI/实机。


## 2026-12-10 | Linux 现场旧安装源引用已确认

- 用户提供 web profile 的 grep 输出：package.json 的 dependencies.dsh-template-center 为 file: 指向已删除的 alpha.14 TGZ；pnpm-lock.yaml 中 importer specifier、相对 version、带原 sha512 摘要的 tarball resolution 与 snapshot 均仍引用相同旧源。该证据排除“仅 lockfile 残留”的初始假设；当前 manifest 本身尚未切换。尚不确定之前选择的安装入口或源修复未生效的具体原因。
- 现有 alpha.15.2 repair-profile-source.mjs 支持此绝对 file: spec；先在已验证的当前轻量包中使用 repair-offline.sh 对明确 web profile 做只读检测，预期 rebind-needed / missing；确认 newPath 与 unrelated 后，停止对应宿主、备份配置/模板并断外网，使用显式 DSH_HOME 的 install-offline.sh web 命令完成重绑定及宿主离线协调，不恢复旧包、不手改锁文件。
- 现场验收需确认新 manifest/lock 引用、node_modules 中实际版本和健康检查，并收集完整脚本输出（若仍失败，核对修复前后 manifest 与 lock）。仅记录现场证据，不改已交付包，不宣布实机修复完成。原生 GUI 直接 add 不调用安装前修复机制，仍需独立验收。


## 2026-12-10 | alpha.15.2 Linux 现场 ENOENT 复现，重新打开 P0 验收

- 用户在 05:31 UTC 再次报告相同错误：供应链检查通过后 pnpm ENOENT 读取已删除的 alpha.14 TGZ，直接依赖 profile 为 /home/zs/.dsh/profiles/web。此前 CI 48470162133 的 9/9 真实宿主升级场景通过事实不变，但该现场问题未闭环，不能宣布独立升级实机验收成功。
- 复核当前代码：原生界面直接 add TGZ 与 --prepare 不执行源重绑定；明确 CLI profile 的 install-offline.sh 或显式 repair-offline.sh --apply 才会处理本插件的直接本地依赖。用户此次实际入口、宿主版本、DSH_HOME、package.json 中目标 spec 及 lockfile 引用尚未取得；不能认定用户走了 GUI 或认定唯一根因。可能存在锁文件残留、实际 profile 不一致或其他声明形式。
- 先用已交付 alpha.15.2 轻量包进行只读定位：check-offline.sh --integrity-only；repair-offline.sh --profile-dir /home/zs/.dsh/profiles/web --host-version "$(dsh --version)"；检查 package.json 与 pnpm-lock.yaml 中 dsh-template-center 及旧版本路径。确认同一宿主、停止并备份后，可用显式 DSH_HOME=/home/zs/.dsh 的原 CLI 安装入口针对 web profile 执行，不恢复历史包。收集完整输出，特别是 rebind 状态、newPath、unrelated、宿主执行阶段与失败日志。
- 下一步验收重点：以用户实际 manifest/lock 声明形式补充复现 fixture；增加原生安装与实际 profile 一致性、锁文件残留诊断及升级后验证（须以实际证据决定修复范围）。不得删除全局锁文件/其他插件、恢复或伪造旧 TGZ、绕过供应链策略。保持当前交付基线，未取得新证据前不盲目发布新构建。P1/P2 继续暂停。


## 2026-12-10 | alpha.15.2 独立安装最终门禁通过，指定验收包

- [CI 48470162133](https://github.com/Depesudo/DSH_template/actions/runs/48470162133)（构建提交 34a316dd7f8f74ecab544d4da33c74cd06f43880）于 UTC 04:18:23 完成，13/13 作业及最终门禁成功。Windows 8.3 短路径测试问题已通过 canonical realpath 复验解决。
- Linux 完整/轻量包及 Windows 完整包各在 rc.3、rc.5、alpha.3 真实发布宿主验证独立升级（9/9 场景成功）：删除合成旧 TGZ、旧 store，使用当前包及新 store，保留无关插件自身有效来源、配置和 patch。未下载或引入历史发行包。Node 39/39、Python 11/11、公共安装脚本回归、真实 OOXML 读回、Chromium 管理界面、实际 Skill/工具和 owner-only 管理路由通过。
- 本轮指定实机验收产物（同一通过门禁构建提交、GitHub artifact 未过期；未另行在本地下载）：
  - [Linux 轻量版](https://github.com/Depesudo/DSH_template/actions/runs/48470162133/artifacts/16365785716)，298373 bytes，ZIP SHA256 cfcbdf6aa3af6866cccc818dfbbf4ada2a3ee352902d3f21c5609b349680b168。
  - [Windows x64 完整版](https://github.com/Depesudo/DSH_template/actions/runs/48470162133/artifacts/16366510212)，67838684 bytes，ZIP SHA256 63039521c382b85039b63b7c16d7b398e6bedaff68c3a544c5502747d2dc851b。
  - [Linux x86_64 glibc 完整版](https://github.com/Depesudo/DSH_template/actions/runs/48470162133/artifacts/16364833752)，181854232 bytes，ZIP SHA256 e5ed3639da208f22a398de2cf43c63e7094cef215651d694cac513405bc18a75。
- 用户现场 web profile 建议使用轻量包及原 CLI 安装命令（停止对应宿主、备份配置/模板、断外网），由当前安装脚本重绑定本插件旧本地引用并调用宿主离线 install；无需找回 alpha.14。原生插件管理器遇旧引用失效须使用显式 repair-offline 入口；仅选择新版 TGZ 本身不能保证绕过宿主原有失效引用。其他插件缺失来源由其管理员处理。
- 自动化验证通过不代表企业真实设备/原生桌面 GUI、Office/WPS 视觉及运行时准入完成。独立安装回归为永久门禁，P0 现场验收待确认，P1/P2 未启动。本提交只记录验证，不改变上述构建交付基线。


## 2026-12-10 | alpha.15.2 第一轮独立升级验证与 Windows 路径修复

- [CI 48468551756](https://github.com/Depesudo/DSH_template/actions/runs/48468551756)（构建提交 7c65e6a1a2a83506cd7b7ffad6655ba66f4e5bc2）结束：9 项成功、3 项失败、最终门禁跳过。三种离线包构建、完整性、下载复验、Windows/Linux 公共安装脚本回归、两平台真实 OOXML 读回、Chromium 均通过；Linux Node 39/39、Python 11/11。
- Linux rc.3、rc.5、alpha.3 的完整包与轻量包实际宿主独立升级 6/6 通过：合成旧 TGZ 和旧 store 删除后，仅使用当前发行包及其他插件自身仍可用的源，以新 store 安装当前版本，保留无关插件及 patch；未重新获取真实历史版本。实际工具/Skill/owner-only 管理验证亦通过。
- Windows 三个真实宿主均已成功首次安装当前 TGZ；随后在升级 fixture 的第二个模拟插件 add 阶段出现 ERR_PNPM_UNEXPECTED_VIRTUAL_STORE。pnpm 记录的路径使用 TEMP 的 Windows 8.3 短别名 RUNNER~1，而实际 cwd 使用 runneradmin 长名。独立升级本体尚未执行，不能据此认定通过。
- 修复：真实宿主测试统一使用 realpath 后的宿主、套件、临时目录、profile/store 路径，子进程 TEMP/TMP/TMPDIR 同步。原有首次安装、旧源删除、新 store、其他插件保留、全部实际宿主与兼容门禁不变。未删除任何失败测试，也未修改真实用户 profile。本次属测试环境路径规范化，需新 CI 验证。
- 首轮三个产物均为未通过整体门禁的候选，不作为交付包。现场原生桌面安装和 Office/WPS 仍待验收。

## 2026-12-10 | alpha.15.2 独立安装和历史源失效兼容（候选）

- 用户现场日志：pnpm 供应链检查已通过，随后 ENOENT 读取 /home/zs/下载/...alpha.14.../plugin.tgz，直接依赖位于 /home/zs/.dsh/profiles/web。指向旧安装源缺失，不是当前 TGZ 的有效性证据。仍需确认实际依赖配置/锁文件。
- 用户新增强制交付要求：所有包独立安装、跨版本升级不依赖旧包。Windows/Linux CLI 增加当前包校验后的自身本地引用重绑定、只读检查、原 manifest/lock 备份和原宿主 offline install；正常首次安装仍 add，Linux 保留原命令。Native 模式不猜测 profile，提供跨平台 repair-offline 工具。拒绝修改其他插件、删除锁文件或恢复旧路径，不绕过兼容策略。
- 增加单测和实际三版本宿主的缺失旧 TGZ、新 store、保留无关 bundle 及 patch 的升级测试；旧版为 CI 临时合成，不引用历史发行文件。本次代码待新 CI 及真实设备复验，不声称所有原生 GUI 已通过。P0 继续，P1/P2 暂缓。

## 2026-12-10 | alpha.15.1 门禁通过，现场本地路径识别待定位

- [CI 48461096744](https://github.com/Depesudo/DSH_template/actions/runs/48461096744)（构建提交 0ed412c4f58a3759e6f8bbf58e97a524e8a9f4a9）：13/13 作业与最终门禁通过，Linux Node 35/35、Python 11/11。三个真实 Linux Harness 均通过完整包和轻量包原 CLI 命令安装、工具/Skill 及管理路由；链接数据目录场景的旧命令回归通过。未验证实际桌面原生 GUI。
- 指定验收包：[Linux 轻量版](https://github.com/Depesudo/DSH_template/actions/runs/48461096744/artifacts/16360779842)，280503 bytes，ZIP SHA256 f49a31ddf653598b64cc3635c33c36ef7a6251f8fb7d5625065b99eaa15e86cb；[Windows 完整版](https://github.com/Depesudo/DSH_template/actions/runs/48461096744/artifacts/16361352117)，67821107 bytes；[Linux 完整版](https://github.com/Depesudo/DSH_template/actions/runs/48461096744/artifacts/16360214988)，181815565 bytes。三包属于同一通过门禁提交。以下记录为纯文档更新，不改变交付基线。
- 用户随后报告原生插件界面提示“该路径不存在或不是有效的插件包”。上游 master 的 installProblemNotPackage 文案及 inspect 源码显示本地 TGZ 不存在时返回 not-a-package；目录路径不存在、无可读 package.json 或缺少包名亦可触发。尚未取得用户设备上的真实路径、版本与实际包校验结果，不能认定唯一根因；该上游源码不是用户当前精确宿主版本的现场证据。
- 排查保持轻量包直接 TGZ 安装：完整解压 ZIP（不解包 TGZ），在 DSH Host 所在机器执行 realpath -e ./plugin.tgz、test -r ./plugin.tgz、tar -tzf ./plugin.tgz、tar -xOzf ./plugin.tgz package/package.json、sh tools/check-offline.sh --integrity-only；使用实际绝对路径，不填裸文件名、相对路径、引号、客户端另一台机器的路径。若仍失败，收集真实宿主版本、路径与校验输出，区分路径权限、包内容、宿主 UI 行为。不要绕过兼容性或完整性检查。现场问题尚未闭环，P1/P2 不启动。

## 2026-12-10 | alpha.15.1 Linux 原安装方式兼容修复（候选）

- 用户反馈 alpha.15 Linux 安装失败、要求保留之前安装方式；未收到具体设备报错，尚不能确认现场根因。对比 alpha.14：新版轻量 CLI 强制准备版本目录、严格目录权限检查及外部 pnpm 探测，可能与现有环境冲突。
- 恢复轻量包直接 TGZ 与原 CLI 命令；旧命令直接安装解压路径，保留完整性/宿主精确版本/离线确认，不强制复制。显式 Python 选择仅安全可行时保存，失败提示不阻断安装；自动识别及显式配置保留。完整包和 --prepare 可选，Windows 安装逻辑不变。
- 增加旧命令、已有链接数据目录及实际三 Linux 宿主轻量包回归；保留全套原门禁。待新 CI，不能以 alpha.15 旧结果替代。现场安装失败日志待用户确认。P1/P2 不扩展。

## 2026-12-10 | alpha.15 最终发布门禁通过，指定实机验收包

- [CI 48451608407](https://github.com/Depesudo/DSH_template/actions/runs/48451608407)（构建提交 05802bcc2d0f92443e06049f91d4d9aabeae5926）于 UTC 01:55:22 完成，13/13 作业成功，包括三种离线包、两平台真实 OOXML 读回、Chromium、Windows/Linux 各三个实际发布 Harness 及 compatibility-gate。Linux Node 35/35、Python 11/11；空 pnpm store、不可达 registry 的离线安装及工具调用通过。
- Linux 完整包验证私有 pnpm 入口、限制 PATH 的安装准备和回退选择、删除传输目录后的持久运行时复验、重复准备不覆盖数据；Linux 轻量包验证显式安装解释器选择、自动复用及无效显式配置拒绝。三个 Linux 真实宿主 CLI 安装、兼容性评估、Skill/工具挂载及 owner-only 管理接口均通过；此前 pnpm ENOENT 已解决。
- Windows/Linux 真实 DOCX/XLSX/PPTX 文件读回通过，Word 页眉/正文、Excel 单元格、PPT 文本及简单空白区域映射测试通过，样本的未修改样式与公式得到保留。此为 OOXML 库读回，不等同实际 Office/WPS 视觉验收。
- 本轮指定实机验收产物（仅使用以下构建提交对应 artifact，GitHub metadata 与 CI 下载复验一致；未在本地另行下载）：
  - [Windows x64 完整包](https://github.com/Depesudo/DSH_template/actions/runs/48451608407/artifacts/16357755161)，67,813,036 bytes，ZIP SHA256 eff3281cb83405cb2b90575e2c76c572b277fcc44ac7b529ded6e35fd75f3da2。
  - [Linux x86_64 glibc 完整包](https://github.com/Depesudo/DSH_template/actions/runs/48451608407/artifacts/16355289996)，181,837,161 bytes，ZIP SHA256 1e52b73322b76fe53bd36a231e2a0925cff1ecf8a710ac8f62e445ff05a86e1a；内层 tar.gz 保留执行位。
  - [Linux 轻量包](https://github.com/Depesudo/DSH_template/actions/runs/48451608407/artifacts/16356873359)，273,003 bytes，ZIP SHA256 7d3f6a3eba0638377366a8f80a8b7ec21b6fd34c7e6dcdfb86aeb1c069b14d5d。
- P0 开发侧自动化门禁已通过，可进行企业设备实机测试；原生桌面 GUI、企业实际断网 profile、实际 Office/WPS 视觉与业务正确性、运行时许可/安全准入及签名仍未验收。完整 Linux 包仅 x86_64 glibc，宿主及模型独立准备。P1/P2 尚未启动。
- 本次验收结果仅追加仓库记录，不重新打包或改变已通过的安装包；交付基线为上述构建提交，而非后续纯文档提交。

## 2026-12-10 | alpha.15 第三轮 CI 与 Linux 宿主 pnpm 入口修复

- [CI 48450264777](https://github.com/Depesudo/DSH_template/actions/runs/48450264777)（bf07a667364c0f5778dd023b7cbe177b40eabf7f）：三种包均构建、上传及复验成功；Windows 三宿主、两平台 OOXML 读回、Chromium 成功；Linux 完整包限制 PATH 安装/回退通过，Python 运行时一致性问题已解决。Linux 三个实际宿主在 CLI add 阶段均失败：spawn pnpm ENOENT。最终门禁跳过；本批 artifact 仅候选，不交付。
- 修复：Linux 完整包内增加 runtime/bin/pnpm 可执行 shim，调用同套件私有 Node/pnpm；仅向目标宿主子进程 PATH 注入 shim 目录，避免改变宿主 Node 版本。CLI 安装、可选明确宿主启动器辅助脚本、完整性校验、限制 PATH 测试及实际三宿主矩阵同步适配。轻量包 CLI 要求预装 pnpm。修复待新 CI 全量复验；实际桌面仍待验收。

## 2026-12-10 | alpha.15 第二轮 CI 与 Linux 完整包修复

- [CI 48448685420](https://github.com/Depesudo/DSH_template/actions/runs/48448685420)（9adb18832390845cd1b8aa34790abbe2654b91ac）结束：Windows 完整包、Linux 轻量包（含自动检测/安装路径联动）、Chromium、Windows/Linux 真实 OOXML 互操作、Windows 三实际宿主全部通过。Linux 完整包 Node 35/35、Python 11/11、空 store 不可达 registry 安装及已安装渲染 smoke 通过，但随后 Python 运行时文件清单不一致，导致完整包未发布；Linux 三宿主与最终门禁跳过。该轮 Windows/Linux 轻量产物仅为未整体通过的候选，不交付。
- 修复：两个 Python 运行时验证调用补齐 -B 防止生成字节码缓存；在 pack 前记录基准清单，并逐路径对比构建运行时、验证后的运行时及 TGZ 内容，失败时列出缺失、额外、变更文件。推测原差异来自验证写入 __pycache__，原日志未列出文件，须新 CI 确认；不放宽清单门禁。
- 首轮旧测试假定未配置即无 Python，已改为显式无效路径保持原拒绝填充测试。当前仍需完整 Linux 包、Linux 三宿主、最终门禁和现场验收。

## 2026-12-10 | alpha.15 P0 开发候选

- alpha.14.1 纯说明版 CI 48446628550 已成功，原 alpha.14 业务功能不变。
- 本轮 alpha.15 在该基线实现 Linux 自动可信 Python 定位、显式安装路径联动（当前用户/版本，未改宿主配置）、运行状态来源及诊断、Linux x86_64 glibc 私有 Node/npm/pnpm/Python 完整构建与保留执行权限 tar 归档、持久准备及回退脚本、轻量包保留。
- CI 新增 Linux 全包下载复验、限制 PATH 安装/删除传输目录/回退、Linux 三个实际 Harness 组件与 Windows/Linux 真实 Office 文件读回测试；本次提交为候选，必须核验本次运行结果，不能以设计或旧 CI 代替。
- 实际企业电脑的断外网 profile、原生 GUI、Office/WPS 视觉与真实业务数据验收未完成；见 acceptance-linux.md / acceptance-windows.md。正式运行时来源签名、许可证与漏洞审核待企业准入；ARM、musl 尚不支持完整包。同步 ADR-0009、路线、进度、用户手册及离线构建说明。

## 2026-12-10 | alpha.14 已通过，alpha.14.1 使用说明专项

- alpha.14 CI 48255048966 七个作业全部成功，Node 32/32、Python 11/11、Chromium、Windows/Linux、三个真实 Harness 组件及最终门禁均通过。Windows artifact 16260438428，Linux artifact 16260711369；实际桌面及 Office/WPS 仍待验收。
- alpha.14.1 精简插件 README 及短描述、独立用户手册；开发进度及架构单独维护，不进入插件介绍。代码行为与 alpha.14 相同；新构建须重新通过门禁。
- [阶段总结与待办](roadmap-status.md) 汇总当前开发与历史路线差距。

## 2026-12-09 | alpha.11 集成管理最终门禁通过，指定 Windows 实机验收包

- [CI run 48238424914](https://github.com/Depesudo/DSH_template/actions/runs/48238424914)（构建提交 ae53e1e499a7bb2d8d62a7a32b16fd8f5e74515e）于 UTC 05:50:17 全部 7 个作业通过。修复前端括号语法错误及浏览器测试 runner 不兼容（固定 Ubuntu 24.04），未跳过测试。
- Linux 30/30 Node、8/8 Python 测试通过，Windows 自包含包、离线安装准备与上传后清单复验通过。真实 Chromium/React fixture 测试覆盖 slot、列表、搜索/筛选、上传、元数据修改、新文件版本、下载字节、历史恢复、健康检查/配置标签和载体 hook。
- 三个实际发布的 Harness rc.3、rc.5、alpha.3 均通过真实 Connection owner-gated 管理接口 list、publish、metadata update、download、history、rollback；非 owner 被拒绝。真实宿主离线 TGZ 安装、兼容评估、Cordis 加载和工具调用均通过。
- 唯一指定 Windows x64 实机验收包：[artifact 16252874303](https://github.com/Depesudo/DSH_template/actions/runs/48238424914/artifacts/16252874303)，67,747,029 bytes，ZIP SHA256 82b8e99a6060fbb17f9861cc3c30a086e804c4f99ba471110aa67c935e3a4b08。未过期，GitHub metadata 与上传、四次 CI 下载日志一致。未另行本地下载解包。
- 开发侧门禁通过，原生 Electron/DataElement GUI、真实断网企业 profile 的升级、配置保存及重启持久化仍待现场验收；Chromium fixture 和真实宿主 Connection 分发并非完整桌面端端到端验收。旧版及模板库保留备份；不标记为稳定版。

## 2026-12-09 | alpha.11：插件详情页内集成模板管理

- 从已通过兼容门禁的 alpha.10 验收基线 e954565420890b08833ade726973f6bdbc4e58d4 创建独立分支 feat/alpha.11-integrated-template-management，保留旧版本回退。三个目标 Harness 的 Connection exact Fetch registry 均在真实宿主分发前检查 owner principal；使用该受认证通道，不开独立端口，不增加模型管理工具。
- 插件详情页提供模板管理与运行配置标签；默认进入模板管理，自动读取当前模板目录，支持搜索/格式筛选/分页、上传、分类及别名用途更新、下载、历史与回退、健康检查。切换目录拒绝旧页面写入，元数据更新也保留历史；保留 standalone 管理作为备用。
- 新增管理接口请求大小、路径与版本约束，以及 Node 回归、真实三版本 Connection owner/non-owner 测试；CI 未通过前不发放新包。实际官方 Electron 与 DataElement GUI 仍需实机验收，不以组件 smoke 等同桌面。

## 2026-12-09 | alpha.10 最终兼容门禁通过，指定 Windows 实机验收包

- 上次失败 run 48216608174：Windows 25/26 Node 测试通过，唯一失败为 test/offline.test.js 健康检查路径断言，TEMP 使用 RUNNER~1 短路径而 realpath 返回 runneradmin 长路径。修复提交 362ae1afc4fc62349fa1e53353f2be074fb685f2，对预期路径调用 realpath，保留严格断言，增加目录存在及重复 health 不覆盖已有模板/输出文件的验证。
- [CI run 48221078754](https://github.com/Depesudo/DSH_template/actions/runs/48221078754)（构建提交 362ae1afc4fc62349fa1e53353f2be074fb685f2）六个作业全部成功；Windows、Linux 各 26/26 Node 和 8/8 Python 单元测试通过；空 pnpm store、不可达 registry、离线 TGZ 安装及核心工具验证通过。Windows 实际 CMD 安装准备入口、默认 templates/output 目录创建、持久套件及删除传输目录复验、官方 CLI 选择和未知版本拒绝（模拟 CLI）通过。
- 三个实际发布 Harness npm 宿主 rc.3/rc.5（Node 24.9.0）及 alpha.3（Node 24.22.3）均通过本地 TGZ 离线 CLI 安装、真实兼容性评估、Cordis 插件加载、原生工具调用，compatibility-gate 成功。
- 唯一指定 Windows 实机验收包：[artifact 16246225681](https://github.com/Depesudo/DSH_template/actions/runs/48221078754/artifacts/16246225681)，67,727,854 bytes，ZIP SHA256：611193c85aa5f819922bb9966ad7f4473504973be0cb71b3fd8a752caf320277。GitHub artifact 元数据、构建上传及四次 CI 下载日志一致，产物未过期。此次核验依据 CI 清单复验及 artifact 元数据，未另行在本地下载解包。
- 开发侧兼容门禁通过，可按 [Windows 实机验收清单](acceptance-windows.md) 升级验收。配置页 slot/namespace 的静态契约测试通过，但实际 Electron/DataElement GUI 配置页显示、保存及重启持久化、alpha.9 实机升级与现有用户配置保留、真实企业断网 profile 安装、Office/WPS 格式仍待验收。尚非正式稳定版；不得将核心宿主测试等同桌面 GUI 验收。独立 DSH 侧栏管理入口不属于本次已完成修复。不要使用其他 alpha.10 批次，保留原有数据和旧版本备份。

## 2026-12-09 | alpha.10：修复配置页注册键及默认目录初始化

- 根据用户实机 template_health：工具调用成功，内置 Python 3.12.10 / bundled 就绪；仅存储目录未配置，core_ready/office_ready=false。这证明插件宿主侧工具已加载，问题不在 Python 或完整安装链路。
- 根因 1：plugins.bundle.config 是按 npm 包名 keyed；alpha.9 client.js 错误使用 key: 'template-center'，而 package.json / Plugin Manager 传入 dsh-template-center。ConfigForms 的命名空间仍应使用 Cordis patch id template-center，两个标识不能混用。
- 根因 2：alpha.9 Config 的模板/输出默认值均为空；roots() 只创建输出目录，模板目录缺失时 realpath() 直接失败。
- alpha.10 修复：配置 slot key 使用 dsh-template-center，ConfigForms 仍绑定 template-center；按 LOCALAPPDATA / XDG / macOS Application Support 生成每用户默认目录；安装准备阶段创建 templates/output；旧版空配置回退默认路径，核心调用自动创建缺失目录；health 返回实际目录路径。
- 新增测试：配置 slot 与 patch namespace 契约、默认路径/空配置初始化、显式缺失目录创建、Windows 安装后两个目录存在。兼容矩阵保持 rc.3 / rc.5 / alpha.3 不变。
- 当前工作分支 fix/alpha.10-template-init-config-ui。CI、真实桌面配置页面、DataElement/官方 Harness GUI、现有 alpha.9 安装升级和目录迁移仍待验收。alpha.10 未通过新 CI 前不发放测试包。


## 2026-12-08 | alpha.9 严格兼容门禁最终通过，指定 Windows 实机验收包

- [CI run 48014552007](https://github.com/Depesudo/DSH_template/actions/runs/48014552007)，构建提交 `bae5eb08693e69ff3dc34f5e46a1a9d6a6ce7963`：六个作业全部成功（Windows 自包含、Linux 预装预览、三个真实上游 Harness 矩阵、compatibility-gate）。通过 npm --engine-strict 准备实际发布的 rc.3/rc.5（Node 24.9.0）及 alpha.3（Node 24.22.3）宿主；三个版本均记录 local TGZ CLI offline add、actual compatibility evaluator、actual Cordis plugin mount、native tool dispatch passed。
- Windows 通过 PowerShell 语法、空 pnpm store + 不可达 registry 离线安装、真实 CMD 准备入口和持久私有运行时、移除传输目录、rc.3/rc.5 CLI 模拟及未知版本/普通 CLI 拒绝、上传后按 ID 下载与清单复验。Linux 下载后验证也通过。
- 本轮唯一指定 Windows x64 自包含实机验收候选：[artifact 16146269067](https://github.com/Depesudo/DSH_template/actions/runs/48014552007/artifacts/16146269067)，67,720,068 bytes；CI 上传与下载记录一致的 ZIP SHA256：`c67cf6dce2a39332f393c306c47796f63944d040599d7bf129769e8044f91d23`。本次复核以 GitHub Actions 的实际日志和 artifact ID 为证据，未另行在本地下载解包；不要混用早期 alpha.9/alpha.8 包。
- 兼容性开发门禁已通过，可以进入 [Windows 实机验收](acceptance-windows.md)，但仍非正式稳定版。DataElement Desktop 0.15.0 原生 GUI 安装、官方 Electron GUI、实际完全断网的现有企业 profile、配置界面、升级/回退与 Office/WPS 格式仍未实机验收。默认原生准备模式，官方 CLI 为明确选择的备选；禁止兼容豁免。Agentic/RAGFlow 继续暂缓。

### alpha.9 真实宿主矩阵及 Node 运行时门禁补强

- CI 48013592146 三个实际发布 Harness 版本的本地 TGZ 离线安装、兼容性检查、真实工具注册和调用均通过；compatibility-gate 成功。但 alpha.3 宿主 npm 安装报告其 Node 要求 `^24.22.3 || >=26.13.1`，当时 CI 使用 24.9.0，故该轮只作为功能验证，不作为严格发布验收。
- CI 对 alpha.3 指定 Node 24.22.3，rc.3/rc.5 使用 24.9.0，所有真实宿主准备使用 npm --engine-strict；插件私有 Node 仍为 24.9.0，仅供插件侧工具使用。Windows CLI 及宿主 smoke 不再将私有 Node 放在宿主 PATH 前面，避免降级独立 CLI 运行时。重新构建并执行完整门禁，旧候选不发放。


### alpha.9 构建阶段验收（真实宿主矩阵仍未完成）

- [CI run 48013592146](https://github.com/Depesudo/DSH_template/actions/runs/48013592146)（代码提交 ad96f75）：Windows 和 Linux 构建及上传后下载复验均成功，21/21 Node、8/8 Office、空 store 安装通过。Windows 实际 CMD 准备入口、rc.3/rc.5 CLI mock、未支持版本及普通 CLI 拒绝均通过。
- 独立下载 Windows 候选 artifact 16146604218，2786 个清单文件全匹配，缺失/额外/修改/重复均为 0，67,718,927 bytes，SHA256 3afe346ba45f6d23312bd114812b14a9ee159cfd850c14db8b91abf6de39595a；插件 TGZ 版本与精确 engines.dsh 匹配。Linux artifact 16145004901 的 44 项全部匹配。当地 Node22 对打包插件追加参数拒绝和 client slot/配置 revision mock 测试通过（非真实宿主或浏览器）。
- 三个实际发布 Harness npm 运行时的 Windows 矩阵正在准备上游依赖，最终 compatibility-gate 尚未通过。因此暂不发放此 Windows 候选包，不要求用户调试。实际 Electron GUI/DataElement native 及既有离线 profile 仍需独立验收。

### alpha.9 首轮 CI 修复

run 48013289714 Linux 构建/回验成功，Windows PowerShell 语法门禁发现 install-offline.ps1 正则拼接损坏，真实宿主矩阵跳过。修复 Windows/Unix 脚本拼接并增加 Shell 语法门禁；尚未发布 alpha.9。

## 2026-12-08 | alpha.9 统一宿主兼容专项

- alpha.7 现场已通过持久化和运行时校验，官方 Harness 内置 CLI 实际为 0.2.2-rc.5；DataElement 0.15.0 对应另一宿主 0.2.3-alpha.3，禁止混用。前序 alpha.8 构建仅为 DataElement 目标，不用于统一验收。
- 依据三个固定上游 tag 核对 CLI、app-boot semver、ToolDefinition 与配置 slot；共同 schema 子集、插件侧严格参数验证。alpha.3 使用 native registry、rc.3/5 使用 native executor。
- 代码提交 ad720dd：精确 OR、版本清单、默认原生准备、显式官方 CLI、前置/重复版本检查、未知版本拦截及 Windows 测试。CI 新增实际发布 npm Harness 的 Windows 三版本测试及最终 compatibility-gate。尚未宣称 CI 通过。真实桌面、已有 profile 隔离网络与 GUI 仍独立验收。
- alpha.8 历史构建记录：run 48011747636，artifact 16145069034；不作当前下载推荐。


## 2026-12-08 | 0.1.0-alpha.8：适配 DataElement DSH Desktop 0.15.0

- 用户提供宿主属性：C:\\Program Files\\DSH Desktop\\DSH Desktop.exe，ProductName DSH Desktop，CompanyName DataElement，ProductVersion 0.15.0.0。
- 核对 DataElement 官方 v0.15.0 发布说明：内置 Harness 为 0.2.3-alpha.3；桌面架构未移植外部 dsh 命令注册，故找不到 dsh.cmd 是正常现象。alpha.7 依赖 CLI 的安装方法错误，且 engines.dsh=0.2.2-rc.3 与该宿主不匹配，禁止继续使用。
- alpha.8 将 engines.dsh 更新为 0.2.3-alpha.3，manifest 记录 Desktop 0.15.0；install-offline.cmd 仅校验并持久化离线套件，输出本地 plugin.tgz 路径，不提示 profile、不搜索或执行 dsh.cmd、不修改 DSH profile。
- 实际安装交由 DSH Desktop 原生 Plugin Manager：优先内置 plugin_manager.install_bundle 本地绝对路径（不询问 registry）；UI Add Plugin 可作备用，但首次打开可能探测 registry。新增 ADR-0005、Windows mock 无 CLI 安装准备测试，删除误导性 dsh-discovery.ps1。
- 首次 alpha.8 CI run 48010467689 的 Windows mock 暴露 CMD 在受限 PATH 下找不到 powershell.exe；安装/回退 CMD 已改用 Windows PowerShell 5.1 标准绝对路径，供新 CI 回归。CI 与真实 DSH Desktop 0.15.0 断网安装仍待验收；mock 不等于真实宿主。Agentic/RAGFlow 继续暂缓。

## 历史记录 | alpha.7 Windows 候选包（不适配当前 DSH Desktop，不要再安装）

- [CI run 48004857952](https://github.com/Depesudo/DSH_template/actions/runs/48004857952)，运行代码提交 645b23a，Windows 作业全部通过：PowerShell 语法、19/19 Node、8/8 Office、空缓存安装和工具调用、目录迁移、无 PATH 的桌面端 CLI 发现、手工路径、拒绝普通 CLI、真实 CMD 入口模拟安装及上传后下载完整性预检。此处“真实 CMD”是实际脚本入口，宿主仍为 mock。
- 已独立重新下载 [Windows x64 自包含候选 ZIP](https://github.com/Depesudo/DSH_template/actions/runs/48004857952/artifacts/16143500499)，逐文件核验 2783 项，缺失/额外/修改/重复均为 0；67,716,180 bytes；SHA256 f47ad0ae8c9ff294020a53ea233e92b20115dccf0fbfbfb4cdd809b368da167d。此为本次指定的实机测试包，不混用其他同版本构建。真实 Desktop 0.2.2-rc.3 断网安装仍需用户现场验收。
- 同一运行的 Linux 作业在上传后按名称下载阶段报 Artifact not found，构建测试已通过；独立下载 artifact 16141784677，41 项清单文件完全匹配。为解决下载暂时不可见风险，CI 改为使用上传返回 artifact-id、两次有限重试及最终强制复验，按 run_attempt 区分重跑产物；此补充仅改变发布编排及文档，新 CI 尚待验证。Windows 已验证候选包不受 Linux 下载失败影响；不能宣称整个旧 run 成功。

### 2026-12-08 | alpha.7 构建补充修复

- CI 48004311635 的 PowerShell 解析错误已在 796edf9 修复；CI 48004378589 的 Windows 18/18 Node、8/8 Office、空缓存安装及工具 smoke 通过，但将已校验暂存目录移动到发布目录时 EPERM，未交付 Windows ZIP。具体锁定进程未知。
- 本次为未正式发布的 alpha.7 增加 Windows 临时文件锁的有限重试（构建/安装目录迁移），不覆盖既有版本、不跳过完整性检查；新增 Node 回归及 Windows PowerShell 全量语法预检。新 CI 通过前不发放 Windows alpha.7；真实桌面宿主断网安装仍待验收。

## 2026-12-08 | 0.1.0-alpha.7：Windows 桌面端 CLI 兼容

- alpha.6 现场日志确认完整性通过、Python 3.12.10 可用。输入 desktop 后 Get-Command dsh 报 CommandNotFoundException（PS1 原第15行），尚未调用真实 DSH 安装。根因是脚本仅依赖 PATH；桌面端 CLI 注册可选。不是依赖包缺失。
- 新增 tools/dsh-discovery.ps1，默认 desktop，查询常见官方安装目录、卸载注册表、已有命令，桌面 profile 仅接受官方布局的 dsh.cmd；无或多个候选时显式指定路径，显示选中命令，检查可见运行进程并拒绝强制退出；保留宿主版本检查、私有运行时及离线配置。不修改全局 PATH。回退入口支持同参数。
- 新增 Windows mock 测试：无 PATH 自动发现、指定路径、拒绝普通 CLI、实际 CMD 调用和持久安装。仍需 CI 执行与真实 DSH 断网安装，不声称已验收。普通 alpha.6 可先通过官方应用菜单注册命令后重试；不需要重新安装 npm DSH。

## 2026-12-08 | 0.1.0-alpha.6：修复 alpha.5 Windows 发布包完整性

- 现场错误：Offline kit integrity verification failed (missing, extra, or modified files)，安装 PS1 第 8 行退出，尚未调用 DSH。重新下载实际 artifact 16132291717，逐项核对：清单 2779 项，归档含 2767 个受清单约束的文件及 manifest；缺失 12 个点号隐藏文件（含 npm .npmrc、pnpm .bin 工具），额外 0、修改 0。原因：upload-artifact@v4 默认排除隐藏文件。原 alpha.5 Windows 下载包不可使用，之前的 CI 仅验证上传前目录。
- alpha.6：两个平台上传时 include-hidden-files:true；仅发布干净构建套件，所有隐藏文件路径及哈希须通过固定供应商清单，拒绝未审查隐藏文件/凭据。上传后下载实际产物、比较原始 manifest，并再次逐文件完整性和运行时预检；Windows 执行真实 check-offline.cmd。增加缺失/额外/篡改分类错误和回归测试，不放宽安全校验。CI 结果及现场验收仍须确认，不宣称已通过。
- alpha.5 旧的 CI 成功记录保留为历史，仅代表上传前验证；下载链接不得用于安装。alpha.6 实机测试从新 ZIP 的 check-offline.cmd 开始。见 [排错说明](troubleshoot-install.md)。

### 2026-12-08 | alpha.5 实机安装异常（历史记录，根因见上）

现场反馈 install-offline.cmd 运行报错，尚无错误原文。检查确认 CI 直接调用 PS1 + mock DSH，没有覆盖用户双击 CMD 与真实宿主/企业执行策略。新增独立只读 support/diagnose-install.cmd 和 [排错说明](troubleshoot-install.md)，不修改既有候选套件和版本。诊断工具尚未在用户 Windows 环境验证。待现场错误文字后确定根因、修复及回归。

## 2026-12-08 | 0.1.0-alpha.5：Windows 自包含离线交付开发预览

- ADR-0004：Windows x64 默认完整包自带私有 Node/npm/pnpm/Python；Linux 完整包尚待开发。无额外系统开发工具、无需手工 Python 路径。
- alpha.4 CI runs 47977043253/47979646335：Linux 通过，Windows 14/15，binary copy 路径检查失败；alpha.5 已修改根目录 canonicalization、逐段链接检查及路径比较，新增回归。
- 已实现 Windows 官方运行时准备、捆绑 Python 入 TGZ、自动定位、私有 Node/npm/pnpm、持久版本目录、安装/诊断/管理/回退入口；增加完整包 CI、空缓存验证、限制 PATH 的 mock host 验证、删除传输目录后校验。
- 本地 Linux Node 22.16.0：16/16 Node 测试；Python 3.13.5：8/8 Office 单元、3/3 真实文件重读。尚未在 Windows 执行 PowerShell、官方运行时下载/签名校验、捆绑构建及 mock host 测试；以本版本 CI 结果为准。
- **CI 复核（2026-12-08）：** [run 47980884873](https://github.com/Depesudo/DSH_template/actions/runs/47980884873)（代码提交 d22d7e0）Windows x64 自包含与 Linux 预装型两个作业均成功；Windows 16/16 Node、8/8 Office 单元测试通过，空 pnpm store + offline + 不可达 registry 的包安装、入口及工具调用通过；私有运行时重定位、限制 PATH 的 mock DSH 安装、删除传输目录后持久套件诊断通过。Windows 路径回归通过。已上传 [Windows 候选套件](https://github.com/Depesudo/DSH_template/actions/runs/47980884873/artifacts/16132291717)（67,684,111 bytes；归档 SHA256 b264eb8333dbd645434a84beab3dcce55c39b8869b6a0609fe0aadd7d69300cd）。Linux 仍不是自包含套件。
- 自动化开发验证由开发侧负责；真实 DSH 宿主与现场环境由用户按 [Windows 实机验收清单](acceptance-windows.md) 进行。未宣称真实宿主、完全断网、Office/WPS 视觉或升级回退通过。
- 真实 DSH 断网安装、重启、升级/回退、管理浏览器点击及 Office/WPS 视觉比对仍待实机；CI 模拟并非正式验收。依赖解析锁、运行时版本安全与来源审计待正式发布。
- Agentic/RAGFlow 暂缓（ADR-0001）不变；不引入外部平台。

## 2026-12-08 | 0.1.0-alpha.4：离线优先与配套工具

- 已确认 ADR-0003：所有版本强制完整离线可用；依赖、管理工具、Office 渲染、安装和更新工具同步版本发布。Agentic/RAGFlow 暂缓不变。
- 已实现 bundleDependencies 声明、联网构建脚本、空 pnpm store 离线安装/入口及四个工具 smoke、SHA256 清单验证、Windows/Linux 安装和管理启动、template_health 与 doctor；支持管理员提供已批准可迁移 Python 或目标机预装 Python。
- 本地验证：Linux Node 22.16.0，15/15 Node 测试、8/8 Python 单元测试、真实 DOCX/XLSX/PPTX 3/3 重读通过；健康诊断确认 Python 3.13.5 可用；JavaScript 和 shell 语法检查通过。
- **未验证**：容器 npm registry DNS 返回 EAI_AGAIN，缺少目标 Node24/pnpm/DSH，不能实际构建含 npm 依赖的离线套件；Windows PowerShell、便携 Python 重定位、空 store 安装、目标机完全断网安装/升级均待验证。CI 已配置同一构建和模拟安装门槛，实际结果以 Actions 为准。此处不得标为完整离线实机通过。
- CI 的预览套件依赖已预装 Python；含便携 Python 套件由批准的本地运行时构建。模板资源更新包、集中同步和自动审批仍未实现；当前可通过文件夹或管理页面离线更新。


## 2026-12-08 | 0.1.0-alpha.3：本地模板中心开发预览

| 模块 | 状态 | 证据/边界 |
|---|---|---|
| 本地注册/稳定ID/分类/别名/说明 | 已实现、核心通过 | registry.test.js |
| 本地版本、历史、回滚、版本固定 | 已实现、核心通过 | 冲突/同哈希不同版本/篡改测试 |
| 本地浏览器管理工具 | 已实现，HTTP API 测试通过 | 浏览器策略禁止 localhost，完整 UI 点击待实机；非独立平台 |
| DOCX/XLSX/PPTX 同 run 文本占位符 | 已实现、单元及真实文件重读通过 | Python 标准库；复杂布局、公式生成暂不支持 |
| DSH 原生配置界面 | 已修改，语法通过 | Python 路径可配置；DSH 实机待测 |
| PDF 填充 | 待开发 | 仅复制 |
| 文件内容预览、删除/停用、可视化字段映射 | 待开发 | 当前仅元数据和原文件下载 |
| 集中同步、签名资源包、CI/CD 发布 | 待开发 | 0.2.0/0.4.0，当前 CI 只测试代码 |
| Agentic、RAGFlow | 暂缓，未来待定 | ADR-0001；不引入专用代码或依赖 |

### 本地测试记录

- Node.js 22.16.0 / Linux：`npm test` 12/12 通过。包含直读回归、注册版本和冲突、回滚、哈希篡改、路径限制、HTTP 本机鉴权/跨源拒绝、上传/下载、超量替换、空字段对象拒绝。
- Python 3.13：`python test/office_test.py` 8/8 通过。测试 DOCX/PPTX/XLSX 内联与共享字符串、跨 run 拒绝、非法压缩包/宏/DTD 拒绝。
- `python test/real_office_smoke.py` 3种真实生成 Office 样本通过（测试用 python-docx/openpyxl/python-pptx，非运行依赖）：Word 正文、表格、页眉、加粗及字号；Excel 样式、公式、合并区域及列宽；PPT 文本样式与字号；确认未修改 ZIP 部件内容一致。未在 Microsoft Office/WPS 中视觉渲染比对。
- `node --check` 检查 index.js、client.js、admin.js、admin/app.js 通过。
- 浏览器端到端测试尝试：Chromium 拒绝访问 127.0.0.1（ERR_BLOCKED_BY_ADMINISTRATOR）；未通过点击验收，不视作浏览器测试通过。后端接口本地测试通过。
- GitHub CI 增加 Python 3.12 测试与 Windows/Linux 矩阵，实际执行结果以 Actions 页面为准。
- 未验证 DSH 0.2.2-rc.3 + Node 24.9.0 安装、配置保存、工具调用与完整断网安装。需要用户测试环境。

### v0.1.0 发布门槛

1. DSH Windows/Linux 测试 profile 安装并确认搜索、详情、生成和配置保存。
2. 本机浏览器上传、更新、版本回滚、下载及普通用户操作验收；验证异常提示。
3. 在企业脱敏 DOCX/XLSX/PPTX 样本及 Office/WPS 中验证布局、公式、字体、分页；补充边界测试。
4. 备份/恢复、写锁异常处理、依赖安装及无外网环境测试；必须验证空 store 安装、完全断网 DSH 真实安装/升级及已支持全部工具、管理、渲染功能。明确尚未实现的功能，未满足门槛不得标记稳定。

## 历史

- 0.1.0-alpha.2：范围及文档修订，暂缓 Agentic/RAGFlow；GitHub 授权解除、开发分支首次源码提交。6项核心测试通过。
- 0.1.0-alpha.1：基础目录扫描、关键词检索、详情哈希、原样复制及文本替换。6项核心测试通过；DSH 实机未测。

## alpha.14 批量新增开发候选
在 alpha.13.1 基础新增批量登记、集中分类、逐项字段审阅和锁内重复检查，恢复单文件解析字段编辑入口，增加 Linux Python 未就绪的具体提示（仍需手动配置）。Windows/Linux CI、三宿主和实机验收待确认。
