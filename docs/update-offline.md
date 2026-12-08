# 更新与完整离线部署（0.1.0-alpha.4 开发预览）

离线是正式发布的强制门槛（[ADR-0003](decisions/ADR-0003.md)）。本插件所有已支持能力必须本地运行；不依赖 Agentic、RAGFlow、外部知识库、在线 UI CDN 或外部模板服务。DSH、Node.js 及浏览器由目标环境预置；断网自然语言对话另需 DSH 支持的本地模型，或无外网但可访问的内网模型。独立管理工具和本地处理代码不需要模型。

## 下一版交付标准（待实现）

[ADR-0004](decisions/ADR-0004.md) 规定默认套件自带私有 Node/Python、全部插件依赖、安装/校验/诊断/管理和渲染工具。目标机无需额外安装开发工具或手动配置运行时路径，所有下载及依赖解析在构建端完成。DSH 本体、模型与受支持 OS 属独立前提。alpha.4 尚未做到此标准：CI 使用预装 Python 型套件，脚本调用系统 Node；Windows CI run 47977043253 失败。以下为当前 alpha.4 的开发测试说明，不能作为已验证的自包含交付流程。

## 1. 联网电脑构建离线套件

与目标电脑使用相同 OS、架构、Node >=24.9.0、DSH 0.2.2-rc.3；准备 npm、Git、系统 tar、Python 3.10+。准备 pnpm 11.28.5（参考原 RAGFlow 插件的离线安装验证版本）。在联网设备运行：

```powershell
git clone --branch feat/template-center-0.1.0 https://github.com/Depesudo/DSH_template.git
cd DSH_template
npm install -g pnpm@11.28.5 --ignore-scripts --no-audit --no-fund
npm run offline:build -- --python-path "C:\Python312\python.exe"
```

`--python-path` 必须为构建端已安装 Python 真实绝对路径。这种套件目标机也需要本地 Python；它不会下载或安装解释器。若目标无 Python，推荐管理员从批准的官方分发渠道准备相同架构的可迁移 Python（Windows 可使用官方 embeddable ZIP 解压目录，保留许可证、DLL、标准库及配置文件），然后在联网端构建含运行时的套件：

```powershell
npm run offline:build -- --python-dir "D:\ApprovedRuntime\Python312" --python-exe python.exe
```

Linux 可使用经管理员验证的无符号链接、可重定位的 Python 目录和 `--python-exe bin/python3`；通常建议通过离线 OS 软件包预装 Python 后用 `--python-path /usr/bin/python3` 构建。勿简单复制普通系统 Python 安装目录并假定可迁移。portable runtime 由管理员负责来源、许可、系统 DLL/库和目标机兼容性，工具不会自动下载。无 Python 时只能降级使用非 Office 功能，不满足完整离线验收。可选 `--out D:\Release\template-kit` 指定新的输出目录，`--pnpm-cli` 指定 pnpm.cjs 的绝对路径；默认从全局 npm root 查找。输出目录不得已存在。

构建程序先检查 Node/Python，执行 npm install（若已有锁文件则 npm ci）、核心和 Office 测试，检查 npm pack 内 Schemastery、Cosmokit、Standard Schema Spec，随后使用全新 pnpm store、offline 参数及不可达 registry 安装包，检查入口、配置和四个工具并生成文本/三种 Office 样本。只有通过才生成离线目录；解压并验证工具来自同一个 TGZ，生成 SHA256 清单与构建解析锁文件。构建失败不交付部分套件。当前源仓库尚无经联网解析验证的 package-lock.json，构建时生成并随套件保留；第一次构建的传递依赖解析需审计，后续应提交验证后的锁文件以固定解析。GitHub Actions Windows/Linux 会运行同一构建程序，成功才上传预装 Python 型预览 artifact；CI 并非 DSH 实机，也不会自动发布正式版本。

```text
<offline-kit>/
  plugin.tgz              # 包含 npm 运行依赖
  offline-manifest.json   # OS/arch/版本/校验和
  build-package-lock.json # 构建依赖记录
  tools/                  # 安装、检查、管理启动、诊断
  admin.js, admin/, src/  # 与插件同版本的本地管理及渲染工具
  runtime/python/         # 仅携带运行时的构建包含
  docs/, README.md, CHANGELOG.md, package.json
```

## 2. 离线电脑安装（不运行 npm install）

通过可信介质拷贝整个套件目录，使用隔离测试 profile；备份现有配置、已安装旧版包及模板根目录。确认 DSH/Node/Python 已就绪且外网已断开。若已有旧版，按目标 DSH 的插件管理操作处理升级，不擅自覆盖或卸载；保留旧包及 profile 配置。安装前按企业要求验证来源/签名，清单 SHA256 不是签名，不能证明发布者身份。

Windows：双击 `tools/install-offline.cmd`，按提示输入 profile；若使用预装 Python 型套件，还会要求输入本机 Python 绝对路径。也可 PowerShell 手动执行：

```powershell
.\tools\install-offline.ps1 -Profile YOUR_PROFILE -PythonPath "C:\Python312\python.exe"
```

携带 Python 的套件省略 `-PythonPath`，使用套件内解释器；不要移动/删除套件目录。若企业 PowerShell 策略阻止脚本，应由管理员采用组织批准的签名/执行方式或手动完成，不降低系统安全策略。

Linux：`sh tools/install-offline.sh YOUR_PROFILE /usr/bin/python3`；携带 Python 时省略最后参数。安装脚本检查清单、版本及 Python，临时设置 offline 模式和本机不可达 registry，执行 `dsh plugin --profile YOUR_PROFILE add <本地插件包>`。这些环境变量不能替代真实断网；DSH 内部是否覆盖设置必须在实机验证。安装失败不要开外网，保留日志、旧包及备份；不得强制绕过兼容性检查。

启用插件后根据预检输出配置 `templateDir`、`outputDir`、`pythonPath`。运行 `template_health`，需 `core_ready=true`、`office_ready=true`。普通人员仅需使用 DSH 对话或双击 `tools/start-admin.cmd`、填写模板目录、在浏览器打开本机链接；Linux 执行 `sh tools/start-admin.sh /绝对/模板目录`。不要分享管理链接。运行 `node tools/doctor.mjs "D:\Templates" "D:\Generated" "C:\Python312\python.exe"` 可在 DSH 外检查本地配置；`node tools/verify-kit.mjs --integrity-only` 仅校验完整性，不是可运行测试。工具目录应保持只读，模板及输出放在套件之外。

## 3. 模板更新、备份和回退（当前）

文件夹直读：管理员在可信本地目录修改模板，下次搜索重扫，无需联网或更新插件。注册模板：在本地管理工具上传同格式新版本，归档旧文件、核对预期版本；回滚保留历史记录。停止管理工具及写操作后备份整个模板根目录，包括隐藏 `.template-center`。恢复前另备份现状。异常遗留锁由管理员确认无写操作后处理；不要直接修改注册表或对象。插件升级使用同版本完整套件，不混用旧版渲染器/工具；回退保留可用旧包和对应模板/Profile 备份。尚未提供签名模板资源包、自动跨设备导入、增量同步或正式集中审批。后续集中来源均为可选，完全断网时使用本地资源或离线导入，不能因远端不可达阻塞本地任务。独立模板资源版本不要求重装插件。公开仓库不提交企业真实模板或凭据。

## 4. 离线验收清单

- 全新测试 profile、目标 OS/架构、DSH 0.2.2-rc.3、Node >=24.9.0；断外网且不依赖 npm/pip 在线下载。
- 清单验证、空 store 模拟测试、真实 DSH 安装、启用及升级/回退，插件配置可保存。
- template_health、搜索、详情、文本生成、Office 三种格式填充、PDF 原样复制均正常；本地管理页面上传、下载、历史、回滚。
- 无外网时 DSH 对话如需模型，按实际环境验证本地/内网模型；仅管理工具不依赖模型。
- 真实 Office/WPS 视觉比对、浏览器完整点击、失败日志和复现环境。全部通过方可正式发布。本轮开发环境 Node22、无 npm DNS、无 DSH/pnpm，实际捆绑包及目标实机尚未验证；以 Actions 成功记录及目标设备验收为准。
