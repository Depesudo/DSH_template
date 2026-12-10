import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {homedir} from 'node:os';
const [profile,tgz]=process.argv.slice(2),dir=join(process.env.DSH_HOME||join(homedir(),'.dsh'),'profiles',profile);
const pkg=JSON.parse(await readFile(join(dirname(tgz),'package.json'),'utf8'));
await mkdir(join(dir,'node_modules','dsh-template-center'),{recursive:true});
let doc={name:'fixture'};try{doc=JSON.parse(await readFile(join(dir,'package.json'),'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
doc.dependencies={...doc.dependencies,'dsh-template-center':'file:'+tgz};
await writeFile(join(dir,'package.json'),JSON.stringify(doc));
await writeFile(join(dir,'node_modules','dsh-template-center','package.json'),JSON.stringify(pkg));
await writeFile(join(dir,'pnpm-lock.yaml'),'mock reconciled dsh-template-center: file:'+tgz+'\n');
