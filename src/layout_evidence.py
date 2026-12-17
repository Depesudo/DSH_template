"""M3 local, bounded PDF evidence for PDF or DOCX page geometry."""
import argparse
import base64
import hashlib
import json
import os
import pathlib
from pathlib import PurePosixPath
import re
import runpy
import subprocess
import tempfile
import time
import zipfile
import xml.etree.ElementTree as ET

MAX_INPUT=10*1024*1024
MAX_PDF=25*1024*1024
MAX_JSON=10*1024*1024
MAX_PREVIEW_PNG=2*1024*1024
module=runpy.run_path(str(pathlib.Path(__file__).with_name("pdf_skeleton.py")))
extract_pdf=module["extract_pdf"]

def sha(data):
    return hashlib.sha256(data).hexdigest()

def bounded(path,limit):
    with pathlib.Path(path).open("rb") as f:
        data=f.read(limit+1)
    if not data or len(data)>limit:
        raise ValueError("Input size invalid")
    return data

def inspect_docx(data):
    from io import BytesIO
    with zipfile.ZipFile(BytesIO(data)) as z:
        infos=z.infolist()
        listed=[x.filename for x in infos]
        if len(infos)>5000 or len(set(listed))!=len(listed) or sum(x.file_size for x in infos)>100*1024*1024 or z.testzip() is not None:
            raise ValueError("DOCX package invalid or too large")
        for info in infos:
            path=PurePosixPath(info.filename)
            if path.is_absolute() or ".." in path.parts or chr(92) in info.filename or info.flag_bits&1:
                raise ValueError("Unsafe DOCX package entry")
        names=set(listed)
        if "[Content_Types].xml" not in names or "word/document.xml" not in names:
            raise ValueError("Not a DOCX document")
        if any("vbaproject.bin" in n.lower() or n.startswith("word/embeddings/") for n in names):
            raise ValueError("Macros and embedded objects are not supported")
        rel_size=0
        for name in names:
            if name.endswith(".rels"):
                info=z.getinfo(name);rel_size+=info.file_size
                if info.file_size>1024*1024 or rel_size>4*1024*1024:
                    raise ValueError("DOCX relationship metadata exceeds limit")
                relationship_xml=z.read(name)
                if re.search(br"<!\s*(DOCTYPE|ENTITY)",relationship_xml,re.I):
                    raise ValueError("DOCX relationship XML declarations are forbidden")
                root=ET.fromstring(relationship_xml)
                for rel in root:
                    if rel.attrib.get("TargetMode","").lower()=="external":
                        raise ValueError("External DOCX relationships are not allowed in layout verification")

def command(args,cwd,timeout=60,limit=65536):
    with tempfile.TemporaryFile(dir=cwd) as out,tempfile.TemporaryFile(dir=cwd) as err:
        env={"HOME":cwd,"TMPDIR":cwd,"TEMP":cwd,"TMP":cwd,"PATH":os.environ.get("PATH",""),"LANG":"C.UTF-8","LC_ALL":"C.UTF-8"}
        if os.name=='nt':
            # CreateProcess requires environment variables to be Unicode strings.
            # The caller passes pathlib.Path temporary directories.
            env={key:os.fspath(value) for key,value in env.items()}
            for key in ('SystemRoot','WINDIR','LOCALAPPDATA','APPDATA','USERPROFILE','ProgramData'):
                if key in os.environ:env[key]=os.environ[key]
        with subprocess.Popen(args,cwd=cwd,env=env,stdin=subprocess.DEVNULL,stdout=out,stderr=err,shell=False) as child:
            deadline=time.monotonic()+timeout
            try:
                while child.poll() is None:
                    if time.monotonic()>deadline or out.tell()>limit or err.tell()>limit:
                        raise ValueError("Document renderer timeout or output limit")
                    time.sleep(.05)
            finally:
                if child.poll() is None:
                    child.kill()
                    child.wait()
            if child.returncode:
                err.seek(0);detail=err.read(4096).decode("utf-8",errors="replace")
                raise ValueError("Document renderer failed (exit "+str(child.returncode)+"): "+detail[:1000])
            if out.tell()>limit or err.tell()>limit:
                raise ValueError("Document renderer output limit")
            out.seek(0);err.seek(0)
            return out.read(limit+1),err.read(limit+1)

def version_of(exe,pattern,cwd,flags=("-v",)):
    a,b=command([str(exe),*flags],cwd,timeout=5)
    rows=(a+b).decode("utf-8",errors="replace").splitlines()
    if not rows or not re.search(pattern,rows[0],re.I):
        raise ValueError("Unexpected renderer identity")
    return rows[0][:200]

def render_input(data,name,work,soffice,pdftotext,pdffonts,pdftocairo=None):
    ext=pathlib.Path(name).suffix.lower()
    if ext not in (".pdf",".docx"):
        raise ValueError("Only PDF and DOCX are supported for measured verification")
    original_sha=sha(data)
    source=pathlib.Path(work)/(("source"+ext))
    source.write_bytes(data)
    renderer="PDF"
    if ext==".docx":
        inspect_docx(data)
        if soffice is None:
            raise ValueError("Administrator must configure a trusted LibreOffice soffice executable")
        office=pathlib.Path(soffice)
        if not office.is_absolute() or not office.is_file():
            raise ValueError("Invalid soffice executable")
        office=office.resolve(strict=True)
        office_version=version_of(office,r"LibreOffice",work,("--headless","--version"))
        outdir=pathlib.Path(work)/"rendered"
        outdir.mkdir()
        profile=pathlib.Path(work)/"lo-profile"
        profile.mkdir()
        profile_uri=profile.as_uri()
        command([str(office),"-env:UserInstallation="+profile_uri,"--headless","--nologo","--nodefault","--norestore","--convert-to","pdf","--outdir",str(outdir),str(source)],work,timeout=60,limit=1024*1024)
        pdf=outdir/(source.stem+".pdf")
        if not pdf.is_file() or pdf.stat().st_size<8 or pdf.stat().st_size>MAX_PDF:
            raise ValueError("LibreOffice PDF output missing or exceeds limit")
        renderer="LibreOffice "+office_version
    else:
        if not data.startswith(b"%PDF-"):
            raise ValueError("Invalid PDF header")
        pdf=source
    report=extract_pdf(pdf,pdftotext,pdffonts,None)
    report["source_sha256"]=original_sha
    report["renderer"]=renderer
    report["parser_signature"]=renderer+" | "+report["parser"]
    report["status"]="text_layer_preview" if report["status"]=="text_layer_preview" else "no_text_layer"
    if pdftocairo:
        try:
            cairo=pathlib.Path(pdftocairo)
            if not cairo.is_absolute() or not cairo.is_file():
                raise ValueError("Invalid pdftocairo executable")
            cairo=cairo.resolve(strict=True)
            cairo_version=version_of(cairo,r"pdftocairo version",work)
            prefix=pathlib.Path(work)/"first-page-preview"
            command([str(cairo),"-png","-f","1","-l","1","-singlefile","-scale-to","1200",str(pdf),str(prefix)],work,timeout=20,limit=65536)
            image=prefix.with_suffix(".png")
            if image.is_file() and 8<=image.stat().st_size<=MAX_PREVIEW_PNG:
                png=image.read_bytes()
                if png.startswith(b"\x89PNG\r\n\x1a\n"):
                    report["visual_preview_png_base64"]=base64.b64encode(png).decode("ascii")
                    report["visual_preview_status"]="available"
                    report["visual_preview_renderer"]=cairo_version
                else:
                    report["visual_preview_status"]="unavailable"
            else:
                report["visual_preview_status"]="omitted_size_limit"
        except Exception as exc:
            report["visual_preview_status"]="unavailable"
            report["visual_preview_error_type"]=type(exc).__name__
    return report

def main():
    p=argparse.ArgumentParser()
    p.add_argument("--source",required=True)
    p.add_argument("--source-name",required=True)
    p.add_argument("--output",required=True)
    p.add_argument("--output-name",required=True)
    p.add_argument("--soffice")
    p.add_argument("--pdftotext",required=True)
    p.add_argument("--pdffonts")
    p.add_argument("--pdftocairo")
    p.add_argument("--result",required=True)
    a=p.parse_args()
    text=pathlib.Path(a.pdftotext)
    if not text.is_absolute() or not text.is_file():
        raise ValueError("Explicit approved pdftotext executable required")
    text=text.resolve(strict=True)
    fonts=None
    if a.pdffonts:
        fonts=pathlib.Path(a.pdffonts)
        if not fonts.is_absolute() or not fonts.is_file():raise ValueError("Invalid pdffonts executable")
        fonts=fonts.resolve(strict=True)
    src=bounded(a.source,MAX_INPUT);out=bounded(a.output,MAX_INPUT)
    with tempfile.TemporaryDirectory(prefix="dsh-layout-evidence-") as work:
        # Separate private roots prevent LibreOffice profiles and output names colliding.
        roots=[]
        for label in ("source","output"):
            root=pathlib.Path(work)/label;root.mkdir();roots.append(root)
        cairo=None
        if a.pdftocairo:
            cairo=pathlib.Path(a.pdftocairo)
            if not cairo.is_absolute() or not cairo.is_file():raise ValueError("Invalid pdftocairo executable")
            cairo=str(cairo.resolve(strict=True))
        source=render_input(src,a.source_name,roots[0],a.soffice,text,fonts,cairo)
        output=render_input(out,a.output_name,roots[1],a.soffice,text,fonts,cairo)
        result={"schema":1,"source":source,"output":output,"limitations":[
            "Measured evidence is Poppler text-layer geometry, not pixel-level visual comparison.",
            "DOCX measurements depend on the configured LibreOffice version and installed fonts.",
            "Missing text layers, unsupported content, clipping, graphics and Office/WPS rendering require manual review."]}
        raw=json.dumps(result,ensure_ascii=False,separators=(",",":")).encode("utf-8")
        if len(raw)>MAX_JSON:
            for evidence in (source,output):
                if evidence.pop("visual_preview_png_base64",None) is not None:
                    evidence["visual_preview_status"]="omitted_result_size"
            raw=json.dumps(result,ensure_ascii=False,separators=(",",":")).encode("utf-8")
        if len(raw)>MAX_JSON:raise ValueError("Layout evidence JSON exceeds limit")
        pathlib.Path(a.result).write_bytes(raw)

if __name__=="__main__":
    main()
