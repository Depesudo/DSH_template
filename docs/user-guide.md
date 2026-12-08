# 安装与操作手册（0.1.0-alpha.4 开发预览）

不需要 RAGFlow、Agentic 或独立管理平台。普通用户在 DSH 对话中使用模板；管理员使用随包附带的本地管理工具维护模板。

## 下一版本使用目标（尚未实现）

完整套件由技术人员或管线提前构建，用户在已可运行兼容 DSH 的电脑上解压/双击安装，自动使用随包运行时；不再要求额外安装 Node/Python/npm/pnpm/Git/pip 或配置解释器路径。见 [ADR-0004](decisions/ADR-0004.md)。本页以下仍为 alpha.4 开发预览操作，当前尚有手动环境配置要求。

## 1. 技术管理员：安装与配置

适配目标 DSH `0.2.2-rc.3`、Node.js `>=24.9.0`。Office 填充额外需要 Python 3.10+（仅标准库，无需 pip）。未完成 DSH 实机验收，先在测试 profile 安装，不绕过版本检查。已用 Linux Node 22.16.0 与 Python 3.13 通过核心测试。

**安装优先使用通过构建验收的完整离线套件**，而不是普通 `npm pack`。详见[离线构建、转拷和安装](update-offline.md)。Windows 双击 `tools/install-offline.cmd`；Linux 使用 `sh tools/install-offline.sh YOUR_PROFILE /usr/bin/python3`。无需在目标机执行 npm install 或 pip install；预装 DSH/Node，选择本机或套件内 Python，完全断网对话还需本地模型或可用的内网模型。工具不负责模型。实际 DSH 断网安装尚未验收，保留旧版及配置备份，先使用测试 profile。

建立两个独立目录，例如 `D:\DSH_TEMPLATE\templates` 和 `D:\DSH_TEMPLATE\output`。在 DSH 插件配置中填写：

| 配置 | 示例 | 说明 |
|---|---|---|
| templateDir | D:\DSH_TEMPLATE\templates | 原模板、注册库 |
| outputDir | D:\DSH_TEMPLATE\output | 生成结果，与模板目录不得重叠 |
| pythonPath | C:\Python312\python.exe | Python 3 真实可执行文件绝对路径（完整 Office 功能必需） |

配置 Python 前执行 `python --version`、`where.exe python`，避免选择 Windows Store 占位程序。Python 程序与目录配置仅由可信管理员维护。

## 2. 模板管理员：打开本地管理工具

离线套件中双击 `tools/start-admin.cmd` 并填写本地模板目录；Linux `sh tools/start-admin.sh /绝对/模板目录`。启动工具先核对完整性。也可以在已确认可信的源码或解压插件目录运行：

```powershell
npm run admin -- "D:\DSH_TEMPLATE\templates"
```

也可执行 `node admin.js "D:\DSH_TEMPLATE\templates"`；工具只用 Node 标准库，不需要 npm install。技术人员可创建指向固定目录的 Windows 快捷方式（目标 `node.exe`，参数为 `admin.js` 绝对路径和模板目录；起始位置为插件包目录），管理员双击启动。打开命令窗口显示的完整 `http://127.0.0.1:随机端口/#临时凭据` 链接；不要分享该链接或将其加入公开截图。关闭窗口或 Ctrl+C 即停止。页面刷新丢失令牌时从原完整链接重新打开。不要将工具开放到其他电脑。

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

- `template_health`：无参数；返回 `storage.ready`、`python.ready/version`、`core_ready`、`office_ready` 和 `network_required=false`。这是本地插件能力诊断，不代表 DSH 或模型在线状态。

- `template_search`：`query`（空格分隔短关键词），`format`（可选）。匹配名称、路径、分类、别名、说明，最多100条。
- `template_detail`：`id`，返回 `sha256`、`version`（注册模板）、`fields`、`modes`；Office 处理失败时仅支持 copy 并给出 warning。
- `template_generate`：`id`、`sha256`、注册模板必须传 `version`、可选 `values`（字段字符串对象）。不传 values 则原样复制。

## 5. 排错与验收

找不到模板：检查两个目录、后缀和关键字；生成报版本变化：重新获取详情；Python 不可用：调用 template_health，核对真实绝对解释器路径及版本；运行离线套件的 doctor；跨 run 报错：在 Office 重新键入完整占位符；管理页面无授权：使用本次启动打印的完整链接；报写锁：先确认没有其他更新进程，不要擅自删除锁。请按 [进度](progress.md) 完成 DSH 实机、真实 Office 软件和浏览器点击验收。
