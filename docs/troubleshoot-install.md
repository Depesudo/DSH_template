# Windows 离线安装排错（alpha.8）

## 宿主适配结论

用户提供的程序属性：
- 文件：C:\Program Files\DSH Desktop\DSH Desktop.exe
- ProductName：DSH Desktop
- CompanyName：DataElement
- ProductVersion：0.15.0.0

DataElement DSH Desktop v0.15.0 内置 Harness 0.2.3-alpha.3，且没有移植外部 dsh 命令注册。因此找不到 dsh.cmd 是预期行为。alpha.7 及更早版本的 CLI 安装方案不适用；alpha.7 的 engines.dsh=0.2.2-rc.3 也与该宿主不匹配。不要继续使用 alpha.7，不要安装 npm 版 DSH，不要手动创建 dsh.cmd 或修改 PATH。

## alpha.8 正确安装路径

1. tools/check-offline.cmd 校验完整离线套件。
2. tools/install-offline.cmd 只把套件持久化并输出 plugin.tgz 本地绝对路径，不安装到 DSH。
3. 在 DSH Desktop 0.15.0 中使用原生 Plugin Manager：
   - 优先标准 Agent 的内置 plugin_manager 工具，action=install_bundle、target=本地 TGZ 绝对路径、enabled=true。这条路径直接检查本地包，不需要 npm registry。
   - 备用 UI：Settings → Plugin Management → Add Plugin，输入同一绝对路径。首次打开 UI 对话框可能进行 registry 探测。
4. 若提示 restart-required，按桌面端提示重启；若 Unsupported engine，确认 Harness 0.2.3-alpha.3，不绕过版本检查。

## 常见错误

| 错误 | 处理 |
|---|---|
| dsh.cmd not found / Get-Command dsh | alpha.7 及之前安装器错误地要求外部 CLI；DSH Desktop 0.15.0 不提供此外部命令。停止安装，改用 alpha.8 原生 Plugin Manager。 |
| Unsupported engine | alpha.8 目标 DSH Desktop 0.15.0 / Harness 0.2.3-alpha.3；其他版本需单独适配 |
| Offline kit integrity verification failed | 新目录完整解压原 ZIP，检查 missing/extra/modified 明细；不要修改清单 |
| Local path not found | 使用 install-offline.cmd 输出的完整 plugin.tgz 路径 |
| pendingBuilds | 审阅脚本名称与用途，只批准明确理解的脚本 |
| restart-required | 按 DSH Desktop 提示重启 |
| DSH UI local install cannot reach registry | 严格离线时改用内置 plugin_manager agent 工具的本地绝对路径安装 |

## 需要反馈给开发侧

提供步骤、完整错误、Plugin Manager 安装日志、Desktop ProductVersion 与 Harness 版本。遮盖用户目录、密钥、企业模板内容。不要开放外网或绕过安全检查。
