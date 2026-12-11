"""Restricted OOXML text replacement, Python standard library only."""
import base64, copy, datetime, decimal, hashlib, io, json, posixpath, re, struct, sys, unicodedata, zipfile, zlib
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
ADVANCED_TYPES=NATIVE_TYPES|{'rows','slides','pptx_image','pptx_chart'}
PPT_TYPES={'slides','pptx_image','pptx_chart'}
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


# P3: relationship-aware, explicitly marked PPT operations.
P='http://schemas.openxmlformats.org/presentationml/2006/main'
R='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
PR='http://schemas.openxmlformats.org/package/2006/relationships'
CT='http://schemas.openxmlformats.org/package/2006/content-types'
C='http://schemas.openxmlformats.org/drawingml/2006/chart'


def bounded_part(z,name,limit=10*1024*1024):
    if z.getinfo(name).file_size>limit:raise ValueError('OOXML part exceeds limit')
    return z.read(name)


def rels_path(part):
    return posixpath.join(posixpath.dirname(part),'_rels',posixpath.basename(part)+'.rels')


def resolve_part(part,target):
    if not target or any(ch in target for ch in ('\\','?','#','%')) or re.match(r'^[A-Za-z][A-Za-z0-9+.-]*:',target):return None
    name=posixpath.normpath(target.lstrip('/') if target.startswith('/') else posixpath.join(posixpath.dirname(part),target))
    return name if not name.startswith('../') and name not in ('.','..') else None


def read_rels(z,part,names):
    path=rels_path(part)
    if path not in names:return None,{}
    doc=safe_xml(bounded_part(z,path));out={}
    if doc.documentElement.namespaceURI!=PR:raise ValueError('Invalid OOXML relationships')
    for rel in elements(doc.documentElement,PR,'Relationship'):
        rid=rel.getAttribute('Id')
        if not rid or rid in out:raise ValueError('Duplicate OOXML relationship')
        target=resolve_part(part,rel.getAttribute('Target')) if rel.getAttribute('TargetMode').lower()!='external' else None
        out[rid]=(rel,rel.getAttribute('Type'),target if target in names else None)
    return doc,out


def allocate_rid(rels):
    i=1
    while 'rId'+str(i) in rels:i+=1
    return 'rId'+str(i)


def add_relationship(doc,rels,kind,target):
    rid=allocate_rid(rels);rel=child_element(doc,doc.documentElement,PR,'Relationship')
    for k,v in {'Id':rid,'Type':R+'/'+kind,'Target':target}.items():rel.setAttribute(k,v)
    doc.documentElement.appendChild(rel);rels[rid]=(rel,R+'/'+kind,None)
    return rid


def ppt_presentation(z,names):
    part='ppt/presentation.xml'
    if rels_path(part) not in names:return None
    doc=safe_xml(bounded_part(z,part));root=doc.documentElement
    if root.namespaceURI!=P or root.localName!='presentation':return None
    if elements(root,P,'custShowLst') or elements(root,P,'extLst'):return None
    lists=elements(root,P,'sldIdLst')
    if len(lists)!=1:return None
    rel_doc,rels=read_rels(z,part,names)
    slides={}
    ids=set()
    for item in elements(lists[0],P,'sldId'):
        rid=item.getAttributeNS(R,'id');sid=item.getAttribute('id')
        rel=rels.get(rid)
        if not sid.isdigit() or int(sid)<256 or int(sid)>=2**31 or sid in ids or not rel or not rel[1].endswith('/slide') or not rel[2] or not re.fullmatch(r'ppt/slides/slide\d+\.xml',rel[2]) or rel[2] in slides:return None
        ids.add(sid);slides[rel[2]]=item
    return doc,rel_doc,rels,slides,ids


def simple_repeat_slide(z,name,names,doc):
    rel_doc,rels=read_rels(z,name,names)
    if not rel_doc or sum(kind.endswith('/slideLayout') for _,kind,_ in rels.values())!=1:return False
    for _,kind,target in rels.values():
        if target is None or not (kind.endswith('/slideLayout') and target.startswith('ppt/slideLayouts/') or kind.endswith('/image') and target.startswith('ppt/media/')):return False
    if any(doc.getElementsByTagNameNS(P,k) for k in ('timing','oleObj','control','extLst')):return False
    if doc.getElementsByTagNameNS(C,'chart'):return False
    return not any(e.getAttribute('descr').startswith(('template-image:','template-chart:')) for e in doc.getElementsByTagNameNS(P,'cNvPr'))


def marked_shapes(doc):
    for shape in doc.getElementsByTagNameNS(P,'pic'):
        props=elements(shape,P,'nvPicPr')
        nv=elements(props[0],P,'cNvPr') if len(props)==1 else []
        if len(nv)==1:
            m=re.fullmatch(r'template-image:([A-Za-z_][A-Za-z_0-9]{0,63})',nv[0].getAttribute('descr'))
            if m:
                blips=shape.getElementsByTagNameNS(A,'blip')
                if len(blips)!=1 or blips[0].hasAttributeNS(R,'link') or not blips[0].getAttributeNS(R,'embed'):raise ValueError('Image marker must target an embedded picture')
                yield m[1],'pptx_image',nv[0],blips[0],'embed'
    for shape in doc.getElementsByTagNameNS(P,'graphicFrame'):
        props=elements(shape,P,'nvGraphicFramePr')
        nv=elements(props[0],P,'cNvPr') if len(props)==1 else []
        if len(nv)==1:
            m=re.fullmatch(r'template-chart:([A-Za-z_][A-Za-z_0-9]{0,63})',nv[0].getAttribute('descr'))
            if m:
                charts=shape.getElementsByTagNameNS(C,'chart')
                if len(charts)!=1 or not charts[0].getAttributeNS(R,'id'):raise ValueError('Chart marker must target an embedded chart')
                yield m[1],'pptx_chart',nv[0],charts[0],'id'


def inspect_ppt(z,names):
    presentation=ppt_presentation(z,names)
    markers={};slide_fields=[]
    for name in sorted(n for n in names if re.fullmatch(r'ppt/slides/slide\d+\.xml',n)):
        doc=safe_xml(bounded_part(z,name))
        marks=list(marked_shapes(doc))
        if marks:
            _,rels=read_rels(z,name,names)
            for key,kind,_,node,attr in marks:
                target=rels.get(node.getAttributeNS(R,attr))
                if key in markers or not target or not target[2]:raise ValueError('Duplicate or unresolved PPT media marker')
                if kind=='pptx_image' and not (target[1].endswith('/image') and re.fullmatch(r'ppt/media/[^/]+\.(?:png|jpe?g)',target[2],re.I)):raise ValueError('Only embedded PNG/JPEG image targets are supported')
                if kind=='pptx_chart' and not (target[1].endswith('/chart') and re.fullmatch(r'ppt/charts/chart\d+\.xml',target[2])):raise ValueError('Only embedded chart targets are supported')
                markers[key]={'type':kind,'location':name,'target':target[2]}
        if presentation and name in presentation[3] and simple_repeat_slide(z,name,names,doc):
            for p in doc.getElementsByTagNameNS(A,'p'):
                ts=p.getElementsByTagNameNS(A,'t')
                if len(ts)!=1:continue
                m=PAT.fullmatch(text_value(ts[0]))
                if m and sum(plain(n,A).count(m[0]) for n in doc.getElementsByTagNameNS(A,'p'))==1:
                    slide_fields.append({'key':m[1],'location':name})
    return markers,slide_fields[:40]


def slide_values(value):
    try:values=json.loads(value)
    except (ValueError,TypeError):raise ValueError('Slide repeat field must be a JSON string array') from None
    if not isinstance(values,list) or not 1<=len(values)<=30 or any(not isinstance(v,str) or len(v)>10000 for v in values):raise ValueError('Slide repeat requires 1-30 text entries')
    return values


def duplicate_slide(z,names,source,key,values,items,replacements,extras):
    presentation=ppt_presentation(z,names)
    if not presentation or source not in presentation[3]:raise ValueError('Unsupported presentation slide list')
    doc,rel_doc,rels,slides,ids=presentation
    source_doc=safe_xml(bounded_part(z,source))
    if not simple_repeat_slide(z,source,names,source_doc):raise ValueError('Slide contains unsupported relationships or media markers')
    ct=safe_xml(bounded_part(z,'[Content_Types].xml'))
    source_override=[e for e in elements(ct.documentElement,CT,'Override') if e.getAttribute('PartName')=='/'+source]
    if len(source_override)!=1:raise ValueError('Missing slide content type')
    item=slides[source];parent=item.parentNode;anchor=item
    next_id=max(map(int,ids),default=255)+1
    max_part=max(int(re.fullmatch(r'ppt/slides/slide(\d+)\.xml',n)[1]) for n in names if re.fullmatch(r'ppt/slides/slide\d+\.xml',n))
    for n,value in enumerate(items):
        v={**values,key:value}
        _,rendered=xml_process(bounded_part(z,source),(A,'p','t'),v)
        if n==0:replacements[source]=rendered;continue
        max_part+=1;part='ppt/slides/slide'+str(max_part)+'.xml'
        if part in names or part in extras or rels_path(part) in names or next_id>=2**31:raise ValueError('Slide identifier collision or limit')
        extras[part]=rendered;extras[rels_path(part)]=bounded_part(z,rels_path(source))
        rid=add_relationship(rel_doc,rels,'slide',posixpath.relpath(part,'ppt'))
        entry=item.cloneNode(True);entry.setAttribute('id',str(next_id));next_id+=1
        # Namespace prefix is inherited from the original slide ID.
        old=item.getAttributeNodeNS(R,'id')
        entry.setAttributeNS(R,old.name,rid)
        parent.insertBefore(entry,anchor.nextSibling);anchor=entry
        override=source_override[0].cloneNode(True);override.setAttribute('PartName','/'+part);ct.documentElement.appendChild(override)
    if len(items)>1:
        replacements['ppt/presentation.xml']=doc.toxml(encoding='UTF-8')
        replacements[rels_path('ppt/presentation.xml')]=rel_doc.toxml(encoding='UTF-8')
        replacements['[Content_Types].xml']=ct.toxml(encoding='UTF-8')


def image_bytes(value,ext):
    try:data=base64.b64decode(value,validate=True)
    except (ValueError,TypeError):raise ValueError('Image must be base64 PNG/JPEG bytes') from None
    if not 16<=len(data)<=1024*1024:raise ValueError('Image size exceeds 1MiB')
    if ext=='png':
        if data[:8]!=b'\x89PNG\r\n\x1a\n':raise ValueError('Image format mismatch')
        p=8;size=None;ended=False
        while p+12<=len(data):
            n=struct.unpack('>I',data[p:p+4])[0];kind=data[p+4:p+8];end=p+12+n
            if end>len(data) or zlib.crc32(data[p+4:end-4])&0xffffffff!=struct.unpack('>I',data[end-4:end])[0]:raise ValueError('Invalid PNG chunk')
            if p==8:
                if kind!=b'IHDR' or n!=13:raise ValueError('Invalid PNG header')
                size=struct.unpack('>II',data[p+8:p+16])
            if kind==b'IEND':
                ended=n==0 and end==len(data);break
            p=end
        if not ended or not size:raise ValueError('Incomplete PNG')
    else:
        if data[:2]!=b'\xff\xd8' or data[-2:]!=b'\xff\xd9':raise ValueError('Image format mismatch')
        p=2;size=None
        while p+4<=len(data):
            if data[p]!=255:break
            while p<len(data) and data[p]==255:p+=1
            if p>=len(data):break
            marker=data[p];p+=1
            if marker==0xda:break
            if marker in (0xd8,0xd9,0x01) or 0xd0<=marker<=0xd7:continue
            if p+2>len(data):break
            n=struct.unpack('>H',data[p:p+2])[0]
            if n<2 or p+n>len(data):break
            if marker in (0xc0,0xc1,0xc2) and n>=8:
                h,w=struct.unpack('>HH',data[p+3:p+7]);size=(w,h)
            p+=n
        if not size:raise ValueError('Unsupported JPEG header')
    if not all(1<=v<=4096 for v in size):raise ValueError('Image dimensions exceed 4096 pixels')
    return data


def rel_use_counts(z,names):
    counts=Counter()
    for name in names:
        if not name.endswith('.rels') or '/_rels/' not in name:continue
        prefix,tail=name.rsplit('/_rels/',1);part=prefix+'/'+tail[:-5]
        _,rels=read_rels(z,part,names)
        counts.update(target for _,_,target in rels.values() if target)
    return counts


def col_name(x):
    out=''
    while x:x,n=divmod(x-1,26);out=chr(65+n)+out
    return out


def chart_range(text):
    m=re.fullmatch(r"(?:'((?:[^']|'')+)'|([A-Za-z0-9_. -]+))!\$([A-Z]{1,3})\$([1-9][0-9]{0,6})(?::\$([A-Z]{1,3})\$([1-9][0-9]{0,6}))?",text)
    if not m:raise ValueError('Unsupported chart cell reference')
    sheet=(m[1].replace("''","'") if m[1] is not None else m[2]);a=cell_coord(m[3]+m[4]);b=cell_coord((m[5] or m[3])+(m[6] or m[4]))
    if not a or not b or a[0]>b[0] or a[1]>b[1] or a[0]!=b[0] and a[1]!=b[1] or (b[0]-a[0]+1)*(b[1]-a[1]+1)>200:raise ValueError('Unsupported chart range size')
    return [(sheet,col_name(c)+str(r)) for r in range(a[1],b[1]+1) for c in range(a[0],b[0]+1)]


def one(node,ns,tag):
    children=elements(node,ns,tag)
    if len(children)!=1:raise ValueError('Unsupported chart structure: '+tag)
    return children[0]


def chart_series_data(doc,payload):
    try:data=json.loads(payload,parse_int=decimal.Decimal,parse_float=decimal.Decimal)
    except (ValueError,TypeError):raise ValueError('Chart data must be JSON') from None
    if not isinstance(data,dict) or set(data)!= {'categories','series'} or not isinstance(data['categories'],list) or not 1<=len(data['categories'])<=200 or any(not isinstance(v,str) or len(v)>500 for v in data['categories']) or not isinstance(data['series'],list) or not 1<=len(data['series'])<=12:raise ValueError('Invalid chart categories/series')
    plot=one(one(doc.documentElement,C,'chart'),C,'plotArea')
    charts=[e for e in elements(plot,C) if e.localName.endswith('Chart')]
    if len(charts)!=1 or charts[0].localName not in ('barChart','lineChart','pieChart'):raise ValueError('Only simple bar/line/pie charts are supported')
    series=elements(charts[0],C,'ser')
    if len(series)!=len(data['series']):raise ValueError('Chart series count must match template')
    assignments={}
    def update(ref,kind,values):
        refs=chart_range(text_value(one(ref,C,'f')))
        cache=one(ref,C,'numCache' if kind=='n' else 'strCache')
        pts=elements(cache,C,'pt');count=one(cache,C,'ptCount').getAttribute('val')
        if not count.isdigit() or int(count)!=len(values) or len(refs)!=len(values) or len(pts)!=len(values) or {pt.getAttribute('idx') for pt in pts}!={str(i) for i in range(len(values))}:raise ValueError('Chart point count must match template')
        for pt in pts:
            i=int(pt.getAttribute('idx'));v=values[i]
            set_text(doc,one(pt,C,'v'),v)
            assignment=(kind,v)
            if refs[i] in assignments and assignments[refs[i]]!=assignment:raise ValueError('Conflicting chart cell ranges')
            assignments[refs[i]]=assignment
    for ser,item in zip(series,data['series']):
        if not isinstance(item,dict) or set(item)!= {'name','values'} or not isinstance(item['name'],str) or len(item['name'])>500 or not isinstance(item['values'],list) or len(item['values'])!=len(data['categories']) or any(not isinstance(v,decimal.Decimal) or not v.is_finite() for v in item['values']):raise ValueError('Invalid chart series values')
        vals=[]
        for v in item['values']:
            if v and not -307<=v.adjusted()<=307:raise ValueError('Chart number outside supported range')
            if v and (len(v.as_tuple().digits)>340 or not -340<=v.as_tuple().exponent<=340):raise ValueError('Chart number precision exceeds limit')
            _,num=native_value('xlsx_number',format(v,'f') if v else '0');vals.append(num)
        update(one(one(ser,C,'tx'),C,'strRef'),'s',[item['name']])
        update(one(one(ser,C,'cat'),C,'strRef'),'s',data['categories'])
        update(one(one(ser,C,'val'),C,'numRef'),'n',vals)
    return assignments


def update_embedded_workbook(data,assignments):
    out=io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        infos=z.infolist();names=[i.filename for i in infos]
        if len(infos)>1000 or len(set(names))!=len(names) or sum(i.file_size for i in infos)>30*1024*1024 or any(i.flag_bits&1 or 'vbaproject' in i.filename.lower() or '_xmlsignatures/' in i.filename.lower() or i.filename.startswith('/') or '\\' in i.filename or '..' in i.filename.split('/') for i in infos):raise ValueError('Unsafe chart workbook')
        labels=sheet_names(z,names);updated=set();replacements={}
        for part,sheet in labels.items():
            targets={ref:(kind,value) for (sh,ref),(kind,value) in assignments.items() if sh==sheet}
            if not targets:continue
            doc=safe_xml(bounded_part(z,part));ranges=merged_ranges(doc)
            if ranges is None:raise ValueError('Invalid chart workbook merge map')
            for cell in doc.getElementsByTagNameNS(S,'c'):
                ref=cell.getAttribute('r')
                if ref not in targets:continue
                coord=cell_coord(ref)
                if not coord or any(c1<=coord[0]<=c2 and r1<=coord[1]<=r2 for c1,r1,c2,r2 in ranges) or cell.getElementsByTagNameNS(S,'f') or not only_elements(cell,S,{'v','is'}):raise ValueError('Unsafe chart workbook cell')
                kind,value=targets[ref]
                if (sheet,ref) in updated:raise ValueError('Duplicate chart workbook cell')
                updated.add((sheet,ref))
                for ch in list(cell.childNodes):
                    if ch.nodeType==Node.ELEMENT_NODE:cell.removeChild(ch)
                if kind=='n':
                    cell.setAttribute('t','n');v=child_element(doc,cell,S,'v');v.appendChild(doc.createTextNode(value));cell.appendChild(v)
                else:
                    cell.setAttribute('t','inlineStr');inline=child_element(doc,cell,S,'is');t=child_element(doc,inline,S,'t');inline.appendChild(t);cell.appendChild(inline);set_text(doc,t,value)
            replacements[part]=doc.toxml(encoding='UTF-8')
        if updated!=set(assignments):raise ValueError('Chart workbook cell references are incomplete')
        with zipfile.ZipFile(out,'w') as dest:
            for i in infos:dest.writestr(copy.copy(i),replacements.get(i.filename,z.read(i)))
    if len(out.getvalue())>10*1024*1024:raise ValueError('Chart workbook exceeds limit')
    return out.getvalue()


def update_chart(z,names,target,value,counts,replacements):
    if counts[target]!=1 or target in replacements:raise ValueError('Chart resource is shared or already edited')
    doc=safe_xml(bounded_part(z,target))
    external=one(doc.documentElement,C,'externalData')
    _,rels=read_rels(z,target,names)
    rel=rels.get(external.getAttributeNS(R,'id'))
    if not rel or not rel[1].endswith('/package') or not rel[2] or not re.fullmatch(r'ppt/embeddings/[^/]+\.xlsx',rel[2]) or counts[rel[2]]!=1:raise ValueError('Chart must have a unique embedded XLSX workbook')
    assignments=chart_series_data(doc,value)
    replacements[rel[2]]=update_embedded_workbook(bounded_part(z,rel[2]),assignments)
    replacements[target]=doc.toxml(encoding='UTF-8')


def update_ppt_media(z,names,markers,values,replacements,extras):
    if not markers:return
    counts=rel_use_counts(z,names) if any(m['type']=='pptx_chart' for m in markers.values()) else Counter()
    for part in sorted(set(m['location'] for m in markers.values())):
        doc=safe_xml(replacements.get(part,bounded_part(z,part)))
        rel_doc,rels=read_rels(z,part,names)
        for key,kind,nv,node,attr in marked_shapes(doc):
            target=rels[node.getAttributeNS(R,attr)][2]
            if kind=='pptx_image':
                ext=target.rsplit('.',1)[1].lower();data=image_bytes(values[key],ext)
                ct=safe_xml(bounded_part(z,'[Content_Types].xml'))
                mime='image/png' if ext=='png' else 'image/jpeg'
                if not any(e.getAttribute('Extension').lower()==ext and e.getAttribute('ContentType')==mime for e in elements(ct.documentElement,CT,'Default')):raise ValueError('Image content type default missing')
                # Copy-on-write: never change a media object shared by other slides.
                new='ppt/media/template-'+hashlib.sha256(data).hexdigest()+'.'+ext
                if new in names:
                    if bounded_part(z,new,1024*1024)!=data:raise ValueError('Image name collision')
                else:extras[new]=data
                rid=add_relationship(rel_doc,rels,'image',posixpath.relpath(new,'ppt/slides'))
                node.setAttributeNS(R,node.getAttributeNodeNS(R,attr).name,rid)
            else:
                if sum(1 for e in doc.getElementsByTagNameNS(C,'chart') if e.getAttributeNS(R,'id')==node.getAttributeNS(R,'id'))!=1:raise ValueError('Chart relationship is reused')
                update_chart(z,names,target,values[key],counts,replacements)
            nv.setAttribute('descr','Template '+('image' if kind=='pptx_image' else 'chart')+' '+key)
        replacements[part]=doc.toxml(encoding='UTF-8')
        replacements[rels_path(part)]=rel_doc.toxml(encoding='UTF-8')


def ppt_layout_warnings(data,name):
    doc=safe_xml(data);warnings=[]
    for i,sp in enumerate(doc.getElementsByTagNameNS(P,'sp')):
        body=elements(sp,P,'txBody')
        if not body:continue
        text=plain(body[0],A)
        if not text.strip():continue
        props=elements(sp,P,'spPr');xf=elements(props[0],A,'xfrm') if props else [];ext=elements(xf[0],A,'ext') if xf else []
        if not ext:
            if len(text)>250:warnings.append({'location':name+'#shape:'+str(i+1),'code':'layout_unknown'})
            continue
        try:width=int(ext[0].getAttribute('cx'))/12700;height=int(ext[0].getAttribute('cy'))/12700
        except ValueError:continue
        if width<=0 or height<=0:continue
        sizes=[int(e.getAttribute('sz'))/100 for e in sp.getElementsByTagNameNS(A,'rPr') if e.getAttribute('sz').isdigit() and int(e.getAttribute('sz'))>0]
        size=max(sizes,default=18)
        usable=max(1,width-14);needed=0
        for para in body[0].getElementsByTagNameNS(A,'p'):
            t=plain(para,A)
            units=sum(1 if unicodedata.east_asian_width(c) in ('W','F') else .55 for c in t)
            needed+=max(1,int((units*size+usable-1)//usable))
        if needed*size*1.2>max(1,height-8)*1.15:warnings.append({'location':name+'#shape:'+str(i+1),'code':'possible_text_overflow'})
    return warnings[:40]


# P4: independently reopen the completed archive. Compare every part with
# the original or the exact planned replacement. Formula checks deliberately
# verify definitions, not computed results or cached display values.
def formula_signature(z):
    result=[]
    for name in sorted(n for n in z.namelist() if re.fullmatch(r'xl/worksheets/sheet\d+\.xml',n)):
        doc=safe_xml(bounded_part(z,name))
        for i,cell in enumerate(doc.getElementsByTagNameNS(S,'c')):
            for formula in elements(cell,S,'f'):
                attrs=tuple(sorted((formula.attributes.item(j).namespaceURI or '',formula.attributes.item(j).localName or formula.attributes.item(j).name,formula.attributes.item(j).value) for j in range(formula.attributes.length)))
                result.append((name,cell.getAttribute('r') or '#'+str(i),attrs,text_value(formula)))
    return result


def verify_new_relationships(source,output,changed,extra):
    names=set(output.namelist());old_names=set(source.namelist());checked=0
    for path in sorted(set(changed)|set(extra)):
        if not path.endswith('.rels') or '/_rels/' not in path:continue
        prefix,tail=path.rsplit('/_rels/',1);owner=prefix+'/'+tail[:-5]
        if owner not in names:raise ValueError('Quality check: relationship owner is missing')
        _,after=read_rels(output,owner,names)
        _,before=read_rels(source,owner,old_names) if path in old_names else (None,{})
        def sig(rel):
            node,kind,_=rel
            return kind,node.getAttribute('Target'),node.getAttribute('TargetMode')
        for rid,rel in after.items():
            if rid in before and sig(rel)==sig(before[rid]):continue
            if not rel[2] or rel[2] not in names:raise ValueError('Quality check: new relationship target is missing or external')
            checked+=1
        if not set(before)<=set(after):raise ValueError('Quality check: existing relationship removed')
    if extra:
        ct=safe_xml(bounded_part(output,'[Content_Types].xml'))
        defaults={e.getAttribute('Extension').lower() for e in elements(ct.documentElement,CT,'Default')}
        overrides={e.getAttribute('PartName') for e in elements(ct.documentElement,CT,'Override')}
        for name in extra:
            if '/'+name not in overrides and name.rsplit('.',1)[-1].lower() not in defaults:raise ValueError('Quality check: new part has no content type')
    return checked


def verify_rendered_archive(source,output,fmt,replacements,extras,field_types,field_count):
    with zipfile.ZipFile(io.BytesIO(output)) as checked:
        old=set(source.namelist());actual=checked.namelist();new=set(extras)
        if old&new or not set(replacements)<=old or len(actual)!=len(set(actual)) or set(actual)!=old|new:
            raise ValueError('Quality check: unexpected archive part changes')
        if sum(i.file_size for i in checked.infolist())>LIMIT or len(actual)>3000:raise ValueError('Quality check: expanded output exceeds limit')
        modified=0;unchanged=0;added=0;xml_checked=0;embedded_formula_count=0
        for name in actual:
            got=checked.read(name) # zipfile validates CRC on complete read
            if name in new:
                expected=extras[name];added+=1
            else:
                before=source.read(name);expected=replacements.get(name,before)
                if got==before:unchanged+=1
                else:modified+=1
            if got!=expected:raise ValueError('Quality check: unexpected content in output part')
            if name in replacements or name in extras:
                if name.endswith(('.xml','.rels')):safe_xml(got);xml_checked+=1
                if name.startswith('ppt/embeddings/') and name.endswith('.xlsx'):
                    with zipfile.ZipFile(io.BytesIO(got)) as book,zipfile.ZipFile(io.BytesIO(source.read(name))) as original_book:
                        if book.testzip() is not None or set(book.namelist())!=set(original_book.namelist()):raise ValueError('Quality check: invalid embedded workbook')
                        a,b=formula_signature(original_book),formula_signature(book)
                        if a!=b:raise ValueError('Quality check: embedded workbook formula changed')
                        embedded_formula_count+=len(a)
        formula_count=0
        if fmt=='xlsx':
            a,b=formula_signature(source),formula_signature(checked)
            if a!=b:raise ValueError('Quality check: Excel formula definition changed')
            formula_count=len(a)
            if any(v in NATIVE_TYPES for v in field_types.values()):
                calc=safe_xml(bounded_part(checked,'xl/workbook.xml')).getElementsByTagNameNS(S,'calcPr')
                if len(calc)!=1 or calc[0].getAttribute('fullCalcOnLoad')!='1':raise ValueError('Quality check: recalculation request missing')
        relationships=verify_new_relationships(source,checked,replacements,extras)
        layout=[]
        if fmt=='pptx':
            for name in sorted(n for n in actual if re.fullmatch(r'ppt/slides/slide\d+\.xml',n)):
                layout.extend(ppt_layout_warnings(bounded_part(checked,name),name)[:max(0,40-len(layout))])
        return {'kind':'ooxml','status':'structural_pass','field_count':field_count,'parts':len(actual),'unchanged_parts':unchanged,'modified_parts':modified,'added_parts':added,'checked_xml_parts':xml_checked,'checked_new_relationships':relationships,'formula_definitions_preserved':formula_count+embedded_formula_count,'recalculation_requested':fmt=='xlsx' and any(v in NATIVE_TYPES for v in field_types.values()),'layout_warnings':layout}


# M1: declared Word formatting and bounded, reviewed text-only derivation.
# Geometry must be measured by a renderer; OOXML declarations are not page
# coordinates. Preserve unknowns rather than infer a measured visual result.
MAIN_WORD='word/document.xml'
DERIVE_LIMIT=80


def word_properties(node):
    if node is None:return {}
    out={}
    for e in elements(node,W)[:80]:
        attrs={a.localName:a.value[:160] for a in (e.attributes.item(j) for j in range(e.attributes.length)) if a.namespaceURI==W}
        if e.localName in ('rFonts','sz','szCs','b','bCs','i','iCs','color','spacing','w','rStyle','pStyle','jc','ind','outlineLvl','keepNext','keepLines','pageBreakBefore','numPr','vertAlign','shd','pgSz','pgMar','cols','type','docGrid','tblW','tcW','vAlign','tblLayout'):
            out[e.localName]=attrs
        if e.localName in ('pBdr','tblBorders','tcBorders','tabs','numPr'):
            out[e.localName]=[{'kind':x.localName,**{a.localName:a.value[:160] for a in (x.attributes.item(j) for j in range(x.attributes.length)) if a.namespaceURI==W}} for x in elements(e,W)[:24]]
    return out


def first_child(node,ns,tag):
    if node is None:return None
    a=elements(node,ns,tag)
    return a[0] if len(a)==1 else None


def merge_properties(*layers):
    result={}
    for layer in layers:
        for k,v in layer.items():
            # Font attributes can be inherited by script, other properties
            # may represent whole values. This is an estimate, not a layout engine.
            if k=='rFonts' and isinstance(v,dict):
                prior=dict(result.get(k,{}))
                for a,value in v.items():
                    prior[a]=value
                    pairs={'ascii':'asciiTheme','hAnsi':'hAnsiTheme','eastAsia':'eastAsiaTheme','cs':'cstheme','asciiTheme':'ascii','hAnsiTheme':'hAnsi','eastAsiaTheme':'eastAsia','cstheme':'cs'}
                    if a in pairs:prior.pop(pairs[a],None)
                result[k]=prior
            else:result[k]=v
    return result


def word_styles(z,names):
    if 'word/styles.xml' not in names:return {},{},{}
    doc=safe_xml(bounded_part(z,'word/styles.xml'))
    root=doc.documentElement
    if root.namespaceURI!=W or root.localName!='styles':return {},{},{}
    defaults=first_child(root,W,'docDefaults')
    dp=word_properties(first_child(first_child(defaults,W,'pPrDefault'),W,'pPr'))
    dr=word_properties(first_child(first_child(defaults,W,'rPrDefault'),W,'rPr'))
    styles={}
    for st in elements(root,W,'style')[:1000]:
        sid=st.getAttributeNS(W,'styleId')
        if not sid or sid in styles:continue
        base=first_child(st,W,'basedOn');name=first_child(st,W,'name')
        styles[sid]={'type':st.getAttributeNS(W,'type'),'default':st.getAttributeNS(W,'default') in ('1','true'),
            'basedOn':base.getAttributeNS(W,'val') if base else '',
            'name':name.getAttributeNS(W,'val')[:120] if name else sid[:120],
            'p':word_properties(first_child(st,W,'pPr')),'r':word_properties(first_child(st,W,'rPr'))}
    return styles,dp,dr


def style_layers(styles,sid,kind):
    chain=[];seen=set()
    while sid and sid in styles and len(chain)<24 and sid not in seen:
        seen.add(sid);st=styles[sid]
        if st['type']!=kind:break
        chain.append(st);sid=st['basedOn']
    return list(reversed(chain)),bool(sid)


def theme_font_map(z,names):
    if 'word/theme/theme1.xml' not in names:return {}
    doc=safe_xml(bounded_part(z,'word/theme/theme1.xml'));out={}
    for prefix,tag in (('major','majorFont'),('minor','minorFont')):
        fonts=doc.getElementsByTagNameNS(A,tag)
        if len(fonts)!=1:continue
        for suffix,child in (('Ascii','latin'),('HAnsi','latin'),('EastAsia','ea'),('Bidi','cs')):
            e=first_child(fonts[0],A,child)
            if e is not None and e.getAttribute('typeface'):
                out[prefix+suffix]=e.getAttribute('typeface')[:120]
    return out


def font_names(props,theme):
    fonts=props.get('rFonts',{});out=set();unknown=False
    for key in ('ascii','hAnsi','eastAsia','cs'):
        value=fonts.get(key)
        if value:out.add(value[:120])
    for key in ('asciiTheme','hAnsiTheme','eastAsiaTheme','cstheme','csTheme'):
        if key in fonts:
            value=theme.get(fonts[key])
            if value:out.add(value)
            else:unknown=True
    return out,unknown


def word_protected(z,names):
    if 'word/settings.xml' not in names:return False
    doc=safe_xml(bounded_part(z,'word/settings.xml'))
    return bool(doc.getElementsByTagNameNS(W,'documentProtection') or doc.getElementsByTagNameNS(W,'writeProtection'))


def editable_word_paragraph(p):
    if not word_plain_paragraph(p) or p.getElementsByTagNameNS(W,'sectPr'):return False
    if any(e.localName.endswith('Change') for e in p.getElementsByTagNameNS(W,'*')):return False
    parent=p.parentNode
    if parent.namespaceURI!=W:return False
    if parent.localName=='tc':
        cell=parent;row=cell.parentNode;tbl=row.parentNode
        if row.namespaceURI!=W or row.localName!='tr' or tbl.namespaceURI!=W or tbl.localName!='tbl' or tbl.parentNode.namespaceURI!=W or tbl.parentNode.localName!='body':return False
        if not simple_word_cell(cell):return False
    elif parent.localName!='body':return False
    ts=[t for r in elements(p,W,'r') for t in elements(r,W,'t')]
    if not ts:return False
    text=plain(p,W)
    if not text.strip() or len(text)>10000 or PAT.search(text) or any(ord(c)<32 for c in text):return False
    # Whole-paragraph replacement must not flatten mixed formatting.
    # Empty runs remain unchanged; non-empty text runs must agree exactly.
    run_styles=set()
    for run in elements(p,W,'r'):
        if not plain(run,W):continue
        rp=first_child(run,W,'rPr')
        run_styles.add(rp.toxml() if rp is not None else '')
    return len(run_styles)==1


def word_region(p,index):
    text=plain(p,W)
    return {'location':MAIN_WORD+'#paragraph:'+str(index+1),'sourceSha256':hashlib.sha256(text.encode('utf-8')).hexdigest(),
            'text':text[:240],'text_length':len(text),'preview_truncated':len(text)>240}


def word_derive_candidates(z,names,doc):
    if word_protected(z,names):return [],False
    out=[];limited=False
    for i,p in enumerate(doc.getElementsByTagNameNS(W,'p')):
        if not editable_word_paragraph(p):continue
        if len(out)>=DERIVE_LIMIT:limited=True;break
        out.append(word_region(p,i))
    return out,limited


def points(value,scale=20):
    try:
        n=int(value)
        return n/scale if abs(n)<=10000000 else None
    except (ValueError,TypeError):return None


def word_style_profile(z,names):
    styles,dp,dr=word_styles(z,names);theme=theme_font_map(z,names)
    default_p=next((k for k,v in styles.items() if v['type']=='paragraph' and v['default']),'')
    default_r=next((k for k,v in styles.items() if v['type']=='character' and v['default']),'')
    profile={'schema':1,'format':'docx','coordinates':'not_measured','units':'pt','style_resolution':'limited_inheritance_estimate','sections':[],'blocks':[],'tables':[],'fonts':[],'truncated':False,'unresolved_fonts':False,'warnings':['OOXML declarations and limited style inheritance only; theme script fallback, style toggles, table conditional styles and actual rendering may differ.']}
    required=set();font_scan=0;main=None
    for name in sorted(n for n in names if re.fullmatch(r'word/(document|header\d+|footer\d+)\.xml',n)):
        doc=safe_xml(bounded_part(z,name))
        if name==MAIN_WORD:
            main=doc
            for sec in doc.getElementsByTagNameNS(W,'sectPr'):
                if len(profile['sections'])>=32:profile['truncated']=True;break
                attrs=word_properties(sec);size=attrs.get('pgSz',{});margins=attrs.get('pgMar',{})
                profile['sections'].append({'widthPt':points(size.get('w')),'heightPt':points(size.get('h')),'orientation':size.get('orient'),
                  'marginsPt':{k:points(margins.get(k)) for k in ('top','bottom','left','right','header','footer','gutter')},'declared':attrs})
        for i,p in enumerate(doc.getElementsByTagNameNS(W,'p')):
            pp=word_properties(first_child(p,W,'pPr'))
            sid=pp.get('pStyle',{}).get('val',default_p)
            chain,unknown=style_layers(styles,sid,'paragraph')
            inherited_p=merge_properties(dp,*(st['p'] for st in chain))
            inherited_r=merge_properties(dr,*(st['r'] for st in chain),word_properties(first_child(first_child(p,W,'pPr'),W,'rPr')))
            rlist=[]
            for run in elements(p,W,'r'):
                if not plain(run,W):continue
                rp=word_properties(first_child(run,W,'rPr'))
                rc,ru=style_layers(styles,rp.get('rStyle',{}).get('val',default_r),'character')
                resolved=merge_properties(inherited_r,*(st['r'] for st in rc),rp)
                font_scan+=1
                if font_scan<=10000:
                    fonts,unknown_font=font_names(resolved,theme)
                    required.update(fonts)
                    if unknown_font or unknown or ru or not fonts:profile['unresolved_fonts']=True
                else:profile['truncated']=True;profile['unresolved_fonts']=True
                if len(rlist)<8:rlist.append({'declared':rp,'estimated':resolved,'sizePt':points(resolved.get('sz',{}).get('val'),2),'text_length':len(plain(run,W))})
                else:profile['truncated']=True
            if not plain(p,W).strip():continue
            if len(profile['blocks'])<80:
                profile['blocks'].append({'location':name+'#paragraph:'+str(i+1),'kind':'paragraph','styleId':sid[:120],'styleName':styles.get(sid,{}).get('name',sid)[:120],
                    'declared':pp,'estimated':merge_properties(inherited_p,pp),'runs':rlist,'geometry':None})
            else:profile['truncated']=True
        for i,tbl in enumerate(doc.getElementsByTagNameNS(W,'tbl')):
            if len(profile['tables'])>=24:profile['truncated']=True;break
            profile['tables'].append({'location':name+'#table:'+str(i+1),'declared':word_properties(first_child(tbl,W,'tblPr')),
              'rows':len(elements(tbl,W,'tr')),'gridWidthsPt':[points(e.getAttributeNS(W,'w')) for e in elements(first_child(tbl,W,'tblGrid'),W,'gridCol')[:24]] if first_child(tbl,W,'tblGrid') is not None else []})
    if len(required)>100:profile['truncated']=True;profile['unresolved_fonts']=True
    profile['fonts']=sorted(required)[:100]
    # Bound preview independently of the registry. Never store full profiles
    # in version metadata. Keep sections and font summary before block details.
    while len(json.dumps(profile,ensure_ascii=False,separators=(',',':')).encode('utf-8'))>64*1024:
        profile['truncated']=True
        if profile['blocks']:profile['blocks'].pop()
        elif profile['tables']:profile['tables'].pop()
        elif len(profile['sections'])>1:profile['sections'].pop()
        else:raise ValueError('Word style profile exceeds limit')
    regions,limited=word_derive_candidates(z,names,main) if main is not None else ([],False)
    return profile,regions,limited


def derive_docx(data,edits):
    if not isinstance(edits,list) or not 1<=len(edits)<=DERIVE_LIMIT:raise ValueError('Derive requires 1-80 reviewed regions')
    if process('docx',data):raise ValueError('Derive cannot bypass existing placeholder fields')
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        names=z.namelist()
        if word_protected(z,names):raise ValueError('Protected Word document cannot be derived')
        raw=bounded_part(z,MAIN_WORD);doc=safe_xml(raw)
        paragraphs=list(doc.getElementsByTagNameNS(W,'p'))
        candidates,limited=word_derive_candidates(z,names,doc)
        allowed={c['location']:c for c in candidates};used=set();expected={};same=0
        for edit in edits:
            if not isinstance(edit,dict) or set(edit)!= {'location','sourceSha256','text'}:raise ValueError('Invalid derive edit')
            loc=edit['location'];value=edit['text']
            if not isinstance(loc,str) or loc not in allowed or loc in used or edit['sourceSha256']!=allowed[loc]['sourceSha256']:raise ValueError('Derive location or source text changed')
            if not isinstance(value,str) or not value.strip() or len(value)>10000 or any(ord(c)<32 for c in value) or PAT.search(value):raise ValueError('Derive replacement requires nonempty plain paragraph text, without control characters or template markers')
            if sum(len(v) for v in expected.values())+len(value)>200000:raise ValueError('Derive text exceeds limit')
            idx=int(loc.rsplit(':',1)[1])-1;p=paragraphs[idx];old=plain(p,W)
            if old==value:same+=1
            ts=[t for r in elements(p,W,'r') for t in elements(r,W,'t')]
            first=next(t for t in ts if text_value(t))
            for t in ts:
                if t is first:set_text(doc,t,value)
                elif text_value(t):set_text(doc,t,'')
            expected[idx]=value;used.add(loc)
        rendered=doc.toxml(encoding='UTF-8')
        if len(rendered)>10*1024*1024:raise ValueError('Derived XML exceeds limit')
        # Independent readback, compare all markup except the text and
        # xml:space attributes of the approved text nodes. No section,
        # paragraph/run properties, relationships, or non-target nodes change.
        original=safe_xml(raw);after=safe_xml(rendered)
        before_ps=list(original.getElementsByTagNameNS(W,'p'));after_ps=list(after.getElementsByTagNameNS(W,'p'))
        if len(before_ps)!=len(after_ps):raise ValueError('Derive paragraph count changed')
        for idx,value in expected.items():
            if plain(after_ps[idx],W)!=value:raise ValueError('Derive text readback failed')
            for p in (before_ps[idx],after_ps[idx]):
                for t in [t for r in elements(p,W,'r') for t in elements(r,W,'t')]:
                    while t.firstChild:t.removeChild(t.firstChild)
                    if t.hasAttributeNS(XML,'space'):t.removeAttributeNS(XML,'space')
        if original.toxml()!=after.toxml():raise ValueError('Derive changed protected Word markup')
        out=io.BytesIO()
        with zipfile.ZipFile(out,'w') as dest:
            dest.comment=z.comment
            for info in z.infolist():dest.writestr(copy.copy(info),rendered if info.filename==MAIN_WORD else z.read(info))
        result=out.getvalue()
        if len(result)>25*1024*1024:raise ValueError('Derived package exceeds limit')
        report=verify_rendered_archive(z,result,'docx',{MAIN_WORD:rendered},{},{},len(expected))
        report.update({'derive':True,'protected_markup_preserved':True,'approved_regions':len(expected),'retained_source_regions':same})
        return result,report


def process(fmt, data, values=None, analysis=False, bindings=None, field_types=None, quality=False):
    if quality and (values is None or analysis):raise ValueError('Quality report requires fill mode')
    field_types={} if field_types is None else field_types
    if not isinstance(field_types,dict) or any(not isinstance(k,str) or not KEY.fullmatch(k) or v not in ADVANCED_TYPES for k,v in field_types.items()) or (field_types and (values is None or not set(field_types)<=set(values))):raise ValueError('Invalid advanced fields')
    if any(v in NATIVE_TYPES and fmt!='xlsx' or v=='rows' and fmt not in ('docx','xlsx') or v in PPT_TYPES and fmt!='pptx' for v in field_types.values()):raise ValueError('Advanced field is not supported for this format')
    native={k:v for k,v in field_types.items() if v in NATIVE_TYPES}
    repeat={k:v for k,v in field_types.items() if v=='rows'}
    slide_types={k:v for k,v in field_types.items() if v=='slides'}
    if len(slide_types)>1:raise ValueError('Only one repeat slide field per template is supported')
    render_values=None if values is None else {k:('{{'+k+'}}') if k in repeat or k in slide_types else v for k,v in values.items() if field_types.get(k) not in ('pptx_image','pptx_chart')}
    bindings={} if bindings is None else bindings
    if not isinstance(bindings,dict) or len(bindings)>80 or any(not isinstance(k,str) or len(k)>180 or not isinstance(v,str) or not re.fullmatch(r'[A-Za-z_][A-Za-z0-9_]{0,63}',v) for k,v in bindings.items()) or len(set(bindings.values()))!=len(bindings):
        raise ValueError('Invalid template field bindings')
    if analysis and (values is not None or bindings): raise ValueError('Analysis is read-only')
    if values is not None and (not isinstance(values,dict) or any(not isinstance(v,str) or len(v)>(1400000 if field_types.get(k)=='pptx_image' else 100000) for k,v in values.items())):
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
        converted=set();expanded=set();repeat_fields=[];native_good=set();native_bad=set();extras={}
        markers,slide_fields=inspect_ppt(z,names) if fmt=='pptx' and (analysis or values is not None) else ({},[])
        slide_source=None;layout_warnings=[]
        if analysis and fmt=='xlsx':
            for text in shared:
                if not PAT.fullmatch(text):native_bad.update(PAT.findall(text))
        for i in sorted(infos,key=lambda entry:entry.filename):
            spec = parts(fmt,i.filename)
            if spec:
                if i.file_size > 10*1024*1024:
                    raise ValueError('XML part too large')
                raw=z.read(i)
                if analysis and fmt=='pptx':layout_warnings.extend(ppt_layout_warnings(raw,i.filename)[:max(0,40-len(layout_warnings))])
                if analysis or bindings:
                    before,_=xml_process(raw,spec,None);original.update(before)
                    ss,cc,ee,st,uu,raw=describe_part(i.filename,raw,spec,shared,bindings,labels.get(i.filename,''))
                    snippets.extend({'part':i.filename,'text':x} for x in ss[:max(0,40-len(snippets))])
                    candidates.extend(cc[:max(0,80-len(candidates))]);extended.extend(ee[:max(0,80-len(extended))]);structure.extend(st[:max(0,80-len(structure))]);used.update(uu)
                f0,_=xml_process(raw,spec,None)
                found.update(f0)
                if slide_types and set(f0)&set(slide_types):
                    key=next(iter(slide_types))
                    if slide_source is not None or sum(x['key']==key and x['location']==i.filename for x in slide_fields)!=1 or raw.count(('{{'+key+'}}').encode())!=1:raise ValueError('Repeat slide marker must occur once on a supported slide')
                    slide_source=i.filename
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
        if set(markers)&found:raise ValueError('PPT media marker collides with text field')
        found.update(markers)
        if values is not None and any(field_types.get(k)!=m['type'] for k,m in markers.items()):raise ValueError('PPT media markers require explicit reviewed field types')
        if values is not None and any(v in ('pptx_image','pptx_chart') and k not in markers for k,v in field_types.items()):raise ValueError('Unknown PPT media marker')
        if values is not None and slide_types:
            key=next(iter(slide_types))
            if not slide_source:raise ValueError('Repeat slide marker missing')
            duplicate_slide(z,names,slide_source,key,render_values,slide_values(values[key]),replacements,extras)
        if values is not None and markers:update_ppt_media(z,names,markers,values,replacements,extras)
        if native and converted!=set(native):raise ValueError('Native Excel field has no supported cell')
        if repeat and expanded!=set(repeat):raise ValueError('Repeat marker has no supported row')
        if native:replacements['xl/workbook.xml']=recalc_book(z.read('xl/workbook.xml'))
        # Legacy candidates always precede new ones across all parts.
        candidates=(candidates+extended)[:80]
        if set(bindings)!=used or not set(bindings).issubset(c['id'] for c in candidates) or original.intersection(bindings.values()): raise ValueError('Template binding location changed or key collides with placeholder')
        if analysis:
            if len(found)>200: raise ValueError('Too many template fields (maximum 200)')
            result={'fields':sorted(found),'snippets':snippets,'candidates':candidates,'structure':structure,'partNames':labels,'repeatFields':repeat_fields[:40],'nativeFields':sorted(native_good-native_bad),'slideFields':slide_fields,'mediaFields':markers,'layoutWarnings':layout_warnings,'preview_limited':len(snippets)>=40 or len(candidates)>=80 or len(structure)>=80}
            if fmt=='docx':
                profile,regions,limited=word_style_profile(z,names)
                result.update({'styleProfile':profile,'deriveCandidates':regions if not found else [],'derive_preview_limited':limited,'derive_protected':word_protected(z,names)})
            return result
        if values is None:
            return sorted(found)
        if not isinstance(values,dict) or set(values)!=found or any(not isinstance(v,str) or len(v)>(1400000 if field_types.get(k)=='pptx_image' else 100000) for k,v in values.items()):
            raise ValueError('Missing, unknown or invalid template fields')
        if sum(len(v) for v in replacements.values())+sum(len(v) for v in extras.values())>LIMIT or len(infos)+len(extras)>3000:raise ValueError('Rendered package exceeds expanded limits')
        with zipfile.ZipFile(out,'w') as dest:
            dest.comment=z.comment
            for i in infos:
                dest.writestr(copy.copy(i),replacements.get(i.filename) if i.filename in replacements else z.read(i))
            for name,data in extras.items():dest.writestr(name,data,compress_type=zipfile.ZIP_DEFLATED)
        if len(out.getvalue())>25*1024*1024: raise ValueError('Rendered package too large')
        output=out.getvalue()
        if quality:return output,verify_rendered_archive(z,output,fmt,replacements,extras,field_types,len(found))
        return output

def main():
    req=json.loads(sys.stdin.buffer.readline(5*1024*1024))
    data=sys.stdin.buffer.read(25*1024*1024+1)
    if len(data)>25*1024*1024: raise ValueError('Input too large')
    if 'edits' in req:
        if req['format']!='docx' or any(k in req for k in ('values','bindings','fieldTypes','analysis')) or req.get('quality') is not True:raise ValueError('Invalid derive request')
        result=derive_docx(data,req['edits'])
    else:result=process(req['format'],data,req.get('values'),req.get('analysis',False),req.get('bindings'),req.get('fieldTypes'),req.get('quality',False))
    if isinstance(result,tuple):
        payload,report=result;header=json.dumps(report,separators=(',',':')).encode('utf-8')
        if len(header)>128*1024:raise ValueError('Quality report exceeds limit')
        sys.stdout.buffer.write(struct.pack('>I',len(header))+header+payload)
    else:sys.stdout.buffer.write(json.dumps(result).encode() if isinstance(result,(list,dict)) else result)

if __name__=='__main__':
    try: main()
    except Exception as e:
        sys.stderr.write(str(e)[:500]); sys.exit(1)
