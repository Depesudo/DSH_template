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

if __name__=='__main__':unittest.main(verbosity=2)
