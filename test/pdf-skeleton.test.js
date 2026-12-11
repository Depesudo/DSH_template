import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {resolvePython} from '../src/runtime.js';
import {fileURLToPath} from 'node:url';

test('M2 bounded PDF preview, reviewed skeleton and rejection contracts', async()=>{
 const runtime=await resolvePython({pythonPath:process.env.TEST_PYTHON_PATH??''});
 assert(runtime.ready, runtime.reason);
 const path=fileURLToPath(new URL('../src/pdf_skeleton.py',import.meta.url));
 const source=String.raw`
import runpy,sys,zipfile,io,copy
m=runpy.run_path(sys.argv[1])
xml=b'<html xmlns="http://www.w3.org/1999/xhtml"><body><doc><page width="595" height="842"><flow><block><line xMin="40" yMin="40" xMax="200" yMax="55"><word>Fixed</word></line><line xMin="40" yMin="70" xMax="200" yMax="85"><word>Old</word><word>report</word></line></block></flow></page></doc></body></html>'
p=m['parse_bbox'](xml)
assert p['status']=='text_layer_preview'
assert p['pages'][0]['lines'][1]['text']=='Old report'
p['source_sha256']='a'*64
p['parser']='test'
review={'schema':1,'source_sha256':p['source_sha256'],'report_sha256':m['report_hash'](p),'confirm':True,'regions':[]}
for l in p['pages'][0]['lines']:
 review['regions'].append({'id':l['id'],'role':'fixed','text_sha256':m['digest'](l['text'].encode())})
review['regions'][1].update(role='variable',key='report')
out=m['docx_skeleton'](p,review)
with zipfile.ZipFile(io.BytesIO(out)) as z:
 assert z.testzip() is None
 assert b'Fixed' in z.read('word/document.xml')
 assert b'{{report}}' in z.read('word/document.xml')
 assert b'Old report' not in z.read('word/document.xml')
def reject(fn):
 try: fn()
 except (ValueError,KeyError,TypeError): return
 raise AssertionError('expected rejection')
for bad in [{'confirm':False},{'source_sha256':'b'*64},{'report_sha256':'b'*64},{'regions':review['regions'][:1]},{'regions':[review['regions'][0]]*2}]:
 reject(lambda:m['docx_skeleton'](p,{**review,**bad}))
reject(lambda:m['parse_bbox'](b'<!DOCTYPE html [<!ENTITY x "bad">]>'+xml))
reject(lambda:m['parse_bbox'](xml.replace(b'xMin="40"',b'xMin="NaN"')))
svg=b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 595 842"><defs><path d="M 1 1 L 99 1" stroke="red"/></defs><path d="M 10 20 L 100 20" style="stroke:rgb(100%,0%,0%);fill:none"/><g transform="scale(2)"><path d="M 1 1 L 99 1" stroke="red"/></g></svg>'
evidence=m['parse_svg_lines'](svg)
assert len(evidence['segments'])==1 and evidence['segments'][0]['endpoints']==[10,20,100,20]
assert evidence['unsupported_objects']==1 and evidence['auto_reproduce'] is False
reject(lambda:m['parse_svg_lines'](b'<!DOCTYPE svg [<!ENTITY x "bad">]>'+svg))
empty=m['parse_bbox'](b'<html><page width="595" height="842"/></html>')
assert empty['status']=='no_text_layer'
reject(lambda:m['docx_skeleton'](empty,review))
`;
 const run=spawnSync(runtime.executable,['-I','-B','-c',source,path],{encoding:'utf8',timeout:30000,windowsHide:true});
 assert.equal(run.status,0,String(run.error??'')+String(run.stderr??''));
});
