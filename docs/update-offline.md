# 更新与全自包含离线部署（0.1.0-alpha.8 开发预览）

按 ADR-0003/0004，Windows x64 完整套件自带插件侧 Node/npm/pnpm/Python、依赖、渲染、管理、校验和诊断工具。目标机无需额外安装开发工具或修改 PATH。当前桌面宿主适配见 ADR-0005：DataElement DSH Desktop 0.15.0 / Harness 0.2.3-alpha.3。DSH Desktop 本体、系统运行库、授权及断网模型是独立前提。Agentic/RAGFlow 暂缓。

## 已构建的 Windows x64 候选包

**已构建的 Windows x64 alpha.8 套件：** [下载 ZIP](https://github.com/Depesudo/DSH_template/actions/runs/48011747636/artifacts/16145069034)（67,709,268 bytes；SHA256 2212aa603707ff26e4dc0ad62dc43298ebfa4add0d1e5760fcef725c95446e42）。[CI 完整测试记录](https://github.com/Depesudo/DSH_template/actions/runs/48011747636)。实际下载 ZIP 已通过 CRC 检查，清单目标为 DSH Desktop 0.15.0 / Harness 0.2.3-alpha.3。真实桌面端 Plugin Manager 安装仍待现场验收。

## 1. 联网构建（技术管理员）

联网 Windows x64 构建机准备 Node 24.9.0、pnpm 11.28.5、官方 Python 3.12.10 embeddable 运行时及依赖。按以下步骤构建：

```powershell
git clone --branch feat/template-center-0.1.0 https://github.com/Depesudo/DSH_template.git
cd DSH_template
npm install -g pnpm@11.28.5 --ignore-scripts --no-audit --no-fund
.\tools\prepare-windows-runtime.ps1
$r = Join-Path $PWD 'dist\windows-runtime'
npm run offline:build -- --node-dir "$r\node-v24.9.0-win-x64" --python-dir "$r\python" --runtime-record "$r\runtime-provenance.json" --out dist/offline-kit
```

构建管线执行依赖捆绑、Node/Python/Office 测试、空 pnpm store 离线安装、插件工具调用、隐藏文件清单和上传后下载回验。只从完整成功的 Actions 运行下载 Windows x64 self-contained preview；Linux 当前仍是预装运行时预览。不要把普通 TGZ 或源码 ZIP 当作完整离线套件。

## 2. 目标机准备与安装

1. 将完整 ZIP 解压到新目录，双击 tools/check-offline.cmd。
2. 双击 tools/install-offline.cmd，确认来源可信和已备份。它只复制/校验套件到 %LOCALAPPDATA%\DSH-Template-Center\versions\<version>，输出本地 plugin.tgz 路径；不调用 dsh.cmd、不修改 DSH profile、不直接安装插件。
3. 在 DSH Desktop 0.15.0 标准 Agent 会话使用内置 plugin_manager 工具执行 install_bundle，target 为该本地绝对路径，enabled=true。该操作不需要 npm registry；按 DSH 提示批准插件管理操作。若出现 pendingBuilds，先审阅再决定。
4. 若 agent 工具不可用，备用入口为 Settings → Plugin Management → Add Plugin，输入本地绝对路径。该 UI 首次打开可能进行 registry 探测，严格零外联时优先 agent 工具方式。
5. 安装后按需重启，启用插件、配置 templateDir/outputDir，pythonPath 留空，运行 template_health。
6. 成功验收后可移除原始传输 ZIP/解压目录，但必须保留持久版本目录。

## 3. 本地管理和更新

管理员从持久版本目录双击 tools/start-admin.cmd，上传/更新模板。模板文件更新不需要重新安装插件。管理数据保存在模板目录下的隐藏 .template-center 目录；备份时须包含它。

## 4. 插件升级与回退

下载并校验新版完整套件，运行其 install-offline.cmd 准备新版本，保留旧版本目录。然后通过 DSH Desktop Plugin Management 确认移除旧版本，再安装新版本 TGZ；不要覆盖旧持久目录。回退时双击 tools/rollback-offline.cmd，选择已保留版本，脚本校验并打印旧 TGZ 路径；实际移除当前插件、安装旧版本仍由 Plugin Manager 执行并需用户确认。不要自动删除历史套件或模板数据。

## 5. 严格离线注意事项

内置 plugin_manager 工具对本地绝对路径执行 inspect/install，不需要 registry。插件页 UI 添加插件接受本地绝对路径，但首次打开可能探测 npm registry；如果现场要求零外联，使用 agent 工具方式。插件及配套运行工具本身不联网。断网自然语言对话需本地模型。所有新功能都必须同步离线实现、测试和文档。
