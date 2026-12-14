"""CI-only M3 end-to-end local PDF/DOCX render and geometry evidence."""
import hashlib
import io
import pathlib
import runpy
import sys
import tempfile
import zipfile
from docx import Document
from docx.shared import Pt

module=runpy.run_path(str(pathlib.Path(__file__).resolve().parents[1]/"src/layout_evidence.py"))
render=module["render_input"]
inspect=module["inspect_docx"]

def pdf(lines):
    objs=[]
    stream=("BT /F1 14 Tf 72 740 Td ("+lines[0]+") Tj 0 -36 Td ("+lines[1]+") Tj ET").encode("ascii")
    objs=[b"<< /Type /Catalog /Pages 2 0 R >>",
          b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
          b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
          b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
          b"<< /Length "+str(len(stream)).encode()+b" >>\nstream\n"+stream+b"\nendstream"]
    out=bytearray(b"%PDF-1.4\n");offsets=[]
    for i,obj in enumerate(objs,1):
        offsets.append(len(out));out.extend(str(i).encode()+b" 0 obj\n"+obj+b"\nendobj\n")
    x=len(out);out.extend(b"xref\n0 6\n0000000000 65535 f \n")
    for pos in offsets:out.extend(f"{pos:010d} 00000 n \n".encode())
    out.extend(f"trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n{x}\n%%EOF\n".encode())
    return bytes(out)

with tempfile.TemporaryDirectory() as d:
    root=pathlib.Path(d);a=root/"source.pdf";b=root/"output.pdf"
    raw=pdf(["Agency","Document 001"]);a.write_bytes(raw);b.write_bytes(pdf(["Agency","Document 001"]))
    (root/"a").mkdir();(root/"b").mkdir()
    e1=render(raw,"source.pdf",root/"a",None,sys.argv[1],None,sys.argv[3])
    e2=render(b.read_bytes(),"output.pdf",root/"b",None,sys.argv[1],None,sys.argv[3])
    assert e1["visual_preview_status"]=="available" and e2["visual_preview_status"]=="available"
    assert __import__("base64").b64decode(e1["visual_preview_png_base64"]).startswith(bytes([137,80,78,71,13,10,26,10]))
    assert e1["source_sha256"]==hashlib.sha256(raw).hexdigest()
    assert e1["pages"][0]["lines"][0]["text"]=="Agency"
    assert e1["parser_signature"]==e2["parser_signature"]
    assert e1["pages"][0]["lines"][0]["bbox"]==e2["pages"][0]["lines"][0]["bbox"]

    source=root/"source.docx";generated=root/"generated.docx"
    for path,body in ((source,"Original heading"),(generated,"Original heading")):
        doc=Document();p=doc.add_paragraph(body);p.style="Heading 1";p.paragraph_format.space_after=Pt(18);doc.add_paragraph("Body");doc.save(path)
    office=sys.argv[2]
    (root/"c").mkdir();(root/"d").mkdir()
    d1=render(source.read_bytes(),"source.docx",root/"c",office,sys.argv[1],None,sys.argv[3])
    d2=render(generated.read_bytes(),"generated.docx",root/"d",office,sys.argv[1],None,sys.argv[3])
    assert d1["visual_preview_status"]=="available" and d2["visual_preview_status"]=="available"
    assert d1["source_sha256"]==hashlib.sha256(source.read_bytes()).hexdigest()
    assert d1["renderer"].startswith("LibreOffice ")
    assert d1["parser_signature"]==d2["parser_signature"]
    assert any(line["text"]=="Original heading" for page in d1["pages"] for line in page["lines"])
    assert any(line["text"]=="Body" for page in d2["pages"] for line in page["lines"])
    inspect(source.read_bytes())
    with zipfile.ZipFile(io.BytesIO(source.read_bytes())) as z:
        names=z.namelist()
        parts={name:z.read(name) for name in names}
    rel=next(n for n in names if n.endswith(".rels"))
    parts[rel]=parts[rel].replace(b"</Relationships>",b'<Relationship Id="external" Type="http://example.invalid" Target="https://example.invalid/" TargetMode="External"/></Relationships>')
    bad=io.BytesIO()
    with zipfile.ZipFile(bad,"w",zipfile.ZIP_DEFLATED) as z:
        for name,data in parts.items():z.writestr(name,data)
    try:inspect(bad.getvalue())
    except ValueError as ex:assert "External" in str(ex)
    else:raise AssertionError("External DOCX relationship must be rejected")
print("M3 PDF/DOCX local render and measured geometry evidence passed")
