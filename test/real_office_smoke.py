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


# Separate real template files for reviewed blank-cell mapping (no merged target).
with TemporaryDirectory() as tmp:
    p=Path(tmp)
    d=Document();table=d.add_table(rows=1,cols=2);table.cell(0,0).text='项目名称'
    cell=table.cell(0,1);cell.paragraphs[0].add_run().bold=True;d.save(p/'candidate.docx')
    w=Workbook();s=w.active;s['A1']='预算';s['B1'].font=Font(bold=True,color='112233');s['C1']='=SUM(1,2)';w.save(p/'candidate.xlsx')
    code="""import {office} from './src/office.js';import {readFile,writeFile} from 'node:fs/promises';import assert from 'node:assert/strict';const [dir,pythonPath]=process.argv.slice(1);for(const format of ['docx','xlsx']){const b=await readFile(dir+'/candidate.'+format),report=await office({pythonPath},format,b,undefined,{analysis:true});assert.equal(report.candidates.length,1,JSON.stringify(report));const id=report.candidates[0].id;await writeFile(dir+'/mapped.'+format,await office({pythonPath},format,b,{reviewed:'测试 123 & <确认>'},{bindings:{[id]:'reviewed'}}));}"""
    subprocess.run(['node','--input-type=module','-e',code,str(p),sys.executable],cwd=Path(__file__).resolve().parents[1],check=True)
    v='测试 123 & <确认>'
    d=Document(p/'mapped.docx');assert d.tables[0].cell(0,0).text=='项目名称' and d.tables[0].cell(0,1).text==v
    assert d.tables[0].cell(0,1).paragraphs[0].runs[0].bold
    s=load_workbook(p/'mapped.xlsx').active;assert s['A1'].value=='预算' and s['B1'].value==v and s['B1'].font.bold and s['C1'].value=='=SUM(1,2)'
    print('Real DOCX/XLSX blank-cell mapping, text and preserved style/formula PASS')


# P1 real mixed-layout documents without explicit placeholders.
with TemporaryDirectory() as tmp:
    p=Path(tmp)
    d=Document();d.add_heading('立项基本信息',level=1)
    run=d.add_paragraph().add_run('项目名称：____');run.bold=True
    d.add_paragraph('已有说明：不修改')
    table=d.add_table(rows=1,cols=4)
    table.cell(0,0).text='预算';table.cell(0,2).text='日期'
    table.cell(0,1).paragraphs[0].add_run().bold=True
    d.save(p/'p1.docx')
    w=Workbook();s=w.active;s.title='预算表'
    s['A1']='预算';s['B1'].font=Font(bold=True,color='112233');s['C1']='=SUM(1,2)'
    s['A2']='合并信息';s.merge_cells('A2:B2')
    s['A3']='已有数值';s['B3']=5;w.save(p/'p1.xlsx')
    code="""import {office} from './src/office.js';import {analyzeBytes} from './src/analysis.js';import {readFile,writeFile} from 'node:fs/promises';import assert from 'node:assert/strict';const [dir,pythonPath]=process.argv.slice(1);for(const format of ['docx','xlsx']){const b=await readFile(dir+'/p1.'+format),report=await analyzeBytes({pythonPath},format,b);assert.equal(report.fields.length,0);assert.equal(report.status,'needs_review');assert.equal(report.candidates.length,format==='docx'?3:1,JSON.stringify(report));assert(report.structure.some(x=>x.kind===(format==='docx'?'heading':'worksheet')));const budget=report.suggestions.find(d=>d.label==='预算');assert.equal(budget.type,'number');const values={budget:'250'};const bindings={[budget.candidate]:'budget'};if(format==='docx'){const project=report.suggestions.find(d=>d.label==='项目名称');values.project='智造';bindings[project.candidate]='project';}else{assert.equal(budget.location,'预算表 / B1');}await writeFile(dir+'/p1-rendered.'+format,await office({pythonPath},format,b,values,{bindings}));}"""
    subprocess.run(['node','--input-type=module','-e',code,str(p),sys.executable],cwd=Path(__file__).resolve().parents[1],check=True)
    d=Document(p/'p1-rendered.docx')
    assert d.paragraphs[1].text=='项目名称：智造' and d.paragraphs[1].runs[0].bold
    assert d.paragraphs[2].text=='已有说明：不修改'
    assert d.tables[0].cell(0,1).text=='250' and d.tables[0].cell(0,1).paragraphs[0].runs[0].bold
    assert d.tables[0].cell(0,2).text=='日期' and d.tables[0].cell(0,3).text==''
    s=load_workbook(p/'p1-rendered.xlsx').active
    assert s.title=='预算表' and s['B1'].value=='250' and s['B1'].font.bold
    assert str(s.merged_cells)=='A2:B2' and s['C1'].value=='=SUM(1,2)' and s['B3'].value==5
    print('P1 REAL DOCUMENT REVIEW: mixed-layout Word and nonmerged Excel mapping, original content/style preserved PASS')


# P2 independent reader round-trip: native cell types, split runs, and repeat rows.
with TemporaryDirectory() as tmp:
    p=Path(tmp)
    d=Document();pa=d.add_paragraph();first=pa.add_run('{{to');first.bold=True;pa.add_run('pic}}').italic=True
    table=d.add_table(rows=1,cols=2);table.cell(0,0).text='{{items}}';table.cell(0,1).paragraphs[0].add_run().bold=True;d.save(p/'p2.docx')
    w=Workbook();s=w.active;s['A1']='{{amount}}';s['B1']='{{day}}';s['C1']='{{flag}}';s['D1']='=A1*2';s['A1'].font=Font(bold=True);w.save(p/'p2.xlsx')
    w=Workbook();s=w.active;s['A1']='Name';s['B1']='Note';s['A2']='{{items}}';s['B2'].font=Font(bold=True);w.save(p/'p2-rows.xlsx')
    code="""import {office} from './src/office.js';import {readFile,writeFile} from 'node:fs/promises';import assert from 'node:assert/strict';const [dir,pythonPath]=process.argv.slice(1);for(const [file,format,values,fieldTypes] of [['p2.docx','docx',{topic:'first\\\\nsecond'.replace('\\\\n','\\n'),items:JSON.stringify([['A','B'],['C','D']])},{items:'rows'}],['p2.xlsx','xlsx',{amount:'12.5',day:'2026-12-11',flag:'true'},{amount:'xlsx_number',day:'xlsx_date',flag:'xlsx_boolean'}],['p2-rows.xlsx','xlsx',{items:JSON.stringify([['E','F'],['G','=literal']])},{items:'rows'}]]){const b=await readFile(dir+'/'+file),report=await office({pythonPath},format,b,undefined,{analysis:true});assert(report.fields.length);const rendered=await office({pythonPath},format,b,values,{fieldTypes,returnReport:true});assert.equal(rendered.report.status,'structural_pass');if(file==='p2.xlsx')assert.equal(rendered.report.formula_definitions_preserved,1);await writeFile(dir+'/filled-'+file,rendered.bytes);}"""
    subprocess.run(['node','--input-type=module','-e',code,str(p),sys.executable],cwd=Path(__file__).resolve().parents[1],check=True)
    d=Document(p/'filled-p2.docx');assert d.paragraphs[0].text=='first\nsecond' and d.paragraphs[0].runs[0].bold
    assert len(d.tables[0].rows)==2 and d.tables[0].cell(1,1).text=='D' and d.tables[0].cell(1,1).paragraphs[0].runs[0].bold
    s=load_workbook(p/'filled-p2.xlsx').active
    assert s['A1'].value==12.5 and s['A1'].data_type=='n' and s['A1'].font.bold
    assert str(s['B1'].value).startswith('2026-12-11') and s['C1'].value is True and s['D1'].value=='=A1*2'
    s=load_workbook(p/'filled-p2-rows.xlsx').active
    assert s['B3'].value=='=literal' and s['B3'].data_type=='s' and s['B3'].font.bold
    print('P2 REAL OFFICE: split runs, soft line breaks, native Excel values, formula retention and explicit repeat rows PASS')


# P3: clone a plain slide, replace only a marked shared picture, update chart
# cached values AND the embedded workbook, independently reopen all outputs.
with TemporaryDirectory() as tmp:
    from pptx.chart.data import CategoryChartData
    from pptx.enum.chart import XL_CHART_TYPE
    from PIL import Image
    import base64
    p=Path(tmp)
    r=Presentation();slide=r.slides.add_slide(r.slide_layouts[6])
    slide.shapes.add_textbox(Inches(1),Inches(1),Inches(5),Inches(1)).text='{{pages}}'
    r.save(p/'slides.pptx')
    Image.new('RGB',(32,32),(255,0,0)).save(p/'red.png')
    Image.new('RGB',(32,32),(0,0,255)).save(p/'blue.png')
    r=Presentation()
    for i in range(2):
        sl=r.slides.add_slide(r.slide_layouts[6])
        pic=sl.shapes.add_picture(str(p/'red.png'),Inches(1),Inches(1),Inches(2),Inches(2))
        if i==0:pic._element.nvPicPr.cNvPr.set('descr','template-image:logo')
    sl=r.slides.add_slide(r.slide_layouts[6])
    data=CategoryChartData();data.categories=['Old A','Old B'];data.add_series('Old series',(1,2))
    shape=sl.shapes.add_chart(XL_CHART_TYPE.COLUMN_CLUSTERED,Inches(1),Inches(1),Inches(6),Inches(4),data)
    shape._element.nvGraphicFramePr.cNvPr.set('descr','template-chart:sales')
    r.save(p/'media.pptx')
    code="""import {office} from './src/office.js';import {readFile,writeFile} from 'node:fs/promises';import assert from 'node:assert/strict';const [dir,pythonPath]=process.argv.slice(1);const source=await readFile(dir+'/slides.pptx'),report=await office({pythonPath},'pptx',source,undefined,{analysis:true});assert(report.slideFields.some(x=>x.key==='pages'),JSON.stringify(report));const slides=await office({pythonPath},'pptx',source,{pages:JSON.stringify(['Page A','Page B','Page C'])},{fieldTypes:{pages:'slides'},returnReport:true});assert.equal(slides.report.status,'structural_pass');assert.equal(slides.report.added_parts,4);await writeFile(dir+'/slides-out.pptx',slides.bytes);const media=await readFile(dir+'/media.pptx'),m=await office({pythonPath},'pptx',media,undefined,{analysis:true});assert.equal(m.mediaFields.logo.type,'pptx_image');assert.equal(m.mediaFields.sales.type,'pptx_chart');const logo=(await readFile(dir+'/blue.png')).toString('base64');const sales=JSON.stringify({categories:['New A','New B'],series:[{name:'Sales',values:[10,20]}]});const result=await office({pythonPath},'pptx',media,{logo,sales},{fieldTypes:{logo:'pptx_image',sales:'pptx_chart'},returnReport:true});assert.equal(result.report.status,'structural_pass');assert.equal(result.report.added_parts,1);assert(result.report.checked_new_relationships>=1);await writeFile(dir+'/media-out.pptx',result.bytes);await assert.rejects(office({pythonPath},'pptx',media,{logo,sales:JSON.stringify({categories:['Wrong'],series:[{name:'Sales',values:[1]}]})},{fieldTypes:{logo:'pptx_image',sales:'pptx_chart'}}));"""
    subprocess.run(['node','--input-type=module','-e',code,str(p),sys.executable],cwd=Path(__file__).resolve().parents[1],check=True)
    r=Presentation(p/'slides-out.pptx');assert len(r.slides)==3
    assert [sl.shapes[0].text for sl in r.slides]==['Page A','Page B','Page C']
    r=Presentation(p/'media-out.pptx')
    assert r.slides[0].shapes[0].image.blob==(p/'blue.png').read_bytes()
    assert r.slides[1].shapes[0].image.blob==(p/'red.png').read_bytes()
    ch=r.slides[2].shapes[0].chart
    assert list(ch.series[0].values)==[10,20] and ch.series[0].name=='Sales'
    assert [c.label for c in ch.plots[0].categories]==['New A','New B']
    with ZipFile(p/'media-out.pptx') as z:
        book=next(n for n in z.namelist() if n.startswith('ppt/embeddings/') and n.endswith('.xlsx'))
        from io import BytesIO
        ws=load_workbook(BytesIO(z.read(book))).active
        assert [ws['B1'].value,ws['A2'].value,ws['A3'].value,ws['B2'].value,ws['B3'].value]==['Sales','New A','New B',10,20]
    print('P3 REAL PPTX: ordered slide clones, copy-on-write picture, fixed chart cache and workbook update PASS')


# M1: actual existing Word document, owner review and independent readback.
with TemporaryDirectory() as tmp:
    from docx.enum.style import WD_STYLE_TYPE
    from docx.shared import RGBColor
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn
    p=Path(tmp);d=Document()
    style=d.styles.add_style('M1 Body',WD_STYLE_TYPE.PARAGRAPH)
    style.base_style=d.styles['Normal'];style.font.name='M1 Unavailable Font 20261211';style.font.size=Pt(16)
    style.paragraph_format.line_spacing=Pt(28)
    sec=d.sections[0];sec.header.paragraphs[0].text='Fixed header';sec.footer.paragraphs[0].text='Fixed footer';sec.left_margin=Pt(79.4)
    fixed=d.add_paragraph();run=fixed.add_run('Fixed organization');run.font.color.rgb=RGBColor.from_string('FF0000');run.font.size=Pt(36)
    rule=OxmlElement('w:pBdr');bottom=OxmlElement('w:bottom');bottom.set(qn('w:val'),'single');bottom.set(qn('w:sz'),'18');bottom.set(qn('w:color'),'FF0000');rule.append(bottom);fixed._p.get_or_add_pPr().append(rule)
    pa=d.add_paragraph(style='M1 Body');pa.add_run('Old ');pa.add_run('report')
    d.add_table(rows=1,cols=1).cell(0,0).text='Old cell';d.save(p/'source.docx')
    code="""import {readFile,writeFile,readdir} from 'node:fs/promises';
import assert from 'node:assert/strict';import {createManagementHandler,MANAGEMENT_PATH} from './src/manage.js';
import {detail,generate,scan} from './src/core.js';const [dir,pythonPath]=process.argv.slice(1);
const config={pythonPath,templateDir:dir+'/templates',outputDir:dir+'/outputs'},handler=createManagementHandler(config);
async function call(payload,status=200){const r=await handler(new Request('http://fixture'+MANAGEMENT_PATH,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)}));const body=await r.json();assert.equal(r.status,status,JSON.stringify(body));return body;}
const {library}=await call({action:'list'}),bytes=await readFile(dir+'/source.docx'),data=bytes.toString('base64'),meta={name:'report.docx',category:'research'};
const report=await call({action:'analyze-upload',library,name:meta.name,data});assert.equal(report.styleProfile.coordinates,'not_measured');assert(report.requiredFonts.some(f=>f.family==='M1 Unavailable Font 20261211'));
const regions=report.deriveCandidates.filter(c=>['Old report','Old cell'].includes(c.text)).map(c=>({location:c.location,sourceSha256:c.sourceSha256,label:c.text==='Old cell'?'Cell':'Report',instructions:'Actual data'}));assert.equal(regions.length,2,JSON.stringify(report.deriveCandidates));
const derivePolicy={schema:1,sha256:report.sha256,regions};const payload={action:'publish',library,meta,data,analysisSha:report.sha256,fieldDefinitions:[],derivePolicy,confirmDerive:true};
await call({...payload,confirmDerive:false},400);await call({...payload,derivePolicy:{...derivePolicy,regions:[{...regions[0],sourceSha256:'0'.repeat(64)}]}},400);
const item=await call(payload);const d=await detail(config,item.id);assert(d.modes.includes('derive'));assert(!d.modes.includes('fill'));assert.equal(d.derivePolicy.regions.length,2);
const listed=(await scan(config.templateDir))[0];assert.equal(listed.deriveRegionCount,2);assert.equal(listed.derivePolicy,undefined);
const args={id:item.id,sha256:item.sha256,version:1,mode:'derive',edits:regions.map(({location,sourceSha256,label})=>({location,sourceSha256,text:label==='Cell'?'New cell':'New report'}))};
const before=await readdir(config.outputDir);await assert.rejects(generate(config,{...args,edits:[args.edits[0]]}));await assert.rejects(generate(config,{...args,edits:[{...args.edits[0],location:'word/document.xml#paragraph:1'},args.edits[1]]}));await assert.rejects(generate(config,{...args,version:9}));assert.deepEqual(await readdir(config.outputDir),before);
const generated=await generate(config,args),q=JSON.parse(await readFile(generated.quality_path,'utf8'));assert.equal(q.validation.protected_markup_preserved,true);assert.equal(q.validation.modified_parts,1);assert.equal(q.mode,'derive');assert(q.warnings.some(w=>w.code==='derive_review_retained_content'));assert(!JSON.stringify(q).includes('New report'));assert.equal((await call({action:'download',library,id:item.id,expectedVersion:1})).data,data);
await writeFile(dir+'/derived.docx',await readFile(generated.path));
const metaOnly=await call({action:'publish',library,id:item.id,expectedVersion:1,meta:{...meta,description:'metadata only'}});assert.equal(metaOnly.version,2);assert.equal((await detail(config,item.id)).derivePolicy.regions.length,2);
await call({action:'publish',library,id:item.id,expectedVersion:2,meta,data:(await readFile(dir+'/derived.docx')).toString('base64')},400);
const clear=await call({...payload,id:item.id,expectedVersion:2,derivePolicy:{schema:1,sha256:report.sha256,regions:[]}});assert.equal(clear.version,3);assert(!(await detail(config,item.id)).modes.includes('derive'));
await call({action:'rollback',library,id:item.id,expectedVersion:3,targetVersion:1});assert((await detail(config,item.id)).modes.includes('derive'));"""
    subprocess.run(['node','--input-type=module','-e',code,str(p),sys.executable],cwd=Path(__file__).resolve().parents[1],check=True)
    out=Document(p/'derived.docx')
    assert out.paragraphs[0].text=='Fixed organization' and out.paragraphs[0].runs[0].font.size.pt==36
    assert str(out.paragraphs[0].runs[0].font.color.rgb)=='FF0000'
    assert out.paragraphs[1].text=='New report' and out.paragraphs[1].style.name=='M1 Body'
    assert out.paragraphs[1].style.font.size.pt==16 and out.paragraphs[1].style.paragraph_format.line_spacing.pt==28
    assert out.tables[0].cell(0,0).text=='New cell'
    assert out.sections[0].header.paragraphs[0].text=='Fixed header' and out.sections[0].footer.paragraphs[0].text=='Fixed footer'
    assert abs(out.sections[0].left_margin.pt-79.4)<0.1
    with ZipFile(p/'source.docx') as original,ZipFile(p/'derived.docx') as output:
        assert set(original.namelist())==set(output.namelist())
        assert all(original.read(n)==output.read(n) for n in original.namelist() if n!='word/document.xml')
    print('M1 REAL WORD: style declaration, owner-reviewed derive, protected markup, original parts and version reapproval PASS')
