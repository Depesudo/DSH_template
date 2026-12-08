# Windows 离线安装故障排查（alpha.5）

2026-12-08 收到现场反馈：双击 tools/install-offline.cmd 报错。尚未取得错误原文，根因未确认。既有 CI 成功仅证明模拟 DSH 与私有运行时、空缓存依赖安装通过；没有验证实际用户的 CMD 双击入口、下载文件 Zone.Identifier、企业执行策略、真实 DSH 位置和宿主安装流程。本次不改变原 alpha.5 安装包、插件版本或清单，也不宣称故障修复。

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

待取得日志后定位具体故障，新增针对性回归测试（包含真实 CMD 入口）并按需要发布新版本完整套件。不同内容不能覆盖同版本持久目录，不能只替换某一脚本破坏清单。更新代码、测试、使用说明、进度及变更记录同步提交。
