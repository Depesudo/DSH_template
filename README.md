# DSH Template Center

当前开发版本 0.1.0-alpha.14。DSH 企业模板中心提供本地模板搜索、详情、生成、上传、智能解析、通用 Skill、批量新增、批量版本替换、版本历史与回退；不建设独立平台。全自包含 Windows x64 套件自带 Node/npm/pnpm/Python，宿主和断网模型独立准备。

## 插件内模板管理

安装启用后，在 DSH 左栏「插件」→「已安装」→ `dsh-template-center` 详情页进入「企业模板中心 / 模板管理」。直接搜索、筛选、上传、分类、编辑用途与别名、发布新版本、下载和回退；「运行配置」用于配置目录。通过宿主认证 Connection 通道操作当前模板库，无需启动 CMD 或独立管理服务。原 start-admin.cmd 作为兼容备用入口。仅已认证所有者可调用管理接口，不新增面向模型的写入工具。

## alpha.14 统一兼容矩阵（开发候选）

| 宿主 | 精确 Harness 版本 | 安装路径 |
|---|---|---|
| 官方 DeepSeek Harness Desktop | 0.2.2-rc.3、0.2.2-rc.5 | 原生插件页或所选应用内置 CLI |
| DataElement DSH Desktop 0.15.0 | 0.2.3-alpha.3 | 原生插件管理器，不借用其他产品的 CLI |
| 独立 Harness CLI/Web | 上述三个版本 | 非 desktop profile 的可信 CLI 或插件页 |

默认模式 1：解压 Windows 完整包，运行 check-offline.cmd 和 install-offline.cmd，选择 1，确认备份、来源可信及断外网。脚本只校验并持久化套件，输出本地 plugin.tgz 的绝对路径。打开实际目标应用，在侧栏“插件”→“添加插件”输入该路径（设置页可能是只读列表），或使用标准 Agent 的 plugin_manager install_bundle。不要输入 npm 包名/Git URL，不授权未知脚本或兼容豁免。宿主负责兼容检查、安装及启用。原生 UI 或已有 profile 可能探测 registry/需要已有依赖缓存，不宣称零外联；保持网络隔离。

模式 2：仅官方 Harness CLI。选择对应宿主和 profile；官方 Desktop 先初始化并完全退出。选择可信 launcher，严格核对版本，安装前再次检查，传入 --offline。两个宿主并存不自动代选。独立 CLI 可指定实际非 desktop profile 和可信绝对路径。未知版本（包括 rc.4、alpha.4）拒绝，不放宽版本范围。

所有版本保留原始可信套件于 %LOCALAPPDATA%/DSH-Template-Center/versions/<version>。不覆盖旧内容、不改系统 PATH、无需额外安装开发工具。回退时兼容声明不同的历史套件需另行审核。Agentic/RAGFlow 暂缓不变。

**发布门槛：** Windows/Linux 构建和下载复验、两类安装流程回归、实际发布的三个 Harness npm 运行时的离线 CLI 安装及真实 Cordis/native 工具注册执行均通过；compatibility-gate 成功前不发用户测试包。真实 Electron GUI、DataElement 原生插件安装、已有 profile 的隔离网络行为、配置 UI、Office/WPS 实际格式仍须现场验收，不能将 npm 宿主组件测试等同于真实桌面验证。

[查看构建与兼容门禁](https://github.com/Depesudo/DSH_template/actions)。旧版 alpha.7/8 不用于本次统一兼容验收。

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
| [ADR-0006](docs/decisions/ADR-0006.md) | 三版本兼容矩阵和门禁 |
| [ADR-0007](docs/decisions/ADR-0007.md) | 配置页注册身份与默认模板存储目录 |
| [变更记录](CHANGELOG.md) | 版本历史 |

公开仓库只存代码、文档和虚构示例；禁止提交企业真实模板、凭据、内网地址及生成文件。
