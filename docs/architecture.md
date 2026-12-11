# 开发方案与版本路线

最新阶段核查见 [项目阶段总结与待办](roadmap-status.md)。下方保留原路线及技术决策历史；alpha.14 当前管理路由采用宿主 owner-only Connection，独立临时管理工具为备用。

## 目标与范围
无需独立平台；DSH 插件提供智能体工具及配置界面，附带本地管理工具，未来可由原生 UI 取代。原文件、插件程序和可选 Skill 资源独立更新。Agentic 与 RAGFlow 暂不接入，未来待定；[ADR-0001](decisions/ADR-0001.md) 不变。[ADR-0002](decisions/ADR-0002.md) 记录管理界面与 Office 技术决策。[ADR-0003](decisions/ADR-0003.md) 将整个插件及全部配套工具离线可用提升为所有版本强制发布条件。插件运行时不访问外网；依赖捆绑、Office 本地解释器、管理页面本地资源、诊断和安装/更新工具必须同版本交付。[ADR-0004](decisions/ADR-0004.md) 明确 Windows 完整离线套件自带 Node/npm/pnpm/Python；DSH 本体、模型和操作系统仍为独立前提，Linux x86_64 glibc 自包含版进入 alpha.15 开发与验证。ADR-0006 扩展 ADR-0005：原生安装为安全默认，官方 Harness CLI 独立选择，精确版本检查。

| 版本 | 开发范围 | 验收门槛 |
|---|---|---|
| 0.1.0-alpha.1/2 | 目录扫描、搜索、复制、文本填写；范围调整 | 核心测试 |
| 0.1.0-alpha.3 | 本地注册、可视化管理工具、版本归档及回滚、Office 基础占位符 | API、核心测试、真实文件重读；DSH/浏览器待实机 |
| 0.1.0-alpha.4 | 离线优先：捆绑依赖、构建/安装/校验/诊断/管理启动工具、CI 空 store 测试 | 核心回归；联网构建与断网 DSH 实机待验 |
| 0.1.0-alpha.5 | Windows x64 自包含套件、私有运行时、持久安装、校验与回退入口，修复路径比较 | 本地回归；Windows CI/mock 安装与真实 DSH 断网验收待确认 |
| 0.1.0-alpha.6 | 修复发布归档遗漏 12 个隐藏文件，完整性差异报告，下载回验 | CI 上传后下载、逐文件清单校验、Windows CMD 检查通过，实机待验 |
| 0.1.0-alpha.8 | 适配 DSH Desktop 0.15.0 / Harness 0.2.3-alpha.3；离线准备脚本只校验/持久化，使用原生 Plugin Manager 从本地绝对路径安装 | 本地套件准备与模拟无 CLI 测试；真实 Desktop 安装待验 |
| 0.1.0-alpha.9 | 三个精确 Harness 版本、两类桌面宿主、独立安装路径、实际上游组件矩阵 | compatibility-gate 全通过后才能现场验收 |
| 0.1.0 | 本地模板中心稳定功能、上传/更新、字段检查、Office 基础保真 | DSH Windows/Linux 完全断网安装与升级、完整 UI、真实 Office 格式与普通人员验收 |
| 0.2.0 | 可选 NAS/HTTP/Git Provider、同步、本地缓存及离线资源包 | 断网使用、资源签名/校验及冲突处理 |
| 0.3.0 | 本地元数据、名称/别名/关键词及分类组合匹配、字段识别校验增强 | 匹配准确率、候选确认和字段映射验证 |
| 0.4.0 | CI/CD 正式发布、审批、签名、增量更新及回滚 | 异常中断和回滚测试 |
| 0.5.0 | Office/PDF 深度处理与格式保真 | 真实脱敏样本格式回归 |
| 1.0.0 | 稳定版本、安全、兼容矩阵、操作审计 | 全部发布门槛通过 |

## 当前模块结构（alpha.9）

```text
index.js           DSH 工具注册（health/search/detail/generate）
src/health.js      本地目录、Python 版本/标准库诊断
src/runtime.js     内嵌 Python 优先定位，开发包仅显式路径
tools/             离线构建、校验、安装、管理启动、诊断
client.js          DSH 插件目录配置；Python 路径仅开发包
src/core.js        目录直读 + 注册模板统一检索，生成、版本固定
src/registry.js    本地注册、发布、历史、回滚及完整性校验
src/office.js      Python 子进程安全调用、超时和输出限制
src/office.py      OOXML 指定文本节点提取/替换
admin.js + admin/  本机临时浏览器管理工具（非独立平台）
test/              核心、注册、HTTP API、Office 单元及真实文件回归
```

### 模板数据与生命周期

- 直读：保持 alpha.2 兼容，ID 为相对路径 SHA256；每次检索扫描原文件，变更使用新内容哈希。重命名产生新 ID。无历史。
- 注册：上传生成 `managed-UUID`，保存名称、类型、分类、别名、用途、发布说明、版本序号、发布时间、大小及哈希。原文件按 SHA256 去重归档；同 ID 版本追加。更新必须提交 expectedVersion，回滚恢复历史内容并生成新版本。生成使用 ID + SHA256 + 注册版本号，避免同哈希不同元数据版本混用。
- 管理 API 仅本机临时会话可用，使用随机令牌、Host/Origin 检查，不向模型提供上传/删除/回滚工具。原始模板复制和输出目录隔离。限额：直读目录深度8、项目5000、返回100；注册1000项、每项100版、每文件25MiB；注册表16MiB。无自动垃圾回收，需备份和空间监控。
- `registry.json` 原子替换，写锁串行更新；文件先写临时对象再改名。崩溃可能留下锁、临时文件或未引用对象，不影响已发布索引。未实现 fsync 级断电持久性。信任本地目录管理员，不支持多用户 ACL、对抗恶意并发文件系统修改或共享盘跨主机写锁保证。

### 生成与保真

AI 负责生成字段值，程序填充。文本 UTF-8；Office 采用现有 OOXML 节点替换，未修改 ZIP 部件内容不变。支持 Word 正文/表格/普通页眉页脚、Excel 共享字符串/内联字符串、PPT 普通幻灯片中的文本与表格文本；字段必须在单一文本 run 内。PPT 母版、图表、SmartArt、Excel 公式/数值字段、动态表格、页码和布局不由渲染器计算，PDF 仅复制。输出新任务目录；不执行宏或文档指令。渲染前限制 ZIP 条目数、展开体积、XML 部件大小及执行时长，拒绝宏、签名、加密、DTD；复制模式不做恶意内容扫描，必须使用可信文件。

### 自包含交付

Windows 预览构建中 Python 进入 TGZ 和套件本地运行时，Node/npm/pnpm 进入套件私有目录。安装使用版本独立持久目录；不修改全局 PATH、不联网下载。升级/回退复用安装入口与宿主支持的版本处理，保留旧套件和模板数据；真实 DSH 升级仍待验证。Linux alpha.15 新增 x86_64 glibc 自包含候选并保留轻量预装型包，见 ADR-0009。见 ADR-0004。

### 未来集中更新设计

Provider 接口计划为 list/get/version；正式资源清单记录 ID、版本、文件哈希、字段定义及来源。所有渠道进入同一发布源。通过 CI/CD 校验、审批、签名、同步和缓存。集中来源全部可选，断网不得阻塞本地检索、渲染和管理；未来新模块必须通过离线回归。普通人员上传或导入，不操作 Git。后续的集中权限、审批及跨平台兼容尚未实现。所有代码、测试与文档同步变更，稳定版本经实机验收后才合并 main。

### alpha.14 批量新增
管理端专用 batch-add 操作，每次单文件且须携带分析哈希及经审核字段定义。复用发布与注册写锁；同分类同名（NFKC + 小写）冲突在锁内拒绝。不增加模型写入工具，不改 schema 1，不自动注册原始文件夹或覆盖历史。客户端限制50个/25MiB/250MiB，串行预览、元数据审核与发布，失败/未知/未执行单独标记。非全批事务。

### alpha.15 P0 跨平台运行时与真实文件回归

Python 定位顺序：内置标记（损坏拒绝）→ 显式插件配置（无效拒绝）→ Linux 版本级已确认安装选择 → root 所有且不可组/其他用户写入的固定系统路径，不搜索任意 PATH；实际解释器版本与标准库探测共用。完整 Linux 包在 TGZ 内嵌 Python，工具使用私有 Node/npm/pnpm，外层 ZIP 内含保持权限的 tar.gz。持久路径版本和包类型隔离；不修改宿主 profile、全局 PATH 或已有模板。新门禁覆盖 Linux 三宿主、限制 PATH 安装与回退、跨平台真实 OOXML 文件。实际现场验收仍未完成。详细见 ADR-0009 及 roadmap-status.md。

### alpha.15.1 Linux 轻量安装兼容
原生管理器直接加载本地 TGZ，旧非 desktop CLI 命令回归为直接 add 原路径。轻量包仅显式 --prepare 才执行版本持久化；完整包仍按严格准备规则。可选安全 Python 偏好写入失败不阻断旧流程，保持显式配置及可信系统探测。不放宽实际宿主版本、完整性或 owner gate。

### alpha.15.2 独立升级约束
所有发行包不可引用历史发行 TGZ。宿主 profile 可能留存 pnpm 本地 tarball 依赖；目标宿主停止并备份后，只重绑定 dependencies.dsh-template-center 的 file tarball 规格为已校验当前包，使用 profile manifest lock、原文件备份及原子替换。不手改 pnpm-lock.yaml、patch 或 node_modules；官方宿主执行 install --offline --no-frozen-lockfile。其他失效本地依赖报告而不改，实际 GUI 仍需现场验收。CI 旧版本仅临时合成 fixture；不引入历史包。首次安装保持原 add，Native 模式保持无副作用准备。

### P1：可审核的结构与匹配建议
渲染器沿用原始 OOXML 节点级写入和限额。analysis 增加 structure、partNames、suggestions、warnings、review_schema；只读结构限80项、候选限80项，原 legacy ID 优先于新增 ID。Word 普通正文行与主文档简单偶数列空白对，Excel 仅已有非合并空白目标；不扩大到任意覆盖。模型辅助通过 DSH 当前批准的模型显式复制材料、JSON导入草稿，UI 校验哈希及候选白名单，实际发布再次通过 server analyze + validateDefinitions 与 registry 锁。既有 schema1、字段定义格式与五工具保留。search.js 增加可解释词法回退，无向量模型、无新增依赖/外网调用，回退候选须用户确认。P2-P4 见 document-capability-roadmap.md。

### M1：声明版式与受控派生
Word styleProfile v1 从有界 OOXML 提取声明与有限继承估计，不测量坐标。全 profile 仅按需解析返回，registry schema1 仅保存小型 derivePolicy（整文件 SHA256 及批准区域原文 SHA256/名称/要求），列表计数。owner 管理接口发布策略，模型接口只读及按精确当前版本执行。derive 仅无字段填充的已注册 DOCX，审批位置全部显式单段替换；Python 独立验证候选、同格式 run、原文摘要，保持非目标标记与归档部件，质量报告不含新旧文本。字体清单探测可用性而非渲染实测。后续 PDF/几何/family/缓存见 layout-capability-roadmap.md。
