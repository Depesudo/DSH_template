import {readFileSync} from 'node:fs';
const file=new URL('../skills/enterprise-template/SKILL.md',import.meta.url);
const content=readFileSync(file,'utf8');
const body=content.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/,'').trim();
export const enterpriseSkill={name:'enterprise-template',description:"使用企业批准的本地模板完成文档生成：检索模板、读取字段和版本、核对填写规则、收集信息、生成 Word/Excel/PPT/文本或复制 PDF。适用于立项、会议纪要、制度表单、报告和其他企业标准模板。",source:'runtime',content:body};
export function registerEnterpriseSkill(ctx){
 if(typeof ctx.inject!=='function')return;
 ctx.inject(['skills'],host=>{
   if(typeof host.skills?.register!=='function')return;
   host.effect(()=>host.skills.register(enterpriseSkill));
 });
}
