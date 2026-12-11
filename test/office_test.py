import io, importlib.util, unittest, zipfile
from pathlib import Path
spec=importlib.util.spec_from_file_location('office', Path(__file__).resolve().parents[1]/'src'/'office.py')
engine=importlib.util.module_from_spec(spec);spec.loader.exec_module(engine)

def package(fmt, parts):
    main={'docx':'word/document.xml','xlsx':'xl/workbook.xml','pptx':'ppt/presentation.xml'}[fmt]
    buf=io.BytesIO()
    with zipfile.ZipFile(buf,'w',zipfile.ZIP_DEFLATED) as z:
        for name,data in {'[Content_Types].xml':'<Types/>',main:'<root/>','keep.bin':b'\x00\x01',**parts}.items(): z.writestr(name,data)
    return buf.getvalue()

class OfficeTests(unittest.TestCase):
    def check(self,fmt,name,xml):
        data=package(fmt,{name:xml});self.assertEqual(engine.process(fmt,data),['topic']);
        out=engine.process(fmt,data,{'topic':'A&B <测试>'})
        with zipfile.ZipFile(io.BytesIO(out)) as z:
            self.assertIn('A&amp;B &lt;测试&gt;',z.read(name).decode());self.assertEqual(z.read('keep.bin'),b'\x00\x01')
        with self.assertRaises(ValueError):engine.process(fmt,data,{'other':'x'})
    def test_docx(self): self.check('docx','word/document.xml',f'<w:p xmlns:w="{engine.W}"><w:r><w:rPr/><w:t>{{{{topic}}}}</w:t></w:r></w:p>')
    def test_pptx(self): self.check('pptx','ppt/slides/slide1.xml',f'<a:p xmlns:a="{engine.A}"><a:r><a:t>{{{{topic}}}}</a:t></a:r></a:p>')
    def test_xlsx_inline(self): self.check('xlsx','xl/worksheets/sheet1.xml',f'<worksheet xmlns="{engine.S}"><c t="inlineStr"><is><t>{{{{topic}}}}</t></is></c><c><f>SUM(A1)</f></c></worksheet>')
    def test_xlsx_shared(self): self.check('xlsx','xl/sharedStrings.xml',f'<sst xmlns="{engine.S}"><si><t>{{{{topic}}}}</t></si></sst>')
    def test_split_plain_runs_and_complex_boundary_rejected(self):
        name='word/document.xml'
        data=package('docx',{name:f'<w:p xmlns:w="{engine.W}"><w:r><w:rPr><w:b/></w:rPr><w:t>{{{{to</w:t></w:r><w:r><w:t>pic}}}}</w:t></w:r></w:p>'})
        self.assertEqual(engine.process('docx',data),['topic'])
        out=engine.process('docx',data,{'topic':'first\nsecond'})
        with zipfile.ZipFile(io.BytesIO(out)) as z:
            text=z.read(name).decode();self.assertIn('<w:br/>',text);self.assertIn('<w:b/>',text);self.assertIn('second',text)
        bad=package('docx',{name:f'<w:p xmlns:w="{engine.W}"><w:r><w:t>{{{{to</w:t><w:tab/></w:r><w:r><w:t>pic}}}}</w:t></w:r></w:p>'})
        with self.assertRaisesRegex(ValueError,'split'):engine.process('docx',bad)
    def test_dtd_rejected(self):
        data=package('docx',{'word/document.xml':'<!DOCTYPE x [<!ENTITY a "abc">]><x/>'})
        with self.assertRaises(ValueError):engine.process('docx',data)
    def test_macro_rejected(self):
        data=package('docx',{'word/vbaProject.bin':b'x'})
        with self.assertRaises(ValueError):engine.process('docx',data)
    def test_invalid_archive(self):
        with self.assertRaises(zipfile.BadZipFile):engine.process('docx',b'not zip')


    def test_word_candidate_default_namespace(self):
        name='word/document.xml'
        data=package('docx',{name:f'<document xmlns="{engine.W}"><body><tbl><tr><tc><p><r><t>Project</t></r></p></tc><tc><p/></tc></tr></tbl></body></document>'})
        report=engine.process('docx',data,analysis=True)
        self.assertEqual(report['fields'],[])
        self.assertEqual(report['candidates'],[{'id':name+'#row:1','label':'Project'}])
        with self.assertRaises(ValueError):engine.process('docx',data,{'project':'A'},bindings={name+'#row:2':'project'})
        result=engine.process('docx',data,{'project':'A & B'},bindings={name+'#row:1':'project'})
        with zipfile.ZipFile(io.BytesIO(result)) as z:
            xml=z.read(name);self.assertIn('A &amp; B',xml.decode())
            self.assertIn('Project',xml.decode())
            self.assertEqual(z.read('keep.bin'),b'\x00\x01')
            from xml.dom import minidom
            self.assertEqual(len(minidom.parseString(xml).getElementsByTagNameNS(engine.W,'t')),2)
    def test_excel_candidate_prefixed_namespace(self):
        name='xl/worksheets/sheet1.xml'
        data=package('xlsx',{name:f'<s:worksheet xmlns:s="{engine.S}"><s:sheetData><s:row><s:c r="A1" t="inlineStr"><s:is><s:t>Budget</s:t></s:is></s:c><s:c r="B1" s="1"/><s:c r="C1"><s:f>1+1</s:f></s:c></s:row></s:sheetData></s:worksheet>'})
        report=engine.process('xlsx',data,analysis=True)
        self.assertEqual(report['candidates'],[{'id':name+'#cell:B1','label':'Budget'}])
        out=engine.process('xlsx',data,{'budget':'100'},bindings={name+'#cell:B1':'budget'})
        with zipfile.ZipFile(io.BytesIO(out)) as z:
            xml=z.read(name)
            self.assertIn('100',xml.decode());self.assertIn('1+1',xml.decode());self.assertIn('s="1"',xml.decode())
            from xml.dom import minidom
            self.assertEqual(len(minidom.parseString(xml).getElementsByTagNameNS(engine.S,'t')),2)
    def test_merged_excel_skipped(self):
        name='xl/worksheets/sheet1.xml'
        data=package('xlsx',{name:f'<worksheet xmlns="{engine.S}"><sheetData><row><c r="A1" t="inlineStr"><is><t>Label</t></is></c><c r="B1"/></row></sheetData><mergeCells><mergeCell ref="A1:B1"/></mergeCells></worksheet>'})
        self.assertEqual(engine.process('xlsx',data,analysis=True)['candidates'],[])

    def test_word_review_extended_preserves_legacy_ids_and_content(self):
        name='word/document.xml'
        xml=f'''<document xmlns="{engine.W}"><body>
        <p><r><t>项目名称：____</t></r></p><p><r><t>已有说明：保持原文</t></r></p>
        <tbl><tr><tc><p><r><t>部门</t></r></p></tc><tc><p/></tc></tr>
        <tr><tc><p><r><t>预算</t></r></p></tc><tc><p><r><rPr/></r></p></tc><tc><p><r><t>日期</t></r></p></tc><tc><p/></tc></tr></tbl></body></document>'''
        data=package('docx',{name:xml})
        report=engine.process('docx',data,analysis=True)
        self.assertEqual(report['fields'],[])
        self.assertEqual(report['candidates'],[
            {'id':name+'#row:1','label':'部门'},
            {'id':name+'#paragraph:1','label':'项目名称'},
            {'id':name+'#row:2:cell:2','label':'预算'},
            {'id':name+'#row:2:cell:4','label':'日期'}])
        self.assertTrue(any(x['kind']=='table_row' and x['cells']==4 for x in report['structure']))
        out=engine.process('docx',data,{'project':'名称 & 内容','budget':'12'},bindings={name+'#paragraph:1':'project',name+'#row:2:cell:2':'budget'})
        with zipfile.ZipFile(io.BytesIO(out)) as z:
            text=z.read(name).decode()
            self.assertIn('项目名称：名称 &amp; 内容',text)
            self.assertIn('已有说明：保持原文',text)
            self.assertIn('>12<',text)
            self.assertEqual(z.read('keep.bin'),b'\x00\x01')
        with self.assertRaisesRegex(ValueError,'location'):
            engine.process('docx',data,{'x':'bad'},bindings={name+'#paragraph:2':'x'})

    def test_legacy_candidate_cap_does_not_change_on_upgrade(self):
        name='word/document.xml'
        rows='<tr><tc><p><r><t>Label</t></r></p></tc><tc><p/></tc></tr>'*80
        data=package('docx',{name:f'<document xmlns="{engine.W}"><body><p><r><t>New:____</t></r></p><tbl>{rows}</tbl></body></document>'})
        report=engine.process('docx',data,analysis=True)
        self.assertEqual([c['id'] for c in report['candidates']],[name+'#row:'+str(i) for i in range(1,81)])
        self.assertTrue(report['preview_limited'])
        out=engine.process('docx',data,{'last':'kept'},bindings={name+'#row:80':'last'})
        with zipfile.ZipFile(io.BytesIO(out)) as z:self.assertIn('>kept<',z.read(name).decode())
        with self.assertRaisesRegex(ValueError,'location'):
            engine.process('docx',data,{'hidden':'bad'},bindings={name+'#paragraph:1':'hidden'})

    def test_excel_nonmerged_candidates_and_sheet_names(self):
        name='xl/worksheets/sheet1.xml'
        R='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
        PR='http://schemas.openxmlformats.org/package/2006/relationships'
        data=package('xlsx',{
            'xl/workbook.xml':f'<workbook xmlns="{engine.S}" xmlns:r="{R}"><sheets><sheet name="预算表" sheetId="1" r:id="rId1"/></sheets></workbook>',
            'xl/_rels/workbook.xml.rels':f'<Relationships xmlns="{PR}"><Relationship Id="rId1" Type="{R}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
            name:f'''<worksheet xmlns="{engine.S}"><sheetData>
            <row><c r="A1" t="inlineStr"><is><t>预算</t></is></c><c r="B1" s="1"/><c r="C1"><f>SUM(1,2)</f></c></row>
            <row><c r="A2" t="inlineStr"><is><t>合并</t></is></c><c r="B2"/></row>
            <row><c r="A3" t="inlineStr"><is><t>已有</t></is></c><c r="B3"><v>4</v></c></row>
            </sheetData><mergeCells><mergeCell ref="A2:B2"/></mergeCells></worksheet>'''})
        report=engine.process('xlsx',data,analysis=True)
        self.assertEqual(report['partNames'],{name:'预算表'})
        self.assertEqual(report['candidates'],[{'id':name+'#cell:B1','label':'预算'}])
        self.assertTrue(any(x['kind']=='worksheet' and x['text']=='预算表' and x['merged_regions']==1 for x in report['structure']))
        with self.assertRaisesRegex(ValueError,'location'):
            engine.process('xlsx',data,{'x':'bad'},bindings={name+'#cell:B2':'x'})
        out=engine.process('xlsx',data,{'budget':'100'},bindings={name+'#cell:B1':'budget'})
        with zipfile.ZipFile(io.BytesIO(out)) as z:
            text=z.read(name).decode()
            self.assertIn('>100<',text);self.assertIn('SUM(1,2)',text);self.assertIn('A2:B2',text);self.assertIn('>4<',text)

    def test_native_xlsx_cells_and_merged_anchor(self):
        name='xl/worksheets/sheet1.xml'
        data=package('xlsx',{
            'xl/workbook.xml':f'<workbook xmlns="{engine.S}"><sheets/></workbook>',
            'xl/sharedStrings.xml':f'<sst xmlns="{engine.S}"><si><t>{{{{amount}}}}</t></si></sst>',
            name:f'''<worksheet xmlns="{engine.S}"><sheetData>
            <row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="inlineStr"><is><t>{{{{day}}}}</t></is></c><c r="C1" t="inlineStr"><is><t>{{{{flag}}}}</t></is></c><c r="D1"><f>A1*2</f><v>0</v></c></row>
            </sheetData><mergeCells><mergeCell ref="A1:A2"/></mergeCells></worksheet>'''})
        types={'amount':'xlsx_number','day':'xlsx_date','flag':'xlsx_boolean'}
        report=engine.process('xlsx',data,analysis=True)
        self.assertEqual(report['nativeFields'],['amount','day','flag'])
        out=engine.process('xlsx',data,{'amount':'12.5','day':'2026-12-11','flag':'true'},field_types=types)
        with zipfile.ZipFile(io.BytesIO(out)) as z:
            x=z.read(name).decode()
            self.assertIn('t="n"><v>12.5</v>',x);self.assertIn('t="d"><v>2026-12-11T00:00:00</v>',x);self.assertIn('t="b"><v>1</v>',x)
            self.assertIn('<f>A1*2</f>',x);self.assertIn('fullCalcOnLoad="1"',z.read('xl/workbook.xml').decode())
        for bad in ['=1+1','1234567890123456']:
            with self.assertRaises(ValueError):engine.process('xlsx',data,{'amount':bad,'day':'2026-12-11','flag':'true'},field_types=types)

    def test_native_partial_and_formula_rejected(self):
        name='xl/worksheets/sheet1.xml'
        data=package('xlsx',{'xl/workbook.xml':f'<workbook xmlns="{engine.S}"/>',name:f'<worksheet xmlns="{engine.S}"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Amount {{{{amount}}}}</t></is></c></row></sheetData></worksheet>'})
        self.assertEqual(engine.process('xlsx',data,analysis=True)['nativeFields'],[])
        with self.assertRaises(ValueError):engine.process('xlsx',data,{'amount':'12'},field_types={'amount':'xlsx_number'})
        self.assertEqual(engine.process('xlsx',data,analysis=True)['fields'],['amount'])

    def test_word_repeat_rows(self):
        name='word/document.xml'
        data=package('docx',{name:f'<document xmlns="{engine.W}"><body><tbl><tr><tc><p><r><t>{{{{items}}}}</t></r></p></tc><tc><p><r><rPr><b/></rPr></r></p></tc></tr></tbl></body></document>'})
        self.assertEqual(engine.process('docx',data,analysis=True)['repeatFields'],[{'key':'items','columns':2,'location':name+'#row:1'}])
        out=engine.process('docx',data,{'items':'[["A","B"],["C","D"]]'},field_types={'items':'rows'})
        with zipfile.ZipFile(io.BytesIO(out)) as z:
            doc=engine.safe_xml(z.read(name))
            self.assertEqual(len(doc.getElementsByTagNameNS(engine.W,'tr')),2)
            self.assertEqual([engine.plain(x,engine.W) for x in doc.getElementsByTagNameNS(engine.W,'tc')],['A','B','C','D'])
            self.assertEqual(len(doc.getElementsByTagNameNS(engine.W,'b')),2)
        with self.assertRaises(ValueError):engine.process('docx',data,{'items':'[["A"]]'},field_types={'items':'rows'})

    def test_excel_repeat_terminal_row_and_formula_guard(self):
        name='xl/worksheets/sheet1.xml'
        xml=f'<worksheet xmlns="{engine.S}"><dimension ref="A1:B2"/><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Header</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>{{{{items}}}}</t></is></c><c r="B2" s="1"/></row></sheetData></worksheet>'
        parts={'xl/workbook.xml':f'<workbook xmlns="{engine.S}"/>',name:xml}
        data=package('xlsx',parts)
        self.assertEqual(engine.process('xlsx',data,analysis=True)['repeatFields'][0]['columns'],2)
        out=engine.process('xlsx',data,{'items':'[["A","B"],["C","=notFormula"]]'},field_types={'items':'rows'})
        with zipfile.ZipFile(io.BytesIO(out)) as z:
            text=z.read(name).decode();self.assertIn('ref="A1:B3"',text);self.assertIn('r="B3" s="1" t="inlineStr"',text);self.assertIn('=notFormula',text);self.assertNotIn('<f>',text)
        bad=package('xlsx',{**parts,name:xml.replace('<t>Header</t>','<t>Header</t>').replace('</is></c></row><row r="2">','</is><f>1+1</f></c></row><row r="2">',1)})
        self.assertEqual(engine.process('xlsx',bad,analysis=True)['repeatFields'],[])
        with self.assertRaises(ValueError):engine.process('xlsx',bad,{'items':'[["A","B"]]'},field_types={'items':'rows'})

    def test_p4_archive_quality_formula_and_untouched_parts(self):
        name='xl/worksheets/sheet1.xml'
        data=package('xlsx',{'xl/workbook.xml':f'<workbook xmlns="{engine.S}"/>',name:f'<worksheet xmlns="{engine.S}"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>{{{{amount}}}}</t></is></c><c r="B1"><f>A1*2</f><v>0</v></c></row></sheetData></worksheet>'})
        out,report=engine.process('xlsx',data,{'amount':'25'},field_types={'amount':'xlsx_number'},quality=True)
        self.assertEqual(report['status'],'structural_pass')
        self.assertEqual(report['field_count'],1)
        self.assertEqual(report['formula_definitions_preserved'],1)
        self.assertTrue(report['recalculation_requested'])
        self.assertGreaterEqual(report['unchanged_parts'],2)
        with zipfile.ZipFile(io.BytesIO(out)) as z:self.assertEqual(z.read('keep.bin'),b'\x00\x01')

    def test_p4_layout_warning_is_heuristic_not_visual_pass(self):
        name='ppt/slides/slide1.xml'
        xml=f'<p:sld xmlns:p="{engine.P}" xmlns:a="{engine.A}"><p:sp><p:spPr><a:xfrm><a:ext cx="127000" cy="127000"/></a:xfrm></p:spPr><p:txBody><a:p><a:r><a:rPr sz="2400"/><a:t>{{{{topic}}}}</a:t></a:r></a:p></p:txBody></p:sp></p:sld>'
        data=package('pptx',{name:xml})
        _,report=engine.process('pptx',data,{'topic':'很长的文本'*100},quality=True)
        self.assertTrue(any(w['code']=='possible_text_overflow' for w in report['layout_warnings']))
        self.assertEqual(report['status'],'structural_pass')

    def test_m1_style_profile_and_reviewed_derivation(self):
        W=engine.W
        name='word/document.xml'
        raw=f'''<w:document xmlns:w="{W}"><w:body>
        <w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="18" w:color="FF0000"/></w:pBdr></w:pPr><w:r><w:t>Fixed header</w:t></w:r></w:p>
        <w:p><w:pPr><w:pStyle w:val="Report"/></w:pPr><w:r><w:rPr><w:b/></w:rPr><w:t>Old</w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t> report</w:t></w:r></w:p>
        <w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Mixed</w:t></w:r><w:r><w:t> style</w:t></w:r></w:p>
        <w:p><w:pPr><w:sectPr/></w:pPr><w:r><w:t>Section boundary</w:t></w:r></w:p>
        <w:tbl><w:tr><w:tc><w:p><w:r><w:t>Old cell</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
        <w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:bottom="1440" w:left="1588" w:right="1588"/></w:sectPr>
        </w:body></w:document>'''
        styles=f'''<w:styles xmlns:w="{W}">
        <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:rPr><w:rFonts w:ascii="Arial" w:eastAsia="Test CJK"/><w:sz w:val="32"/></w:rPr></w:style>
        <w:style w:type="paragraph" w:styleId="Report"><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:line="560" w:lineRule="exact"/></w:pPr></w:style></w:styles>'''
        data=package('docx',{name:raw,'word/styles.xml':styles,'word/header1.xml':f'<w:hdr xmlns:w="{W}"><w:p><w:r><w:t>Header</w:t></w:r></w:p></w:hdr>'})
        report=engine.process('docx',data,analysis=True)
        profile=report['styleProfile']
        self.assertEqual(profile['coordinates'],'not_measured')
        self.assertEqual(profile['sections'][-1]['widthPt'],595.3)
        self.assertEqual(profile['sections'][-1]['marginsPt']['top'],72)
        self.assertIn('Test CJK',profile['fonts'])
        target=next(x for x in profile['blocks'] if x['location']==name+'#paragraph:2')
        self.assertEqual(target['runs'][0]['sizePt'],16)
        self.assertEqual(target['estimated']['spacing']['line'],'560')
        red=next(x for x in profile['blocks'] if x['location']==name+'#paragraph:1')
        self.assertEqual(red['declared']['pBdr'][0]['color'],'FF0000')
        regions={c['location']:c for c in report['deriveCandidates']}
        self.assertEqual(set(regions),{name+'#paragraph:'+str(i) for i in (1,2,5)})
        edit=lambda n,value:{'location':name+'#paragraph:'+str(n),'sourceSha256':regions[name+'#paragraph:'+str(n)]['sourceSha256'],'text':value}
        edits=[edit(2,'New report & 内容'),edit(5,'New cell')]
        out,quality=engine.derive_docx(data,edits)
        self.assertTrue(quality['protected_markup_preserved'])
        self.assertEqual(quality['approved_regions'],2)
        self.assertEqual(quality['modified_parts'],1)
        with zipfile.ZipFile(io.BytesIO(data)) as original,zipfile.ZipFile(io.BytesIO(out)) as new:
            for part in original.namelist():
                if part!=name:self.assertEqual(original.read(part),new.read(part))
            doc=engine.safe_xml(new.read(name))
            self.assertEqual([engine.plain(x,W) for x in doc.getElementsByTagNameNS(W,'p')],['Fixed header','New report & 内容','Mixed style','Section boundary','New cell'])
            self.assertEqual(len(doc.getElementsByTagNameNS(W,'b')),3)
        for invalid in ([{**edits[0],'sourceSha256':'0'*64}], [edits[0],edits[0]], [{**edits[0],'location':name+'#paragraph:3'}],[edit(2,'Bad\nline')],[edit(2,'{{topic}}')],[edit(2,'')]):
            with self.assertRaises(ValueError):engine.derive_docx(data,invalid)
        protected=package('docx',{name:raw,'word/settings.xml':f'<w:settings xmlns:w="{W}"><w:documentProtection w:enforcement="1"/></w:settings>'})
        self.assertEqual(engine.process('docx',protected,analysis=True)['deriveCandidates'],[])
        with self.assertRaisesRegex(ValueError,'Protected'):engine.derive_docx(protected,[edits[0]])

if __name__=='__main__':unittest.main(verbosity=2)
