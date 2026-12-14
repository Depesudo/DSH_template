import {lstat,realpath,readFile} from 'node:fs/promises';
import {isAbsolute,relative,basename} from 'node:path';
import {roots,load} from './core.js';
import {layoutEvidence} from './layout-evidence.js';
export async function verifyGeneratedTemplate(config,args){
 if(!args||typeof args!=='object'||!args.policy||!Number.isSafeInteger(args.version)||args.version<1)throw Error('版式验证参数无效');
 const dirs=await roots(config),source=await load(dirs.source,args.id);
 if(!source.item.registered)throw Error('版式验证仅允许已注册并审核的模板');
 if(source.sha256!==args.sha256||source.item.version!==args.version)throw Error('模板版本或摘要已变化，请重新读取并确认');
 if(!['docx','pdf'].includes(source.item.format))throw Error('M3 实测版式验证当前仅支持 DOCX/PDF');
 if(typeof args.outputPath!=='string'||!isAbsolute(args.outputPath))throw Error('请传入 template_generate 返回的绝对输出路径');
 const entry=await lstat(args.outputPath);
 if(!entry.isFile()||entry.isSymbolicLink()||entry.size<1||entry.size>10*1024*1024)throw Error('生成结果必须是10MiB以内的普通文件');
 const outputPath=await realpath(args.outputPath),rel=relative(dirs.output,outputPath);
 if(!rel||rel==='..'||rel.startsWith('..'+(process.platform==='win32'?'\\':'/'))||isAbsolute(rel))throw Error('生成结果必须位于插件配置的输出目录内');
 const output=await readFile(outputPath);
 if(!output.length||output.length>10*1024*1024)throw Error('生成结果超过10MiB版式验证限制');
 const name=basename(outputPath);
 return layoutEvidence(config,source.bytes,source.item.name,output,name,args.policy);
}
