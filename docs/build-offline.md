# 0.4.0-alpha.7 离线套件构建与交付

## 固定源码

- 仓库：Depesudo/DSH_template
- 分支：feat/0.4.0-alpha.7-offline-tools
- 插件版本：0.4.0-alpha.7
- 构建前以 `git rev-parse HEAD` 核对源码提交与对应的 GitHub Actions 记录。

构建必须从对应分支/提交执行，不能拿旧版本的 plugin.tgz、依赖目录或清单替代新版本产物。建议联网构建机使用 Node.js 24.9.0 或更高兼容版本、npm 和 pnpm 11.28.5；Windows/Linux 完整包须在对应目标操作系统和目标架构的构建机生成。

## 交付套件

| 套件 | 目标设备 | 内容 |
|---|---|---|
| Windows x64 self-contained | Windows x64 | 私有 Node/npm/pnpm、内置 Python、插件 TGZ、安装/检查/回退脚本 |
| Linux x64 / ARM64 self-contained | Linux x86_64 或 aarch64 glibc | 私有 Node/npm/pnpm、内置 Python、插件 TGZ、安装/检查/回退脚本 |
| Linux preinstalled universal | 已有运行环境的 Linux x64/ARM64 | 架构通用源码/数据 TGZ；使用设备已有 Node、Python 和宿主包管理器 |

Linux 通用轻量包是 x64 构建、在原生 x64 和 ARM64 CI 上对同一 artifact 做验证；它不携带 Node/Python 原生运行时。Linux 完整包分别适配 x64 和 ARM64。宿主机需有 glibc 2.36 或更高版本，不支持 musl。完整包均内置文档工具。

完整包构建机需 Python 3.12、curl 和原生架构环境。Linux 还要能运行 Docker，从 Debian bookworm-slim 提取 Writer、Poppler、字体和关联动态库。Windows 在构建机验证 LibreOffice MSI 发布者并执行管理解包，Poppler 校验 GitHub 归档摘要。思源黑体来自 Adobe 2.005R。安装机不需要 Docker、联网或手动安装办公软件。构建使用全新工作区。工具来源和许可见套件的 document-sources.json、third-party-licenses 以及内置归档。再次构建时记录实际下载版本和摘要，上游版本可能变化。

## 联网构建准备

~~~bash
git clone --branch feat/0.4.0-alpha.7-offline-tools https://github.com/Depesudo/DSH_template.git
cd DSH_template
npm install -g pnpm@11.28.5 --ignore-scripts --no-audit --no-fund
~~~

先确认 package.json 中版本为 0.4.0-alpha.7，并确认 engines.dsh 与兼容矩阵一致。

### Windows x64 完整包

在 Windows x64 联网构建机的 PowerShell 中执行：

~~~powershell
.\tools\prepare-windows-runtime.ps1
$r = Join-Path $PWD 'dist\windows-runtime'
npm run offline:build -- --node-dir "$r\node-v24.9.0-win-x64" --python-dir "$r\python" --runtime-record "$r\runtime-provenance.json" --out dist/offline-kit
~~~

构建完成后，dist/offline-kit 包含 plugin.tgz、清单、校验及安装/回退脚本和完整运行时。

### Linux x64 / ARM64 完整包

在目标架构的 Linux glibc 联网构建机执行，ARM64 将以下两处 linux-x64 改为 linux-arm64。

~~~bash
sh tools/prepare-linux-runtime.sh
npm run offline:build -- \
  --node-dir dist/linux-runtime/node-v24.9.0-linux-x64 \
  --python-dir dist/linux-runtime/python-normalized \
  --runtime-record dist/linux-runtime/runtime-provenance.json \
  --out dist/offline-kit
sh test/linux_installer_smoke.sh dist/offline-kit
mkdir -p dist/release
tar -czf dist/release/dsh-template-center-0.4.0-alpha.7-linux-x64.tar.gz -C dist/offline-kit .
~~~

### Linux 通用轻量包

在 Linux x64 联网构建机执行；Python 必须是本机可执行的 Python 3.10+ 绝对路径：

~~~bash
python_path=$(python3 -c 'import sys; print(sys.executable)')
npm run offline:build -- --python-path "$python_path" --out dist/offline-kit
sh test/linux_preinstalled_smoke.sh dist/offline-kit "$python_path"
~~~

不要传入 --node-dir 或 --python-dir；否则会进入完整运行时/架构限定构建路径。通用包审计会检查完整 TGZ 及捆绑依赖不含原生二进制、架构限定和安装钩子。

## 构建验证

npm run offline:build 会执行依赖解析与捆绑、单元测试、真实 Office 文件结构测试、TGZ 安装验证、离线依赖检查、文件清单及哈希校验。完整包还会核对内置 Node/Python 运行时来源与版本。CI 另外执行：

- Windows x64 与 Linux x64 完整套件构建、上传后下载回验；
- Linux 通用轻量包在 x64 和原生 ARM64 上对同一 artifact 验证；
- DSH 0.2.2-rc.3、0.2.2-rc.5、0.2.3-alpha.3 的真实宿主工具注册、调用和安装/维护回归；
- Chromium 管理界面、成稿派生、PDF 转 Word、版式工具和模板族、PDF/DOCX 真实读回及 Windows/Linux Office 互操作测试。

只有完整 CI 全绿才交付。

## 本次 CI 产物

在 [GitHub Actions](https://github.com/Depesudo/DSH_template/actions) 选择对应分支和提交，核对结果后从 **Artifacts** 下载。以下以首次构建为例，重跑会改变末尾编号。

| Artifact 名称 | 适用设备 |
|---|---|
| dsh-template-center-0.4.0-alpha.7-windows-x64-self-contained-preview-attempt-1 | Windows x64 |
| dsh-template-center-0.4.0-alpha.7-linux-x64-self-contained-attempt-1 | Linux x86_64 glibc |
| dsh-template-center-0.4.0-alpha.7-linux-arm64-self-contained-attempt-1 | Linux ARM64 glibc |
| dsh-template-center-0.4.0-alpha.7-linux-preinstalled-preview-attempt-1 | 已有 Node/Python 的 Linux x64/ARM64 |

GitHub Actions artifact 是构建工作流附件，不等同于 GitHub Release 资产或永久版本标签；请在 artifact 过期前下载并在企业内部制品库归档。下载后先校验套件完整性，再按使用手册安装。不要只把 plugin.tgz 当作完整自包含离线套件。

## 目标设备安装

- Windows x64：解压 ZIP，运行 tools/check-offline.cmd，再运行 tools/install-offline.cmd，选择推荐模式 1。
- Linux 完整包：解压外层 ZIP 和内层 tar.gz，保留执行权限，运行 sh tools/check-offline.sh 与 sh tools/install-offline.sh。
- Linux 通用轻量包：解压 ZIP，按使用手册选择可信 plugin.tgz；如使用脚本升级，执行 sh tools/install-offline.sh 并选择实际 profile。

所有安装均需先确认来源可信、备份模板库/输出目录/宿主配置并遵守组织断网要求。目标设备不需要执行源码构建步骤。
