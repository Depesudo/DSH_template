# DSH Template Center

DSH 企业模板中心，当前开发版本 0.1.0-alpha.8。插件提供模板搜索、详情、生成工具及本地管理工具，不建设独立管理平台。

**宿主适配：** DataElement DSH Desktop 0.15.0，内置 DeepSeek Harness 0.2.3-alpha.3。该桌面端没有外部 dsh.cmd 注册入口；不要寻找 dsh.cmd，也不要安装 npm 版 DSH。插件由 DSH Desktop 原生 Plugin Manager 从本地 TGZ 安装。

**离线交付：** Windows x64 完整套件自带插件侧 Node/npm/pnpm/Python、依赖、渲染、校验、诊断和管理工具。目标机无需另装开发工具或修改 PATH。DSH Desktop 和完全断网时使用的本地模型是独立前提。严格零外联安装优先使用内置 agent 的 plugin_manager.install_bundle 本地路径方式；Plugin Manager UI 首次打开添加对话框可能探测 registry。

**Agentic 模式及 RAGFlow 联动暂缓接入，未来是否接入待定**（ADR-0001）。

## 快速开始

**已构建的 Windows x64 alpha.8 套件：** [下载 ZIP](https://github.com/Depesudo/DSH_template/actions/runs/48011747636/artifacts/16145069034)（67,709,268 bytes；SHA256 2212aa603707ff26e4dc0ad62dc43298ebfa4add0d1e5760fcef725c95446e42）。[CI 完整测试记录](https://github.com/Depesudo/DSH_template/actions/runs/48011747636)。实际下载 ZIP 已通过 CRC 检查，清单目标为 DSH Desktop 0.15.0 / Harness 0.2.3-alpha.3。真实桌面端 Plugin Manager 安装仍待现场验收。

1. 在 GitHub Actions 选择最新成功的 Windows x64 self-contained preview，下载 ZIP。alpha.7 及更早 Windows 包不适配 DSH Desktop 0.15.0，不要继续使用。
2. 解压后双击 tools/check-offline.cmd，再双击 tools/install-offline.cmd。该脚本只校验并持久化离线套件，不会调用 dsh.cmd 或修改 DSH profile。
3. 在 DSH Desktop 0.15.0 的标准 Agent 会话中，请求内置 plugin_manager 工具执行 install_bundle，target 为脚本输出的本地 plugin.tgz 绝对路径，enabled=true。不要使用 npm 包名或 Git URL。按 DSH 提示批准该本地安装；若出现 pendingBuilds，先审阅脚本再决定是否批准。
4. 若 agent 工具不可用，可在 Settings → Plugin Management → Add Plugin 输入同一绝对路径。该 UI 首次打开可能探测 registry；严格零外联时使用 agent 工具。
5. 若 Plugin Manager 返回 restart-required，按桌面端提示重启。启用插件并配置互不重叠的 templateDir/outputDir，pythonPath 留空，执行 template_health。
6. 从持久版本目录运行 tools/start-admin.cmd 管理模板。

| 文档 | 说明 |
|---|---|
| [开发方案与版本路线](docs/architecture.md) | 架构、版本、验收门槛 |
| [开发进度与测试](docs/progress.md) | 实际完成、测试与阻塞 |
| [操作手册](docs/user-guide.md) | 安装、管理、生成与排错 |
| [Windows 实机验收清单](docs/acceptance-windows.md) | 普通用户现场测试 |
| [Windows 安装排错](docs/troubleshoot-install.md) | 常见安装问题 |
| [更新及离线部署](docs/update-offline.md) | 构建、安装、升级和回退 |
| [ADR-0001](docs/decisions/ADR-0001.md) | Agentic/RAGFlow 暂缓接入 |
| [ADR-0004](docs/decisions/ADR-0004.md) | 全自包含离线交付 |
| [ADR-0005](docs/decisions/ADR-0005.md) | DSH Desktop 原生 Plugin Manager 适配 |
| [变更记录](CHANGELOG.md) | 版本历史 |

公开仓库只存代码、文档和虚构示例；禁止提交企业真实模板、凭据、内网地址及生成文件。
