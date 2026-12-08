# Windows x64 实机验收（0.1.0-alpha.8 开发候选）

代码构建、核心测试和模拟安装由开发侧负责。现场验收宿主为 DataElement DSH Desktop 0.15.0 / Harness 0.2.3-alpha.3。alpha.7 及更早 Windows 安装包的 dsh.cmd CLI 方案不适用于此宿主，不要继续使用。

## P0：首次离线安装

**已构建的 Windows x64 alpha.8 套件：** [下载 ZIP](https://github.com/Depesudo/DSH_template/actions/runs/48011747636/artifacts/16145069034)（67,709,268 bytes；SHA256 2212aa603707ff26e4dc0ad62dc43298ebfa4add0d1e5760fcef725c95446e42）。[CI 完整测试记录](https://github.com/Depesudo/DSH_template/actions/runs/48011747636)。实际下载 ZIP 已通过 CRC 检查，清单目标为 DSH Desktop 0.15.0 / Harness 0.2.3-alpha.3。真实桌面端 Plugin Manager 安装仍待现场验收。

1. 确认 Windows x64，DSH Desktop 0.15.0 可正常启动。完全断网时若要自然语言对话，需已有本地模型。
2. 从最新成功的 GitHub Actions 运行下载 Windows x64 self-contained preview ZIP。解压到全新目录，不混合旧版本。
3. 双击 tools/check-offline.cmd，确认 integrity OK、目标 Harness 0.2.3-alpha.3、内置 Python 3.12.10。
4. 双击 tools/install-offline.cmd，确认来源可信且已备份。注意：该脚本只把完整套件复制到 %LOCALAPPDATA%\DSH-Template-Center\versions\0.1.0-alpha.8，不调用 dsh.cmd、不修改 profile，也不直接安装插件。记录输出的 plugin.tgz 绝对路径。
5. 在 DSH Desktop 的标准 Agent 会话请求内置 plugin_manager 工具执行 install_bundle，target 为上述本地 plugin.tgz 路径，enabled=true。仅使用本地路径，不用 npm 包名/Git URL。按桌面端提示批准该本地安装；如返回 pendingBuilds，先审阅脚本。若安装结果为 restart-required，按提示重启。
6. 如果 agent 工具不可用，可打开 Settings → Plugin Management → Add Plugin，输入同一绝对路径。该 UI 可能在首次打开时探测 registry；严格零外联环境优先使用 agent 工具。
7. 启用插件，设置独立的 templateDir/outputDir，pythonPath 留空。调用 template_health，确认 core_ready=true、office_ready=true、python.source=bundled。
8. 搜索示例 Markdown 模板或建立 UTF-8 测试模板，生成文件并核对源文件不变。随后用脱敏 DOCX/XLSX/PPTX 测试占位符填充，PDF 只复制。
9. 双击持久版本目录中的 tools/start-admin.cmd，验证上传、分类、版本更新、回滚。关闭并重新启动 DSH Desktop，确认插件仍可用。移走原始传输目录后再次执行本地 doctor/verify。

## P1：格式和运维

- 使用企业脱敏 Word、Excel、PPT 模板在 Office/WPS 中检查布局、公式、字体、页眉页脚和分页；不以 OOXML 重读代替视觉验收。
- 通过 Plugin Manager 验证升级和回退。保留旧套件与模板数据，不能直接覆盖持久版本目录。
- 完全断网时检查插件安装、模板管理、渲染均不需要 registry 或外部下载。若使用 UI 添加插件，注意首次打开时可能探测 registry；严格零外联使用内置 plugin_manager agent 工具。

## 反馈格式

- Windows 版本/架构、DSH Desktop ProductVersion、Harness 版本、是否完全断网、是否已配置本地模型。
- 套件校验、准备、Plugin Manager 安装、启用、template_health、Markdown、Office、管理界面、重启、升级/回退各项结果。
- 提供失败步骤及完整错误/Plugin Manager 日志，遮盖用户名、密钥、企业文件内容和内部地址。
