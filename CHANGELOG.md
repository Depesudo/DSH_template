# 变更记录

## 0.1.0-alpha.9 — 2026-12-08
三版本精确兼容矩阵，两类宿主明确区分，默认原生准备和选定官方 CLI、前置及重复版本校验、离线参数、回退兼容保护；工具参数收敛共同 schema 并严格校验。新增真实发布 Harness 三版本测试和最终交付门禁。未完成门禁不交付现场包。

## 0.1.0-alpha.8 — 2026-12-08
适配 DataElement DSH Desktop 0.15.0 / Harness 0.2.3-alpha.3。修正此前错误依赖 dsh.cmd 的安装架构：删除 CLI 搜索；install-offline.cmd 只校验并持久化完整离线套件；通过原生 Plugin Manager 的 install_bundle 或插件页本地绝对路径安装 TGZ。插件 engines.dsh 更新为 0.2.3-alpha.3，离线清单增加 Desktop 目标版本，Windows mock 验证不依赖任何外部 DSH CLI。真实桌面端断网安装仍待验收。

## 0.1.0-alpha.7 — 2026-12-08
修复 alpha.6 Windows Desktop CLI 未注册 PATH 导致无法安装的问题。默认 desktop、自动查找官方 CLI、允许手工指定路径、多个候选拒绝盲选、检查可见进程、显示实际版本、回退支持同参数。保留自包含、严格完整性及断网要求；新增无 PATH 和实际 CMD 的 Windows mock 回归，补充修复 Windows PowerShell 解析及目录迁移瞬时 EPERM，增加脚本语法检查、迁移重试回归；CI 与实机待验。

## 0.1.0-alpha.6 — 2026-12-08
修复 alpha.5 Windows 下载包丢失 12 个 npm/pnpm 隐藏文件的发布缺陷：启用 include-hidden-files、固定供应商隐藏文件哈希白名单、下载后校验清单及真实 CMD 预检；完整性失败打印分类差异；新增回归测试。旧 Windows ZIP 禁用。代码提交后需 CI 和 DSH 实机分别验收。

## 0.1.0-alpha.5 — 2026-12-08
实现 Windows x64 全自包含离线交付首批代码：官方私有 Node/npm/pnpm 和内嵌 Python 准备、构建清单及运行时完整性检查、自动 Python 定位、持久版本目录、安装/校验/诊断/管理/回退工具、CI 空 store 与 mock host 验证。修正 Windows 路径比较并增加回归。16项 Node、8项 Python、3种真实文件本地测试通过；Windows 完整构建及 DSH 实机尚待确认。Linux 仍是预装运行时开发预览。同步 ADR-0004 与文档。

## 0.1.0-alpha.4 — 2026-12-08
离线优先升级：新增 ADR-0003，完整离线可用为发布硬门槛；npm 依赖捆绑声明、同版本离线构建/验证/安装/管理启动及诊断工具；支持管理员预装 Python 或附带可迁移运行时；新增 `template_health`，Office 配置要求绝对解释器路径，CI 使用空 store 离线模拟安装并验证工具调用后才上传预览套件。15项 Node、8项 Python 测试和3种真实 Office 样本通过；当前容器无 registry、目标 Node/pnpm/DSH，完整依赖包与真实断网安装尚未验证。使用和更新文档同步修订。

## 0.1.0-alpha.3 — 2026-12-08
新增本地模板注册、分类、别名、用途及版本归档/回滚，附带本地浏览器管理工具（临时本机启动，无独立平台），上传和下载 API；新增受控 DOCX/XLSX/PPTX 文本字段识别/替换、可选 Python 路径、注册版本固定、输入与输出大小限制。12 项 Node、8 项 Python 单元和3种真实 Office 样本重读测试通过。浏览器点击验收和 DSH 实机仍待完成；PDF 仅复制，不保证复杂格式保真。同步更新架构、进度、使用、离线文档及 ADR-0002。ADR-0001 不变。

## 0.1.0-alpha.2 — 2026-12-08
范围与文档修订：暂缓 Agentic 模式和 RAGFlow 联动，未来是否接入待定。v0.3.0 改为本地模板元数据、规则匹配及字段校验增强；不新增外部依赖。新增 ADR-0001，更新方案、进度、手册和离线说明。核心实现与 alpha.1 相同，仍为开发预览。GitHub 授权已恢复。

## 0.1.0-alpha.1 — 2026-12-08
新增本地目录扫描、关键词过滤、模板详情与哈希、原样复制和文本填充；DSH 配置界面与工具适配源码；核心测试和中文文档。未完成 DSH 实机验证、Office 填充、资源历史和自动同步。GitHub 授权待补齐。
