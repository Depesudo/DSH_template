# 安装与操作手册（0.1.0-alpha.8 开发预览）

## 宿主要求

**已构建的 Windows x64 alpha.8 套件：** [下载 ZIP](https://github.com/Depesudo/DSH_template/actions/runs/48011747636/artifacts/16145069034)（67,709,268 bytes；SHA256 2212aa603707ff26e4dc0ad62dc43298ebfa4add0d1e5760fcef725c95446e42）。[CI 完整测试记录](https://github.com/Depesudo/DSH_template/actions/runs/48011747636)。实际下载 ZIP 已通过 CRC 检查，清单目标为 DSH Desktop 0.15.0 / Harness 0.2.3-alpha.3。真实桌面端 Plugin Manager 安装仍待现场验收。

- Windows x64
- DataElement DSH Desktop 0.15.0
- 内置 Harness 0.2.3-alpha.3
- 完全断网时自然语言交互需要 DSH 已配置本地模型；插件工具和文档处理不需要模型或互联网。

**重要：DSH Desktop 0.15.0 不提供外部 dsh.cmd 注册入口。不要查找 dsh.cmd，不要安装 npm 版 DSH。** alpha.7 及更早版本的 CLI 安装流程不适用于此桌面端。

## 1. 技术管理员：准备离线套件

1. 从项目 GitHub Actions 下载最新成功的 Windows x64 self-contained preview ZIP。
2. 解压完整目录，双击 tools/check-offline.cmd，确认清单和内置运行时检查通过。
3. 双击 tools/install-offline.cmd，确认来源可信并已备份 profile、模板目录和旧插件。
4. 脚本只将套件持久化到 %LOCALAPPDATA%\DSH-Template-Center\versions\0.1.0-alpha.8，不会安装插件、修改 profile、搜索 dsh.cmd 或联网下载依赖。
5. 记录脚本输出的本地包路径，默认是：
   %LOCALAPPDATA%\DSH-Template-Center\versions\0.1.0-alpha.8\plugin.tgz

## 2. 安装插件：使用 DSH Desktop 原生 Plugin Manager

**推荐严格离线方式：**

在 DSH Desktop 的标准 Agent 会话中发送：

“请调用内置 plugin_manager 工具执行 install_bundle。target 使用本地文件 C:\Users\qiao_\AppData\Local\DSH-Template-Center\versions\0.1.0-alpha.8\plugin.tgz，enabled=true。只从该本地绝对路径安装，不使用 npm 包名、Git URL 或网络源。若工具请求权限，请说明操作对象是本地 dsh-template-center 离线包；若返回 pendingBuilds，先展示待执行脚本名称和用途，等待我审阅批准。”

路径以安装脚本实际输出为准。plugin_manager 的安装操作可能要求 DSH Desktop 按提示请求一次权限批准；不要自动批准未知依赖脚本。

**界面备用方式：**

在 DSH Desktop 中打开 Settings → Plugin Management → Add Plugin，输入同一个本地绝对路径。Harness 官方插件管理器支持本地绝对路径安装。注意：该 UI 首次打开添加对话框可能进行 registry 可用性探测；在要求严格零外联的环境中，优先使用上面的 plugin_manager agent 工具方式。

如果安装结果为 restart-required，按 DSH Desktop 提示重启。不要用命令行绕过兼容性检查。

## 3. 配置与使用

在 DSH Desktop 的插件管理页启用 dsh-template-center，打开插件配置，只设置两个互不重叠的绝对目录：

- templateDir：例如 D:\DSH_TEMPLATE\templates
- outputDir：例如 D:\DSH_TEMPLATE\output
- pythonPath：留空，完整套件自动选择内置 Python。

调用 template_health，确认 core_ready=true、office_ready=true、python.source=bundled。

示例模板占位符：
- 主题：{{topic}}
- 日期：{{date}}
- 结论：{{decision}}

用户可以自然语言要求搜索模板、读取详情、生成文件。生成前通过 template_detail 获取 SHA256，template_generate 使用固定哈希；源文件不会被覆盖。Word/Excel/PPT 目前支持受控 OOXML 文本节点占位符填充；PDF 仅原样复制。

## 4. 本地管理工具

从持久版本目录双击 tools/start-admin.cmd。本地浏览器工具支持上传、分类、别名、用途、历史版本及回滚。它不是独立服务平台，不要把临时管理 URL 分享给其他设备。模板库和输出目录应使用本机可信位置。

## 5. 升级与回退

新版本先下载并验证完整套件，使用 install-offline.cmd 将其保存到新的版本目录。然后在 DSH Desktop Plugin Management 中确认移除旧版本并从新版本的 plugin.tgz 本地路径安装；不要覆盖旧持久目录。回退时双击 tools/rollback-offline.cmd，选择历史版本，脚本会校验并打印旧版本 TGZ 路径；实际移除当前插件、安装旧版本仍由 Plugin Manager 执行并经用户确认。

## 6. 排错

- 找不到 dsh.cmd：这是 DSH Desktop 0.15.0 的预期情况，不是安装缺件。
- Unsupported engine：检查 Desktop 是否为 0.15.0 / Harness 0.2.3-alpha.3；不要绕过。
- integrity verification failed：重新下载同一成功 CI 运行生成的完整 ZIP，在新目录完整解压，不编辑清单。
- pendingBuilds：先审阅构建脚本，未知脚本不批准。
- restart-required：按桌面端提示重启。
- 本地路径找不到：复制 install-offline.cmd 输出的绝对路径，不要手工拼写。
