"""M3 controlled correction is explicit, source-bound and formatting-only."""
import io
import pathlib
import runpy
import zipfile
import xml.etree.ElementTree as ET
from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Pt

module=runpy.run_path(str(pathlib.Path(__file__).resolve().parents[1]/"src/layout_correct.py"))
preview=module["preview"];apply=module["apply"]
doc=Document()
doc.add_paragraph("Agency heading")
doc.add_paragraph("Body paragraph")
doc.sections[0].header.paragraphs[0].text="Protected header"
doc.add_table(rows=1,cols=1).cell(0,0).text="Protected table"
buf=io.BytesIO();doc.save(buf);source=buf.getvalue()
original=preview(source)
assert original["paragraph_count"]==2
policy={"schema":1,"source_sha256":original["source_sha256"],"corrections":[
 {"paragraph":1,"text_sha256":original["paragraphs"][0]["text_sha256"],"alignment":"center","space_after_pt":18},
 {"paragraph":2,"text_sha256":original["paragraphs"][1]["text_sha256"],"left_indent_pt":12,"space_before_pt":6}]}
output,report=apply(source,policy)
assert report["status"]=="structural_correction_applied"
assert report["document_text_unchanged"] and report["other_package_parts_unchanged"]
result=Document(io.BytesIO(output))
assert [p.text for p in result.paragraphs]==["Agency heading","Body paragraph"]
assert result.paragraphs[0].alignment==WD_ALIGN_PARAGRAPH.CENTER
assert abs(result.paragraphs[0].paragraph_format.space_after.pt-18)<0.1
assert abs(result.paragraphs[1].paragraph_format.left_indent.pt-12)<0.1
assert abs(result.paragraphs[1].paragraph_format.space_before.pt-6)<0.1
assert result.sections[0].header.paragraphs[0].text=="Protected header"
assert result.tables[0].cell(0,0).text=="Protected table"
with zipfile.ZipFile(io.BytesIO(source)) as a,zipfile.ZipFile(io.BytesIO(output)) as b:
 assert a.namelist()==b.namelist()
 for name in a.namelist():
  if name!="word/document.xml":assert a.read(name)==b.read(name)
for bad in [
 {"schema":1,"source_sha256":"b"*64,"corrections":policy["corrections"]},
 {"schema":1,"source_sha256":original["source_sha256"],"corrections":[{**policy["corrections"][0],"text_sha256":"c"*64}]},
 {"schema":1,"source_sha256":original["source_sha256"],"corrections":[{**policy["corrections"][0],"font_size_pt":14}]},
 {"schema":1,"source_sha256":original["source_sha256"],"corrections":[policy["corrections"][0],policy["corrections"][0]]},
 {"schema":1,"source_sha256":original["source_sha256"],"corrections":[{"paragraph":99,"text_sha256":"a"*64,"alignment":"center"}]},
]:
 try:apply(source,bad)
 except ValueError:pass
 else:raise AssertionError("Invalid correction policy must be rejected")

# A valid default-namespace DOCX is also supported: newly created w:* nodes
# must declare their prefix instead of emitting an unbound QName.
with zipfile.ZipFile(io.BytesIO(source)) as z:
 parts={name:z.read(name) for name in z.namelist()}
xml=parts["word/document.xml"]
xml=xml.replace(b'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"',b'xmlns="http://schemas.openxmlformats.org/wordprocessingml/2006/main"').replace(b'w:',b'')
parts["word/document.xml"]=xml
default_ns=io.BytesIO()
with zipfile.ZipFile(default_ns,"w",zipfile.ZIP_DEFLATED) as z:
 for name,data in parts.items():z.writestr(name,data)
default_source=default_ns.getvalue()
default_preview=preview(default_source)
default_policy={"schema":1,"source_sha256":default_preview["source_sha256"],"corrections":[
 {"paragraph":1,"text_sha256":default_preview["paragraphs"][0]["text_sha256"],"alignment":"center"}]}
default_output,_=apply(default_source,default_policy)
with zipfile.ZipFile(io.BytesIO(default_output)) as z:
 root=ET.fromstring(z.read("word/document.xml"))
 assert root.find(".//{http://schemas.openxmlformats.org/wordprocessingml/2006/main}pPr/{http://schemas.openxmlformats.org/wordprocessingml/2006/main}jc").attrib["{http://schemas.openxmlformats.org/wordprocessingml/2006/main}val"]=="center"

# Relationship metadata with DTD/entity declarations is rejected before parsing.
with zipfile.ZipFile(io.BytesIO(source)) as z:
 parts={name:z.read(name) for name in z.namelist()}
rel_name="word/_rels/document.xml.rels"
parts[rel_name]=b'<!DOCTYPE Relationships [<!ENTITY x "unsafe">]><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>'
bad_rel=io.BytesIO()
with zipfile.ZipFile(bad_rel,"w",zipfile.ZIP_DEFLATED) as z:
 for name,data in parts.items():z.writestr(name,data)
try:preview(bad_rel.getvalue())
except ValueError as ex:assert "declarations" in str(ex)
else:raise AssertionError("DTD in relationships must be rejected")

print("M3 controlled correction: source-bound paragraph formatting only; text and protected OOXML parts unchanged")
