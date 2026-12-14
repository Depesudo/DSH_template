"""M3 administrator-confirmed, hash-bound DOCX paragraph-format correction."""
import argparse
import hashlib
import io
import json
import math
import pathlib
import re
import runpy
import zipfile
from xml.dom import minidom,Node

W="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
inspect_docx=runpy.run_path(str(pathlib.Path(__file__).with_name("layout_evidence.py")))["inspect_docx"]
MAX_INPUT=10*1024*1024
MAX_POLICY=1024*1024
MAX_PARAGRAPHS=500
MAX_CORRECTIONS=80

def sha(data):
    return hashlib.sha256(data).hexdigest()

def strict(value,keys):
    if not isinstance(value,dict) or set(value)-set(keys):
        raise ValueError("Invalid correction object")

def direct(parent,local):
    return [n for n in parent.childNodes if n.nodeType==Node.ELEMENT_NODE and n.namespaceURI==W and n.localName==local]

def text_of(node):
    chunks=[]
    for t in node.getElementsByTagNameNS(W,"t"):
        chunks.extend(c.data for c in t.childNodes if c.nodeType in (Node.TEXT_NODE,Node.CDATA_SECTION_NODE))
    return "".join(chunks)

def parse_doc(data):
    if not isinstance(data,bytes) or not data or len(data)>MAX_INPUT:
        raise ValueError("DOCX size invalid")
    inspect_docx(data)
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        xml=z.read("word/document.xml")
    if re.search(br"<!\s*(DOCTYPE|ENTITY)",xml,re.I):
        raise ValueError("DOCX XML declarations are forbidden")
    doc=minidom.parseString(xml)
    bodies=doc.getElementsByTagNameNS(W,"body")
    if len(bodies)!=1:
        raise ValueError("DOCX body missing or ambiguous")
    paragraphs=direct(bodies[0],"p")
    if not paragraphs or len(paragraphs)>MAX_PARAGRAPHS:
        raise ValueError("Only 1–500 top-level body paragraphs are supported")
    return doc,paragraphs

def preview(data):
    doc,paragraphs=parse_doc(data)
    result=[]
    for index,p in enumerate(paragraphs,1):
        text=text_of(p)
        if len(text)>5000:
            raise ValueError("Paragraph text exceeds preview limit")
        ppr=direct(p,"pPr")
        if len(ppr)>1:
            raise ValueError("Duplicate paragraph properties")
        props={}
        if ppr:
            for name in ("jc","spacing","ind"):
                nodes=direct(ppr[0],name)
                if len(nodes)>1:raise ValueError("Duplicate "+name+" properties")
                if nodes:
                    props[name]={k.rsplit("}",1)[-1]:v for k,v in nodes[0].attributes.items()}
        result.append({"paragraph":index,"text":text,"text_sha256":sha(text.encode("utf-8")),"properties":props})
    return {"schema":1,"source_sha256":sha(data),"paragraph_count":len(paragraphs),"paragraphs":result,
            "editable_properties":["alignment","space_before_pt","space_after_pt","left_indent_pt","right_indent_pt"],
            "content_changes_allowed":False,"visual_review_required":True}

def finite_number(value,name,minimum,maximum):
    if isinstance(value,bool) or not isinstance(value,(int,float)) or not math.isfinite(value) or not minimum<=value<=maximum:
        raise ValueError("Invalid "+name)
    return value

ORDER={"pStyle":0,"keepNext":1,"keepLines":2,"pageBreakBefore":3,"framePr":4,"widowControl":5,
       "numPr":6,"suppressLineNumbers":7,"pBdr":8,"shd":9,"tabs":10,"suppressAutoHyphens":11,
       "kinsoku":12,"wordWrap":13,"overflowPunct":14,"topLinePunct":15,"autoSpaceDE":16,
       "autoSpaceDN":17,"bidi":18,"adjustRightInd":19,"snapToGrid":20,"spacing":21,"ind":22,
       "contextualSpacing":23,"mirrorIndents":24,"suppressOverlap":25,"jc":26,"textDirection":27,
       "textAlignment":28,"textboxTightWrap":29,"outlineLvl":30,"divId":31,"cnfStyle":32,"rPr":33,"sectPr":34}

def ensure_ppr(doc,p,prefix):
    nodes=direct(p,"pPr")
    if len(nodes)>1:raise ValueError("Duplicate paragraph properties")
    if nodes:return nodes[0]
    node=doc.createElementNS(W,prefix+":pPr")
    p.insertBefore(node,p.firstChild)
    return node

def ensure_prop(doc,ppr,name,prefix):
    nodes=direct(ppr,name)
    if len(nodes)>1:raise ValueError("Duplicate "+name+" properties")
    if nodes:return nodes[0]
    node=doc.createElementNS(W,prefix+":"+name)
    rank=ORDER[name]
    for child in ppr.childNodes:
        if child.nodeType==Node.ELEMENT_NODE and child.namespaceURI==W and ORDER.get(child.localName,100)>rank:
            ppr.insertBefore(node,child)
            return node
    ppr.appendChild(node)
    return node

def apply(data,policy):
    source=preview(data)
    strict(policy,["schema","source_sha256","corrections"])
    if isinstance(policy.get("schema"),bool) or not isinstance(policy.get("schema"),int) or policy.get("schema")!=1 or policy.get("source_sha256")!=source["source_sha256"]:
        raise ValueError("Correction policy is stale or bound to another source")
    corrections=policy.get("corrections")
    if not isinstance(corrections,list) or not 1<=len(corrections)<=MAX_CORRECTIONS:
        raise ValueError("1–80 explicit corrections are required")
    doc,paragraphs=parse_doc(data)
    root_name=doc.documentElement.tagName
    prefix=root_name.split(":",1)[0] if ":" in root_name else "w"
    if ":" not in root_name and not doc.documentElement.hasAttribute("xmlns:w"):
        doc.documentElement.setAttribute("xmlns:w",W)
    seen=set()
    applied=[]
    allowed={"paragraph","text_sha256","alignment","space_before_pt","space_after_pt","left_indent_pt","right_indent_pt"}
    for correction in corrections:
        strict(correction,allowed)
        if set(correction)-{"paragraph","text_sha256"}==set():
            raise ValueError("Correction has no formatting properties")
        index=correction.get("paragraph")
        if isinstance(index,bool) or not isinstance(index,int) or not 1<=index<=len(paragraphs) or index in seen:
            raise ValueError("Invalid or duplicate paragraph index")
        seen.add(index)
        p=paragraphs[index-1]
        if correction.get("text_sha256")!=sha(text_of(p).encode("utf-8")):
            raise ValueError("Paragraph text changed since preview")
        if "alignment" in correction and correction["alignment"] not in ("left","center","right","both"):
            raise ValueError("Unsupported paragraph alignment")
        numeric={}
        for name,minimum,maximum in (("space_before_pt",0,72),("space_after_pt",0,72),("left_indent_pt",0,144),("right_indent_pt",0,144)):
            if name in correction:
                numeric[name]=finite_number(correction[name],name,minimum,maximum)
        ppr=ensure_ppr(doc,p,prefix)
        if "alignment" in correction:
            jc=ensure_prop(doc,ppr,"jc",prefix);jc.setAttributeNS(W,prefix+":val",correction["alignment"])
        if "space_before_pt" in numeric or "space_after_pt" in numeric:
            spacing=ensure_prop(doc,ppr,"spacing",prefix)
            if "space_before_pt" in numeric:spacing.setAttributeNS(W,prefix+":before",str(round(numeric["space_before_pt"]*20)))
            if "space_after_pt" in numeric:spacing.setAttributeNS(W,prefix+":after",str(round(numeric["space_after_pt"]*20)))
        if "left_indent_pt" in numeric or "right_indent_pt" in numeric:
            indent=ensure_prop(doc,ppr,"ind",prefix)
            if "left_indent_pt" in numeric:indent.setAttributeNS(W,prefix+":left",str(round(numeric["left_indent_pt"]*20)))
            if "right_indent_pt" in numeric:indent.setAttributeNS(W,prefix+":right",str(round(numeric["right_indent_pt"]*20)))
        applied.append({"paragraph":index,"text_sha256":correction["text_sha256"],"properties":sorted(set(correction)-{"paragraph","text_sha256"})})
    new_xml=doc.toxml(encoding="utf-8")
    output=io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(data)) as zin,zipfile.ZipFile(output,"w",zipfile.ZIP_DEFLATED) as zout:
        for info in zin.infolist():
            content=new_xml if info.filename=="word/document.xml" else zin.read(info.filename)
            zout.writestr(info,content)
    result=output.getvalue()
    inspect_docx(result)
    after=preview(result)
    if [p["text_sha256"] for p in source["paragraphs"]]!=[p["text_sha256"] for p in after["paragraphs"]]:
        raise ValueError("Correction changed document text")
    with zipfile.ZipFile(io.BytesIO(data)) as before,zipfile.ZipFile(io.BytesIO(result)) as after_zip:
        if before.namelist()!=after_zip.namelist():raise ValueError("Correction changed package parts")
        for name in before.namelist():
            if name!="word/document.xml" and before.read(name)!=after_zip.read(name):
                raise ValueError("Correction changed protected package part")
    report={"schema":1,"status":"structural_correction_applied","source_sha256":sha(data),"output_sha256":sha(result),
            "corrections":applied,"document_text_unchanged":True,"other_package_parts_unchanged":True,
            "visual_review_required":True,"business_review_required":True}
    return result,report

def main():
    p=argparse.ArgumentParser()
    p.add_argument("mode",choices=["preview","correct"])
    p.add_argument("--input",required=True)
    p.add_argument("--output",required=True)
    p.add_argument("--policy")
    p.add_argument("--report")
    a=p.parse_args()
    data=pathlib.Path(a.input).read_bytes()
    if a.mode=="preview":
        if a.policy:raise ValueError("Preview does not accept policy")
        result=json.dumps(preview(data),ensure_ascii=False,indent=2).encode("utf-8")
        pathlib.Path(a.output).write_bytes(result)
    else:
        if not a.policy or not a.report:raise ValueError("Correction requires policy and report")
        policy=json.loads(pathlib.Path(a.policy).read_text(encoding="utf-8"))
        output,report=apply(data,policy)
        pathlib.Path(a.output).write_bytes(output)
        pathlib.Path(a.report).write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")

if __name__=="__main__":
    main()
