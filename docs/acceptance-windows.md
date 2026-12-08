# Windows x64 实机验收（0.1.0-alpha.7 开发候选）

> **本次指定的 Windows x64 alpha.7 候选包（已通过 Windows 构建、模拟安装、下载回验）：** [下载 ZIP](https://github.com/Depesudo/DSH_template/actions/runs/48004857952/artifacts/16143500499)，约 67.7 MB；[Windows CI 记录](https://github.com/Depesudo/DSH_template/actions/runs/48004857952)。独立校验 2783 项全部匹配。真实 DSH Desktop 实机仍待验收。请使用此明确指定的候选包，不混合同版本其他构建，不下载源码或 Linux 包。


代码构建和自动测试由开发侧负责。alpha.5 Windows ZIP 已确认缺失 12 个隐藏文件，不再用于安装。alpha.7 必须等 [CI](https://github.com/Depesudo/DSH_template/actions/workflows/ci.yml?query=branch%3Afeat%2Ftemplate-center-0.1.0) 完整成功（包括上传后下载校验）才可用于现场验收。真实隔离网络、DSH 本体、Office/WPS 及本机安全策略仅现场能验证。以下先在独立测试 profile 操作，不在生产环境直接覆盖旧插件。Agentic/RAGFlow 暂缓。

## P0：最小现场验收

1. 确认 Windows x64、DSH 0.2.2-rc.3 已可运行。无需另装或卸载系统 Node/Python/npm/pnpm/Git。联网设备登录 GitHub 下载 [alpha.7 成功运行的 Windows x64 自包含预览 ZIP](https://github.com/Depesudo/DSH_template/actions/workflows/ci.yml?query=branch%3Afeat%2Ftemplate-center-0.1.0)。通过批准介质转拷，解压全部文件。确认来源可信。不要使用 Linux 或普通 TGZ。
2. 备份测试 profile、旧版与模板目录，按现场制度断开外网。双击 tools/check-offline.cmd，确认校验通过；双击 tools/install-offline.cmd，桌面端默认 desktop（先启动初始化，完成备份并完全退出应用），确认选中的是官方内置 CLI，再确认备份及离线；其他测试 profile 输入实际名称。记录安装结果及任何错误，不绕过安全限制。
3. 在 DSH 启用 dsh-template-center，设置独立目录，例如 D:\\DSH_TEMPLATE\\templates 与 D:\\DSH_TEMPLATE\\output；先创建模板目录，pythonPath 留空。可先复制持久安装目录中自带的 examples/templates/meeting.md（如果该目录未附带 examples，则创建一个 UTF-8 文本 meeting.md，内容为下例）到模板目录。执行 template_health，预期 core_ready=true、office_ready=true、python.source=bundled；network_required=false 是插件诊断，不是网络监控结果。断网自然语言调用须有本地模型；内网隔离场景可用批准的内网模型。无模型时先使用持久套件 tools/doctor.cmd 和管理工具检查本地能力。

```md
# 会议纪要
主题：{{topic}}
日期：{{date}}
结论：{{decision}}
```

4. 在 DSH 对话中输入“查找 meeting 会议纪要模板，使用模板工具填写 topic=离线验收、date=2026-12-08、decision=测试通过，生成新文件。”核对输出文件且原文件未变。再用脱敏 Word/Excel/PPT 样本分别测试单 run 文本占位符，检查原格式；PDF 只复制。优先保留首次失败现场。
5. 打开 %LOCALAPPDATA%\\DSH-Template-Center\\versions\\0.1.0-alpha.7\\tools\\start-admin.cmd，填同一模板目录，在本机浏览器打开终端显示的临时链接。上传脱敏模板、发布新版、历史回滚；检查 DSH 下次搜索能读取当前版本。不共享临时链接。
6. 关闭并重新启动 DSH；可将原始解压传输目录移走（保留持久版本目录及备份），再检查 template_health 与管理工具。升级/插件回退需另一经过验证的兼容完整套件，留待版本就绪，不强行测试旧开发版。正式发布前还需验证空依赖缓存、完全断外网及无外部连接尝试、真实 Office/WPS 格式保真和升级回退。若目标机本已有开发工具，不要为了测试卸载它们；报告实际条件即可。

### Windows 桌面端 CLI 识别（alpha.7）

桌面端用户在 profile 提示直接回车（默认 desktop）；安装器优先在常见安装目录、卸载注册表与 PATH 中查找官方内置 resources\\runtime\\cli\\bin\\dsh.cmd，显示选中的命令和 profile。找不到或存在多个安装时提示指定安装目录或 dsh.cmd 完整路径，不调用 npm 版 DSH，不修改用户/系统 PATH。安装器只检查可见的桌面端进程，不强制结束，必须自行从托盘完全退出。严格检查宿主 0.2.2-rc.3，并显示真实版本输出；其他版本另行适配。支持 PowerShell 参数 -DshCliPath，回退同样支持。见 [官方桌面端说明](https://github.com/deepseek-ai/deepseek-harness/blob/master/apps/desktop/README.zh.md#内置命令运行时)。上述为本版实现与模拟测试计划，真实 DSH 安装仍待现场。

## 安装异常

若 install-offline.cmd 报错，先保留具体错误并检查 check-offline.cmd 结果；参照 [Windows 安装排错](troubleshoot-install.md)，可用套件外独立只读诊断工具。不绕过执行策略或放开外网。

## 反馈格式

- Windows 版本/架构、DSH 版本、测试 profile（可脱敏）、离线状态（完全断网/仅内网）、已预装运行工具情况。
- 校验、安装、启用、template_health、文本生成、Office 生成、管理、重启各项结果：通过/失败/未测。
- 失败步骤、完整错误文字或截图（遮盖密钥、账户、内部数据及管理令牌）。可先只反馈步骤 1–3；首次失败即停止，开发侧定位修复。

未经现场验收不标记正式稳定版，不向公开 GitHub 上传企业真实模板、生成文件、凭据或内部地址。
