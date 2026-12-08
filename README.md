# DSH Template Center

DSH 企业模板中心，当前版本 `0.1.0-alpha.3`（开发预览，尚未完成 DSH 实机验收）。不建设独立管理平台。插件提供搜索、详情、生成工具；随包附带本地浏览器管理工具，支持上传、分类、别名、版本归档与回滚。普通用户使用 DSH 对话，管理员维护模板，无需操作 Git。

## 快速开始

1. 技术管理员创建独立的模板目录和输出目录，解压源码；使用目标 Node.js >=24.9.0、DSH 0.2.2-rc.3。`npm test`、`python test/office_test.py`、`npm pack`。
2. 按[使用手册](docs/user-guide.md)安装插件并配置 `templateDir`、`outputDir`；如需 Office 字段填充，配置 Python 3.10+ 可执行文件路径（无需 pip 依赖）。
3. 在源码或已解压的插件包目录中运行 `npm run admin -- "D:\DSH_TEMPLATE\templates"`；打开命令显示的本地管理链接，上传模板后关闭工具。
4. 在 DSH 对话中查找模板并按 `{{field}}` 填写内容。也可继续使用已有文件夹直读模板。PDF 仅原样复制。

| 文档 | 说明 |
|---|---|
| [开发方案与版本路线](docs/architecture.md) | 模块架构、后续版本、验收门槛 |
| [开发进度与测试](docs/progress.md) | 实际完成、测试和阻塞 |
| [操作手册](docs/user-guide.md) | 安装、管理、生成与排错 |
| [更新及离线部署](docs/update-offline.md) | 更新、备份、未来管线及离线限制 |
| [ADR-0001](docs/decisions/ADR-0001.md) | Agentic/RAGFlow 暂缓接入，未来待定 |
| [ADR-0002](docs/decisions/ADR-0002.md) | 本地管理工具、可选 Office 渲染器 |
| [变更记录](CHANGELOG.md) | 每版本历史 |

仅支持可信本地单用户管理场景，禁止开放本地工具至局域网或公网。公开仓库仅存代码和虚构示例；真实企业模板、凭据、输出文件不得上传。Agentic、RAGFlow 均不接入，也不作为后续版本的前置依赖。
