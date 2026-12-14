# DSH 企业模板中心 0.4.0-alpha.3：源码构建、离线交付与升级手册

## 1. 固定源码与正式交付物

- 拟发布版本 Tag（尚待创建）：`v0.4.0-alpha.3`，必须指向已验收源码提交 `5961bec43b6528c194423105812cb752c56dd3c0`。
- 真实验收：[GitHub Actions #186 attempt 1](https://github.com/Depesudo/DSH_template/actions/runs/49201238992)，17/17 作业通过，包含最终 compatibility-gate、18/18 Linux native 修复专项、M1 审核派生、固定区域保护及 Skill 工具完整性测试。
- 当前已验收产物见 [CI #186 attempt 1](https://github.com/Depesudo/DSH_template/actions/runs/49201238992) 及本目录 release-manifest.json；正式 Release 尚待创建。发布时保留三份原始 ZIP（不重新压缩、不重建、不修改内容）。
- 本手册与发布工作流位于 [release/0.4.0-alpha.3](https://github.com/Depesudo/DSH_template/tree/release/0.4.0-alpha.3)。Tag 刻意固定原构建的精确源码 SHA；发布后补充的手册不进入原始安装包或改变该 Tag。原构建脚本和历史手册已在 Tag 中；从 Release 下载本手册或查看发布分支即可获得最新操作说明。
- 这是 alpha 预发布版，并非 GA。CI 验收不替代实际 DSH GUI、企业隔离网络及 Office/WPS 视觉验收。
- 安装包是三种独立交付物，不依赖旧版本包；Linux 轻量版只有一个，已在 x64/ARM64 原生环境验证；其他 CPU/发行版并非全部保证兼容。完整 Linux 包仅 x86_64 glibc，完整 Windows 包仅 Windows x64。

| 交付物 | 目标 | 前提 |
| --- | --- | --- |
| linux-preinstalled-preview.zip | Linux 通用轻量 | 已有 Node >=24.9.0、Python >=3.10、DSH 及宿主包管理器 |
| linux-x64-self-contained.zip | Linux x86_64 glibc 完整 | DSH 与 OS 依赖独立准备；包内 Node/npm/pnpm/Python |
| windows-x64-self-contained-preview.zip | Windows x64 完整 | DSH 与 OS 依赖独立准备；包内 Node/npm/pnpm/Python |

支持精确 Harness 版本：0.2.2-rc.3、0.2.2-rc.5、0.2.3-alpha.3。不使用兼容豁免，不替换实际宿主的 Node 或全局 pnpm。完整包不包含 DSH 本体或模型。

## 2. 联网构建电脑取得源码

仅在可信联网构建电脑执行安装依赖、准备运行时及构建；目标离线电脑不运行这些命令。不同平台的完整包分别在对应原生 x64 系统构建，不能把 Linux 完整包在 Windows 打包后冒充 Linux 包，反之亦然。构建机安装 Git、Node 24.9.0（轻量包也支持 >=24.9.0；CI 使用 Node 24）、npm、pnpm 11.28.5、可用的 Python 3.12（轻量至少3.10）；Linux 还需 curl、tar、gzip、unzip、zip、sha256sum。Windows 需 PowerShell 和 tar.exe。使用组织批准的运行时和依赖来源。为避免污染其他项目，建议独立构建账户或专用虚拟机。

```bash
git clone --branch feat/0.4.0-alpha.3-m2-pdf-skeleton https://github.com/Depesudo/DSH_template.git
cd DSH_template
git checkout --detach 5961bec43b6528c194423105812cb752c56dd3c0
git rev-parse HEAD
node -p "require('./package.json').version"
node --version
npm --version
npm install -g pnpm@11.28.5 --ignore-scripts --no-audit --no-fund
pnpm --version
```

确认 HEAD 为上面的完整 SHA，版本为 0.4.0-alpha.3。也可从原开发分支 clone 后明确 `git checkout --detach 5961bec43b6528c194423105812cb752c56dd3c0`。不要用 main（未合并）。保持干净工作树；每个包建议使用独立 clone，或确认没有残留 runtime 和目标输出目录。build-offline.mjs 拒绝覆盖已有 --out。构建脚本自行执行 npm install（存在有效 package-lock.json 时 npm ci）、npm test、Python Office 测试、npm pack、空 pnpm store 的离线安装和工具调用、完整性验证；不要用 npm pack 单独替代。原验收源码没有提交 package-lock.json；每份正式套件都有 build-package-lock.json，若需按该次依赖锁重建，可从已验证同类套件复制它到干净源码根的 package-lock.json，再运行构建脚本。运行时来源和哈希见套件 runtime-provenance.json。重新构建可能因构建工具版本、压缩元数据等变化产生不同哈希；以新产物的完整校验及全部回归为准，不承诺逐字节重现已发布 ZIP。

## 3. Linux 通用轻量包（推荐已预装 DSH 环境）

以下在联网 Linux 构建机执行：

```bash
python_path="$(command -v python3)"
"$python_path" -I -B -c 'import sys, zipfile, zlib, xml.dom.minidom; assert sys.version_info >= (3,10); print(sys.version)'
npm run offline:build -- --python-path "$python_path" --out dist/offline-kit
sh test/linux_preinstalled_smoke.sh dist/offline-kit "$python_path"
sh dist/offline-kit/tools/check-offline.sh --python "$python_path"
node -e "const m=require('./dist/offline-kit/offline-manifest.json'); if(m.platform!=='linux'||m.arch!=='any'||m.portablePayload?.policy!=='linux-utf8-source-v1') throw Error('Not universal Linux kit'); console.log(m.portablePayload.archiveSha256)"
mkdir -p dist/release
(cd dist/offline-kit && zip -q -r ../release/dsh-template-center-0.4.0-alpha.3-linux-preinstalled-preview.zip .)
mkdir dist/recheck-light
unzip -q dist/release/dsh-template-center-0.4.0-alpha.3-linux-preinstalled-preview.zip -d dist/recheck-light
sh dist/recheck-light/tools/check-offline.sh --python "$python_path"
sha256sum dist/release/dsh-template-center-0.4.0-alpha.3-linux-preinstalled-preview.zip
```

只需要构建一次通用轻量包；不要再按 x64/ARM64 复制打包不同版本。构建会审计完整展开的 TGZ（含 bundled dependencies），不允许本机二进制、安装钩子和架构特定包；清单 arch=any 与 TGZ SHA256 绑定。要获得正式跨架构保证，必须把同一个 ZIP 放到 x64/ARM64 原生环境复验，不能以模拟 CPU 代替测试。

## 4. Linux x86_64 glibc 完整包

在独立的 Linux x64 glibc 联网源码工作树执行（Node 24.9.0、pnpm 11.28.5）：

```bash
node -e "if(process.platform!=='linux'||process.arch!=='x64')throw Error('Linux x64 required')"
sh tools/prepare-linux-runtime.sh
npm run offline:build -- --node-dir dist/linux-runtime/node-v24.9.0-linux-x64 --python-dir dist/linux-runtime/python-normalized --runtime-record dist/linux-runtime/runtime-provenance.json --out dist/offline-kit
sh test/linux_installer_smoke.sh dist/offline-kit
mkdir -p dist/release
tar -czf dist/release/dsh-template-center-0.4.0-alpha.3-linux-x64.tar.gz -C dist/offline-kit .
(cd dist/release && zip -0 -q dsh-template-center-0.4.0-alpha.3-linux-x64-self-contained.zip dsh-template-center-0.4.0-alpha.3-linux-x64.tar.gz)
mkdir dist/recheck-full
tar -xzf dist/release/dsh-template-center-0.4.0-alpha.3-linux-x64.tar.gz -C dist/recheck-full
sh dist/recheck-full/tools/check-offline.sh
sha256sum dist/release/dsh-template-center-0.4.0-alpha.3-linux-x64-self-contained.zip
```

保留内层 tar.gz 执行权限，不使用只包含松散文件的外层 ZIP 替代完整 Linux 套件。正式交付 ZIP 内含此 tar.gz；离线目标先解 ZIP，再 tar -xzf。脚本固定 Node 24.9.0、Astral python-build-standalone 20251031 CPython 3.12.12 x86_64 glibc，核对官方 Node SHA256 及固定 Python 资产 SHA256。Python 分发并非 python.org 官方 Linux 安装包；企业管理员需审核许可、供应链和漏洞。摘要校验不等同数字签名。

## 5. Windows x64 完整包

在独立 Windows x64 联网源码目录的 PowerShell 中执行。先确认 Node 24.9.0 与 pnpm 11.28.5；不全局放宽 PowerShell 策略，如有组织限制请由管理员批准：

```powershell
node -e "if(process.platform!=='win32'||process.arch!=='x64')throw Error('Windows x64 required')"
.\tools\prepare-windows-runtime.ps1
$r = Join-Path $PWD 'dist\windows-runtime'
npm run offline:build -- --node-dir "$r\node-v24.9.0-win-x64" --python-dir "$r\python" --runtime-record "$r\runtime-provenance.json" --out dist/offline-kit
if ($LASTEXITCODE -ne 0) { throw 'build failed' }
.\test\windows_installer_smoke.ps1 -Kit (Join-Path $PWD 'dist\offline-kit')
if ($LASTEXITCODE -ne 0) { throw 'smoke failed' }
New-Item -ItemType Directory -Force 'dist\release' | Out-Null
$zip = Join-Path $PWD 'dist\release\dsh-template-center-0.4.0-alpha.3-windows-x64-self-contained-preview.zip'
tar.exe -a -cf "$zip" -C dist/offline-kit .
if ($LASTEXITCODE -ne 0) { throw 'archive failed' }
$recheck = Join-Path $PWD 'dist\recheck-win'
New-Item -ItemType Directory "$recheck" | Out-Null
tar.exe -xf "$zip" -C "$recheck"
if ($LASTEXITCODE -ne 0) { throw 'extract failed' }
cmd.exe /d /c "call dist\recheck-win\tools\check-offline.cmd"
if ($LASTEXITCODE -ne 0) { throw 'verification failed' }
Get-FileHash -Algorithm SHA256 "$zip"
```

压缩必须包括所有隐藏运行时文件；不要用会遗漏隐藏文件的 Compress-Archive 替代。脚本固定官方 Node 24.9.0 与 Python 3.12.10 embeddable，复制私有 Node/npm/pnpm/Python，并核对 provenance。构建及目标机验证无需永久修改 PATH。

## 6. 使用 GitHub Actions 构建和验收

Tag 内的 [.github/workflows/ci.yml](https://github.com/Depesudo/DSH_template/blob/5961bec43b6528c194423105812cb752c56dd3c0/.github/workflows/ci.yml) 是完整验收流程。个人联网电脑或组织 CI 均可构建。若希望在 GitHub 重新构建，用已验收 Tag 派生独立构建分支，提交到有 Actions 权限的仓库；源码原工作流由 push/pull_request 触发。直接下载当前 Release 不需要重复触发 CI。每种安装包上传并按准确 artifact ID 下载回验；只有 compatibility-gate 成功后才允许交付。Linux x64/ARM64 的 3 个精确宿主与 3 种 pnpm store 状态（11.22.0）共18项 native 修复，加上 Windows、真实组件、Chromium、Office 互操作等。独立 CI 的成功不替代设备 GUI。不要将仅通过本地 smoke 的自构建包标记为官方已验收包。

## 7. 联网电脑 -> 离线电脑

1. 联网电脑下载 CI #186 attempt 1 中所需原始 ZIP（正式发布后可从 Release 获取）、本目录 release-manifest.json 和 SHA256SUMS.txt；校验 ZIP 的 SHA256 与发布记录一致。三包全下载可在 Linux 同目录执行 `sha256sum -c SHA256SUMS.txt`；单包执行 `sha256sum <文件名>` 并与对应行逐字比对。Windows 执行 `Get-FileHash -Algorithm SHA256 <文件名>`，与对应行比对（大小写不影响摘要）。不匹配则停止。
2. 通过组织批准的介质转移完整 ZIP 与校验记录，目标机再次校验。备份宿主 profile、模板目录（包括隐藏 .template-center）、输出和运行配置，按规定隔离外网。
3. 解压到当前版本独立目录。不要混用旧版本文件，不删除原 TGZ 所在目录。Linux 完整包先 unzip 外层，再创建新目录解压内层 tar.gz。首次安装/正常升级使用实际 DSH 原生插件页选择该版本可信 plugin.tgz；在无旧源失效时通常不需要预先停止宿主。若宿主要求重启，遵循宿主提示。完整包推荐先使用 --prepare（Linux）或 install-offline.cmd 原生准备方式（Windows）持久化并选择输出的 TGZ。
4. Linux 轻量验证：`sh tools/check-offline.sh`（自动 Python）；可明确 `--python /usr/bin/python3`。完整 Linux：`sh tools/check-offline.sh`；Windows：`tools\\check-offline.cmd`。检查真实宿主精确版本，拒绝不兼容。
5. Linux 原生旧源修复（仅旧 TGZ 缺失时）：完全停止同一宿主及目标 profile 写入者，备份并断网，执行 `sh tools/install-offline.sh --native web`（web 替换为实际 profile；可在末尾附绝对 Python 路径）。输入宿主实际版本及确认；脚本安全持久化并按需重绑定旧依赖。重新启动原宿主，在插件页选脚本打印的持久 TGZ，返回终端确认完成，或后续执行其打印的 --verify-native 命令。普通升级无需走此修复流程。组可写 profile 必须确认所有写入者可信；不可安全修复时走宿主维护，不手工删除锁、改全局权限或重装其他插件。
6. 若存在可信 CLI，Linux `sh tools/install-offline.sh web` 是统一 CLI 入口；Windows 双击 install-offline.cmd 并选择原生模式 1 或实际匹配的官方 CLI 模式 2。使用管理员已批准的运行环境；不能借用另一个宿主的 CLI。保持原 pnpm store；遇 ERR_PNPM_UNEXPECTED_STORE 走同一宿主离线维护。
7. 在 DSH 插件详情确认版本 0.4.0-alpha.3，模板管理默认显示分类概览，测试组合筛选、分页、模板删除/回收站恢复及 M1 审核派生、固定内容保护、历史内容残留提示，并调用 template_health 核对 core_ready/office_ready，确认旧数据和已生成文件未变。保存现场日志，不发布私有路径或模板内容。

## 8. 回退与维护

保留各版本独立套件及备份。Linux 新持久套件存储在 XDG_DATA_HOME（默认 ~/.local/share）/DSH-Template-Center-Install/versions，必要时回退 ~/.dsh-template-center-install/versions；业务模板目录独立。Windows 套件在 LOCALAPPDATA/DSH-Template-Center/versions。回退使用旧可信 TGZ 的宿主原生管理，或相应套件 tools/rollback-offline.sh VERSION KIND / tools/rollback-offline.cmd 打印的路径。不要恢复已被删除的旧路径假冒旧包，不手动改 lockfile；备份并核查版本、历史、回收站和输出。M1 保持 registry schema 1，但旧版不能识别 derive 策略；回退前备份完整注册库，不用旧版重新发布已审核派生模板。直读文件仍只读。

更多原版本历史、运行配置、诊断及模板功能见 Tag 中的 docs/user-guide.md、docs/update-offline.md、docs/troubleshoot-install.md。本文属于发布后补充，不更改已验收源码与安装包。

## 9. M2/M3 PDF 骨架、版式验证与受控修正操作

在可信离线设备预先由管理员部署经过批准的 Poppler（不随安装包分发）；插件运行配置填写 pdftotext 的绝对路径，pdffonts 和 pdftocairo 为可选。模板管理选择 PDF，点击解析 PDF 正文，逐行选固定文本或可变字段，后者填写唯一 ASCII 字段键。下载 DOCX 骨架，在 Office/WPS 复核后另行上传，审核字段及发布。原 PDF 不改动。无文本层、混合扫描页、明显重叠布局不能自动生成。字体是文档级清单，不是逐行映射；仅第一页简单矢量线段证据可选，非自动重绘。页边距和间距是估算，不是渲染测量。安装包不含 Poppler，未配置不影响原有模板功能。

M2 真实 PDF、独立 DOCX 读回与 Chromium 审核下载测试已通过；真实企业文档仍需现场核验。发布固定 CI #186 attempt 1 验收的原始三份附件，文件名中的 attempt-1 为原上传名称，不重命名、不重压缩。


## 10. M3 实测版式验证与受控修正

M3 在原有 M2 基础上新增只读版式测量和管理员受控 DOCX 段落格式修正。M3 的 Poppler/LibreOffice 均为可选本地依赖，不随安装包分发，也不会自动联网安装。

### 管理员本地依赖配置
- `pdfTextPath`：必需的可信 Poppler `pdftotext` 绝对路径，供 PDF/DOCX 文本坐标测量使用。
- `sofficePath`：DOCX 实测必需的可信 LibreOffice `soffice` 绝对路径；DOCX 会在隔离临时 profile 中转换为 PDF。
- `pdfFontsPath`：可选 `pdffonts` 字体清单工具。
- `pdfCairoPath`：可选 `pdftocairo` 第一页简单线段证据工具。

在插件详情页“运行配置”中填写绝对路径。企业离线环境由管理员从组织批准的软件源安装并固定版本、字体和许可；插件不会下载这些二进制。

### M3 只读版式验证
1. 打开模板管理中的“M3 版式验证与差异检查”，上传原稿和生成稿（同格式 PDF 或 DOCX，各不超过10MiB）。
2. 点击测量，检查渲染器、Poppler 版本、文本层和页数。
3. 配置至少一个固定文本锚点；锚点必须在原稿中唯一出现。当前管理界面默认容差2pt。
4. 可设置页数一致、锚点上下关系/最小间距和禁止残留文本。
5. 执行只读验证，结果为 pass/fail/not_verified；不会改写或发布文件。

DOCX 依赖同一配置的 LibreOffice 和 Poppler；PDF 直接读取文本层。坐标来自文本 bbox，不是像素差分；字体逐行映射、图形、裁剪、遮挡和实际 Office/WPS 渲染仍需人工核对。

### M3 管理员受控 DOCX 修正
1. 在“M3 管理员受控版式修正”上传 DOCX 并读取段落编号、来源 SHA256 和每段文本 SHA256。
2. 管理员提供 JSON 规则，逐段绑定 paragraph 与 text_sha256。仅允许 alignment（left/center/right/both）、space_before_pt/space_after_pt（0–72pt）、left_indent_pt/right_indent_pt（0–144pt）。
3. 确认后生成新 DOCX。只修改正文顶层段落的格式属性；正文文本及其他 OOXML 部件保持不变。表格、页眉页脚、图片、字体和页面边距不在自动修正范围内。
4. 原文件不覆盖，结果不自动注册或发布。将新 DOCX 重新上传进行 M3 版式验证，并在实际 Office/WPS 中人工复核。

### 智能体工具
`template_verify` 仅对已注册 DOCX/PDF 模板使用。先执行 `template_generate`，再传入同一模板 id、sha256、version、生成结果返回的绝对 path，以及管理员审核的 source-hash policy。输出路径必须位于插件配置的输出目录。policy 至少包含一个 fixed anchor；智能体不得自行发明锚点、容差、关系规则或残留文本。该工具只读，不自动修正或发布。

M3 CI #186 attempt 1：17/17 门禁、9/9 DSH 宿主矩阵、真实 PDF/DOCX、Chromium 版式验证和受控修正回归全部通过。此 CI 验收不替代企业实际设备、字体及 Office/WPS 视觉/业务验收。
