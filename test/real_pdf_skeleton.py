"""Real Poppler extraction + independent Word reader, CI only."""
import hashlib
import pathlib
import runpy
import sys
import tempfile
from docx import Document

m=runpy.run_path(str(pathlib.Path(__file__).resolve().parents[1]/"src/pdf_skeleton.py"))
def fixture(text=True):
    stream=b"BT /F1 14 Tf 72 740 Td (Fixed heading) Tj 0 -36 Td (Old report) Tj ET" if text else b"72 720 150 30 re S"
    objs=[b"<< /Type /Catalog /Pages 2 0 R >>",b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
          b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
          b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
          b"<< /Length "+str(len(stream)).encode()+b" >>\nstream\n"+stream+b"\nendstream"]
    out=bytearray(b"%PDF-1.4\n"); offsets=[0]
    for i,o in enumerate(objs,1):
        offsets.append(len(out));out.extend(str(i).encode()+b" 0 obj\n"+o+b"\nendobj\n")
    x=len(out);out.extend(b"xref\n0 6\n0000000000 65535 f \n")
    for pos in offsets[1:]:out.extend(f"{pos:010d} 00000 n \n".encode())
    out.extend(f"trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n{x}\n%%EOF\n".encode())
    return bytes(out)
with tempfile.TemporaryDirectory() as work:
    source=pathlib.Path(work)/"source.pdf";data=fixture();source.write_bytes(data)
    report=m["extract_pdf"](source,sys.argv[1],sys.argv[2])
    assert report["fonts"]["status"]=="document_inventory"
    assert any("Helvetica" in font["description"] for font in report["fonts"]["fonts"])
    assert report["source_sha256"]==hashlib.sha256(data).hexdigest()
    lines=report["pages"][0]["lines"]
    assert [l["text"] for l in lines]==["Fixed heading","Old report"], lines
    assert all(l["geometry"]["height_pt"]>0 for l in lines)
    review={"schema":1,"source_sha256":report["source_sha256"],"report_sha256":m["report_hash"](report),"confirm":True,
            "regions":[{"id":l["id"],"role":"fixed","text_sha256":m["digest"](l["text"].encode())} for l in lines]}
    review["regions"][1].update(role="variable",key="report")
    out=pathlib.Path(work)/"draft.docx";out.write_bytes(m["docx_skeleton"](report,review))
    doc=Document(out)
    assert [p.text for p in doc.paragraphs]==["Fixed heading","{{report}}"]
    assert abs(doc.sections[0].page_width.pt-595)<1
    assert source.read_bytes()==data
    assert m["report_hash"](m["extract_pdf"](source,sys.argv[1],sys.argv[2]))==review["report_sha256"]
    source.write_bytes(fixture(False))
    assert m["extract_pdf"](source,sys.argv[1],sys.argv[2])["status"]=="no_text_layer"
print("M2 real PDF text extraction and independent editable DOCX read-back passed")
