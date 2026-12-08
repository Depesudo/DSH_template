# 安装与使用（开发预览）

本插件独立使用，不需要安装或配置 RAGFlow、Agentic 模式及其服务或密钥。后续是否接入待评估；普通人员仍通过 DSH 对话及插件配置使用模板。

## 技术管理员
目标 DSH 0.2.2-rc.3，Node >=24.9.0。先确认版本并备份 DSH profile；本版本尚未实机验证。解压源码后，在联网设备运行 `npm test`、`npm install --ignore-scripts`、`npm pack`。安装命令参考现有 testRag 插件：

```powershell
dsh plugin --profile YOUR_PROFILE add "C:\packages\dsh-template-center-0.1.0-alpha.2.tgz"
```

替换真实 profile 与包路径；先执行 `dsh plugin --help` 核对版本命令。不要强制绕过兼容性检查。

## 普通人员
1. 在文件管理器建立两个独立目录，例如 `D:\Templates` 和 `D:\Generated`，不得相互包含。
2. 将模板复制到 Templates，可用业务分类子文件夹。打开 DSH 插件配置，设置模板目录和输出目录并保存。
3. 对话输入“查找会议纪要模板”；若有多个候选，明确选择。再输入“复制该模板到输出目录”或“填写会议纪要，主题是项目讨论，日期是2026-12-08，结论是完成测试”。
4. 到输出目录对应 task-* 子目录查看文件。当前工具仅返回服务端路径，不保证 DSH 客户端提供附件下载；远程部署时需要另行授权文件访问。
5. 修改模板时使用 Office 或文本编辑器保存至模板目录，下一次检索读取新内容，无需重装插件。当前无历史版本或审批，正式文件请先备份并由管理员维护。

## 工具
- template_search: query（短关键词，可空）、format（docx/xlsx/pptx/pdf/md/txt）；多关键词空格分隔，全部匹配路径。
- template_detail: id（来自搜索），返回 sha256、fields、modes。
- template_generate: id、sha256（来自详情），可选 values（所有字段的字符串值）。不传 values 则原样复制。

Markdown/TXT 占位符使用 `{{topic}}`，仅支持英文标识符。缺字段或额外字段会报错。Office/PDF 当前只复制，不会填写；不支持语义检索、历史版本和可视化上传。示例见 examples/templates/meeting.md。

## 排错
找不到模板：检查目录权限、扩展名和关键词；版本变化：重新检索详情；目录重叠：另建独立输出目录；依赖安装错误：参考离线说明。UI/工具不可用：记录 DSH 版本与日志，勿将密钥提交 GitHub。
