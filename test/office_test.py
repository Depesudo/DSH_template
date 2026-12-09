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
    def test_split_rejected(self):
        data=package('docx',{'word/document.xml':f'<w:p xmlns:w="{engine.W}"><w:r><w:t>{{{{to</w:t></w:r><w:r><w:t>pic}}}}</w:t></w:r></w:p>'})
        with self.assertRaisesRegex(ValueError,'split'):engine.process('docx',data)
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

if __name__=='__main__':unittest.main(verbosity=2)
