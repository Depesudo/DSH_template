# Windows 安装排错（alpha.13.1）

## alpha.13.1 统一兼容矩阵（开发候选）

| 宿主 | 精确 Harness 版本 | 安装路径 |
|---|---|---|
| 官方 DeepSeek Harness Desktop | 0.2.2-rc.3、0.2.2-rc.5 | 原生插件页或所选应用内置 CLI |
| DataElement DSH Desktop 0.15.0 | 0.2.3-alpha.3 | 原生插件管理器，不借用其他产品的 CLI |
| 独立 Harness CLI/Web | 上述三个版本 | 非 desktop profile 的可信 CLI 或插件页 |

默认模式 1：解压 Windows 完整包，运行 check-offline.cmd 和 install-offline.cmd，选择 1，确认备份、来源可信及断外网。脚本只校验并持久化套件，输出本地 plugin.tgz 的绝对路径。打开实际目标应用，在侧栏“插件”→“添加插件”输入该路径（设置页可能是只读列表），或使用标准 Agent 的 plugin_manager install_bundle。不要输入 npm 包名/Git URL，不授权未知脚本或兼容豁免。宿主负责兼容检查、安装及启用。原生 UI 或已有 profile 可能探测 registry/需要已有依赖缓存，不宣称零外联；保持网络隔离。

模式 2：仅官方 Harness CLI。选择对应宿主和 profile；官方 Desktop 先初始化并完全退出。选择可信 launcher，严格核对版本，安装前再次检查，传入 --offline。两个宿主并存不自动代选。独立 CLI 可指定实际非 desktop profile 和可信绝对路径。未知版本（包括 rc.4、alpha.4）拒绝，不放宽版本范围。

所有版本保留原始可信套件于 %LOCALAPPDATA%/DSH-Template-Center/versions/<version>。不覆盖旧内容、不改系统 PATH、无需额外安装开发工具。回退时兼容声明不同的历史套件需另行审核。Agentic/RAGFlow 暂缓不变。

**发布门槛：** Windows/Linux 构建和下载复验、两类安装流程回归、实际发布的三个 Harness npm 运行时的离线 CLI 安装及真实 Cordis/native 工具注册执行均通过；compatibility-gate 成功前不发用户测试包。真实 Electron GUI、DataElement 原生插件安装、已有 profile 的隔离网络行为、配置 UI、Office/WPS 实际格式仍须现场验收，不能将 npm 宿主组件测试等同于真实桌面验证。

## alpha.11 管理入口故障

- 打开插件详情页而不是设置的只读列表；启用插件后重新加载桌面，选择「模板管理」。
- 管理接口 HTTP 403：仅宿主 owner 可访问，不要关闭认证或授予未知权限。
- HTTP 404/接口不可用：确认 alpha.11 已加载、桌面载体支持 Connection Fetch 通道。请保留完整日志；旧 start-admin.cmd 可作为显式备用，不自动开放任何端口。
- 目录已变化或版本冲突：刷新列表重新选择模板。不得绕过目录/版本检查。

## alpha.10 配置与目录故障

- 配置页未显示：确认安装的是 alpha.10，并在插件管理器打开 `dsh-template-center` 详情页；alpha.9 的配置 slot key 与 npm 包名不一致，升级后需重新加载桌面页面。
- 模板目录不存在：重新运行 alpha.10 的 `install-offline.cmd`，检查 `%LOCALAPPDATA%\\DSH-Template-Center\\templates` 和 `output`。不要手动编辑 manifest。
- `template_health` 显示空配置：alpha.10 对空旧配置回退默认目录并自动创建；检查健康结果中的 `storage.template_dir` 与 `storage.output_dir`。

## PowerShell 提示脚本未签名或执行策略阻止（alpha.13.1）

旧版 alpha.13 的 CMD 启动器没有给已验证的安装脚本指定进程级执行策略，因此 Windows RemoteSigned 等策略可能拒绝未签名的 install-offline.ps1。alpha.13.1 已修复：CMD 先用套件内置 Node 校验完整性，再以 `-NoProfile -ExecutionPolicy Bypass` 启动该次 PowerShell 进程；不会修改 LocalMachine、CurrentUser 或注册表中的执行策略。rollback-offline.cmd 同样处理。

若仍在使用旧 alpha.13，可在确认套件来自官方 GitHub 构建且已完整解压后，在套件根目录运行：
```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File ".\tools\install-offline.ps1"
```
这只影响该 PowerShell 进程，安装脚本启动后会先运行离线完整性校验。不要运行 `Set-ExecutionPolicy Unrestricted` 或修改机器级策略。若组织通过 MachinePolicy/UserPolicy 强制 AllSigned/Restricted，进程参数不能覆盖组策略；请交由 IT 按组织流程签署或批准脚本，不要尝试规避组策略。

## 历史故障及处理

- alpha.5 下载缺少 12 项隐藏文件：保留严格清单检查，不手动补文件或改清单。
- alpha.6/7 无 CLI：两类桌面应用不是同一宿主。DataElement 选择模式 1；官方 Harness 选择正确内置 launcher。
- alpha.7 要求 rc.3 而实际 CLI 是 rc.5：alpha.9 精确版本矩阵解决声明问题；三版本实际组件测试作为交付门禁。
- EAI_AGAIN：记录真实宿主完整安装日志，核对现有 profile 缓存，不开放外网。
- 未知版本拒绝：不申请版本豁免，保留 --version 输出交开发侧评估。
