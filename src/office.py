"""Restricted OOXML text replacement, Python standard library only."""
import datetime, decimal, io, json, posixpath, re, sys, zipfile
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

def text_value(node):
    return ''.join(c.data for c in node.childNodes if c.nodeType in (Node.TEXT_NODE,Node.CDATA_SECTION_NODE))


def set_text(doc,node,value,word_breaks=False):
    if any(ord(c)<32 and c not in '\t\n\r' or 0xD800<=ord(c)<=0xDFFF or ord(c) in (0xFFFE,0xFFFF) for c in value):
        raise ValueError('Invalid XML character')
    value=value.replace('\r\n','\n').replace('\r','\n') if word_breaks else value
    parent=node.parentNode
    chunks=value.split('\n') if word_breaks and parent.namespaceURI==W and parent.localName=='r' else [value]
    while node.firstChild:node.removeChild(node.firstChild)
    node.appendChild(doc.createTextNode(chunks[0]))
    node.setAttributeNS(XML,'xml:space','preserve')
    anchor=node
    for chunk in chunks[1:]:
        br=child_element(doc,parent,W,'br')
        parent.insertBefore(br,anchor.nextSibling)
        t=child_element(doc,parent,W,'t')
        t.setAttributeNS(XML,'xml:space','preserve')
        t.appendChild(doc.createTextNode(chunk))
        parent.insertBefore(t,br.nextSibling)
        anchor=t


def xml_process(data, spec, values):
    doc=safe_xml(data)
    ns,group,tag=spec
    found=set();budget=len(data)
    for container in doc.getElementsByTagNameNS(ns,group):
        nodes=list(container.getElementsByTagNameNS(ns,tag))
        def belongs(n):
            p=n.parentNode
            while p is not None:
                if p.nodeType==Node.ELEMENT_NODE and p.namespaceURI==ns and p.localName==group:return p is container
                p=p.parentNode
            return False
        nodes=[n for n in nodes if belongs(n)]
        texts=[text_value(n) for n in nodes]
        matches=list(PAT.finditer(''.join(texts)))
        split=Counter(m[1] for m in matches)!=Counter(k for t in texts for k in PAT.findall(t))
        # Only join adjacent plain Word runs. Do not cross fields, hyperlinks,
        # drawings, tabs, breaks, revision markup, or spreadsheet rich text.
        if split and (ns!=W or not word_plain_paragraph(container)):
            raise ValueError('Placeholder split across unsupported formatted runs')
        found.update(m[1] for m in matches)
        if values is None or not matches:continue
        budget+=sum(6*len(values.get(m[1],'')) for m in matches)
        if budget>10*1024*1024:raise ValueError('Rendered XML part too large')
        offsets=[];pos=0
        for t in texts:offsets.append((pos,pos+len(t)));pos+=len(t)
        changed=set()
        # Reverse source offsets ensure inserted content is never re-parsed
        # as a template expression. A split replacement inherits its first run.
        for m in reversed(matches):
            value=values.get(m[1],m[0])
            a=next(i for i,(lo,hi) in enumerate(offsets) if lo<=m.start()<hi)
            b=next(i for i,(lo,hi) in enumerate(offsets) if lo<m.end()<=hi)
            left=m.start()-offsets[a][0];right=m.end()-offsets[b][0]
            if a==b:texts[a]=texts[a][:left]+value+texts[a][right:]
            else:
                texts[a]=texts[a][:left]+value
                for i in range(a+1,b):texts[i]=''
                texts[b]=texts[b][right:]
            changed.update(range(a,b+1))
        for i in sorted(changed):
            set_text(doc,nodes[i],texts[i],word_breaks=ns==W)
    return found,doc.toxml(encoding='UTF-8') if values is not None and found else data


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


# Explicit advanced definitions are opt-in. Old number/date fields continue
# to use strings; the source document is never converted in place.
NATIVE_TYPES={'xlsx_number','xlsx_date','xlsx_boolean'}
ADVANCED_TYPES=NATIVE_TYPES|{'rows'}
KEY=re.compile(r'[A-Za-z_][A-Za-z_0-9]{0,63}')


def native_value(kind,value):
    if not value.strip():return None,None
    value=value.strip()
    if kind=='xlsx_number':
        if len(value)>340 or not re.fullmatch(r'[+-]?(?:\d+(?:\.\d+)?|\.\d+)',value):
            raise ValueError('Invalid Excel numeric field')
        d=decimal.Decimal(value)
        if not d.is_finite() or (d and not -307<=d.adjusted()<=307) or len(''.join(map(str,d.as_tuple().digits)).rstrip('0'))>15:
            raise ValueError('Excel number exceeds supported precision or range')
        return 'n',format(d,'f')
    if kind=='xlsx_date':
        if not re.fullmatch(r'\d{4}-\d{2}-\d{2}',value):raise ValueError('Invalid Excel date')
        date=datetime.date.fromisoformat(value)
        if date.year<1900:raise ValueError('Excel date must be 1900 or later')
        return 'd',date.isoformat()+'T00:00:00'
    if kind=='xlsx_boolean' and value in ('true','false'):
        return 'b','1' if value=='true' else '0'
    raise ValueError('Invalid Excel boolean or field type')


def shared_key_map(shared,types):
    out={}
    for idx,text in enumerate(shared):
        matches=set(PAT.findall(text))&set(types)
        if not matches:continue
        m=PAT.fullmatch(text)
        if not m or m[1] not in types:raise ValueError('Native Excel fields must occupy the entire cell')
        out[idx]=m[1]
    return out


def native_eligibility(data,shared):
    doc=safe_xml(data);ranges=merged_ranges(doc);good=set();bad=set()
    for c in doc.getElementsByTagNameNS(S,'c'):
        typ=c.getAttribute('t');text=''
        if typ=='inlineStr':text=plain(c,S)
        elif typ=='s':
            vs=elements(c,S,'v');index=text_value(vs[0]) if len(vs)==1 else ''
            if index.isdigit() and len(index)<10 and int(index)<len(shared):text=shared[int(index)]
        keys=set(PAT.findall(text))
        if not keys:continue
        m=PAT.fullmatch(text);coord=cell_coord(c.getAttribute('r'))
        safe=m and coord and ranges is not None and not any(c1<=coord[0]<=c2 and r1<=coord[1]<=r2 and coord!=(c1,r1) for c1,r1,c2,r2 in ranges) and not c.getElementsByTagNameNS(S,'f') and only_elements(c,S,{'is','v'})
        if safe:good.add(m[1])
        else:bad.update(keys)
    return good,bad


def typed_cells(data,types,values,shared_map):
    doc=safe_xml(data);converted=set()
    ranges=merged_ranges(doc)
    if ranges is None:raise ValueError('Unsupported Excel merge map')
    for c in doc.getElementsByTagNameNS(S,'c'):
        kind=c.getAttribute('t');key=None;vs=elements(c,S,'v')
        if kind=='s' and len(vs)==1:
            index=text_value(vs[0])
            if index.isdigit() and len(index)<10:key=shared_map.get(int(index))
        elif kind=='inlineStr':
            m=PAT.fullmatch(plain(c,S));key=m[1] if m and m[1] in types else None
        if key is None:continue
        coord=cell_coord(c.getAttribute('r'))
        if not coord or any(c1<=coord[0]<=c2 and r1<=coord[1]<=r2 and coord!=(c1,r1) for c1,r1,c2,r2 in ranges):
            raise ValueError('Native field targets an invalid or covered merged cell')
        if c.getElementsByTagNameNS(S,'f') or not only_elements(c,S,{'is','v'}):
            raise ValueError('Native field overlaps formula or complex cell')
        typ,val=native_value(types[key],values[key])
        for child in list(c.childNodes):
            if child.nodeType==Node.ELEMENT_NODE:c.removeChild(child)
        if typ is None:
            if c.hasAttribute('t'):c.removeAttribute('t')
        else:
            c.setAttribute('t',typ)
            v=child_element(doc,c,S,'v');v.appendChild(doc.createTextNode(val));c.appendChild(v)
        converted.add(key)
    return converted,doc.toxml(encoding='UTF-8') if converted else data


def row_values(value,columns):
    try:rows=json.loads(value)
    except (ValueError,TypeError):raise ValueError('Repeat field must be a JSON array of rows') from None
    if not isinstance(rows,list) or not 1<=len(rows)<=100 or any(not isinstance(row,list) or len(row)!=columns or any(not isinstance(v,str) or len(v)>5000 for v in row) for row in rows):
        raise ValueError('Repeat rows require 1-100 rows of the exact column count, strings only')
    return rows


def simple_word_cell(c):
    ps=elements(c,W,'p')
    return len(ps)==1 and only_elements(c,W,{'tcPr','p'}) and word_plain_paragraph(ps[0]) and not any(c.getElementsByTagNameNS(W,n) for n in ('gridSpan','vMerge','hMerge','bookmarkStart','bookmarkEnd','sdt','drawing'))


def repeat_specs(name,doc):
    """Explicit, safe row markers; no guessing or global layout changes."""
    specs=[]
    if name=='word/document.xml':
        for i,row in enumerate(doc.getElementsByTagNameNS(W,'tr')):
            tbl=row.parentNode
            if tbl.namespaceURI!=W or tbl.localName!='tbl' or tbl.parentNode.namespaceURI!=W or tbl.parentNode.localName!='body':continue
            cells=elements(row,W,'tc')
            if not 2<=len(cells)<=20 or not only_elements(row,W,{'trPr','tc'}) or row.getElementsByTagNameNS(W,'tblHeader') or not all(simple_word_cell(c) for c in cells):continue
            m=PAT.fullmatch(plain(cells[0],W))
            if not m or any(plain(c,W) for c in cells[1:]):continue
            # Require an exact single text node, not a split marker.
            ts=cells[0].getElementsByTagNameNS(W,'t')
            if len(ts)!=1 or text_value(ts[0])!=m[0]:continue
            specs.append((m[1],len(cells),'row:'+str(i+1),row))
    elif re.fullmatch(r'xl/worksheets/sheet\d+\.xml',name):
        root=doc.documentElement
        if root.namespaceURI!=S or not only_elements(root,S,{'sheetPr','dimension','sheetViews','sheetFormatPr','cols','sheetData','pageMargins','pageSetup','printOptions'}):return []
        sheets=elements(root,S,'sheetData')
        if len(sheets)!=1:return []
        rows=elements(sheets[0],S,'row')
        if not rows:return []
        row=rows[-1];cells=elements(row,S,'c')
        if not 2<=len(cells)<=20 or not only_elements(row,S,{'c'}):return []
        coords=[cell_coord(c.getAttribute('r')) for c in cells]
        if any(c is None for c in coords) or any(c[1]!=coords[0][1] or c[0]!=coords[0][0]+i for i,c in enumerate(coords)) or row.getAttribute('r')!=str(coords[0][1]):return []
        if any(cell_coord(c.getAttribute('r')) is None or cell_coord(c.getAttribute('r'))[1]>=coords[0][1] for r in rows[:-1] for c in elements(r,S,'c')):return []
        first=cells[0]
        m=PAT.fullmatch(plain(first,S)) if first.getAttribute('t')=='inlineStr' else None
        if not m or not only_elements(first,S,{'is'}) or any(not only_elements(c,S,set()) or c.getAttribute('t') not in ('','n','inlineStr') for c in cells[1:]):return []
        specs.append((m[1],len(cells),'row:'+row.getAttribute('r'),row))
    return specs


def repeat_allowed_xlsx(z,names):
    book=safe_xml(z.read('xl/workbook.xml'))
    if book.documentElement.namespaceURI!=S or book.documentElement.localName!='workbook':return False
    if book.getElementsByTagNameNS(S,'definedName') or book.getElementsByTagNameNS(S,'externalReference'):return False
    if any(n.startswith(('xl/tables/','xl/drawings/','xl/externalLinks/','xl/pivot')) for n in names):return False
    for name in names:
        if re.fullmatch(r'xl/worksheets/sheet\d+\.xml',name):
            if z.getinfo(name).file_size>10*1024*1024:return False
            if safe_xml(z.read(name)).getElementsByTagNameNS(S,'f'):return False
    return True


def expand_rows(name,data,values,types,allow_xlsx):
    doc=safe_xml(data);specs=repeat_specs(name,doc);applied=set()
    for key,columns,where,row in specs:
        if types.get(key)!='rows':continue
        if key in applied:raise ValueError('Repeat marker must be unique')
        if name.startswith('xl/') and not allow_xlsx:raise ValueError('Excel repeat requires a simple formula-free workbook')
        rows=row_values(values[key],columns)
        parent=row.parentNode
        if name.startswith('word/'):
            for fields in rows:
                clone=row.cloneNode(True)
                for c,v in zip(elements(clone,W,'tc'),fields):
                    p=elements(c,W,'p')[0]
                    ts=c.getElementsByTagNameNS(W,'t')
                    if ts:
                        for t in ts:set_text(doc,t,'')
                        set_text(doc,ts[0],v,word_breaks=True)
                    else:
                        write_word_blank(doc,p,v)
                        if '\n' in v or '\r' in v:set_text(doc,c.getElementsByTagNameNS(W,'t')[0],v,word_breaks=True)
                parent.insertBefore(clone,row)
        else:
            old=int(row.getAttribute('r'))
            if old+len(rows)-1>1048576:raise ValueError('Excel row limit exceeded')
            for n,fields in enumerate(rows,old):
                clone=row.cloneNode(True);clone.setAttribute('r',str(n))
                for c,v in zip(elements(clone,S,'c'),fields):
                    col=re.fullmatch(r'([A-Z]{1,3})[0-9]+',c.getAttribute('r'))[1];c.setAttribute('r',col+str(n))
                    for ch in list(c.childNodes):
                        if ch.nodeType==Node.ELEMENT_NODE:c.removeChild(ch)
                    c.setAttribute('t','inlineStr')
                    inline=child_element(doc,c,S,'is');t=child_element(doc,inline,S,'t')
                    t.appendChild(doc.createTextNode(''));inline.appendChild(t);c.appendChild(inline);set_text(doc,t,v)
                parent.insertBefore(clone,row)
            dims=elements(doc.documentElement,S,'dimension')
            if dims:
                refs=[cell_coord(c.getAttribute('r')) for c in doc.getElementsByTagNameNS(S,'c')]
                refs=[x for x in refs if x]
                def col_name(x):
                    r=''
                    while x:x,n=divmod(x-1,26);r=chr(65+n)+r
                    return r
                dims[0].setAttribute('ref',col_name(min(x[0] for x in refs))+str(min(x[1] for x in refs))+':'+col_name(max(x[0] for x in refs))+str(max(x[1] for x in refs)))
        parent.removeChild(row);applied.add(key)
    return applied,doc.toxml(encoding='UTF-8') if applied else data


def recalc_book(data):
    doc=safe_xml(data);root=doc.documentElement
    if root.namespaceURI!=S or root.localName!='workbook':raise ValueError('Native Excel fields require a standard workbook')
    nodes=elements(root,S,'calcPr')
    if len(nodes)>1:raise ValueError('Invalid calculation properties')
    calc=nodes[0] if nodes else child_element(doc,root,S,'calcPr')
    if not nodes:
        after={'oleSize','customWorkbookViews','pivotCaches','smartTagPr','smartTagTypes','webPublishing','fileRecoveryPr','webPublishObjects','extLst'}
        root.insertBefore(calc,next((e for e in elements(root,S) if e.localName in after),None))
    for k,v in {'calcMode':'auto','fullCalcOnLoad':'1','forceFullCalc':'1'}.items():calc.setAttribute(k,v)
    return doc.toxml(encoding='UTF-8')


def process(fmt, data, values=None, analysis=False, bindings=None, field_types=None):
    field_types={} if field_types is None else field_types
    if not isinstance(field_types,dict) or any(not isinstance(k,str) or not KEY.fullmatch(k) or v not in ADVANCED_TYPES for k,v in field_types.items()) or (field_types and (values is None or not set(field_types)<=set(values))):raise ValueError('Invalid advanced fields')
    if any(v in NATIVE_TYPES and fmt!='xlsx' or v=='rows' and fmt not in ('docx','xlsx') for v in field_types.values()):raise ValueError('Advanced field is not supported for this format')
    native={k:v for k,v in field_types.items() if v in NATIVE_TYPES}
    repeat={k:v for k,v in field_types.items() if v=='rows'}
    render_values=None if values is None else {k:('{{'+k+'}}') if k in repeat else v for k,v in values.items()}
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
        shared=shared_values(z.read('xl/sharedStrings.xml')) if (analysis or bindings or native) and fmt=='xlsx' and 'xl/sharedStrings.xml' in names else []
        shared_map=shared_key_map(shared,native) if native else {}
        allow_xlsx=repeat_allowed_xlsx(z,names) if fmt=='xlsx' and (analysis or repeat) else False
        converted=set();expanded=set();repeat_fields=[];native_good=set();native_bad=set()
        if analysis and fmt=='xlsx':
            for text in shared:
                if not PAT.fullmatch(text):native_bad.update(PAT.findall(text))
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
                f0,_=xml_process(raw,spec,None)
                found.update(f0)
                if analysis and fmt=='xlsx' and i.filename.startswith('xl/worksheets/'):
                    good,bad=native_eligibility(raw,shared);native_good.update(good);native_bad.update(bad);native_bad.update(f0-good)
                if analysis and (fmt=='docx' or allow_xlsx):
                    for key,cols,where,_ in repeat_specs(i.filename,safe_xml(raw)):
                        repeat_fields.append({'key':key,'columns':cols,'location':i.filename+'#'+where})
                if native and i.filename.startswith('xl/worksheets/'):
                    done,raw=typed_cells(raw,native,values,shared_map);converted.update(done)
                f,b=xml_process(raw,spec,render_values)
                if native and i.filename!='xl/sharedStrings.xml' and set(f)&set(native):raise ValueError('Native Excel field must occupy the entire cell')
                if repeat and set(f0)&set(repeat):
                    # No same marker outside the approved row or in other parts.
                    allowed={k for k,_,_,_ in repeat_specs(i.filename,safe_xml(raw)) if k in repeat}
                    for k in set(f0)&set(repeat):
                        if k not in allowed or k in expanded or raw.count(('{{'+k+'}}').encode())!=1:raise ValueError('Repeat marker must occur once in a supported row')
                    done,b=expand_rows(i.filename,b,values,repeat,allow_xlsx);expanded.update(done)
                if values is not None and (f0 or (native and i.filename.startswith('xl/worksheets/') and raw!=z.read(i))):
                    replacements[i.filename]=b
                    if sum(len(v) for v in replacements.values())>LIMIT: raise ValueError('Rendered XML exceeds limit')
        if native and converted!=set(native):raise ValueError('Native Excel field has no supported cell')
        if repeat and expanded!=set(repeat):raise ValueError('Repeat marker has no supported row')
        if native:replacements['xl/workbook.xml']=recalc_book(z.read('xl/workbook.xml'))
        # Legacy candidates always precede new ones across all parts.
        candidates=(candidates+extended)[:80]
        if set(bindings)!=used or not set(bindings).issubset(c['id'] for c in candidates) or original.intersection(bindings.values()): raise ValueError('Template binding location changed or key collides with placeholder')
        if analysis:
            if len(found)>200: raise ValueError('Too many template fields (maximum 200)')
            return {'fields':sorted(found),'snippets':snippets,'candidates':candidates,'structure':structure,'partNames':labels,'repeatFields':repeat_fields[:40],'nativeFields':sorted(native_good-native_bad),'preview_limited':len(snippets)>=40 or len(candidates)>=80 or len(structure)>=80}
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
    result=process(req['format'],data,req.get('values'),req.get('analysis',False),req.get('bindings'),req.get('fieldTypes'))
    sys.stdout.buffer.write(json.dumps(result).encode() if isinstance(result,(list,dict)) else result)

if __name__=='__main__':
    try: main()
    except Exception as e:
        sys.stderr.write(str(e)[:500]); sys.exit(1)
