# 更新与全自包含离线部署（0.1.0-alpha.7 开发预览）

> **本次指定的 Windows x64 alpha.7 候选包（已通过 Windows 构建、模拟安装、下载回验）：** [下载 ZIP](https://github.com/Depesudo/DSH_template/actions/runs/48004857952/artifacts/16143500499)，约 67.7 MB；[Windows CI 记录](https://github.com/Depesudo/DSH_template/actions/runs/48004857952)。独立校验 2783 项全部匹配。真实 DSH Desktop 实机仍待验收。请使用此明确指定的候选包，不混合同版本其他构建，不下载源码或 Linux 包。


按 [ADR-0003](decisions/ADR-0003.md) 和 [ADR-0004](decisions/ADR-0004.md)，Windows x64 完整套件自带插件侧 Node/npm/pnpm/Python 和安装、校验、诊断、管理及渲染工具。无需目标机另装开发工具、手动配置 PATH 或 Python。DSH 0.2.2-rc.3（已经可运行）、受支持 Windows x64、系统 PowerShell、浏览器为宿主前提；完全断网自然语言交互另需本地模型。Linux 当前仅预装型开发预览。禁止在隔离电脑下载依赖；Agentic/RAGFlow 暂缓。

## 已构建候选包

alpha.5 Windows ZIP 已确认缺失 12 个隐藏文件，不再使用。alpha.6 修复上传并增加下载回验；仅从 [成功的 alpha.7 Actions 运行](https://github.com/Depesudo/DSH_template/actions/workflows/ci.yml?query=branch%3Afeat%2Ftemplate-center-0.1.0) 下载 Windows x64 自包含候选包，真实 DSH 仍需实机验收。

## 1. 联网 Windows x64 构建（技术管理员）

当前固定 Node 24.9.0、Python 3.12.10 embeddable 和 pnpm 11.28.5 为兼容测试版本，正式发布须另行安全审查。联网构建机需 Git、Node >=24.9.0/npm、系统 tar、PowerShell，官方分发域名可达。以下在 PowerShell 执行：

```powershell
git clone --branch feat/template-center-0.1.0 https://github.com/Depesudo/DSH_template.git
cd DSH_template
npm install -g pnpm@11.28.5 --ignore-scripts --no-audit --no-fund
.\tools\prepare-windows-runtime.ps1
$r = Join-Path $PWD 'dist\windows-runtime'
npm run offline:build -- --node-dir "$r\node-v24.9.0-win-x64" --python-dir "$r\python" --runtime-record "$r\runtime-provenance.json" --out dist/offline-kit
```

下载只发生于构建机。官方 Node SHA256 清单、Python 官方 MD5 与 Sigstore 摘要对比、Windows Authenticode 可执行文件发布者核对；不等同完整 archive 签名验证。失败停止，不跳过检查。组织管理员可从批准内网镜像预备相同版本并提供相应来源记录。首次 npm 依赖解析产生的锁文件随套件提供；正式版本应提交经审计的锁文件。构建器不覆盖现有运行时/输出目录；重复构建用新的输出目录。

自动执行 Node/Python 测试、npm 依赖捆绑检查、内嵌 Python 文件检查、全新 pnpm store + offline + 不可达 registry 的安装及已安装插件四工具调用，随后私有运行时迁移/校验。CI 另用限制 PATH 的 mock DSH 验证安装编排和原始传输目录移除后的本地诊断。构建测试通过后上传 Windows x64 candidate artifact，保留已审查隐藏文件；下载产物后重新核对清单及运行时、执行 CMD 预检，整个作业成功才可交付；真实 DSH 实机是另一道验收门槛。当前容器无法下载运行时/npm 或执行 Windows，CI 状态以 Actions 为准。

```text
offline-kit/
  plugin.tgz                  # 捆绑 Schema 及传递依赖、内嵌 Python
  offline-manifest.json       # 全部文件 SHA256、版本、架构
  runtime-provenance.json      # 官方运行时来源及摘要
  build-package-lock.json
  runtime/node/                # node.exe、npm、pnpm shim、LICENSE
  runtime/pnpm/                # pnpm CLI、许可证
  runtime/python/              # embeddable Python、标准库、许可证
  runtime/bundled.json
  tools/                       # 双击安装、校验、管理、诊断、回退
  admin.js, admin/, src/, docs/, README.md, CHANGELOG.md, package.json
```

## 2. 目标机离线使用（普通用户/管理员）

### Windows 桌面端 CLI 识别（alpha.7）

桌面端用户在 profile 提示直接回车（默认 desktop）；安装器优先在常见安装目录、卸载注册表与 PATH 中查找官方内置 resources\\runtime\\cli\\bin\\dsh.cmd，显示选中的命令和 profile。找不到或存在多个安装时提示指定安装目录或 dsh.cmd 完整路径，不调用 npm 版 DSH，不修改用户/系统 PATH。安装器只检查可见的桌面端进程，不强制结束，必须自行从托盘完全退出。严格检查宿主 0.2.2-rc.3，并显示真实版本输出；其他版本另行适配。支持 PowerShell 参数 -DshCliPath，回退同样支持。见 [官方桌面端说明](https://github.com/deepseek-ai/deepseek-harness/blob/master/apps/desktop/README.zh.md#内置命令运行时)。上述为本版实现与模拟测试计划，真实 DSH 安装仍待现场。


从可信渠道取得已通过构建的完整 Windows x64 套件，解压全部文件，断外网。先备份 DSH profile、旧插件包和模板根目录。不要在目标机执行 npm install、pip install、Git 或运行构建脚本。

1. 双击 `tools/check-offline.cmd`，校验版本、架构、文件哈希、内置 Node/npm/pnpm/Python。SHA256 清单不是发布者签名；必须信任原始分发渠道。
2. 双击 `tools/install-offline.cmd`，桌面端 profile 直接回车或输入 desktop、确认断网及备份。脚本保留完整版本于 `%LOCALAPPDATA%\DSH-Template-Center\versions\0.1.0-alpha.7`，使用私有工具路径临时调用宿主 DSH 安装本地 TGZ。安装退出码成功不代表启用和真实工具已经验收。
3. 在 DSH 中启用插件，仅设置 `templateDir` 与 `outputDir` 两个互不重叠的目录；完整包自动选择内置 Python，不要求 `pythonPath`。执行 `template_health` 确认 `core_ready=true`、`office_ready=true`、`python.source=bundled`。
4. 从持久版本目录双击 `tools/start-admin.cmd`，填写模板目录，在本机浏览器访问临时链接。`tools/doctor.cmd` 可诊断目录和 Office 环境。成功实机验证后可删除原传输 ZIP/解压目录，但不能删除持久版本目录或 DSH 自身安装目录。

如组织 PowerShell 执行策略阻止脚本，走组织批准的脚本签名/执行方式，不降低策略。安装脚本只临时设置离线配置变量，真实 DSH 是否遵从及空缓存断网安装需实机验证。失败记录日志，不开外网或绕过兼容性检查。

## 3. 升级、回退、资源更新

用新版完整套件重复安装；不同版本分别保留。若 DSH 不允许重复 add，请按宿主管理界面备份、处理旧版本后重试，保留历史完整套件。双击持久版 `tools/rollback-offline.cmd` 选择已保留版本，调用同一校验安装流程；不是自动卸载或原子回滚，实际升级/回退仍待真实 DSH 验证。升级/回退不修改模板根目录；新旧配置需要核对。安装路径显示成功后仍需实际启用、诊断和生成检查。

模板文件夹直读：本地替换文件后下次搜索重扫。注册模板：管理页面上传同格式新版、历史版本和回滚，不必重装插件。停止写入后备份完整模板根目录（包括隐藏 `.template-center`）。共享同步、签名资源包导入、自动发布审批待开发；集中来源必须可选，断网不得阻塞本地任务。企业真实模板不得上传公开 GitHub。

## 4. Linux 开发预览（非全自包含）

需匹配 DSH、Node >=24.9.0 与 Python >=3.10、构建端 pnpm。联网机执行 `npm run offline:build -- --python-path /usr/bin/python3 --out dist/offline-kit`；通过测试后 Linux 目标预装 Node/Python，使用 `sh tools/install-offline.sh PROFILE /usr/bin/python3`，按预检手工配置 Python。不得称为完整自包含交付；后续另行适配各系统运行库。

## 5. 发布验收

真实 DSH Windows x64 断网、空插件依赖缓存、无额外系统开发工具，检查安装、启用、重启、全部已支持的格式生成、管理界面、升级/回退与历史保留、移除传输目录后的运行、无公网请求。模型按独立环境验收；Office/WPS 视觉布局及浏览器点击也需验证。当前版本只提供开发候选，尚未通过上述实机验收。
