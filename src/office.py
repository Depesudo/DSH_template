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


def elements(node, ns, tag=None):
    return [x for x in node.childNodes if x.nodeType == Node.ELEMENT_NODE and x.namespaceURI == ns and (tag is None or x.localName == tag)]

def only_elements(node, ns, tags):
    return all(x.namespaceURI == ns and x.localName in tags for x in node.childNodes if x.nodeType == Node.ELEMENT_NODE)

def child_element(doc, parent, ns, name):
    return doc.createElementNS(ns,(parent.prefix+':' if parent.prefix else '')+name)

def plain(node, ns, tag='t'):
    return ''.join(''.join(c.data for c in n.childNodes if c.nodeType in (Node.TEXT_NODE, Node.CDATA_SECTION_NODE)) for n in node.getElementsByTagNameNS(ns, tag))

def safe_label(value):
    value = ' '.join(value.split()).strip(' :：')
    return value if 0 < len(value) <= 80 and not PAT.search(value) else ''

def col_num(s):
    n=0
    for c in s: n=n*26+ord(c)-64
    return n

def shared_values(data):
    if len(data)>10*1024*1024 or b'\x00' in data or re.search(br'<!\s*(DOCTYPE|ENTITY)',data,re.I):
        raise ValueError('Unsupported shared strings XML')
    doc=minidom.parseString(data)
    return [plain(si,S) for si in doc.getElementsByTagNameNS(S,'si')]

def describe_part(name, data, spec, shared, bindings):
    # Called only after xml_process has checked the XML/placeholder boundaries.
    doc=minidom.parseString(data)
    ns,group,tag=spec
    snippets=[]; candidates=[]; seen=set(); used=set()
    def snippet(text):
        text=' '.join(text.split())
        if text and len(snippets)<40: snippets.append(text[:240])
    def candidate(cid,label,write):
        if cid in seen: raise ValueError('Duplicate template field location')
        seen.add(cid)
        if len(candidates)<80: candidates.append({'id':cid,'label':label})
        if cid in bindings:
            write('{{'+bindings[cid]+'}}')
            used.add(cid)
    if ns in (W,A):
        for p in doc.getElementsByTagNameNS(ns,'p'):
            snippet(plain(p,ns))
            if len(snippets)>=40: break
    if name=='word/document.xml':
        for i,row in enumerate(doc.getElementsByTagNameNS(W,'tr')):
            cells=elements(row,W,'tc')
            if len(cells)!=2 or not only_elements(row,W,{'trPr','tc'}): continue
            left,right=cells
            if any(c.getElementsByTagNameNS(W,'gridSpan') or c.getElementsByTagNameNS(W,'vMerge') or c.getElementsByTagNameNS(W,'hMerge') for c in cells): continue
            if not all(only_elements(c,W,{'tcPr','p'}) for c in cells): continue
            lp,rp=elements(left,W,'p'),elements(right,W,'p')
            if len(lp)!=1 or len(rp)!=1: continue
            p=rp[0]
            if not only_elements(lp[0],W,{'pPr','r'}) or not only_elements(p,W,{'pPr','r'}): continue
            if any(not only_elements(run,W,{'rPr','t'}) for run in elements(lp[0],W,'r')+elements(p,W,'r')): continue
            label=safe_label(plain(left,W))
            if not label or plain(right,W).strip(): continue
            # Only structurally empty cells, not placeholders consisting of spaces.
            if plain(right,W)!='': continue
            def write(value,p=p):
                runs=elements(p,W,'r')
                run=runs[0] if runs else child_element(doc,p,W,'r')
                if not runs:p.appendChild(run)
                ts=elements(run,W,'t')
                t=ts[0] if ts else child_element(doc,run,W,'t')
                if not ts:run.appendChild(t)
                while t.firstChild:t.removeChild(t.firstChild)
                t.appendChild(doc.createTextNode(value))
            candidate(name+'#row:'+str(i+1),label,write)
    elif ns==S and name.startswith('xl/worksheets/'):
        def cell_text(c):
            if c.getElementsByTagNameNS(S,'f'):return ''
            kind=c.getAttribute('t');vs=elements(c,S,'v')
            if kind=='inlineStr':return plain(c,S)
            if kind=='s' and len(vs)==1:
                v=''.join(x.data for x in vs[0].childNodes if x.nodeType==Node.TEXT_NODE)
                if v.isdigit() and len(v)<10 and int(v)<len(shared):return shared[int(v)]
            return ''
        merged=bool(doc.getElementsByTagNameNS(S,'mergeCell'))
        for row in doc.getElementsByTagNameNS(S,'row'):
            previous=None
            for c in elements(row,S,'c'):
                ref=c.getAttribute('r')
                match=re.fullmatch(r'([A-Z]{1,3})([1-9][0-9]{0,6})',ref)
                label=safe_label(cell_text(c));snippet(cell_text(c))
                if match and previous and not merged:
                    prev_match,prev_label=previous
                    if prev_label and match[2]==prev_match[2] and col_num(match[1])==col_num(prev_match[1])+1 and only_elements(c,S,set()) and c.getAttribute('t') in ('','n','inlineStr'):
                        def write(value,c=c):
                            c.setAttribute('t','inlineStr')
                            inline=child_element(doc,c,S,'is');t=child_element(doc,inline,S,'t')
                            t.appendChild(doc.createTextNode(value));inline.appendChild(t);c.appendChild(inline)
                        candidate(name+'#cell:'+ref,prev_label,write)
                previous=(match,label) if match else None
    return snippets,candidates,used,doc.toxml(encoding='UTF-8') if used else data


def process(fmt, data, values=None, analysis=False, bindings=None):
    bindings={} if bindings is None else bindings
    if not isinstance(bindings,dict) or len(bindings)>80 or any(not isinstance(k,str) or len(k)>180 or not isinstance(v,str) or not re.fullmatch(r'[A-Za-z_][A-Za-z0-9_]{0,63}',v) for k,v in bindings.items()) or len(set(bindings.values()))!=len(bindings):
        raise ValueError('Invalid template field bindings')
    if analysis and (values is not None or bindings): raise ValueError('Analysis is read-only')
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
        found = set(); replacements = {}; snippets=[]; candidates=[]; used=set(); original=set()
        shared=shared_values(z.read('xl/sharedStrings.xml')) if (analysis or bindings) and fmt=='xlsx' and 'xl/sharedStrings.xml' in names else []
        for i in sorted(infos,key=lambda entry:entry.filename):
            spec = parts(fmt,i.filename)
            if spec:
                if i.file_size > 10*1024*1024:
                    raise ValueError('XML part too large')
                raw=z.read(i)
                if analysis or bindings:
                    before,_=xml_process(raw,spec,None);original.update(before)
                    ss,cc,uu,raw=describe_part(i.filename,raw,spec,shared,bindings)
                    snippets.extend({'part':i.filename,'text':x} for x in ss[:max(0,40-len(snippets))])
                    candidates.extend(cc[:max(0,80-len(candidates))]);used.update(uu)
                f,b = xml_process(raw,spec,values)
                found.update(f)
                if values is not None and f:
                    replacements[i.filename]=b
                    if sum(len(v) for v in replacements.values())>LIMIT: raise ValueError('Rendered XML exceeds limit')
        if set(bindings)!=used or original.intersection(bindings.values()): raise ValueError('Template binding location changed or key collides with placeholder')
        if analysis:
            if len(found)>200: raise ValueError('Too many template fields (maximum 200)')
            return {'fields':sorted(found),'snippets':snippets,'candidates':candidates,'preview_limited':len(snippets)>=40 or len(candidates)>=80}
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
    result=process(req['format'],data,req.get('values'),req.get('analysis',False),req.get('bindings'))
    sys.stdout.buffer.write(json.dumps(result).encode() if isinstance(result,(list,dict)) else result)

if __name__=='__main__':
    try: main()
    except Exception as e:
        sys.stderr.write(str(e)[:500]); sys.exit(1)
