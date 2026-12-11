// Offline, explainable lexical intent expansion; no embeddings or network.
const normalize=value=>String(value??'').normalize('NFKC').toLowerCase().trim();
const concepts=[
 ['项目立项','立项申请','项目申报','项目申请','立项报告','项目立项书','project proposal','project initiation'],
 ['会议纪要','会议记录','会议总结','会纪','meeting minutes','meeting notes'],
 ['工作总结','工作汇报','阶段总结','年度总结','工作报告','work summary'],
 ['预算申请','经费申请','项目预算','费用预算','资金预算','budget request'],
 ['采购申请','采购审批','物资采购','设备采购','purchase request'],
 ['检测报告','检验报告','试验报告','测试报告','test report','inspection report'],
 ['质量整改','整改报告','纠正措施','问题整改','corrective action'],
 ['请假申请','休假申请','请假条','leave request'],
 ['出差申请','差旅申请','出差审批','travel request'],
 ['验收报告','验收申请','项目验收','验收记录','acceptance report'],
 ['技术方案','实施方案','技术设计','技术路线','technical proposal']
];
const extensions=new Set(['docx','xlsx','pptx','pdf','md','txt']);
function metadata(t){
 const name=normalize(t.name),stem=name.replace(/\.(?:docx|xlsx|pptx|pdf|md|txt)$/,'');
 const aliases=(t.aliases??[]).map(normalize),category=normalize(t.category),description=normalize(t.description),path=normalize(t.relativePath);
 const labels=(t.fieldDefinitions??[]).map(d=>normalize(d.label)).filter(Boolean);
 return {name,stem,aliases,category,description,path,labels,all:[name,...aliases,category,description,path,...labels].join(' ')};
}
function phraseIn(text,phrase){
 if(!phrase||phrase.length<2)return false;
 // This character whitelist makes the RegExp operand literal.
 if(/^[a-z0-9 _-]+$/.test(phrase))return new RegExp('(?:^|[^a-z0-9])'+phrase+'(?:$|[^a-z0-9])','i').test(text);
 return text.includes(phrase);
}
export function search(items,query='',format,{withEvidence=false}={}){
 if(typeof query!=='string'||query.length>500)throw Error('查询必须为不超过500字符的文本');
 if(format!==undefined&&format!==''&&!extensions.has(format))return [];
 const q=normalize(query),terms=q.split(/\s+/).filter(Boolean);
 const exactFilename=terms.some(x=>/\.(docx|xlsx|pptx|pdf|md|txt)$/.test(x));
 const intended=exactFilename?[]:concepts.filter(group=>group.some(x=>phraseIn(q,x)));
 const formatHint=exactFilename?'':/\bword\b|word文档/.test(q)?'docx':/\bexcel\b|电子表格/.test(q)?'xlsx':/\bpowerpoint\b|ppt汇报|\bppt\b/.test(q)?'pptx':'';
 const ranked=[];
 for(const [index,t] of items.entries()){
  if(format&&t.format!==format)continue;
  const m=metadata(t);
  const weights=terms.map(x=>m.name===x||m.aliases.includes(x)?12:m.name.includes(x)?8:m.aliases.some(a=>a.includes(x))?7:m.category.includes(x)?5:m.description.includes(x)?3:m.path.includes(x)?2:m.labels.some(l=>l.includes(x))?1:0);
  const strict=!terms.length||weights.every(Boolean);
  let score=0,reason='';
  if(strict){score=terms.length?10000+weights.reduce((a,b)=>a+b,0):0;reason=terms.length?'keyword':'browse';}
  else if(!exactFilename){
   const matched=intended.filter(group=>group.some(x=>phraseIn(m.all,x)));
   const phrase=[m.stem,...m.aliases].filter(x=>x.length>=3&&phraseIn(q,x)).sort((a,b)=>b.length-a.length)[0];
   if(intended.length&&matched.length===intended.length){
    score=1000+matched.length*100+(phrase?Math.min(80,phrase.length*4):0);reason='local_intent_alias';
   }else if(!intended.length&&phrase){score=500+Math.min(100,phrase.length*4);reason='metadata_phrase';}
  }
  if(!reason)continue;
  if(!format&&formatHint&&t.format===formatHint&&reason!=='browse')score+=10;
  ranked.push({t,index,score,reason});
 }
 return ranked.sort((a,b)=>b.score-a.score||a.index-b.index).slice(0,100).map(({t,reason})=>withEvidence?{...t,searchMatch:{method:reason,requiresConfirmation:reason==='local_intent_alias'||reason==='metadata_phrase'}}:t);
}
