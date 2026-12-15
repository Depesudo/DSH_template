# 历史版本更新与离线部署说明（alpha.15.x）

> 本文件保留 alpha.15.x 及早期候选版本的历史安装记录，不作为 0.4.0-alpha.3 的构建命令依据。当前源码构建、三种离线套件和 CI 产物说明请使用 [docs/build-offline.md](build-offline.md)；目标设备安装步骤请使用 [docs/user-guide.md](user-guide.md)。

## alpha.14 统一兼容矩阵（开发候选）

| 宿主 | 精确 Harness 版本 | 安装路径 |
|---|---|---|
| 官方 DeepSeek Harness Desktop | 0.2.2-rc.3、0.2.2-rc.5 | 原生插件页或所选应用内置 CLI |
| DataElement DSH Desktop 0.15.0 | 0.2.3-alpha.3 | 原生插件管理器，不借用其他产品的 CLI |
| 独立 Harness CLI/Web | 上述三个版本 | 非 desktop profile 的可信 CLI 或插件页 |

默认模式 1：解压 Windows 完整包，运行 check-offline.cmd 和 install-offline.cmd，选择 1，确认备份、来源可信及断外网。脚本只校验并持久化套件，输出本地 plugin.tgz 的绝对路径。打开实际目标应用，在侧栏“插件”→“添加插件”输入该路径（设置页可能是只读列表），或使用标准 Agent 的 plugin_manager install_bundle。不要输入 npm 包名/Git URL，不授权未知脚本或兼容豁免。宿主负责兼容检查、安装及启用。原生 UI 或已有 profile 可能探测 registry/需要已有依赖缓存，不宣称零外联；保持网络隔离。

模式 2：仅官方 Harness CLI。选择对应宿主和 profile；官方 Desktop 先初始化并完全退出。选择可信 launcher，严格核对版本，安装前再次检查，传入 --offline。两个宿主并存不自动代选。独立 CLI 可指定实际非 desktop profile 和可信绝对路径。未知版本（包括 rc.4、alpha.4）拒绝，不放宽版本范围。

所有版本保留原始可信套件于 %LOCALAPPDATA%/DSH-Template-Center/versions/<version>。不覆盖旧内容、不改系统 PATH、无需额外安装开发工具。回退时兼容声明不同的历史套件需另行审核。Agentic/RAGFlow 暂缓不变。

**发布门槛：** Windows/Linux 构建和下载复验、两类安装流程回归、实际发布的三个 Harness npm 运行时的离线 CLI 安装及真实 Cordis/native 工具注册执行均通过；compatibility-gate 成功前不发用户测试包。真实 Electron GUI、DataElement 原生插件安装、已有 profile 的隔离网络行为、配置 UI、Office/WPS 实际格式仍须现场验收，不能将 npm 宿主组件测试等同于真实桌面验证。

## Windows PowerShell 启动策略

alpha.13.1 的 install-offline.cmd 和 rollback-offline.cmd 先执行套件完整性校验，再仅对本次 PowerShell 子进程指定 Bypass，不改变系统或用户执行策略。若组织组策略强制 AllSigned，请由 IT 签署或批准，不要放宽全局策略。旧 alpha.13 可按 troubleshoot-install.md 的临时进程命令处理。

## 1. 联网构建（技术管理员）

联网 Windows x64 构建机准备 Node 24.9.0、pnpm 11.28.5、官方 Python 3.12.10 embeddable 运行时及依赖。按以下步骤构建：

```powershell
git clone --branch fix/alpha.15.10-template-delete-install https://github.com/Depesudo/DSH_template.git
cd DSH_template
npm install -g pnpm@11.28.5 --ignore-scripts --no-audit --no-fund
.\tools\prepare-windows-runtime.ps1
$r = Join-Path $PWD 'dist\windows-runtime'
npm run offline:build -- --node-dir "$r\node-v24.9.0-win-x64" --python-dir "$r\python" --runtime-record "$r\runtime-provenance.json" --out dist/offline-kit
```

构建管线执行依赖捆绑、Node/Python/Office 测试、空 pnpm store 离线安装、插件工具调用、隐藏文件清单和上传后下载回验。只从完整成功的 Actions 运行下载 Windows x64 self-contained preview；Linux 同时提供轻量包及可选完整包。不要把普通 TGZ 或源码 ZIP 当作完整离线套件。

## 3. 本地管理和更新

Windows 安装准备阶段会在 `%LOCALAPPDATA%\\DSH-Template-Center` 下创建 `templates` 与 `output`。alpha.10 配置表单默认使用这两个目录；旧版空配置也会回退到默认路径。插件健康检查会返回实际路径。管理员优先从 DSH 插件详情页的「模板管理」上传/更新模板；持久版本目录 tools/start-admin.cmd 保留作备用。模板文件更新不需要重新安装插件。alpha.12 支持在插件详情页批量替换已注册模板：唯一同名匹配或手工指定目标，预览确认后逐项发布，失败单独显示，旧版本保留。最多50个文件、单文件25MiB、总计250MiB。alpha.13 将本地解析器和通用 Skill 随 TGZ 及完整套件交付；安装和回退方式不变。占位符变更或已绑定空白区域的替换需要在编辑页重新审核。管理数据保存在模板目录下的隐藏 .template-center 目录；备份时须包含它。

## 4. 插件升级与回退

下载并校验新版完整套件，运行其 install-offline.cmd 准备新版本，保留旧版本目录。然后通过 DSH Desktop Plugin Management 确认移除旧版本，再安装新版本 TGZ；不要覆盖旧持久目录。回退时双击 tools/rollback-offline.cmd，选择已保留版本，脚本校验并打印旧 TGZ 路径；实际移除当前插件、安装旧版本仍由 Plugin Manager 执行并需用户确认。不要自动删除历史套件或模板数据。

## 5. 严格离线注意事项

保持断外网。CLI 显式 --offline；原生管理器的 registry 探测和现有 profile 依赖缓存需真实验收。禁止在隔离设备联网下载依赖。完整包自带插件运行工具，Linux 同时保留预装环境轻量包。

alpha.15 沿用批量登记和 schema 1；Linux 新增完整包，轻量包继续保留。


## Linux x86_64 glibc 全自包含构建（联网技术管理员）

在同架构 Linux 联网构建机准备 Node 24.9.0、pnpm 11.28.5、Python 3.12（仅用于联网构建和测试）、curl、tar。目标机不需要这些开发依赖，DSH 宿主本体和操作系统依赖仍是前提。

~~~bash
git clone --branch fix/alpha.15.10-template-delete-install https://github.com/Depesudo/DSH_template.git
cd DSH_template
npm install -g pnpm@11.28.5 --ignore-scripts --no-audit --no-fund
sh tools/prepare-linux-runtime.sh
npm run offline:build -- --node-dir dist/linux-runtime/node-v24.9.0-linux-x64 --python-dir dist/linux-runtime/python-normalized --runtime-record dist/linux-runtime/runtime-provenance.json --out dist/offline-kit
sh test/linux_installer_smoke.sh dist/offline-kit
tar -czf dsh-template-center-0.1.0-alpha.15.10-linux-x64.tar.gz -C dist/offline-kit .
~~~

构建脚本固定官方 Node 24.9.0 与 Astral python-build-standalone 20251031 的 CPython 3.12.12 x86_64 glibc 资产，核对官方 Node SHA256 与固定 Python 资产 SHA256，保存来源。第三方 CPython 分发不是 python.org 官方 Linux 安装包，摘要检查不是签名验真；正式企业批准前需核查运行时许可、来源及漏洞。完整包的 Python 内置在 TGZ，Node/npm/pnpm 为工具私有运行时。GitHub Artifact 内含 tar.gz，解压时保留执行权限。不能将 Windows、Linux 或其他架构的 TGZ 混用。

目标机使用 docs/user-guide.md Linux 步骤；原生 --prepare 不要求 PATH 中有 dsh/node/python。轻量包保留原预装环境构建方式；自动可信系统路径或已确认安装选择，无须修改宿主 profile。

CI 发布门禁新增 Linux 完整包构建和下载复验、限制 PATH 下安装持久化及回退选择、Linux 三个 Harness 真实组件、Windows/Linux 真实 OOXML 读回测试。企业设备断外网和实际 Office/WPS 视觉验收仍单独执行。

Linux 完整包增加 runtime/bin/pnpm 独立可执行入口，仅将该 shim 目录加入宿主子进程 PATH，保留原宿主 Node。CLI 安装与 run-dsh-offline.sh 辅助启动均使用该入口，完整性复验会以仅 shim 的 PATH 实际运行 pnpm --version；真实 Linux 宿主矩阵必须使用该入口，不以联网安装系统 pnpm 掩盖缺陷。轻量包 CLI 需已有 pnpm。

## Linux 轻量包旧安装兼容（alpha.15.1）

已有环境直接使用轻量 ZIP 内 plugin.tgz（原有宿主插件页或原命令 sh tools/install-offline.sh default "$(command -v python3)"）。不强制持久化准备或新增目录约束；--prepare 仍可选。显式 Python 偏好保存失败不阻断旧安装，运行配置仍可手动设置。原有完整性/宿主版本检查和离线环境变量保留。三个 Linux 实际宿主矩阵同时验证完整包及轻量包旧命令，CI 无法替代用户真实桌面。

## 各版本独立安装及升级（alpha.15.2）
任何交付包必须包含当前版本自身的代码、Skill、依赖与该包声明的运行环境，不得下载、复制或依赖旧版 TGZ，不得将新版伪装到旧版路径。CLI 安装在用户确认停止宿主及备份后识别目标 profile 中本插件的旧本地 tarball 依赖，仅重绑定该项；备份 manifest/lock，保持原 lock 内容交给宿主重新解析。Native 模式仍只准备，不猜测 profile；repair-offline 脚本支持明确路径和 dry-run/--apply。CI 增加真实宿主跨版本安装场景：合成旧版本及无关本地 bundle，删除旧源及旧 store，以当前包和新 store 重新安装，确认新版本、无关 bundle 与 patch 保留。无需将真实历史发行包引入构建或分发。

## alpha.15.3 Linux 单入口（alpha.15.4 沿用）

正常用户只执行 sh tools/install-offline.sh，选择 profile；旧 sh tools/install-offline.sh web [Python] 兼容。没有全局 dsh 时只读发现现有 launcher、由用户选择，支持 DSH_CLI_PATH 绝对路径，不联网补装或借用其他产品。自动完成校验、重绑定、宿主离线安装和安装后版本/来源检查。无可调用兼容 CLI 时停止，不修改 profile。--prepare 仍为显式仅准备模式；独立 repair/check 为内部或高级诊断接口，不是正常安装步骤。CI 补充实际 web profile、中文旧下载路径及无全局 dsh 的真实宿主单入口升级测试。


## alpha.15.5 无可发现 CLI 的原生修复

当统一安装器没有找到实际宿主 launcher 时，可输入 native（或显式 sh tools/install-offline.sh --native web）。从实际宿主界面确认精确 Harness 版本，不猜测；完全停止同一宿主、备份配置和模板、断外网后确认。安装器校验并持久保留当前套件，重绑定选定 profile 的本插件旧 TGZ，保留原 manifest/lock 备份，不手工改 lock。重新打开同一宿主，通过原生管理器安装打印的新绝对路径。返回终端输入 y 核验；若尚未完成，脚本只报告 pending，后续使用其打印的同一脚本 --verify-native 命令复查。真实原生管理器及现场网络行为仍需实际验收。轻量 CLI 原直接安装流程、--prepare 原生仅准备、Windows 不变。


## alpha.15.6 pnpm store 场景区分

原生升级优先沿用实际宿主原有 store 路径，不更改系统或全局 pnpm 配置。旧 TGZ 缺失不等于 store 位置发生变化。若宿主报 ERR_PNPM_UNEXPECTED_STORE，保留当前套件及备份，通过同一宿主支持的离线依赖重新安装/维护（没有相应原生入口时请管理员处理）后再核验；安装器不直接操作全局 store、删除 node_modules 或锁文件。CI 对 11.22.0 的三个发布宿主分别测试原 store 保留、同路径冷缓存、不同 store 路径（add 拒绝后真实宿主 offline install 再 add），不是承诺 GUI 自动迁移。其他插件仍需自身合法可用的离线来源。


## 单一 Linux 通用轻量离线包（alpha.15.8）

联网 Linux 构建机使用 Node >=24.9.0、pnpm 11.28.5 与 Python 3.10+，执行 `npm run offline:build -- --python-path /usr/bin/python3 --out dist/offline-kit`（换成实际 Python 路径）。构建审计完整展开 TGZ 和捆绑依赖，不允许本机二进制运行时、架构限定及安装钩子；通用轻量包记录 arch=any 和与 TGZ 哈希绑定的审计策略。不要手改清单或把完整运行时包标为通用。CI 仅上传一个 linux-preinstalled-preview ZIP，x64/ARM64 下载同一 artifact ID 并验收。用户不需要判断 CPU，首次安装可直接选可信 TGZ；旧源失效仍使用 `sh tools/install-offline.sh --native web`（确认实际 profile、宿主版本、停止/备份/断外网）。已验证范围以 CI 与实际验收为准，完整包仍限 x64。


## alpha.15.10 安装存储与模板管理
Linux 新持久安装存储 DSH-Template-Center-Install，与业务目录分离；可回退稳定用户目录，历史版本仍支持旧目录查找。首装/正常升级优先宿主原生安装，旧源缺失才修复；可信组须明确确认并保留权限，其他用户可写或外部所有时使用同一宿主原生移除旧插件再安装。模板删除仅移动注册记录到回收站，保留历史和原始对象；恢复生成新 ID，原始直读文件不删除。实际 GUI 需现场验收。


## P1 候选构建
0.3.0-alpha.1 沿用 alpha.15.11 的三个离线套件、依赖及精确宿主矩阵。候选源码见 feat/0.3.0-alpha.1-p1-template-analysis；源码构建命令与 [alpha.15.11 发布手册](https://github.com/Depesudo/DSH_template/blob/release/alpha.15.11/releases/0.1.0-alpha.15.11/BUILD-OFFLINE.md) 一致，clone 对应新分支、确认 package.json 版本、输出文件名替换为新版本，校验新包自身 SHA256，不使用旧包作为依赖。新 CI 最终门禁成功后才交付。常规原生安装和仅旧源缺失时修复的策略不变。


## P2-P4 构建
0.3.0-alpha.2/.3/.4 独立分支沿用三种套件流程。P3 起固定纯 JS pdf-lib 1.17.1 和 @pdf-lib/fontkit 1.1.1，构建机 npm 解析并随 TGZ 捆绑完整依赖，空 pnpm store、不可达 registry 下真实 PDF 填充及 Linux 便携审计；不在离线设备下载依赖。PDF 中文字体、可选 OCR（Poppler/Tesseract/语言包）和视觉对照（LibreOffice/Poppler）由企业另行批准准备，非必需运行时。各版本以自身最终门禁和原始包哈希为准，保持历史 TGZ 和备份；不覆盖已验收版本。正式发布后按相应 Tag 手册操作。


## alpha.5 首页精简版
0.3.0-alpha.5 基于通过 #93 的 alpha.4，功能和安装机制不变；仅首页 README、短描述、用户手册及打包介绍简洁性检查调整。联网构建时 clone `feat/0.3.0-alpha.5-compact-intro`，核对 package.json 版本，按 P2-P4 的同一流程生成三种离线包；不复用旧 TGZ 或旧包 SHA256。候选仅以其自身最终 CI 门禁为交付依据。详细操作仍在 docs/user-guide.md，页面说明不会要求额外安装步骤。


## 0.4.0-alpha.1 M1 候选
以修复 CRLF 且通过 #95 的 alpha.5 为基础，三种套件及宿主安装/回退流程不变。构建 clone `feat/0.4.0-alpha.1-m1-docx-derive`，确认 package.json 版本，使用已有源码构建流程，新包自身校验值为准。新增 Word 派生和字体探测均使用现有 Python 标准库及可用的本地系统字体清单，无额外联网安装。旧版不能使用 derive，回退前备份模板注册库；不要用旧版重新发布已审核派生模板。新候选待自身最终门禁。
