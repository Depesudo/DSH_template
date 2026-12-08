# 开发进度

## 2026-12-08 | 自包含离线交付设计（alpha.5 待开发）

- 新增 ADR-0004：默认完整离线套件自带插件侧 Node、Python、依赖和配套工具，目标机不额外安装开发工具或手填运行时路径；兼容 DSH 本体及模型为独立前提。
- alpha.4 GitHub Actions run 47977043253（commit f99f5df）：Ubuntu 作业成功；Windows 作业失败（14/15 Node 测试通过，binary copy 测试在 src/core.js load 报“不允许链接或越界路径”），未发布 Windows 套件。尚未定位根因，需复现并修复，保持路径安全限制。见 https://github.com/Depesudo/DSH_template/actions/runs/47977043253 。
- 现有构建管线使用 --python-path，管理与安装工具仍调用系统 node。完整自包含套件尚未实现；本次仅更新设计、进度及操作说明，未修改运行代码、未构建新安装包，不新增版本标签。

## 2026-12-08 | 0.1.0-alpha.4：离线优先与配套工具

- 已确认 ADR-0003：所有版本强制完整离线可用；依赖、管理工具、Office 渲染、安装和更新工具同步版本发布。Agentic/RAGFlow 暂缓不变。
- 已实现 bundleDependencies 声明、联网构建脚本、空 pnpm store 离线安装/入口及四个工具 smoke、SHA256 清单验证、Windows/Linux 安装和管理启动、template_health 与 doctor；支持管理员提供已批准可迁移 Python 或目标机预装 Python。
- 本地验证：Linux Node 22.16.0，15/15 Node 测试、8/8 Python 单元测试、真实 DOCX/XLSX/PPTX 3/3 重读通过；健康诊断确认 Python 3.13.5 可用；JavaScript 和 shell 语法检查通过。
- **未验证**：容器 npm registry DNS 返回 EAI_AGAIN，缺少目标 Node24/pnpm/DSH，不能实际构建含 npm 依赖的离线套件；Windows PowerShell、便携 Python 重定位、空 store 安装、目标机完全断网安装/升级均待验证。CI 已配置同一构建和模拟安装门槛，实际结果以 Actions 为准。此处不得标为完整离线实机通过。
- CI 的预览套件依赖已预装 Python；含便携 Python 套件由批准的本地运行时构建。模板资源更新包、集中同步和自动审批仍未实现；当前可通过文件夹或管理页面离线更新。


## 2026-12-08 | 0.1.0-alpha.3：本地模板中心开发预览

| 模块 | 状态 | 证据/边界 |
|---|---|---|
| 本地注册/稳定ID/分类/别名/说明 | 已实现、核心通过 | registry.test.js |
| 本地版本、历史、回滚、版本固定 | 已实现、核心通过 | 冲突/同哈希不同版本/篡改测试 |
| 本地浏览器管理工具 | 已实现，HTTP API 测试通过 | 浏览器策略禁止 localhost，完整 UI 点击待实机；非独立平台 |
| DOCX/XLSX/PPTX 同 run 文本占位符 | 已实现、单元及真实文件重读通过 | Python 标准库；复杂布局、公式生成暂不支持 |
| DSH 原生配置界面 | 已修改，语法通过 | Python 路径可配置；DSH 实机待测 |
| PDF 填充 | 待开发 | 仅复制 |
| 文件内容预览、删除/停用、可视化字段映射 | 待开发 | 当前仅元数据和原文件下载 |
| 集中同步、签名资源包、CI/CD 发布 | 待开发 | 0.2.0/0.4.0，当前 CI 只测试代码 |
| Agentic、RAGFlow | 暂缓，未来待定 | ADR-0001；不引入专用代码或依赖 |

### 本地测试记录

- Node.js 22.16.0 / Linux：`npm test` 12/12 通过。包含直读回归、注册版本和冲突、回滚、哈希篡改、路径限制、HTTP 本机鉴权/跨源拒绝、上传/下载、超量替换、空字段对象拒绝。
- Python 3.13：`python test/office_test.py` 8/8 通过。测试 DOCX/PPTX/XLSX 内联与共享字符串、跨 run 拒绝、非法压缩包/宏/DTD 拒绝。
- `python test/real_office_smoke.py` 3种真实生成 Office 样本通过（测试用 python-docx/openpyxl/python-pptx，非运行依赖）：Word 正文、表格、页眉、加粗及字号；Excel 样式、公式、合并区域及列宽；PPT 文本样式与字号；确认未修改 ZIP 部件内容一致。未在 Microsoft Office/WPS 中视觉渲染比对。
- `node --check` 检查 index.js、client.js、admin.js、admin/app.js 通过。
- 浏览器端到端测试尝试：Chromium 拒绝访问 127.0.0.1（ERR_BLOCKED_BY_ADMINISTRATOR）；未通过点击验收，不视作浏览器测试通过。后端接口本地测试通过。
- GitHub CI 增加 Python 3.12 测试与 Windows/Linux 矩阵，实际执行结果以 Actions 页面为准。
- 未验证 DSH 0.2.2-rc.3 + Node 24.9.0 安装、配置保存、工具调用与完整断网安装。需要用户测试环境。

### v0.1.0 发布门槛

1. DSH Windows/Linux 测试 profile 安装并确认搜索、详情、生成和配置保存。
2. 本机浏览器上传、更新、版本回滚、下载及普通用户操作验收；验证异常提示。
3. 在企业脱敏 DOCX/XLSX/PPTX 样本及 Office/WPS 中验证布局、公式、字体、分页；补充边界测试。
4. 备份/恢复、写锁异常处理、依赖安装及无外网环境测试；必须验证空 store 安装、完全断网 DSH 真实安装/升级及已支持全部工具、管理、渲染功能。明确尚未实现的功能，未满足门槛不得标记稳定。

## 历史

- 0.1.0-alpha.2：范围及文档修订，暂缓 Agentic/RAGFlow；GitHub 授权解除、开发分支首次源码提交。6项核心测试通过。
- 0.1.0-alpha.1：基础目录扫描、关键词检索、详情哈希、原样复制及文本替换。6项核心测试通过；DSH 实机未测。
