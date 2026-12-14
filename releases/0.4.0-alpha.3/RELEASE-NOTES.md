# DSH Template Center 0.4.0-alpha.3 (M3)

- M1 原生 Word 模板派生与保护区域审核继续保留。
- M2 静态 PDF 正文/坐标解析、管理员审核及可编辑 DOCX 骨架继续保留。
- M3 新增 PDF/DOCX 实测文本几何、固定锚点、页数、相对间距、历史内容残留验证，结果区分 pass/fail/not_verified。
- 新增管理员受控 DOCX 顶层段落格式修正：仅对齐、段前/段后间距、左右缩进；来源和段落文本哈希绑定，正文及其他 OOXML 部件保持不变，不覆盖原件、不自动发布。
- 新增 template_verify agent tool：仅对已注册 DOCX/PDF、输出目录内生成文件及管理员 source-hash policy 生效。
- CI #186 attempt 1：17/17 门禁成功，Windows/Linux x64/Linux ARM64 的9/9宿主组合通过；三种离线包构建及下载回验通过。
- Poppler/LibreOffice 不随包分发；M3 文本几何测量不等同像素级视觉认证。企业现场 Office/WPS 及业务验收仍需完成。
