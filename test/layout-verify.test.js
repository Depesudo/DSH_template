import {test} from 'node:test';
import assert from 'node:assert/strict';
import {verifyLayout,validateLayoutPolicy} from '../src/layout-verify.js';
const hash='a'.repeat(64),signature='LibreOffice test | pdftotext version 24.0';
function evidence(lines,sourceHash=hash){
 return {status:'text_layer_preview',source_sha256:sourceHash,coordinate_system:'poppler_bbox_top_left_pt',parser:'pdftotext version 24.0',parser_signature:signature,
  pages:[{page:1,width:595,height:842,lines:lines.map(([text,y],i)=>({id:'p1-l'+(i+1),text,bbox:[40,y,240,y+14]}))}]};
}
const source=evidence([['Agency',40],['Document No. 001',80],['Body text',140]]);
const policy={schema:1,source_sha256:hash,page_count:'same',anchors:[
 {id:'agency',text:'Agency',tolerance_pt:1,fixed:true},
 {id:'number',text:'Document No. 001',tolerance_pt:2,fixed:true},
 {id:'body',text:'Body text',tolerance_pt:2,fixed:false}],
 relations:[{above:'agency',below:'number',min_gap_pt:20},{above:'number',below:'body',min_gap_pt:30}],
 forbidden_text:['Old project name']};
test('M3 measured anchors, relative position and residual text pass',()=>{
 const result=verifyLayout(policy,source,evidence([['Agency',40],['Document No. 001',80],['Body text',160]]));
 assert.equal(result.status,'pass');
 assert(result.checks.every(x=>x.status==='pass'));
});
test('M3 fixed anchor drift, page count and residual text fail',()=>{
 const shifted=evidence([['Agency',48],['Document No. 001',80],['Body text',140]]);
 let result=verifyLayout(policy,source,shifted);
 assert.equal(result.status,'fail');
 assert(result.checks.some(x=>x.id==='agency'&&x.status==='fail'));
 const residual=evidence([['Agency',40],['Document No. 001',80],['Body text',140],['Old project name',200]]);
 result=verifyLayout(policy,source,residual);
 assert(result.checks.some(x=>x.id==='residual_0'&&x.status==='fail'));
 const extra={...evidence([['Agency',40],['Document No. 001',80],['Body text',140]]),pages:[...evidence([['Agency',40],['Document No. 001',80],['Body text',140]]).pages,{page:2,width:595,height:842,lines:[{id:'p2-l1',text:'extra',bbox:[1,1,20,10]}]}]};
 assert(verifyLayout(policy,source,extra).checks.some(x=>x.id==='page_count'&&x.status==='fail'));
});
test('M3 missing output anchors fail and ambiguous source evidence is not_verified',()=>{
 const missing=evidence([['Agency',40],['Body text',140]]);
 let r=verifyLayout(policy,source,missing);
 assert.equal(r.status,'fail');
 assert(r.checks.some(x=>x.id==='number'&&x.status==='fail'));
 const ambiguous=evidence([['Agency',40],['Agency',60],['Document No. 001',80],['Body text',140]]);
 assert.equal(verifyLayout(policy,ambiguous,source).status,'not_verified');
 const duplicate=evidence([['Agency',40],['Agency',60],['Document No. 001',80],['Body text',140]]);
 assert.equal(verifyLayout(policy,duplicate,source).status,'not_verified');
 const noText={...source,status:'no_text_layer'};
 assert.equal(verifyLayout(policy,noText,source).status,'not_verified');
});
test('M3 rejects stale source hashes, invalid tolerances, unknown IDs and renderer mismatch',()=>{
 assert.throws(()=>verifyLayout({...policy,source_sha256:'b'.repeat(64)},source,source),/hash mismatch/);
 assert.throws(()=>verifyLayout({...policy,anchors:[]},source,source),/Invalid reviewed policy/);
 assert.throws(()=>verifyLayout({...policy,schema:true},source,source),/Invalid reviewed policy/);
 assert.throws(()=>verifyLayout({...policy,anchors:policy.anchors.map(a=>({...a,fixed:false}))},source,source),/fixed anchor/);
 assert.throws(()=>verifyLayout({...policy,anchors:[{...policy.anchors[0],tolerance_pt:100}]},source,source),/Invalid anchor/);
 assert.throws(()=>verifyLayout({...policy,relations:[{above:'x',below:'body',min_gap_pt:1}]},source,source),/Invalid relation/);
 const other={...evidence([['Agency',40],['Document No. 001',80],['Body text',140]]),parser_signature:'Different renderer'};
 assert.equal(verifyLayout(policy,source,other).status,'not_verified');
});

test('M3 policy normalization binds source hash and rejects unknown metadata',()=>{
 const canonical=validateLayoutPolicy(policy,hash);
 assert.deepEqual(canonical,policy);
 assert.throws(()=>validateLayoutPolicy(policy,'b'.repeat(64)),/Invalid reviewed policy/);
 assert.throws(()=>validateLayoutPolicy({...policy,reviewer:'model'},hash),/Invalid verification record/);
});
