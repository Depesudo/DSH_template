// Synthetic data only: real local Poppler and Tesseract on CI.
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {visualReview} from '../tools/visual-review.mjs';
import {previewOcr} from '../tools/ocr-pdf.mjs';
function pdf(text){
 const stream='BT /F1 48 Tf 45 250 Td ('+text+') Tj ET';
 const objs=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 400] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+Buffer.byteLength(stream)+' >>\nstream\n'+stream+'\nendstream'];
 let body='%PDF-1.4\n';const offsets=[0];
 for(let i=0;i<objs.length;i++){offsets.push(Buffer.byteLength(body));body+=(i+1)+' 0 obj\n'+objs[i]+'\nendobj\n';}
 const xref=Buffer.byteLength(body);body+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
 return Buffer.from(body);
}
const [pdftoppm,pdfinfo,tesseract]=process.argv.slice(2),dir=await mkdtemp(join(tmpdir(),'real-visual-'));
try{
 const original=join(dir,'before.pdf'),generated=join(dir,'after.pdf'),before=pdf('QUALITY CHECK'),after=pdf('QUALITY REVIEW');
 await writeFile(original,before);await writeFile(generated,after);
 const v=await visualReview({original,generated,outputParent:dir,pdftoppm,pdfinfo,maxPages:1});
 assert.equal(v.report.status,'manual_review_required');assert.equal(v.report.original.page_count,1);assert.equal(v.report.generated.page_count,1);assert.equal(v.report.pairs.length,1);
 assert.equal(v.report.pairs[0].same_dimensions,true);assert.equal(v.report.pairs[0].identical_preview_file,false);
 const saved=JSON.parse(await readFile(join(v.directory,'visual-review.json'),'utf8'));assert.equal(saved.status,'manual_review_required');
 const o=await previewOcr({file:original,poppler:pdftoppm,tesseract,language:'eng',pages:1});
 assert.equal(o.mode,'read_only_ocr_preview');assert.equal(o.pages.length,1);assert.match(o.pages[0].text,/QUALITY\s+CHECK/i);
 assert.deepEqual(await readFile(original),before);assert.deepEqual(await readFile(generated),after);
 console.log('P4 REAL POPPLER/TESSERACT: page previews, paired review report, OCR read-only and unchanged sources passed');
}finally{await rm(dir,{recursive:true,force:true});}
