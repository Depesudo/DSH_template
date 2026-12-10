// Test-only CLI fixture. Keep outside test/ so node --test never executes it.
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,dirname,isAbsolute} from 'node:path';
const [profile,tgz,...extra]=process.argv.slice(2),root=process.env.DSH_HOME;
if(!root||!isAbsolute(root)||!profile||!/^[a-zA-Z0-9_-]+$/.test(profile)||!tgz||!isAbsolute(tgz)||extra.length)throw Error('Mock installer requires an explicit absolute DSH_HOME, profile and absolute TGZ path');
const pkg=JSON.parse(await readFile(join(dirname(tgz),'package.json'),'utf8'));
if(pkg.name!=='dsh-template-center'||typeof pkg.version!=='string')throw Error('Unexpected mock plugin metadata');
const dir=join(root,'profiles',profile);
await mkdir(join(dir,'node_modules','dsh-template-center'),{recursive:true});
let doc={name:'fixture'};try{doc=JSON.parse(await readFile(join(dir,'package.json'),'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
doc.dependencies={...doc.dependencies,'dsh-template-center':'file:'+tgz};
await writeFile(join(dir,'package.json'),JSON.stringify(doc));
await writeFile(join(dir,'node_modules','dsh-template-center','package.json'),JSON.stringify(pkg));
await writeFile(join(dir,'pnpm-lock.yaml'),'mock reconciled dsh-template-center: file:'+tgz+'\n');
