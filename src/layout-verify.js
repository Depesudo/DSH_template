// M3: deterministic checks over measured page evidence, not visual certification.
const sha=/^[a-f0-9]{64}$/;
const key=/^[A-Za-z_][A-Za-z_0-9]{0,63}$/;
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v);
const finite=v=>typeof v==='number'&&Number.isFinite(v);
function strict(v,fields){if(!obj(v)||Object.keys(v).some(k=>!fields.includes(k)))throw Error('Invalid verification record');}
function point(v){return finite(v)&&Math.abs(v)<=20000;}

export function validateLayoutPolicy(policy,sourceSha256){
 strict(policy,['schema','source_sha256','page_count','anchors','relations','forbidden_text']);
 if(typeof policy.schema!=='number'||!Number.isInteger(policy.schema)||policy.schema!==1||
    !sha.test(policy.source_sha256)||(sourceSha256!==undefined&&policy.source_sha256!==sourceSha256)||
    !['same','allow_change'].includes(policy.page_count)||!Array.isArray(policy.anchors)||
    policy.anchors.length<1||policy.anchors.length>80||!Array.isArray(policy.relations)||
    policy.relations.length>100||!Array.isArray(policy.forbidden_text)||policy.forbidden_text.length>80){
  throw Error('Invalid reviewed policy');
 }
 const ids=new Set();
 const anchors=policy.anchors.map(a=>{
  strict(a,['id','text','tolerance_pt','fixed']);
  if(typeof a.id!=='string'||!key.test(a.id)||ids.has(a.id)||typeof a.text!=='string'||
     !a.text.trim()||a.text.length>500||!finite(a.tolerance_pt)||a.tolerance_pt<0||
     a.tolerance_pt>72||typeof a.fixed!=='boolean')throw Error('Invalid anchor');
  ids.add(a.id);
  return {id:a.id,text:a.text,tolerance_pt:a.tolerance_pt,fixed:a.fixed};
 });
 if(!anchors.some(a=>a.fixed))throw Error('At least one fixed anchor is required for a layout pass');
 const relations=policy.relations.map(r=>{
  strict(r,['above','below','min_gap_pt']);
  if(!ids.has(r.above)||!ids.has(r.below)||r.above===r.below||
     !finite(r.min_gap_pt)||r.min_gap_pt<0||r.min_gap_pt>200)throw Error('Invalid relation');
  return {above:r.above,below:r.below,min_gap_pt:r.min_gap_pt};
 });
 if(policy.forbidden_text.some(t=>typeof t!=='string'||!t.trim()||t.length>500))throw Error('Invalid residual text rule');
 return {schema:1,source_sha256:policy.source_sha256,page_count:policy.page_count,
  anchors,relations,forbidden_text:[...policy.forbidden_text]};
}

export function verifyLayout(policy,source,output){
 policy=validateLayoutPolicy(policy);
 function evidence(e){
  if(!obj(e)||!sha.test(e.source_sha256)||e.coordinate_system!=='poppler_bbox_top_left_pt'||
     e.status!=='text_layer_preview'||!Array.isArray(e.pages)||e.pages.length<1||e.pages.length>20)return false;
  let count=0;
  return e.pages.every((p,i)=>obj(p)&&p.page===i+1&&finite(p.width)&&finite(p.height)&&
   p.width>0&&p.height>0&&p.width<=20000&&p.height<=20000&&Array.isArray(p.lines)&&
   p.lines.length>0&&p.lines.every(l=>++count<=2000&&obj(l)&&typeof l.text==='string'&&
    l.text.length<=10000&&Array.isArray(l.bbox)&&l.bbox.length===4&&l.bbox.every(point)&&
    l.bbox[0]>=0&&l.bbox[1]>=0&&l.bbox[0]<l.bbox[2]&&l.bbox[1]<l.bbox[3]&&
    l.bbox[2]<=p.width+1&&l.bbox[3]<=p.height+1));
 }
 const checks=[];
 const add=(id,status,details={})=>checks.push({id,status,...details});
 const report=()=>({schema:1,status:checks.some(c=>c.status==='fail')?'fail':
  checks.some(c=>c.status==='not_verified')||!checks.length?'not_verified':'pass',
  checks,visual_review_required:true,business_review_required:true,
  limitations:'Text-layer geometry only; fonts, graphics, clipping and actual Office/WPS rendering remain unverified.'});
 if(!evidence(source)||!evidence(output)){add('measured_evidence','not_verified');return report();}
 if(source.source_sha256!==policy.source_sha256)throw Error('Reviewed source hash mismatch');
 if(source.parser!==output.parser||typeof source.parser!=='string'||!source.parser||
    source.parser_signature!==output.parser_signature||typeof source.parser_signature!=='string'||
    !source.parser_signature){add('parser_consistency','not_verified');return report();}
 if(policy.page_count==='same')add('page_count',source.pages.length===output.pages.length?'pass':'fail',
  {expected:source.pages.length,actual:output.pages.length});
 const locate=(e,t)=>e.pages.flatMap(p=>p.lines.filter(l=>l.text===t).map(l=>({
  page:p.page,bbox:l.bbox,width:p.width,height:p.height})));
 const found=new Map();
 for(const a of policy.anchors){
  const x=locate(source,a.text),y=locate(output,a.text);
  if(x.length!==1){add(a.id,'not_verified',{reason:'source_anchor_missing_or_ambiguous'});continue;}
  if(y.length!==1){add(a.id,y.length===0?'fail':'not_verified',{reason:'output_anchor_missing_or_ambiguous'});continue;}
  found.set(a.id,y[0]);
  if(!a.fixed){add(a.id,'pass',{page:y[0].page});continue;}
  const delta=y[0].bbox.map((v,i)=>Math.round((v-x[0].bbox[i])*1000)/1000);
  const samePage=x[0].page===y[0].page;
  const sameSize=Math.abs(x[0].width-y[0].width)<=a.tolerance_pt&&
   Math.abs(x[0].height-y[0].height)<=a.tolerance_pt;
  add(a.id,samePage&&sameSize&&delta.every(v=>Math.abs(v)<=a.tolerance_pt)?'pass':'fail',
   {delta_pt:delta,source_page:x[0].page,output_page:y[0].page,same_page_size:sameSize});
 }
 for(const [i,r] of policy.relations.entries()){
  const a=found.get(r.above),b=found.get(r.below);
  if(!a||!b){add('relation_'+i,'not_verified');continue;}
  if(a.page!==b.page){add('relation_'+i,'fail',{reason:'different_pages'});continue;}
  const gap=b.bbox[1]-a.bbox[3];
  add('relation_'+i,gap>=r.min_gap_pt?'pass':'fail',{gap_pt:gap});
 }
 const text=output.pages.map(p=>p.lines.map(l=>l.text).join('\n')).join('\n');
 for(const [i,t] of policy.forbidden_text.entries())add('residual_'+i,text.includes(t)?'fail':'pass');
 return report();
}
