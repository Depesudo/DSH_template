"""M2 bounded Poppler XHTML text-layer parser; no network or OCR."""
import math
import re
import xml.etree.ElementTree as ET

MAX_XML = 4 * 1024 * 1024
MAX_PAGES = 20
MAX_LINES = 2000

def parse_bbox(data):
    if not isinstance(data, bytes) or not data or len(data) > MAX_XML:
        raise ValueError("Invalid bbox output size")
    # Poppler emits a fixed XHTML public doctype; strip only that exact form.
    data = re.sub(br'<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1\.0 Transitional//EN"\s+"http://www\.w3\.org/TR/xhtml1/DTD/xhtml1-transitional\.dtd"\s*>', b'', data, count=1)
    if re.search(br'<!\s*(DOCTYPE|ENTITY)', data, re.I):
        raise ValueError("DTD/entity forbidden")
    # Reject non-UTF-8 encodings before scanning/parsing XML.
    data.decode('utf-8', errors='strict')
    if b'\x00' in data:
        raise ValueError('Invalid XML encoding')
    root = ET.fromstring(data)
    def tag(e):
        return e.tag.rsplit("}", 1)[-1]
    def number(e, key):
        v = float(e.attrib[key])
        if not math.isfinite(v) or abs(v) > 20000:
            raise ValueError("Invalid coordinate")
        return v
    pages = []
    total = 0
    for page in root.iter():
        if tag(page) != "page":
            continue
        if len(pages) >= MAX_PAGES:
            raise ValueError("Page limit exceeded")
        width, height = number(page, "width"), number(page, "height")
        if min(width, height) <= 0:
            raise ValueError("Invalid page size")
        lines = []
        for line in page.iter():
            if tag(line) != "line":
                continue
            words = ["".join(w.itertext()) for w in line if tag(w) == "word"]
            text = " ".join(words).strip()
            if not text:
                continue
            box = [number(line, k) for k in ("xMin", "yMin", "xMax", "yMax")]
            if not (0 <= box[0] < box[2] <= width + 1 and 0 <= box[1] < box[3] <= height + 1):
                raise ValueError("Invalid line bounds")
            total += 1
            if total > MAX_LINES or len(text) > 10000:
                raise ValueError("Text limit exceeded")
            lines.append({"id": f"p{len(pages)+1}-l{len(lines)+1}", "text": text, "bbox": box,
                          "geometry": {"height_pt": round(box[3]-box[1], 2),
                                       "center_offset_pt": round((box[0]+box[2]-width)/2, 2)}})
        pages.append({"page": len(pages)+1, "width": width, "height": height, "lines": lines})
    if not pages:
        raise ValueError("No pages")
    return {"schema": 1, "status": "text_layer_preview" if total else "no_text_layer",
            "coordinate_system": "poppler_bbox_top_left_pt", "pages": pages,
            "fonts": "not_available", "graphics": "not_available",
            "content_is_untrusted": True, "visual_review_required": True}

# Optional administrator-only prototype. The approved executable is never
# discovered from a PDF or downloaded. No changes to the AcroForm workflow.
import argparse
import hashlib
import io
import json
import pathlib
import subprocess
import tempfile
import time
import zipfile

MAX_PDF = 25 * 1024 * 1024
MAX_REVIEW = 1024 * 1024

def digest(data):
    return hashlib.sha256(data).hexdigest()

def read_bounded(path, limit):
    with pathlib.Path(path).open("rb") as stream:
        data = stream.read(limit + 1)
    if not data or len(data) > limit:
        raise ValueError("Input size invalid")
    return data

def run_bounded(args, directory, limit=MAX_XML, timeout=20):
    # Redirect to private files rather than accumulating unbounded PIPE data.
    with tempfile.TemporaryFile(dir=directory) as out, tempfile.TemporaryFile(dir=directory) as err:
        with subprocess.Popen(args, cwd=directory, stdin=subprocess.DEVNULL,
                              stdout=out, stderr=err, shell=False) as child:
            deadline = time.monotonic() + timeout
            try:
                while child.poll() is None:
                    if time.monotonic() >= deadline:
                        raise ValueError("PDF parser timeout")
                    if out.tell() > limit or err.tell() > 65536:
                        raise ValueError("PDF parser output limit")
                    time.sleep(0.025)
            finally:
                if child.poll() is None:
                    child.kill()
                    child.wait()
            if child.returncode != 0:
                raise ValueError("PDF parser rejected input")
            if out.tell() > limit or err.tell() > 65536:
                raise ValueError("PDF parser output limit")
            out.seek(0)
            err.seek(0)
            return out.read(limit + 1), err.read(65537)

def parse_fonts(data):
    # pdffonts is a document-level inventory, never a per-glyph mapping.
    rows = data.decode("utf-8", errors="strict").splitlines()
    separator = next((i for i, row in enumerate(rows) if re.fullmatch(r"[- ]+", row) and "-" in row), None)
    if separator is None:
        raise ValueError("Unknown pdffonts output")
    result = []
    for row in rows[separator+1:]:
        if not row.strip():
            continue
        match = re.fullmatch(r"(.*?)\s+(yes|no)\s+(yes|no)\s+(yes|no)\s+(\d+)\s+(\d+)\s*", row)
        if not match or len(result) >= 200:
            raise ValueError("Unsupported font inventory")
        description, embedded, subset, unicode_map, obj, gen = match.groups()
        result.append({"description": description[:300], "embedded": embedded=="yes",
                       "subset": subset=="yes", "unicode_map": unicode_map=="yes",
                       "object": int(obj), "generation": int(gen)})
    return {"status":"document_inventory", "fonts":result, "line_mapping":"not_available"}

def parse_svg_lines(data):
    # Cairo SVG evidence only: no execution, embedded images, external fetch,
    # transforms, glyph outlines or inferred strokes. Coordinates are SVG user
    # units, not asserted to match pdftotext or Word.
    if not data or len(data)>MAX_XML or b"\x00" in data:
        raise ValueError("Invalid SVG size/encoding")
    data.decode("utf-8", errors="strict")
    if re.search(br"<!\s*(DOCTYPE|ENTITY)",data,re.I):
        raise ValueError("SVG declarations forbidden")
    root=ET.fromstring(data)
    if root.tag!="{http://www.w3.org/2000/svg}svg":
        raise ValueError("Expected SVG root")
    number=r"[+-]?(?:\d+(?:\.\d*)?|\.\d+)"
    pattern=re.compile(rf"\s*M\s+({number})[ ,]+({number})\s+L\s+({number})[ ,]+({number})\s*")
    found=[]
    skipped=0
    def walk(e, blocked=False, inherited_stroke=None, depth=0):
        nonlocal skipped
        if depth>64:
            raise ValueError("SVG nesting limit")
        kind=e.tag.rsplit("}",1)[-1]
        if kind in ("defs","symbol","clipPath","mask","pattern"):
            return
        blocked=blocked or any(k in e.attrib for k in ("transform","clip-path","mask","filter"))
        style=dict(v.split(":",1) for v in e.get("style","").split(";") if ":" in v)
        blocked=blocked or any(k in style for k in ("transform","clip-path","mask","filter"))
        stroke=e.get("stroke",style.get("stroke",inherited_stroke))
        if kind in ("path","line","rect","polyline","polygon","image","use"):
            coords=None
            if not blocked and stroke and stroke!="none":
                if kind=="path":
                    match=pattern.fullmatch(e.get("d",""))
                    if match: coords=[float(v) for v in match.groups()]
                elif kind=="line":
                    try: coords=[float(e.attrib[k]) for k in ("x1","y1","x2","y2")]
                    except (KeyError,ValueError): pass
            if coords and all(math.isfinite(v) and abs(v)<=20000 for v in coords) and (abs(coords[0]-coords[2])<0.1 or abs(coords[1]-coords[3])<0.1):
                if len(found)>=200:
                    raise ValueError("SVG line limit")
                found.append({"endpoints":coords,"stroke":stroke[:100],"kind":"axis_aligned_segment"})
            else:
                skipped+=1
        for child in e:
            walk(child,blocked,stroke,depth+1)
    walk(root)
    return {"status":"partial_svg_evidence","coordinate_system":"svg_user_units",
            "view_box":root.get("viewBox","")[:100],"segments":found,
            "unsupported_objects":skipped,"auto_reproduce":False}

def extract_pdf(source, executable, fonts_executable=None, cairo_executable=None):
    source = pathlib.Path(source)
    exe = pathlib.Path(executable)
    if not exe.is_absolute() or not exe.is_file():
        raise ValueError("Explicit approved pdftotext executable required")
    exe = exe.resolve(strict=True)
    data = read_bounded(source, MAX_PDF)
    if not data.startswith(b"%PDF-"):
        raise ValueError("Invalid PDF header")
    with tempfile.TemporaryDirectory(prefix="dsh-pdf-preview-") as work:
        snapshot = pathlib.Path(work) / "source.pdf"
        snapshot.write_bytes(data)
        a, b = run_bounded([str(exe), "-v"], work, 65536)
        version = (a+b).decode("utf-8", errors="replace").splitlines()
        if not version or not re.search(r"pdftotext version [0-9]", version[0], re.I):
            raise ValueError("Unexpected parser identity")
        xml, _ = run_bounded([str(exe), "-f", "1", "-l", str(MAX_PAGES+1),
                              "-enc", "UTF-8", "-bbox-layout", str(snapshot), "-"], work)
        report = parse_bbox(xml)
        if fonts_executable:
            font_tool = pathlib.Path(fonts_executable)
            if not font_tool.is_absolute() or not font_tool.is_file():
                raise ValueError("Explicit approved pdffonts executable required")
            font_tool = font_tool.resolve(strict=True)
            fa, fb = run_bounded([str(font_tool), "-v"], work, 65536, timeout=5)
            fv = (fa+fb).decode("utf-8", errors="replace").splitlines()
            if not fv or not re.search(r"pdffonts version [0-9]", fv[0], re.I):
                raise ValueError("Unexpected font parser identity")
            inventory, _ = run_bounded([str(font_tool), "-f", "1", "-l", str(MAX_PAGES), str(snapshot)], work, 262144, timeout=10)
            report["fonts"] = parse_fonts(inventory)
            report["fonts"]["parser"] = fv[0][:200]
        if cairo_executable:
            cairo=pathlib.Path(cairo_executable)
            if not cairo.is_absolute() or not cairo.is_file():
                raise ValueError("Explicit approved pdftocairo executable required")
            cairo=cairo.resolve(strict=True)
            # Only the first page, and only direct simple lines as evidence.
            # stdout target avoids writing unbounded SVG output by name.
            svg,_=run_bounded([str(cairo),"-svg","-f","1","-l","1",str(snapshot),"-"],work,MAX_XML,timeout=10)
            report["graphics"]=parse_svg_lines(svg)
            report["graphics"]["page"]=1

    report["source_sha256"] = digest(data)
    report["parser"] = version[0][:200]
    report["warnings"] = ["Font inventory, if available, does not establish line fonts or installed fonts.", "Text-layer reading order and whitespace may differ from the PDF.",
                          "Fonts, graphics, rotation and crop fidelity are not verified.",
                          "Word margins, indent, centering and spacing are geometry-based estimates; not measured Word layout.",
                          "Not OCR; never auto-publish or claim visual equivalence."]
    if any(not p["lines"] for p in report["pages"]):
        report["warnings"].append("One or more pages have no extracted text.")
    return report

def report_hash(report):
    return digest(json.dumps(report, ensure_ascii=False, sort_keys=True,
                             separators=(",", ":")).encode("utf-8"))

def approved_lines(report, review):
    if report.get("status") != "text_layer_preview" or not report.get("source_sha256"):
        raise ValueError("No reviewed text-layer source")
    if any(not p["lines"] for p in report["pages"]):
        raise ValueError("Empty/mixed scan pages require manual reconstruction")
    if not isinstance(review, dict) or set(review) != {"schema", "source_sha256", "report_sha256", "regions", "confirm"}:
        raise ValueError("Invalid review contract")
    if (review["schema"] != 1 or review["confirm"] is not True
            or review["source_sha256"] != report["source_sha256"]
            or review["report_sha256"] != report_hash(report)):
        raise ValueError("Review is not bound to current PDF preview")
    expected = {l["id"]: l for p in report["pages"] for l in p["lines"]}
    regions = review["regions"]
    if not isinstance(regions, list) or len(regions) != len(expected):
        raise ValueError("Every extracted line requires explicit review")
    result, keys = {}, set()
    for region in regions:
        if not isinstance(region, dict) or region.get("id") not in expected or region["id"] in result:
            raise ValueError("Unknown or duplicate review region")
        line = expected[region["id"]]
        role = region.get("role")
        fields = {"id", "role", "text_sha256"}
        if role == "variable":
            fields.add("key")
        if set(region) != fields or region["text_sha256"] != digest(line["text"].encode("utf-8")):
            raise ValueError("Invalid or stale line approval")
        if role == "fixed":
            if re.search(r"\{\{[A-Za-z_][A-Za-z_0-9]{0,63}\}\}", line["text"]):
                raise ValueError("Fixed line contains a template marker")
            value = line["text"]
        elif role == "variable":
            key = region["key"]
            if not isinstance(key, str) or not re.fullmatch(r"[A-Za-z_][A-Za-z_0-9]{0,63}", key) or key in keys:
                raise ValueError("Invalid or duplicate field key")
            keys.add(key)
            if len(keys) > 80:
                raise ValueError("Too many variable fields")
            value = "{{" + key + "}}"
        else:
            raise ValueError("Role must be fixed or variable")
        result[region["id"]] = value
    if set(result) != set(expected):
        raise ValueError("Incomplete line approval")
    return result

W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
CT = "http://schemas.openxmlformats.org/package/2006/content-types"
REL = "http://schemas.openxmlformats.org/package/2006/relationships"
ET.register_namespace("w", W)

def docx_skeleton(report, review):
    values = approved_lines(report, review)
    pages = report["pages"]
    width, height = pages[0]["width"], pages[0]["height"]
    if not (180 <= width <= 1440 and 180 <= height <= 1440):
        raise ValueError("Unsupported page size")
    if any(abs(p["width"]-width)>1 or abs(p["height"]-height)>1 for p in pages):
        raise ValueError("Mixed page sizes require manual reconstruction")
    # This is a simple editable skeleton, not a coordinate-faithful renderer.
    # Reject clearly overlapping/multicolumn lines and non-monotonic reading order.
    for page in pages:
        previous = None
        for line in page["lines"]:
            box = line["bbox"]
            if previous is not None and box[1] < previous[3]-1:
                raise ValueError("Overlapping or non-linear layout requires manual reconstruction")
            previous = box
    # Infer only approximate margins and spacing from text geometry. These
    # are not actual source margins or font metrics; preserve editable flow.
    all_boxes = [line["bbox"] for page in pages for line in page["lines"]]
    left = max(18, min(144, min(b[0] for b in all_boxes)))
    right = max(18, min(144, width-max(b[2] for b in all_boxes)))
    top = max(18, min(144, min(b[1] for b in all_boxes)))
    bottom = max(18, min(144, height-max(b[3] for b in all_boxes)))
    if left+right >= width-72 or top+bottom >= height-72:
        raise ValueError("Insufficient editable page area")
    def w(parent, name, attrs=None):
        return ET.SubElement(parent, "{"+W+"}"+name,
                              {"{"+W+"}"+k: str(v) for k,v in (attrs or {}).items()})
    root = ET.Element("{"+W+"}document")
    body = w(root, "body")
    for page in pages:
        for i, line in enumerate(page["lines"]):
            p = w(body, "p")
            prop = w(p, "pPr")
            if page["page"] > 1 and i == 0:
                w(prop, "pageBreakBefore")
            box = line["bbox"]
            gap = 0 if i == 0 else max(0, box[1]-page["lines"][i-1]["bbox"][3])
            w(prop, "spacing", {"before":round(min(gap, 72)*20), "after":0, "line":240, "lineRule":"auto"})
            if abs((box[0]+box[2]-width)/2) <= 6 and box[2]-box[0] < width-left-right-12:
                w(prop, "jc", {"val":"center"})
            else:
                w(prop, "ind", {"left":round(max(0, min(box[0]-left, width-left-right-36))*20)})
            t = w(w(p, "r"), "t")
            t.set("{http://www.w3.org/XML/1998/namespace}space", "preserve")
            t.text = values[line["id"]]
    sec = w(body, "sectPr")
    w(sec, "pgSz", {"w":round(width*20), "h":round(height*20)})
    w(sec, "pgMar", {"top":round(top*20),"bottom":round(bottom*20),"left":round(left*20),"right":round(right*20),"header":360,"footer":360,"gutter":0})
    types = ET.Element("Types", {"xmlns":CT})
    ET.SubElement(types,"Default",{"Extension":"rels","ContentType":"application/vnd.openxmlformats-package.relationships+xml"})
    ET.SubElement(types,"Default",{"Extension":"xml","ContentType":"application/xml"})
    ET.SubElement(types,"Override",{"PartName":"/word/document.xml","ContentType":"application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"})
    rels = ET.Element("Relationships", {"xmlns":REL})
    ET.SubElement(rels,"Relationship",{"Id":"rId1","Type":"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument","Target":"word/document.xml"})
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for name, element in [("[Content_Types].xml",types),("_rels/.rels",rels),("word/document.xml",root)]:
            z.writestr(name, ET.tostring(element, encoding="utf-8", xml_declaration=True))
    return out.getvalue()

def main():
    parser = argparse.ArgumentParser(description="Administrator-only offline PDF skeleton prototype")
    parser.add_argument("mode", choices=["preview","generate"])
    parser.add_argument("--pdf", required=True)
    parser.add_argument("--pdftotext", required=True)
    parser.add_argument("--pdffonts")
    parser.add_argument("--pdftocairo")
    parser.add_argument("--review")
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    report = extract_pdf(args.pdf, args.pdftotext, args.pdffonts, args.pdftocairo)
    if args.mode == "preview":
        if args.review:
            parser.error("--review is only for generate")
        result = json.dumps({"report":report,"report_sha256":report_hash(report),
            "review_example":{"schema":1,"source_sha256":report["source_sha256"],
              "report_sha256":report_hash(report),"confirm":False,
              "regions":[{"id":l["id"],"role":"unreviewed","text_sha256":digest(l["text"].encode("utf-8"))}
                         for p in report["pages"] for l in p["lines"]]}},
            ensure_ascii=False,indent=2).encode("utf-8")
        if pathlib.Path(args.output).suffix.lower() != ".json":
            parser.error("Preview output must be JSON")
    else:
        if not args.review or pathlib.Path(args.output).suffix.lower() != ".docx":
            parser.error("Generate requires review JSON and DOCX output")
        review = json.loads(read_bounded(args.review,MAX_REVIEW).decode("utf-8"))
        result = docx_skeleton(report, review)
    with pathlib.Path(args.output).open("xb") as output:
        output.write(result)

if __name__ == "__main__":
    main()
