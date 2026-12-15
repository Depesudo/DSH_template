# 项目阶段总结与待办（更新至 2026-12-15）

## 最新文档能力状态

- M1、M2、M3 开发侧功能已完成；M3 并发保护最终 CI #222（提交 6669b4b）17/17 全部通过。M4.1 模板族第一阶段 CI #232/#233（提交 ce2d93e）17/17、69项单测通过；M4.2 alpha.5 CI #236（提交 1e8bbe0）17/17、72项单测通过，最终 compatibility-gate 通过。Windows/Linux x64、Linux ARM64 及三个 DSH 版本真实宿主矩阵全部通过。
- M3 CI #222 三种离线套件已生成并下载回验；正式 Release v0.4.0-alpha.3 仍指向旧提交 5961bec，正式归档待处理。M4.1 alpha.4 三包在 CI #232 构建并下载回验；M4.2 alpha.5 三包在 CI #236 构建并下载回验，artifact IDs：Windows 16851805729、Linux x64 16849184957、Linux 轻量 16851610325。它们目前是 Actions artifacts，正式 Release/Tag 尚待归档。
- M4.1 第一阶段已在 feat/0.4.0-alpha.4-m4-template-families 完成并通过 CI #232/#233；M4.2 已在 feat/0.4.0-alpha.5-m4-family-generation 完成开发侧验证并通过 CI #236：template_generate 可选绑定已审核模板族 ID/修订号，校验固定来源模板，生成质量报告记录必需章节/关键块检查、例外和缺失项。
- 真实 DSH 桌面 GUI、企业断网安装、企业样本及 Office/WPS 实际视觉验收仍需现场执行；CI 不替代现场验收。


## 验证基线

已通过门禁的 alpha.14：提交 cc0654f22b77f63b4c7f3c4f39b21dcff873b8ab；[CI 48255048966](https://github.com/Depesudo/DSH_template/actions/runs/48255048966) 七个作业成功。Node 32/32、Python 11/11，Chromium 管理交互，Windows 自包含/受限 PowerShell 安装回退，Linux 预装运行时离线构建，三实际发布 Harness（rc.3、rc.5、alpha.3）组件离线安装、技能和工具注册及 owner-only 管理接口均通过。已上传并下载复验的 Windows 与 Linux artifact 分别为 16260438428、16260711369。真实桌面、企业断网 profile 和 Office/WPS 格式保真仍需现场验收。

alpha.14.1 仅清理用户介绍、使用手册和短描述，CI 48446628550 已成功。alpha.15 P0 开发候选已实现 Linux 自动检测、安装路径联动、完整包与新 CI 测试；第二轮 CI 48448685420：Windows/轻量包、两平台真实 Office 读回、Chromium、Windows 三宿主通过；Linux 完整包因运行时清单差异失败，防止字节码写入及逐文件诊断修复已在第三轮 CI 48450264777 通过，三种包均生成并复验。Linux 三宿主因缺少 pnpm 可执行入口失败，独立私有 shim 和子进程 PATH 修复已在 [第四轮 CI 48451608407](https://github.com/Depesudo/DSH_template/actions/runs/48451608407) 复验通过：构建提交 05802bcc2d0f92443e06049f91d4d9aabeae5926，13/13 作业及最终门禁成功，三种指定验收包见 progress.md。P0 开发侧自动化已通过，现场验收仍未完成。

alpha.15.1：根据 Linux 用户实机安装失败反馈，恢复轻量包旧安装流程（直接 TGZ、旧 CLI 命令，不强制持久准备），保留 Python 自动定位及可选完整包；[CI 48461096744](https://github.com/Depesudo/DSH_template/actions/runs/48461096744) 13/13 与最终门禁已通过，三个 Linux 真实宿主旧轻量命令通过。用户随后提供原生界面错误“该路径不存在或不是有效的插件包”，正在定位现场路径/文件读取；需实际绝对路径、校验输出及宿主版本，不视为现场修复完成。alpha.15 既有 CI 通过记录不变。

alpha.15.2：现场 ENOENT 指向已删除 alpha.14 TGZ。新增所有发行包独立安装及升级要求；实现本插件直接本地引用重绑定、显式原生 profile 修复入口、备份与缺旧源跨版本回归。[首轮 CI 48468551756](https://github.com/Depesudo/DSH_template/actions/runs/48468551756) 三种包成功，Linux 完整/轻量包在三个实际宿主独立升级均通过；Windows 三宿主首次安装通过，但构造旧升级测试环境时 pnpm 因 8.3 短路径与完整路径不一致报 ERR_PNPM_UNEXPECTED_VIRTUAL_STORE。CI 测试路径规范化修复已在 [第二轮 CI 48470162133](https://github.com/Depesudo/DSH_template/actions/runs/48470162133) 通过，13/13 作业及最终门禁成功，三种包、三个真实宿主独立升级场景 9/9 成功（构建提交 34a316dd7f8f74ecab544d4da33c74cd06f43880，指定验收包见 progress.md）；不引入任何历史发行文件。P0 自动化门禁通过，原生 GUI/真实企业 profile 等现场验收仍待完成。

现场更新：alpha.15.2 通过 CI 后，用户再次报告 web profile 仍读取缺失的 alpha.14 TGZ。 用户随后提供 grep 证据，确认 package.json 直接 file: 依赖及 pnpm-lock.yaml importer、resolution、snapshot 同时引用旧源，非仅锁文件残留。现有修复入口适用于该声明形式，待执行并核验实际版本。P0 Linux 现场升级重新打开；核实安装入口、准确宿主/profile、manifest 与 lockfile 的实际引用，补充对应回归后才确认闭环。CI 通过不替代现场验证，P1/P2 暂缓。

alpha.15.3：现场追加证据表明 dsh 不在 PATH，repair-offline 版本参数为空导致退出。按用户要求新增 Linux 单安装入口、候选 launcher 发现与选择、旧路径修复及安装后核验，保留旧命令，不联网补装；无兼容 CLI 时安全停止。真实现场宿主路径待确认，新 CI 待验证。

alpha.15.4：alpha.15.3 CI 48491051822 三类套件均在 npm test 因 CLI mock fixture 被自动发现而失败，无产物；两平台 Office 和 Chromium 已通过。移出 fixture、限制测试专用配置路径、保留原有 shell/实际宿主门禁。新 CI 及现场仍待验收，P1/P2 暂缓。

alpha.15.5：alpha.15.4 CI 48493926283 13/13 通过后，实机旧 TGZ ENOENT 再现；当前包版本确认正确，web manifest/lock 未重绑定，备份及 launcher 检测为空，pnpm 11.22.0。新增无 CLI 的原生修复选项、持久源、明确版本确认与安装后核验；原真实 CLI 门禁之外增加现场 pnpm 版本的三个宿主 add 后端测试。实际产品和 GUI 待验收，不能仅据 CI 宣称 P0 闭环。

alpha.15.6：alpha.15.5 CI 48499238876 三包构建及下载复验通过，新增 pnpm 11.22.0 原生修复已重绑定但 host add 在测试强制迁移 store 后失败（ERR_PNPM_UNEXPECTED_STORE）；9/13 成功，3 失败，门禁跳过。保留该负向回归并独立验证原 store 正常、同路径冷缓存、跨 store 的真实宿主维护恢复；native 安装器不自动迁移或删除数据。新 CI 未完成，实机 P0 未闭环。

alpha.15.7：alpha.15.6 CI 48502327587 13/13 及新增 pnpm 专项 9/9 通过后，用户在正确版本安装时报告架构不匹配；实测 linux/arm64 Node v26.8.2，包 linux/x64。新增独立 ARM64 轻量构建与三真实宿主及现场 Node 版本回归，x64/arm64 明确命名，保持严格验证、原生/CLI 入口及独立 TGZ 升级；完整运行时仍仅 x64，ARM64 轻量依赖既有系统运行时。新 CI 和实机待验收，P0 未闭环。

alpha.15.8：alpha.15.7 CI 48506555526 17/17 通过后，按用户需求统一 Linux 轻量包为单一受审计的 runtime-free 产物，取消用户选择 CPU 架构；x64/ARM64 真实宿主下载同一 artifact，完整包仍严格匹配。保留旧路径、store、现场 Node、模板管理及离线能力。新 CI 和实机待验收。

alpha.15.9：alpha.15.8 CI 通过但现场业务根目录及 profile 权限拒绝。按用户要求恢复 alpha.14 便利性并加入卸载，采用独立安装存储、按需修复、可信组确认/不安全 profile 宿主维护、原生 Remote 卸载。现场实际权限未知，P0 待 CI 及实机验收。

alpha.15.10：按更正需求撤回 alpha.15.9 插件卸载功能（#84 真实宿主卸载测试失败），保留安装便利性改进。新增注册模板逻辑删除、回收站恢复、精确版本/库及 owner 校验，历史和原文件保留；真实宿主和 Chromium 回归纳入原门禁。现场仍待验收，P0 未闭环。

alpha.15.11：alpha.15.10 #85 17/17 成功，用户反馈现场验证可以。本轮只优化集成模板库分类概览及条件分页搜索，不改变安装、注册数据、智能体及批量工作流。新 CI 与现场 UI 待验收。

## 通用文档版式增强（更新至2026-12-15）
P1-P4 已完成开发侧 CI；M1、M2、M3 开发侧实现完成，M3 并发保护 CI #222 17/17 通过。M4.1 模板族第一阶段 CI #232/#233 17/17、69项单测通过；M4.2 alpha.5 在 feat/0.4.0-alpha.5-m4-family-generation 完成并通过 CI #236（17/17、72项单测、最终 compatibility-gate 全部通过）。真实 Windows/Linux x64/Linux ARM64 与三个 DSH 版本矩阵验证 family generation 和质量报告；三类离线包构建并下载回验。企业真实样本、真实 DSH 桌面 GUI、Office/WPS 视觉验收仍需现场完成；正式 GitHub Release/Tag 仍待归档。路线见 [layout-capability-roadmap.md](layout-capability-roadmap.md)。

## 文档能力阶段（2026-12-11 用户确认）
用户授权自主推进 P2-P4。P1 #89 17/17；P2 0.3.0-alpha.2 #90 17/17；P3 0.3.0-alpha.3 #91 与 P4 0.3.0-alpha.4 独立分支按实际 CI 验收。P4 已实现结构质量报告和本地视觉对照，复杂任意文档/业务计算、真实企业样本及现场视觉仍有边界。
已发布 alpha.15.11 为安装/模板管理基线。当前启动 P1 0.3.0-alpha.1 候选；新增解析/审核/检索代码与回归。首轮 #88 Chromium 和双平台 Office 互操作通过，三类包均因 README 开发说明违反已有用户指南专用门禁而失败；修正 README 后重新构建，仍待最终 CI 及真实样本确认。后续 P2 Word/Excel 深度生成、P3 PPT/PDF、P4 质量闭环，按 [document-capability-roadmap.md](document-capability-roadmap.md) 验收；原 Provider、集中治理计划独立保留，不把旧路线编号混同。Agentic/RAGFlow 仍暂缓。

## 已完成的开发

| 模块 | 当前能力 |
|---|---|
| 本地资源 | 目录直读与注册模板统一搜索；6种格式；名称、分类、别名、用途加权检索 |
| 管理与版本 | 插件详情页四入口；上传、编辑、搜索、筛选、下载、历史、恢复；独立 ID、SHA256、版本固定、不覆盖源文件 |
| 批量 | 新增和替换；逐项发布、分类、匹配、人工审核、同分类同名新增拦截、重复目标保护、中断结果 |
| 智能解析 | 本地规则结构预览、标准占位符、Word/Excel 简单空白候选，字段定义随版本保存；字段类型/必填校验和版本变化保护 |
| 通用 Skill | enterprise-template，五个本地工具；每份模板不再单独写 Skill |
| 安全 | 宿主 owner-only 管理路由、路径隔离、写锁、限额、文件完整性校验 |
| 离线交付 | Windows x64 与 Linux x86_64 glibc 私有运行时完整包、Linux 轻量包、CI 构建/验证/恢复、两平台精确三版本门禁 |

## 原路线图对照

| 原计划 | 当前状态 | 待完成 |
|---|---|---|
| 0.1.0 稳定本地中心 | 功能主体实现，尚未稳定 | Linux 自动识别/完整离线运行时已通过自动化门禁；真实桌面及企业断网安装升级、Office/WPS 视觉及异常恢复现场验收仍待完成 |
| 0.2.0 Provider | 未实现 | NAS/HTTP/Git 可选来源、统一资源清单、同步/离线缓存、冲突处理 |
| 0.3.0 检索与字段增强 | 部分提前实现 | 更准确的语义匹配、可选内网模型辅助分析、复杂模板映射及质量验证 |
| 0.4.0 发布治理 | 部分实现 | CI 基础构建门禁及版本恢复已有；正式签名、审批、增量分发、自动同步及可审计发布未实现 |
| 0.5.0 Office/PDF 深度处理 | 部分实现 | 动态表格/行、循环与条件、数值类型及公式、复杂排版、PPT 复杂结构、PDF 填写、真实文件格式验证 |
| 1.0.0 稳定企业部署 | 未完成 | 权限、审计、稳定性、安全与全部现场验收 |
| Agentic / RAGFlow | 按 ADR-0001 暂缓 | 不算已承诺开发项，未来另行评估 |

额外已讨论：Linux 可信 Python 路径探测及安装配置联动已通过 CI；尚未实现目录层级批量导入、批量撤销、自动清理（属于进一步建议而非现有承诺）。当前批量新增为多文件选择，逐项写入；没有全批事务。原计划的 AI 语义解析依旧仅设计，现有解析为规则辅助人工确认。签名与企业权限不能用已有 SHA256 校验或 owner gate 替代。

## 建议优先顺序

P0：alpha.15 已通过全部 CI，当前进入实机验收；尚需完成真实桌面、企业断网升级、真实模板生成视觉格式、异常恢复及运行时企业准入，收敛到 0.1.0 稳定候选。P1：在本地规则基础上增加可选内网模型辅助解析、语义检索和复杂字段处理。P2：集中 Provider、同步/缓存、审批、签名和审计。保持通用 Skill 与模板数据解耦，Agentic/RAGFlow 暂不纳入。

## alpha.15 P0 任务状态（最终门禁通过后）

| 任务 | 状态 | 验收依据 |
|---|---|---|
| 可信 Python 自动探测 | CI 通过 | Linux 实际系统检测、单测 |
| 安装路径联动 | 轻量包 CI 通过 | 版本级 0600 选择文件、轻量包安装联动及优先级回归 |
| Linux x64 完整包 | CI 及最终门禁通过 | 固定来源构建、内置 TGZ、tar 传输、下载复验 |
| Linux 安装/回退 | 两种包准备/回退及 CLI shim CI 通过 | 限制 PATH、删除传输目录及版本目录复验 |
| Windows/Linux Office 真实样本 | 两平台 CI 通过 | 三格式真实文件读回及候选区域样式检查 |
| Windows/Linux 三版本宿主 | Windows 3/3、Linux 3/3 全部通过 | 六个真实发布宿主组件作业 |
| Linux 旧安装流程兼容 | alpha.15.1 CI 通过，原生 GUI 待复验 | 直接 TGZ、旧 CLI、链接目录及三宿主测试 |
| 独立安装 / 缺旧 TGZ 升级 | CI 9/9 通过；Linux 现场 ENOENT 再现，未闭环 | Windows、Linux 三种包，合成旧源删除及新 store 实际宿主验证 |
| Linux 单入口 / 无全局 CLI | alpha.15.3 候选待 CI | web、中文旧源、真实 off-PATH CLI、安装后核验 |
| 企业现场验收 | 待实机 | 两平台验收清单；用户安装失败原因待日志 |
| P1/P2 | 未启动 | 保持原计划不变 |
