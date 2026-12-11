"""Restricted OOXML text replacement, Python standard library only."""
import io, json, posixpath, re, sys, zipfile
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

def safe_xml(data):
    if len(data)>10*1024*1024 or b'\x00' in data or re.search(br'<!\s*(DOCTYPE|ENTITY)',data,re.I):
        raise ValueError('Unsupported XML encoding or DTD')
    return minidom.parseString(data)


def sheet_names(z, names):
    """Optional display names; never follow external relationships."""
    rels='xl/_rels/workbook.xml.rels'
    if rels not in names:return {}
    R='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
    PR='http://schemas.openxmlformats.org/package/2006/relationships'
    if any(z.getinfo(p).file_size>10*1024*1024 for p in (rels,'xl/workbook.xml')):
        raise ValueError('Workbook metadata too large')
    book=safe_xml(z.read('xl/workbook.xml'));links=safe_xml(z.read(rels))
    targets={}
    for e in links.getElementsByTagNameNS(PR,'Relationship'):
        target=e.getAttribute('Target')
        if e.getAttribute('TargetMode').lower()=='external' or not e.getAttribute('Type').endswith('/worksheet'):continue
        part=posixpath.normpath(target.lstrip('/') if target.startswith('/') else 'xl/'+target)
        if re.fullmatch(r'xl/worksheets/sheet\d+\.xml',part) and part in names:
            targets[e.getAttribute('Id')]=part
    return {targets[e.getAttributeNS(R,'id')]:e.getAttribute('name')[:80]
            for e in book.getElementsByTagNameNS(S,'sheet') if e.getAttributeNS(R,'id') in targets}


def word_plain_paragraph(p):
    return only_elements(p,W,{'pPr','r'}) and all(only_elements(run,W,{'rPr','t'}) for run in elements(p,W,'r'))


def word_pair(left,right):
    # Preserve alpha.15 legacy rules and IDs. Never target merged cells,
    # nested tables, fields, drawings, revision markup or non-empty content.
    if any(c.getElementsByTagNameNS(W,'gridSpan') or c.getElementsByTagNameNS(W,'vMerge') or c.getElementsByTagNameNS(W,'hMerge') for c in (left,right)):return None
    if not all(only_elements(c,W,{'tcPr','p'}) for c in (left,right)):return None
    lp,rp=elements(left,W,'p'),elements(right,W,'p')
    if len(lp)!=1 or len(rp)!=1 or not all(word_plain_paragraph(p) for p in (lp[0],rp[0])):return None
    label=safe_label(plain(left,W))
    return (label,rp[0]) if label and plain(right,W)=='' else None


def write_word_blank(doc,p,value):
    runs=elements(p,W,'r')
    run=runs[0] if runs else child_element(doc,p,W,'r')
    if not runs:p.appendChild(run)
    ts=elements(run,W,'t')
    t=ts[0] if ts else child_element(doc,run,W,'t')
    if not ts:run.appendChild(t)
    while t.firstChild:t.removeChild(t.firstChild)
    t.appendChild(doc.createTextNode(value))


def cell_coord(ref):
    match=re.fullmatch(r'([A-Z]{1,3})([1-9][0-9]{0,6})',ref)
    if not match:return None
    col,row=col_num(match[1]),int(match[2])
    return (col,row) if col<=16384 and row<=1048576 else None


def merged_ranges(doc):
    # A large/malformed merge map disables new candidates, not rendering.
    nodes=doc.getElementsByTagNameNS(S,'mergeCell')
    if len(nodes)>512:return None
    ranges=[]
    for e in nodes:
        parts=e.getAttribute('ref').split(':')
        if len(parts)!=2:return None
        a,b=map(cell_coord,parts)
        if a is None or b is None or a[0]>b[0] or a[1]>b[1]:return None
        ranges.append((*a,*b))
    return ranges


def describe_part(name, data, spec, shared, bindings, display_name=''):
    # Called only after xml_process has checked XML/placeholder boundaries.
    doc=minidom.parseString(data)
    ns,group,tag=spec
    snippets=[];candidates=[];extended=[];structure=[];seen=set();used=set()
    def snippet(text):
        text=' '.join(text.split())
        if text and len(snippets)<40:snippets.append(text[:240])
    def section(kind,locator,text,**extra):
        if len(structure)<80:
            structure.append({'kind':kind,'location':name+'#'+locator,'text':' '.join(text.split())[:240],**extra})
    def candidate(cid,label,write,legacy=True):
        if cid in seen:raise ValueError('Duplicate template field location')
        seen.add(cid)
        target=candidates if legacy else extended
        if len(target)<80:target.append({'id':cid,'label':label})
        if cid in bindings:
            write('{{'+bindings[cid]+'}}')
            used.add(cid)
    if ns in (W,A):
        for i,p in enumerate(doc.getElementsByTagNameNS(ns,'p')):
            text=plain(p,ns);snippet(text)
            if ns==W:
                styles=p.getElementsByTagNameNS(W,'pStyle')
                style=styles[0].getAttributeNS(W,'val')[:80] if styles else ''
                heading=bool(re.match(r'^(heading|title|标题)',style,re.I) or p.getElementsByTagNameNS(W,'outlineLvl'))
                if text.strip():section('heading' if heading else 'paragraph','paragraph:'+str(i+1),text,style=style)
                # Colon/underline lines in main body only. Blank suffix must
                # be confined to last text node; never overwrite content.
                if name!='word/document.xml' or heading or p.parentNode.namespaceURI!=W or p.parentNode.localName!='body' or not word_plain_paragraph(p):continue
                match=re.fullmatch(r'([^:：\r\n]{1,80})[:：]([ \t]*(?:[_＿]{2,}[ \t]*)?)',text)
                label=safe_label(match[1]) if match else ''
                if not label or not any(c.isalnum() for c in label):continue
                nodes=[t for r in elements(p,W,'r') for t in elements(r,W,'t')]
                if not nodes:continue
                t=nodes[-1];tail=''.join(c.data for c in t.childNodes if c.nodeType in (Node.TEXT_NODE,Node.CDATA_SECTION_NODE))
                suffix=match[2]
                if not tail or (suffix and not tail.endswith(suffix)):continue
                prefix=tail[:-len(suffix)] if suffix else tail
                if not suffix and not prefix.endswith((':','：')):continue
                def write(value,t=t,prefix=prefix):
                    while t.firstChild:t.removeChild(t.firstChild)
                    t.appendChild(doc.createTextNode(prefix+value))
                candidate(name+'#paragraph:'+str(i+1),label,write,legacy=False)
            elif text.strip():section('slide_text','paragraph:'+str(i+1),text)
    if name=='word/document.xml':
        for i,row in enumerate(doc.getElementsByTagNameNS(W,'tr')):
            cells=elements(row,W,'tc')
            if len(cells)>=2:section('table_row','row:'+str(i+1),' | '.join(plain(c,W)[:60] for c in cells[:12]),cells=len(cells))
            if len(cells)<2 or len(cells)%2 or not only_elements(row,W,{'trPr','tc'}):continue
            # Two-column rows retain exact legacy IDs.
            if len(cells)>2:
                table=row.parentNode
                if table.namespaceURI!=W or table.localName!='tbl' or table.parentNode.namespaceURI!=W or table.parentNode.localName!='body':continue
                if any(c.getElementsByTagNameNS(W,'gridSpan') or c.getElementsByTagNameNS(W,'vMerge') or c.getElementsByTagNameNS(W,'hMerge') for c in cells):continue
            for j in range(0,len(cells),2):
                pair=word_pair(cells[j],cells[j+1])
                if not pair:continue
                label,p=pair
                def write(value,p=p):write_word_blank(doc,p,value)
                cid=name+'#row:'+str(i+1)+((':cell:'+str(j+2)) if len(cells)>2 else '')
                candidate(cid,label,write,legacy=len(cells)==2)
    elif ns==S and name.startswith('xl/worksheets/'):
        def cell_text(c):
            if c.getElementsByTagNameNS(S,'f'):return ''
            kind=c.getAttribute('t');vs=elements(c,S,'v')
            if kind=='inlineStr':return plain(c,S)
            if kind=='s' and len(vs)==1:
                v=''.join(x.data for x in vs[0].childNodes if x.nodeType==Node.TEXT_NODE)
                if v.isdigit() and len(v)<10 and int(v)<len(shared):return shared[int(v)]
            return ''
        ranges=merged_ranges(doc)
        section('worksheet','sheet',display_name or name,merged_regions=len(doc.getElementsByTagNameNS(S,'mergeCell')))
        def outside(coord):
            return ranges is not None and not any(c1<=coord[0]<=c2 and r1<=coord[1]<=r2 for c1,r1,c2,r2 in ranges)
        for row in doc.getElementsByTagNameNS(S,'row'):
            previous=None
            for c in elements(row,S,'c'):
                ref=c.getAttribute('r');coord=cell_coord(ref);text=cell_text(c)
                label=safe_label(text);snippet(text)
                if text.strip() and coord:section('cell','cell:'+ref,text,sheet=display_name)
                if coord and previous:
                    prior,prev_label=previous
                    if prev_label and coord[1]==prior[1] and coord[0]==prior[0]+1 and only_elements(c,S,set()) and c.getAttribute('t') in ('','n','inlineStr') and outside(prior) and outside(coord):
                        def write(value,c=c):
                            c.setAttribute('t','inlineStr')
                            inline=child_element(doc,c,S,'is');t=child_element(doc,inline,S,'t')
                            t.appendChild(doc.createTextNode(value));inline.appendChild(t);c.appendChild(inline)
                        candidate(name+'#cell:'+ref,prev_label,write,legacy=not ranges)
                previous=(coord,label) if coord else None
    return snippets,candidates,extended,structure,used,doc.toxml(encoding='UTF-8') if used else data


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
        found = set(); replacements = {}; snippets=[]; candidates=[]; extended=[]; structure=[]; used=set(); original=set()
        labels=sheet_names(z,names) if analysis and fmt=='xlsx' else {}
        shared=shared_values(z.read('xl/sharedStrings.xml')) if (analysis or bindings) and fmt=='xlsx' and 'xl/sharedStrings.xml' in names else []
        for i in sorted(infos,key=lambda entry:entry.filename):
            spec = parts(fmt,i.filename)
            if spec:
                if i.file_size > 10*1024*1024:
                    raise ValueError('XML part too large')
                raw=z.read(i)
                if analysis or bindings:
                    before,_=xml_process(raw,spec,None);original.update(before)
                    ss,cc,ee,st,uu,raw=describe_part(i.filename,raw,spec,shared,bindings,labels.get(i.filename,''))
                    snippets.extend({'part':i.filename,'text':x} for x in ss[:max(0,40-len(snippets))])
                    candidates.extend(cc[:max(0,80-len(candidates))]);extended.extend(ee[:max(0,80-len(extended))]);structure.extend(st[:max(0,80-len(structure))]);used.update(uu)
                f,b = xml_process(raw,spec,values)
                found.update(f)
                if values is not None and f:
                    replacements[i.filename]=b
                    if sum(len(v) for v in replacements.values())>LIMIT: raise ValueError('Rendered XML exceeds limit')
        # Legacy candidates always precede new ones across all parts.
        candidates=(candidates+extended)[:80]
        if set(bindings)!=used or not set(bindings).issubset(c['id'] for c in candidates) or original.intersection(bindings.values()): raise ValueError('Template binding location changed or key collides with placeholder')
        if analysis:
            if len(found)>200: raise ValueError('Too many template fields (maximum 200)')
            return {'fields':sorted(found),'snippets':snippets,'candidates':candidates,'structure':structure,'partNames':labels,'preview_limited':len(snippets)>=40 or len(candidates)>=80 or len(structure)>=80}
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
