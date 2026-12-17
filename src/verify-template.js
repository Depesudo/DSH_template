import {lstat,realpath,readFile} from 'node:fs/promises';
import {join,dirname,isAbsolute,relative,basename} from 'node:path';
import {createHash} from 'node:crypto';
import {roots,load} from './core.js';
import {layoutEvidence} from './layout-evidence.js';
import {validateLayoutPolicy} from './layout-verify.js';
const hash=b=>createHash('sha256').update(b).digest('hex');
const inside=(root,path)=>{
 const rel=relative(root,path);
 return !!rel&&rel!=='..'&&!rel.startsWith('..'+(process.platform==='win32'?'\\':'/'))&&!isAbsolute(rel);
};
export async function verifyGeneratedTemplate(config,args){
 if(!args||typeof args!=='object'||!Number.isSafeInteger(args.version)||args.version<1)throw Error('版式验证参数无效');
 const dirs=await roots(config),source=await load(dirs.source,args.id);
 if(!source.item.registered)throw Error('版式验证仅允许已注册并审核的模板');
 if(source.sha256!==args.sha256||source.item.version!==args.version)throw Error('模板版本或摘要已变化，请重新读取并确认');
 if(!['docx','pdf'].includes(source.item.format))throw Error('版式检查仅支持 DOCX/PDF');
 if(!source.item.layoutPolicy)throw Error('当前模板尚未保存管理员审核的版式规则；请在「版式工具」的「版式检查」中审核并保存');
 const policy=validateLayoutPolicy(source.item.layoutPolicy,source.sha256);
 if(args.policy!==undefined){
  const supplied=validateLayoutPolicy(args.policy,source.sha256);
  if(JSON.stringify(supplied)!==JSON.stringify(policy))throw Error('传入策略与模板已保存的审核规则不一致');
 }
 if(typeof args.outputPath!=='string'||!isAbsolute(args.outputPath))throw Error('请传入 template_generate 返回的绝对输出路径');
 const outputRoot=await realpath(dirs.output);
 const initial=await lstat(args.outputPath);
 if(!initial.isFile()||initial.isSymbolicLink()||initial.size<1||initial.size>10*1024*1024)throw Error('生成结果必须是10MiB以内的普通文件');
 const outputPath=await realpath(args.outputPath);
 if(!inside(outputRoot,outputPath))throw Error('生成结果必须位于插件配置的输出目录内');
 const output=await readFile(outputPath);
 if(!output.length||output.length>10*1024*1024)throw Error('生成结果超过10MiB版式验证限制');
 if(await realpath(args.outputPath)!==outputPath)throw Error('生成结果路径在读取期间发生变化');
 const reportPath=join(dirname(outputPath),'quality-report.json');
 const reportInfo=await lstat(reportPath);
 if(!reportInfo.isFile()||reportInfo.isSymbolicLink()||reportInfo.size<1||reportInfo.size>1024*1024)throw Error('缺少有效的 template_generate 质量报告');
 const reportPathReal=await realpath(reportPath);
 if(!inside(outputRoot,reportPathReal)||dirname(reportPathReal)!==dirname(outputPath))throw Error('质量报告必须与生成文件位于同一输出任务目录');
 let report;
 try{report=JSON.parse(await readFile(reportPathReal,'utf8'));}catch{throw Error('质量报告格式无效');}
 if(report?.schema!==1||report.template_id!==source.item.id||report.template_version!==source.item.version||
    report.template_sha256!==source.sha256||report.format!==source.item.format||
    report.output_sha256!==hash(output)||!['copy','fill','derive'].includes(report.mode)||
    !['byte_copy_verified','structural_pass'].includes(report.status)){
  throw Error('质量报告与当前注册模板、版本或生成文件不匹配');
 }
 return layoutEvidence(config,source.bytes,source.item.name,output,basename(outputPath),policy);
}
