import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {publish} from '../src/registry.js';
import {analyzeTemplateFamily,saveTemplateFamily,getTemplateFamily,listTemplateFamilies,generateWithFamily} from '../src/family.js';

async function fixture(t){
 const base=await mkdtemp(join(tmpdir(),'template-family-'));
 t.after(()=>rm(base,{recursive:true,force:true}));
 const templateDir=join(base,'templates');await mkdir(templateDir);
 return {templateDir,config:{templateDir,outputDir:join(base,'output'),pythonPath:''}};
}
test('M4 aggregates cross-template sections and repeated blocks without conflating category',async t=>{
 const {templateDir,config}=await fixture(t);
 const first=await publish(templateDir,{meta:{name:'admin-a.md',category:'行政'},bytes:Buffer.from('# 一、项目概况\n\n项目背景\n\n## 二、实施方案\n\n实施步骤')});
 const second=await publish(templateDir,{meta:{name:'admin-b.md',category:'研发'},bytes:Buffer.from('# 二、项目概况\n\n项目背景\n\n## 三、实施方案\n\n实施步骤\n\n## 四、风险控制')});
 const members=[first,second].map(x=>({id:x.id,version:x.version,sha256:x.sha256}));
 const analysis=await analyzeTemplateFamily(config,templateDir,{members,preset:'gongwen'});
 assert.equal(analysis.sourceCount,2);assert.equal(analysis.content_is_untrusted,true);
 const section=analysis.candidates.find(x=>x.kind==='section'&&x.label==='项目概况');
 assert(section);assert.equal(section.sourceCount,2);assert.equal(section.frequency,1);assert.equal(section.suggestedRequired,true);
 const block=analysis.candidates.find(x=>x.kind==='key_block'&&x.label==='项目背景');
 assert(block);assert.equal(block.sourceCount,2);
 assert(analysis.hints.some(x=>x.label==='主送机关'&&x.evidence===false));
 const saved=await saveTemplateFamily(config,templateDir,{name:'行政与研发报告族',description:'两份已注册参考模板的共性',preset:'gongwen',
  members,analysisId:analysis.analysisId,sections:[{candidateKey:section.candidateKey,required:true},{candidateKey:block.candidateKey,required:false}],
  exceptions:[{label:'风险控制',reason:'仅部分业务场景适用',sourceIds:[second.id]}],expectedRevision:0,confirm:true});
 assert.equal(saved.revision,1);assert.equal(saved.sources.length,2);assert.equal(saved.sections.length,2);
 assert.equal(saved.sections.find(x=>x.candidateKey===section.candidateKey).required,true);
 assert.equal(saved.exceptions[0].reason,'仅部分业务场景适用');
 assert(saved.hints.some(x=>x.label==='主送机关'&&x.evidence===false));
 const listed=await listTemplateFamilies(templateDir);assert.equal(listed.length,1);assert.equal(listed[0].stale,false);
 const detail=await getTemplateFamily(templateDir,{id:saved.id});assert.equal(detail.sourceStatus.every(x=>!x.stale),true);
 await assert.rejects(saveTemplateFamily(config,templateDir,{id:saved.id,name:saved.name,description:saved.description,preset:'gongwen',
  members,analysisId:analysis.analysisId,sections:[{candidateKey:section.candidateKey,required:false}],exceptions:[],expectedRevision:0,confirm:true}),/其他管理员修改/);
 const changed=await publish(templateDir,{id:second.id,expectedVersion:1,meta:{name:'admin-b.md',category:'研发'},bytes:Buffer.from('# 三、项目概况\n\n项目背景\n\n## 四、实施方案')});
 const stale=await getTemplateFamily(templateDir,{id:saved.id});assert(stale.sourceStatus.some(x=>x.stale));
 await assert.rejects(saveTemplateFamily(config,templateDir,{id:saved.id,name:saved.name,description:saved.description,preset:'gongwen',
  members,analysisId:analysis.analysisId,sections:[{candidateKey:section.candidateKey,required:false}],exceptions:[],expectedRevision:1,confirm:true}),/版本或摘要已变化/);
 const nextMembers=[{id:first.id,version:first.version,sha256:first.sha256},{id:changed.id,version:changed.version,sha256:changed.sha256}];
 const next=await analyzeTemplateFamily(config,templateDir,{members:nextMembers,preset:'gongwen'});
 const nextSection=next.candidates.find(x=>x.kind==='section'&&x.label==='项目概况');
 const updated=await saveTemplateFamily(config,templateDir,{id:saved.id,name:saved.name,description:saved.description,preset:'gongwen',
  members:nextMembers,analysisId:next.analysisId,sections:[{candidateKey:nextSection.candidateKey,required:false}],exceptions:[],expectedRevision:1,confirm:true});
 assert.equal(updated.revision,2);assert.equal((await listTemplateFamilies(templateDir))[0].stale,false);
});
test('M4 rejects insufficient sources, unregistered sources and invented candidate keys',async t=>{
 const {templateDir,config}=await fixture(t);
 const first=await publish(templateDir,{meta:{name:'one.md',category:'x'},bytes:Buffer.from('# 标题')});
 await assert.rejects(analyzeTemplateFamily(config,templateDir,{members:[{id:first.id,version:1,sha256:first.sha256}]}),/至少选择2份/);
 const second=await publish(templateDir,{meta:{name:'two.md',category:'x'},bytes:Buffer.from('# 标题')});
 const members=[first,second].map(x=>({id:x.id,version:x.version,sha256:x.sha256}));
 const a=await analyzeTemplateFamily(config,templateDir,{members});
 await assert.rejects(saveTemplateFamily(config,templateDir,{name:'bad',members,analysisId:a.analysisId,sections:[{candidateKey:'sec_forged',required:true}],exceptions:[],expectedRevision:0,confirm:true}),/候选/);
});

test('M4.2 applies an approved family to generation, reports missing required structure and honors source-scoped exceptions',async t=>{
 const {templateDir,config}=await fixture(t);
 const noHeading=await publish(templateDir,{meta:{name:'plain.md',category:'行政'},bytes:Buffer.from('项目编号：{{project_id}}\n正文 {{topic}}\n')});
 const withHeading=await publish(templateDir,{meta:{name:'project.md',category:'研发'},bytes:Buffer.from('# 一、项目概况\n\n项目编号：{{project_id}}\n正文 {{topic}}\n')});
 const members=[noHeading,withHeading].map(x=>({id:x.id,version:x.version,sha256:x.sha256}));
 const analysis=await analyzeTemplateFamily(config,templateDir,{members,preset:'technical_report'});
 const required=analysis.candidates.find(x=>x.kind==='section'&&x.label==='项目概况');
 const requiredBlock=analysis.candidates.find(x=>x.kind==='key_block'&&x.label==='项目编号：{{project_id}}');
 assert(required&&requiredBlock);
 const family=await saveTemplateFamily(config,templateDir,{name:'项目报告族',description:'生成时检查已审核结构',preset:'technical_report',
  members,analysisId:analysis.analysisId,sections:[{candidateKey:required.candidateKey,required:true},{candidateKey:requiredBlock.candidateKey,required:true}],exceptions:[],expectedRevision:0,confirm:true});
 const base={familyId:family.id,familyRevision:1,mode:'fill',values:{topic:'测试主题',project_id:'P-2026-01'}};
 await assert.rejects(generateWithFamily(config,{...base,id:noHeading.id,version:1,sha256:'0'.repeat(64)}),/版本/);
 await assert.rejects(generateWithFamily(config,{...base,id:noHeading.id,version:1,sha256:noHeading.sha256,familyRevision:2}),/修订号已变化/);
 const missing=await generateWithFamily(config,{...base,id:noHeading.id,version:1,sha256:noHeading.sha256});
 assert.equal(missing.family_check.status,'fail');
 assert.deepEqual(missing.family_check.missing_required.map(x=>x.label),['项目概况']);
 assert.equal(missing.family_check.matched_count,1,'placeholder-backed key blocks should match after field values change');
 assert.equal(missing.template_family.id,family.id);
 const quality=JSON.parse(await readFile(missing.quality_path,'utf8'));
 assert.equal(quality.family_check.status,'fail');
 assert.equal(quality.template_family.revision,1);
 assert(quality.warnings.some(x=>x.code==='family_required_structure_missing'));
 const present=await generateWithFamily(config,{...base,id:withHeading.id,version:1,sha256:withHeading.sha256});
 assert.equal(present.family_check.status,'pass');
 assert.equal(present.family_check.matched_count,2);
 const updated=await saveTemplateFamily(config,templateDir,{id:family.id,name:family.name,description:family.description,preset:family.preset,
  members,analysisId:analysis.analysisId,sections:[{candidateKey:required.candidateKey,required:true},{candidateKey:requiredBlock.candidateKey,required:true}],
  exceptions:[{label:'项目概况',reason:'行政模板采用简版，不要求此章节',sourceIds:[noHeading.id]},
   {label:'项目编号：{{project_id}}',reason:'该简版不要求项目编号',sourceIds:[noHeading.id]}],
  expectedRevision:1,confirm:true});
 assert.equal(updated.revision,2);
 const excepted=await generateWithFamily(config,{...base,familyRevision:2,id:noHeading.id,version:1,sha256:noHeading.sha256});
 assert.equal(excepted.family_check.status,'not_applicable');
 assert.deepEqual(excepted.family_check.excepted_required,['项目概况','项目编号：{{project_id}}']);
 const other=await publish(templateDir,{meta:{name:'other.md',category:'其他'},bytes:Buffer.from('其他内容')});
 await assert.rejects(generateWithFamily(config,{...base,familyRevision:2,id:other.id,version:1,sha256:other.sha256}),/不属于该模板族/);
 const changed=await publish(templateDir,{id:withHeading.id,expectedVersion:1,meta:{name:'project.md',category:'研发'},
  bytes:Buffer.from('# 二、项目概况\n\n更新内容')});
 assert.equal(changed.version,2);
 await assert.rejects(generateWithFamily(config,{...base,familyRevision:2,id:noHeading.id,version:1,sha256:noHeading.sha256}),/来源版本已变化/);
});
test('M4.2 generation without family arguments preserves the legacy template_generate path',async t=>{
 const {templateDir,config}=await fixture(t);
 const item=await publish(templateDir,{meta:{name:'plain.md',category:'x'},bytes:Buffer.from('正文 {{topic}}')});
 const output=await generateWithFamily(config,{id:item.id,version:1,sha256:item.sha256,mode:'fill',values:{topic:'不启用模板族'}});
 assert.equal(output.family_check,undefined);
 assert.equal(await readFile(output.path,'utf8'),'正文 不启用模板族');
});
