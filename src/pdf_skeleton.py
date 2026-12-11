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
            lines.append({"id": f"p{len(pages)+1}-l{len(lines)+1}", "text": text, "bbox": box})
        pages.append({"page": len(pages)+1, "width": width, "height": height, "lines": lines})
    if not pages:
        raise ValueError("No pages")
    return {"schema": 1, "status": "text_layer_preview" if total else "no_text_layer",
            "coordinate_system": "poppler_bbox_top_left_pt", "pages": pages,
            "fonts": "not_available", "graphics": "not_available",
            "content_is_untrusted": True, "visual_review_required": True}
