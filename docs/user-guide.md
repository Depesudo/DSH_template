# 安装与操作手册（0.1.0-alpha.7 开发预览）

> **本次指定的 Windows x64 alpha.7 候选包（已通过 Windows 构建、模拟安装、下载回验）：** [下载 ZIP](https://github.com/Depesudo/DSH_template/actions/runs/48004857952/artifacts/16143500499)，约 67.7 MB；[Windows CI 记录](https://github.com/Depesudo/DSH_template/actions/runs/48004857952)。独立校验 2783 项全部匹配。真实 DSH Desktop 实机仍待验收。请使用此明确指定的候选包，不混合同版本其他构建，不下载源码或 Linux 包。


不需要 RAGFlow、Agentic 或独立管理平台。普通用户在 DSH 对话中使用模板；管理员使用随包附带的本地管理工具维护模板。

## 1. 技术管理员：安装与配置

适配 DSH `0.2.2-rc.3`。Windows x64 完整套件自带私有 Node/npm/pnpm/Python，不需目标机另装开发工具。已可运行的 DSH、Windows PowerShell、浏览器为前提；本地模型另行准备。当前 alpha.7 为开发预览，alpha.5 Windows ZIP 缺失隐藏文件，禁止继续安装。alpha.7 仅从 [成功的 Actions 运行](https://github.com/Depesudo/DSH_template/actions/workflows/ci.yml?query=branch%3Afeat%2Ftemplate-center-0.1.0) 获取经过下载后二次校验的候选包，再按 [实机验收清单](acceptance-windows.md) 操作，无需自行构建。真实 DSH 断网验收待确认。详见[离线构建与安装](update-offline.md)。

取得通过 CI 的完整套件，断网并备份 profile/旧版/模板根目录，双击 `tools/check-offline.cmd` 后双击 `tools/install-offline.cmd`，输入实际 profile 并确认。安装程序将完整套件保存在 `%LOCALAPPDATA%\DSH-Template-Center\versions\<version>`。在 DSH 中启用后配置：

| 配置 | 示例 | 说明 |
|---|---|---|
| templateDir | D:\DSH_TEMPLATE\templates | 原模板及注册库 |
| outputDir | D:\DSH_TEMPLATE\output | 生成结果，独立于模板目录 |
| pythonPath | 留空 | 完整 Windows 包自动内嵌；仅开发包/ Linux 预览配置本地绝对路径 |

执行 `template_health`：完整包需 `core_ready=true`、`office_ready=true`、`python.source=bundled`。保留持久版本目录，验证后可移除传输 ZIP/解压目录。Linux 仍需预装 Node/Python，不是全自包含包。不要绕过版本或完整性检查。

### Windows 桌面端 CLI 识别（alpha.7）

桌面端用户在 profile 提示直接回车（默认 desktop）；安装器优先在常见安装目录、卸载注册表与 PATH 中查找官方内置 resources\\runtime\\cli\\bin\\dsh.cmd，显示选中的命令和 profile。找不到或存在多个安装时提示指定安装目录或 dsh.cmd 完整路径，不调用 npm 版 DSH，不修改用户/系统 PATH。安装器只检查可见的桌面端进程，不强制结束，必须自行从托盘完全退出。严格检查宿主 0.2.2-rc.3，并显示真实版本输出；其他版本另行适配。支持 PowerShell 参数 -DshCliPath，回退同样支持。见 [官方桌面端说明](https://github.com/deepseek-ai/deepseek-harness/blob/master/apps/desktop/README.zh.md#内置命令运行时)。上述为本版实现与模拟测试计划，真实 DSH 安装仍待现场。

## 2. 模板管理员：打开本地管理工具

从持久版本目录双击 `tools/start-admin.cmd` 并填写本地模板目录；Linux `sh tools/start-admin.sh /绝对/模板目录`。启动工具先核对完整性。也可以在已确认可信的源码或解压插件目录运行：

```powershell
npm run admin -- "D:\DSH_TEMPLATE\templates"
```

也可执行 `node admin.js "D:\DSH_TEMPLATE\templates"`；工具只用 Node 标准库，不需要 npm install。完整 Windows 套件的 CMD 入口自动调用私有 Node；可创建指向持久版本目录的 CMD 快捷方式。普通人员不必安装 Node。打开命令窗口显示的完整 `http://127.0.0.1:随机端口/#临时凭据` 链接；不要分享该链接或将其加入公开截图。关闭窗口或 Ctrl+C 即停止。页面刷新丢失令牌时从原完整链接重新打开。不要将工具开放到其他电脑。

### 新增或更新

1. 点击文件选择，上传 `.docx/.xlsx/.pptx/.pdf/.md/.txt`，单文件最大25MiB。
2. 填写分类、逗号分隔的别名、用途说明与更新说明；确认发布。仅扩展名及大小检查，不等于安全扫描或 Office 格式认证。
3. 更新时选择模板“更新 / 历史”，上传修改后的同格式文件，确认新版本。名称、分类及描述可随版本变更。旧文件不覆盖。
4. 历史中点击“恢复此版本”，确认后会生成一个新版本；当前版本仍保留。遇版本冲突刷新后重试。
5. 点击“下载原文件”获取当前注册版本。已发布模板下一次 DSH 检索可见，无需重新安装插件。

原有文件夹模板仍可使用；文件夹直读不提供历史、下载按钮或更新管理。若想管理历史，将原文件上传为新注册模板；确认可用并备份后可手工移出原文件夹，避免同名重复。删除/停用、可视化文件内容预览、集中审批暂未实现。

## 3. 模板制作与用户对话

在 Office 或文本编辑器中将需要填写的文字设置为英文占位符，例如 `{{topic}}`、`{{date}}`、`{{decision}}`。使用同一文本 run：一次键入完整占位符，避免对其中一部分设置不同格式。Markdown 例见 `examples/templates/meeting.md`。字段必须是字符串；缺失、多余、非法或超限字段会拒绝生成。传入的文字不会作为指令执行。

| 格式 | 当前支持 | 尚不支持 |
|---|---|---|
| Word DOCX | 正文、表格、普通页眉/页脚的同 run 文本 | 跨 run、动态增行、复杂对象及分页保证 |
| Excel XLSX | 内联字符串、共享字符串文本，已有公式/样式不主动修改 | 数值类型、生成公式、计算、插行、图表数据 |
| PowerPoint PPTX | 幻灯片文本框和常规表格文本 | 母版/备注/图表、动态页面、自动适配文字长度 |
| Markdown/TXT | UTF-8 字符串替换 | 动态复杂布局 |
| PDF | 原样复制 | 表单填写和编辑 |

原样复制不需要 Python。Office 填充不接受宏、签名、加密文件。建议单行短文本，过长或多行内容可能改变布局。程序不能保证所有真实模板格式保真，先用脱敏样本验证。

普通用户示例：“找公司会议纪要模板，使用已发布版本，主题是项目讨论，日期为2026年12月8日，结论为完成测试。使用现有格式生成文件。” 若有多个匹配请选择。结果位于 `output/task-*` 下，插件返回服务端路径；远程客户端不保证附件直接下载。生成不会修改原模板。

## 4. 工具参数（开发测试）

- `template_health`：无参数；返回 `storage.ready`、`python.ready/version`、`core_ready`、`office_ready`、`python.source`（bundled/configured/missing）和 `network_required=false`。这是本地插件能力诊断，不代表 DSH 或模型在线状态。

- `template_search`：`query`（空格分隔短关键词），`format`（可选）。匹配名称、路径、分类、别名、说明，最多100条。
- `template_detail`：`id`，返回 `sha256`、`version`（注册模板）、`fields`、`modes`；Office 处理失败时仅支持 copy 并给出 warning。
- `template_generate`：`id`、`sha256`、注册模板必须传 `version`、可选 `values`（字段字符串对象）。不传 values 则原样复制。

## 5. 排错与验收

找不到模板：检查两个目录、后缀和关键字；生成报版本变化：重新获取详情；Python 不可用：完整包检查 `python.source`，重新校验或安装完整套件，禁止联网下载；开发包核对显式解释器路径；运行持久套件的 `tools/doctor.cmd`；跨 run 报错：在 Office 重新键入完整占位符；管理页面无授权：使用本次启动打印的完整链接；报写锁：先确认没有其他更新进程，不要擅自删除锁。请按 [进度](progress.md) 完成 DSH 实机、真实 Office 软件和浏览器点击验收。
