# DSH Template Center

DSH 企业模板中心，当前版本 `0.1.0-alpha.4`（开发预览，尚未完成 DSH 实机验收）。不建设独立管理平台。插件提供搜索、详情、生成工具；随包附带本地浏览器管理工具，支持上传、分类、别名、版本归档与回滚。普通用户使用 DSH 对话，管理员维护模板，无需操作 Git。

## 最新交付要求（待实现）

按 [ADR-0004](docs/decisions/ADR-0004.md)，下一版优先完整自包含离线套件，目标机无需额外安装或配置 Node/Python/npm/pnpm/Git/pip；仅以已可运行的兼容 DSH、受支持 OS 和本机浏览器为前提。以下仍是 alpha.4 当前操作，尚不满足该标准。

## 快速开始

**离线优先：** 整个插件和配套工具必须离线运行、同步版本发布。已支持功能不依赖外部服务；DSH/Node 与自然语言模型需独立预置。目标机无 Python 时使用含可迁移 Python 运行时的套件，不在目标机下载依赖。

1. 技术管理员在同 OS/架构的联网设备按[离线构建与安装](docs/update-offline.md)运行 `npm run offline:build`（先准备 pnpm、Python，填写构建参数）；管线只有捆绑依赖检查和空 store 离线安装/调用通过后才交付套件。
2. 将整套目录转拷到离线电脑；Windows 双击 `tools/install-offline.cmd`，Linux 执行 `sh tools/install-offline.sh` 并传 profile。按预检配置目录及 Python，使用 `template_health` 确认本地能力。
3. 双击 `tools/start-admin.cmd` 或 Linux `sh tools/start-admin.sh`，在本机浏览器维护模板；不需要独立管理平台或在线浏览器资源。
4. DSH 对话使用 `{{field}}` 占位符生成文档。PDF 仅原样复制。安装及工具说明见[使用手册](docs/user-guide.md)。当前版本仍为开发预览，真实 DSH 完全断网验收待完成；普通 npm pack 不应被称为完整离线套件。

| 文档 | 说明 |
|---|---|
| [开发方案与版本路线](docs/architecture.md) | 模块架构、后续版本、验收门槛 |
| [开发进度与测试](docs/progress.md) | 实际完成、测试和阻塞 |
| [操作手册](docs/user-guide.md) | 安装、管理、生成与排错 |
| [更新及离线部署](docs/update-offline.md) | 更新、备份、未来管线及离线限制 |
| [ADR-0001](docs/decisions/ADR-0001.md) | Agentic/RAGFlow 暂缓接入，未来待定 |
| [ADR-0002](docs/decisions/ADR-0002.md) | 本地管理工具、可选 Office 渲染器 |
| [ADR-0003](docs/decisions/ADR-0003.md) | 完整离线可用是强制发布条件 |
| [ADR-0004](docs/decisions/ADR-0004.md) | 自包含离线套件设计与验收标准（待实现） |
| [变更记录](CHANGELOG.md) | 每版本历史 |

仅支持可信本地单用户管理场景，禁止开放本地工具至局域网或公网。公开仓库仅存代码和虚构示例；真实企业模板、凭据、输出文件不得上传。Agentic、RAGFlow 均不接入，也不作为后续版本的前置依赖。
