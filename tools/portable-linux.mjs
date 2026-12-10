// Only audited, runtime-free Linux lightweight kits may be architecture-neutral.
import {readdir,readFile,lstat} from 'node:fs/promises';
import {join,relative,sep} from 'node:path';
export const portablePolicy='linux-utf8-source-v1';
const forbidden=/\.(?:node|so(?:\.\d+)*|dll|dylib|exe|a|o|wasm|pyd|pyc|class|jar|zip|tgz|gz|xz|bz2|7z|tar|bin)$/i;
const sha256=/^[a-f0-9]{64}$/;
export function assertPortableManifest(m){
  const p=m.portablePayload;
  if(m.platform!=='linux'||m.arch!=='any'||m.kind!=='preinstalled-preview'||m.python?.mode!=='preinstalled'||m.python?.executable!==undefined||m.nodeRuntime!==undefined||p?.policy!==portablePolicy||!sha256.test(p?.archiveSha256??'')||p.archiveSha256!==m.files?.['plugin.tgz'])throw Error('Invalid portable Linux lightweight kit metadata');
  for(const name of Object.keys(m.files??{})){
    if(name==='plugin.tgz')continue;
    if(name==='runtime-provenance.json'||name==='runtime'||name.startsWith('runtime/')||forbidden.test(name)||name.split('/').at(-1)==='binding.gyp')throw Error('Architecture-specific file not allowed in portable Linux kit: '+name);
  }
}
// Audit the entire extracted npm package including bundled dependencies at build;
// audit loose kit files at installation, and bind the audited archive SHA256.
// Use a trusted release; this is a portability guard, not a code safety signature.
export async function auditPortableTree(root,{looseKit=false}={}){
  let count=0,total=0;
  const text=new TextDecoder('utf-8',{fatal:true});
  async function walk(dir){
    for(const entry of await readdir(dir,{withFileTypes:true})){
      const path=join(dir,entry.name),name=relative(root,path).split(sep).join('/');
      if(name==='runtime'||name==='runtime-provenance.json')throw Error('Bundled runtime not allowed in portable Linux kit: '+name);
      if(entry.isDirectory()){await walk(path);continue;}
      if(!entry.isFile())throw Error('Non-regular portable payload file: '+name);
      if(looseKit&&name==='plugin.tgz')continue;
      if(forbidden.test(name)||entry.name==='binding.gyp')throw Error('Architecture-specific or nested archive file not allowed: '+name);
      const st=await lstat(path);total+=st.size;
      if(!st.isFile()||st.size>16*1024*1024||total>64*1024*1024||++count>10000)throw Error('Portable payload audit limit exceeded: '+name);
      const bytes=await readFile(path);let value;
      try{value=text.decode(bytes);}catch{throw Error('Non-UTF-8 binary file not allowed in portable payload: '+name);}
      if(value.includes('\u0000'))throw Error('Binary file not allowed in portable payload: '+name);
      if(entry.name==='package.json'){
        const pkg=JSON.parse(value.replace(/^\uFEFF/,''));
        if(['cpu','os','libc'].some(key=>Object.hasOwn(pkg,key))||pkg.gypfile===true||Object.keys(pkg.optionalDependencies??{}).length||['preinstall','install','postinstall'].some(key=>Object.hasOwn(pkg.scripts??{},key)))throw Error('Platform-specific package metadata or install hook not allowed in portable payload: '+name);
      }
    }
  }
  await walk(root);return {files:count,bytes:total};
}
