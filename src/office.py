"""Restricted OOXML text replacement, Python standard library only."""
import io, json, re, sys, zipfile
from collections import Counter
from xml.dom import minidom, Node

PAT = re.compile(r'\{\{([A-Za-z_][A-Za-z0-9_]{0,63})\}\}')
W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
A = 'http://schemas.openxmlformats.org/drawingml/2006/main'
S = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
XML = 'http://www.w3.org/XML/1998/namespace'
LIMIT = 100 * 1024 * 1024

def parts(fmt, name):
    if fmt == 'docx' and re.fullmatch(r'word/(document|header\d+|footer\d+)\.xml', name):
        return W, 'p', 't'
    if fmt == 'pptx' and re.fullmatch(r'ppt/slides/slide\d+\.xml', name):
        return A, 'p', 't'
    if fmt == 'xlsx' and name == 'xl/sharedStrings.xml':
        return S, 'si', 't'
    if fmt == 'xlsx' and re.fullmatch(r'xl/worksheets/sheet\d+\.xml', name):
        return S, 'is', 't'
    return None

def xml_process(data, spec, values):
    if b'\x00' in data or re.search(br'<!\s*(DOCTYPE|ENTITY)', data, re.I):
        raise ValueError('Unsupported XML encoding or DTD')
    doc = minidom.parseString(data)
    ns, group, tag = spec
    found = set()
    budget = len(data)
    for container in doc.getElementsByTagNameNS(ns, group):
        nodes = list(container.getElementsByTagNameNS(ns, tag))
        # Word nested paragraphs (e.g. text boxes) must not be processed twice.
        def belongs(n):
            p = n.parentNode
            while p is not None:
                if p.nodeType == Node.ELEMENT_NODE and p.namespaceURI == ns and p.localName == group:
                    return p is container
                p = p.parentNode
            return False
        nodes = [n for n in nodes if belongs(n)]
        texts = [''.join(c.data for c in n.childNodes if c.nodeType in (Node.TEXT_NODE, Node.CDATA_SECTION_NODE)) for n in nodes]
        if Counter(PAT.findall(''.join(texts))) != Counter(k for t in texts for k in PAT.findall(t)):
            raise ValueError('Placeholder split across formatted runs; retype it in one run')
        for n, t in zip(nodes, texts):
            keys = PAT.findall(t)
            found.update(keys)
            if values is not None and keys:
                # Bound expansion before allocating; XML escaping can expand up to 6x.
                budget += sum(6 * len(values.get(k, '')) for k in keys)
                if budget > 10*1024*1024: raise ValueError('Rendered XML part too large')
                result = PAT.sub(lambda m: values.get(m[1], m[0]), t)
                if any(ord(c) < 32 and c not in '\t\n\r' or 0xD800 <= ord(c) <= 0xDFFF or ord(c) in (0xFFFE,0xFFFF) for c in result):
                    raise ValueError('Invalid XML character')
                while n.firstChild:
                    n.removeChild(n.firstChild)
                n.appendChild(doc.createTextNode(result))
                n.setAttributeNS(XML, 'xml:space', 'preserve')
    return found, doc.toxml(encoding='UTF-8') if values is not None and found else data

def process(fmt, data, values=None):
    if values is not None and (not isinstance(values,dict) or any(not isinstance(v,str) or len(v)>100000 for v in values.values())):
        raise ValueError('Invalid template fields')
    required = {'docx':'word/document.xml','xlsx':'xl/workbook.xml','pptx':'ppt/presentation.xml'}[fmt]
    out = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        infos = z.infolist(); names = [i.filename for i in infos]
        if len(infos)>3000 or len(set(names))!=len(names) or sum(i.file_size for i in infos)>LIMIT or required not in names or '[Content_Types].xml' not in names:
            raise ValueError('Invalid or oversized OOXML package')
        if any(i.flag_bits & 1 or i.filename.startswith('/') or '\\' in i.filename or '..' in i.filename.split('/') or 'vbaproject' in i.filename.lower() or '_xmlsignatures/' in i.filename.lower() for i in infos):
            raise ValueError('Encrypted, macro, signed or unsafe package')
        found = set(); replacements = {}
        for i in infos:
            spec = parts(fmt,i.filename)
            if spec:
                if i.file_size > 10*1024*1024:
                    raise ValueError('XML part too large')
                f,b = xml_process(z.read(i),spec,values)
                found.update(f)
                if values is not None and f:
                    replacements[i.filename]=b
                    if sum(len(v) for v in replacements.values())>LIMIT: raise ValueError('Rendered XML exceeds limit')
        if values is None:
            return sorted(found)
        if not isinstance(values,dict) or set(values)!=found or any(not isinstance(v,str) or len(v)>100000 for v in values.values()):
            raise ValueError('Missing, unknown or invalid template fields')
        with zipfile.ZipFile(out,'w') as dest:
            dest.comment=z.comment
            for i in infos:
                dest.writestr(i,replacements.get(i.filename) if i.filename in replacements else z.read(i))
        if len(out.getvalue())>25*1024*1024: raise ValueError('Rendered package too large')
        return out.getvalue()

def main():
    req=json.loads(sys.stdin.buffer.readline(5*1024*1024))
    data=sys.stdin.buffer.read(25*1024*1024+1)
    if len(data)>25*1024*1024: raise ValueError('Input too large')
    result=process(req['format'],data,req.get('values'))
    sys.stdout.buffer.write(json.dumps(result).encode() if isinstance(result,list) else result)

if __name__=='__main__':
    try: main()
    except Exception as e:
        sys.stderr.write(str(e)[:500]); sys.exit(1)
