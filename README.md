# DSH Template Center

> **本次指定的 Windows x64 alpha.7 候选包（已通过 Windows 构建、模拟安装、下载回验）：** [下载 ZIP](https://github.com/Depesudo/DSH_template/actions/runs/48004857952/artifacts/16143500499)，约 67.7 MB；[Windows CI 记录](https://github.com/Depesudo/DSH_template/actions/runs/48004857952)。独立校验 2783 项全部匹配。真实 DSH Desktop 实机仍待验收。请使用此明确指定的候选包，不混合同版本其他构建，不下载源码或 Linux 包。


DSH 企业模板中心，当前版本 `0.1.0-alpha.7`（开发预览，尚未完成 DSH 实机验收）。不建设独立管理平台。插件提供搜索、详情、生成工具；随包附带本地浏览器管理工具，支持上传、分类、别名、版本归档与回滚。普通用户使用 DSH 对话，管理员维护模板，无需操作 Git。

## 快速开始

**离线优先：** 整个插件和配套工具必须离线运行、同步版本发布。已支持功能不依赖外部服务；[ADR-0004](docs/decisions/ADR-0004.md) 要求完整 Windows x64 套件自带插件侧 Node、npm、pnpm、Python；目标机仅需兼容且可运行的 DSH、受支持 OS、系统 PowerShell 和浏览器。完全断网自然语言模型独立部署。当前是开发预览，alpha.5 下载 ZIP 因上传过滤隐藏文件缺失 12 项，已撤回使用建议。alpha.6 修复分发管线，现场完整性及内嵌 Python 检查已通过，但未找到桌面端 CLI。alpha.7 增加默认 desktop、自动发现及路径选择；仅在新 CI 完整成功后使用，真实 DSH 实机仍待验收。Linux 当前只提供预装运行时预览。

**候选套件：** [在 GitHub Actions 查找 alpha.7 成功运行](https://github.com/Depesudo/DSH_template/actions/workflows/ci.yml?query=branch%3Afeat%2Ftemplate-center-0.1.0)，选择 Windows x64 self-contained preview。不要继续使用 alpha.5 Windows ZIP。详见 [实机验收清单](docs/acceptance-windows.md)。

1. 如需从源码重新构建，技术管理员在联网 Windows x64 电脑运行 `tools/prepare-windows-runtime.ps1` 后按[离线构建与安装](docs/update-offline.md)运行 `npm run offline:build`；管线只有捆绑依赖检查和空 store 离线安装/调用通过后才交付套件。
2. 将整套目录转拷到离线电脑；Windows 双击 `tools/install-offline.cmd`（桌面端 profile 直接回车），Linux 执行 `sh tools/install-offline.sh` 并传 profile。Windows 完整包自动绑定 Python，仅配置模板和输出目录；Linux 预览仍配置本机 Python，使用 `template_health` 确认本地能力。
3. 双击持久版本目录中的 `tools/start-admin.cmd` 或 Linux `sh tools/start-admin.sh`，在本机浏览器维护模板；不需要独立管理平台或在线浏览器资源。
4. DSH 对话使用 `{{field}}` 占位符生成文档。PDF 仅原样复制。安装及工具说明见[使用手册](docs/user-guide.md)。当前版本仍为开发预览，真实 DSH 完全断网验收待完成；普通 npm pack 不应被称为完整离线套件。

| 文档 | 说明 |
|---|---|
| [开发方案与版本路线](docs/architecture.md) | 模块架构、后续版本、验收门槛 |
| [开发进度与测试](docs/progress.md) | 实际完成、测试和阻塞 |
| [Windows 安装排错](docs/troubleshoot-install.md) | 实机报错诊断（含独立只读工具） |
| [Windows 实机验收清单](docs/acceptance-windows.md) | 普通用户验收步骤、结果记录 |
| [操作手册](docs/user-guide.md) | 安装、管理、生成与排错 |
| [更新及离线部署](docs/update-offline.md) | 更新、备份、未来管线及离线限制 |
| [ADR-0001](docs/decisions/ADR-0001.md) | Agentic/RAGFlow 暂缓接入，未来待定 |
| [ADR-0002](docs/decisions/ADR-0002.md) | 本地管理工具、可选 Office 渲染器 |
| [ADR-0003](docs/decisions/ADR-0003.md) | 完整离线可用是强制发布条件 |
| [ADR-0004](docs/decisions/ADR-0004.md) | 全自包含离线套件决策与验收 |
| [变更记录](CHANGELOG.md) | 每版本历史 |

仅支持可信本地单用户管理场景，禁止开放本地工具至局域网或公网。公开仓库仅存代码和虚构示例；真实企业模板、凭据、输出文件不得上传。Agentic、RAGFlow 均不接入，也不作为后续版本的前置依赖。
