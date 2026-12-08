# Windows 离线安装故障排查（alpha.5 / alpha.6 / alpha.7）

2026-12-08 现场反馈 install-offline.cmd 报 Offline kit integrity verification failed。实际下载 artifact 16132291717 校验确认：2779 个清单文件中 12 个缺失、0 个额外、0 个修改。缺失均为 npm/pnpm 隐藏文件或隐藏目录下文件。GitHub upload-artifact@v4 默认排除隐藏文件，上传前测试未发现。安装拒绝正确，不是现场 DSH 或权限问题。alpha.5 Windows ZIP 不再使用；alpha.6 保留严格哈希检查、增加差异详情、只发布审查过的隐藏文件并对下载产物再次验收。CI 及真实宿主测试仍须分别通过。

## alpha.6 现场新问题：找不到 dsh 命令

用户在 Windows x64 DeepSeek Harness Desktop 上通过完整性预检（Python 3.12.10），输入 desktop 后 Get-Command 报 CommandNotFoundException。官方桌面命令注册为可选项，旧脚本只查 PATH。当前 alpha.6 可通过桌面应用菜单“管理 dsh 命令”安装/修复内置命令，完全退出应用并新开终端重试；不安装 npm dsh。也可仅在当前 PowerShell 进程临时加入真实桌面 CLI 所在目录，再运行原安装 CMD。alpha.7 自动发现官方路径并支持 -DshCliPath（不得改动旧套件内文件）。严格检查宿主版本；不绕过。见 [官方说明](https://github.com/deepseek-ai/deepseek-harness/blob/master/apps/desktop/README.zh.md#内置命令运行时)。

## 首次失败先保留现场

1. 在完整解压后的原套件双击 tools/check-offline.cmd。记录最后输出是通过还是失败。
2. 保留 install-offline.cmd 的完整错误文字（包括第一处报错和上下文）；不要继续反复安装，不必重装系统 Node/Python 或打开外网。若已关闭窗口，可在确认备份及使用测试 profile 后重试一次，记录最早出现的错误。
3. 可选：从仓库 support/diagnose-install.cmd 单独下载只读诊断工具，放在套件目录之外，双击，输入解压目录路径。日志输出到 TEMP（套件外）；只读取 PowerShell 策略、DSH 命令解析、关键文件存在情况及 ZoneId，不安装、不更改系统策略、不执行 DSH。它不是完整性验证，也未在真实用户 Windows 环境验证。只分享必要错误行，遮盖用户名、内部地址、密钥等。**不要将诊断文件或日志添加到原套件内**，否则原清单会拒绝额外文件。

## 按具体错误定位

| 报错 | 排查方向 |
|---|---|
| PSSecurityException / UnauthorizedAccess / running scripts is disabled / 无法加载文件 | PowerShell 策略、下载区域标记、组织白名单/签名要求。走组织批准流程，不用 ExecutionPolicy Bypass，不全局放宽策略。 |
| Get-Command : 无法将 dsh 识别为... | 当前 CMD/PowerShell 无法找到 DSH CLI；应用能打开不等于 dsh 命令在 PATH。需要确认真实 DSH CLI 安装路径及宿主方式。 |
| Offline kit integrity verification failed / Private Node missing | 核对是否完整解压正确 Windows x64 自包含 ZIP、文件是否被安全软件隔离、是否误将日志或其他文件放进套件；按可信源重新校验，不编辑清单。 |
| Expected DSH 0.2.2-rc.3 | 记录真实 dsh --version 输出；不绕过兼容检查。 |
| DSH installation failed / EAI_AGAIN | 已到真实宿主安装阶段；需完整 DSH 报错，包括是否现有插件重复、内部 pnpm 是否仍尝试公网 registry。不要给隔离环境开放外网。 |
| Access denied / file in use / cannot create directory | 核对当前账户的 LOCALAPPDATA 可写性、安全软件、已存在的持久版本和文件占用；不强行提权或删除旧版本。 |

本次已定位 alpha.5 下载缺件；alpha.6 下载回验使用 CMD 预检。取得新版后请解压至全新目录，不与旧目录混合。若仍失败，提供 MISSING/EXTRA/MODIFIED 的差异明细。不同内容不能覆盖同版本持久目录，不能只替换某一脚本破坏清单。更新代码、测试、使用说明、进度及变更记录同步提交。
