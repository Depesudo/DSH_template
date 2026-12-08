"""Optional real-file interoperability regression; test-only dependencies docx/openpyxl/pptx."""
from docx import Document
from docx.shared import Pt
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font
from pptx import Presentation
from pptx.util import Inches, Pt as PPTPt
from pathlib import Path
from zipfile import ZipFile
from tempfile import TemporaryDirectory
import subprocess, sys, json

with TemporaryDirectory() as tmp:
    p=Path(tmp)
    d=Document();run=d.add_paragraph().add_run('{{topic}}');run.bold=True;run.font.size=Pt(16)
    d.sections[0].header.paragraphs[0].add_run('{{header}}');d.add_table(rows=1,cols=1).cell(0,0).text='{{topic}}';d.save(p/'sample.docx')
    w=Workbook();s=w.active;s['A1']='{{topic}}';s['A1'].font=Font(bold=True,color='112233');s['B1']='=SUM(1,2)';s.merge_cells('A2:B2');s.column_dimensions['A'].width=28;w.save(p/'sample.xlsx')
    r=Presentation();sl=r.slides.add_slide(r.slide_layouts[6]);tb=sl.shapes.add_textbox(Inches(1),Inches(1),Inches(5),Inches(1));run=tb.text_frame.paragraphs[0].add_run();run.text='{{topic}}';run.font.bold=True;run.font.size=PPTPt(24);r.save(p/'sample.pptx')
    code="""import {office} from './src/office.js';import {readFile,writeFile} from 'node:fs/promises';const [dir,pythonPath]=process.argv.slice(1);for(const format of ['docx','xlsx','pptx']){const b=await readFile(dir+'/sample.'+format),keys=await office({pythonPath},format,b);const values=Object.fromEntries(keys.map(k=>[k,k==='header'?'企业页眉':'项目 & 测试 <2026>']));await writeFile(dir+'/output.'+format,await office({pythonPath},format,b,values));}"""
    subprocess.run(['node','--input-type=module','-e',code,str(p),sys.executable],cwd=Path(__file__).resolve().parents[1],check=True)
    value='项目 & 测试 <2026>'
    d=Document(p/'output.docx');assert d.paragraphs[0].text==value and d.paragraphs[0].runs[0].bold and d.paragraphs[0].runs[0].font.size.pt==16;assert d.sections[0].header.paragraphs[0].text=='企业页眉';assert d.tables[0].cell(0,0).text==value
    s=load_workbook(p/'output.xlsx').active;assert s['A1'].value==value and s['A1'].font.bold;assert s['B1'].value=='=SUM(1,2)' and str(s.merged_cells)=='A2:B2' and s.column_dimensions['A'].width==28
    run=Presentation(p/'output.pptx').slides[0].shapes[0].text_frame.paragraphs[0].runs[0];assert run.text==value and run.font.bold and run.font.size.pt==24
    allowed={'docx':{'word/document.xml','word/header1.xml'},'xlsx':{'xl/worksheets/sheet1.xml'},'pptx':{'ppt/slides/slide1.xml'}}
    for ext in allowed:
        with ZipFile(p/('sample.'+ext)) as a,ZipFile(p/('output.'+ext)) as b:
            assert set(a.namelist())==set(b.namelist());changed={name for name in a.namelist() if a.read(name)!=b.read(name)};assert changed==allowed[ext];print(ext,'PASS; only changed',sorted(changed))
