import {readdir,lstat,readFile,realpath} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {createHash} from 'node:crypto';
import {join,resolve,dirname,relative,isAbsolute,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {probePython} from '../src/health.js';
const root=dirname(dirname(fileURLToPath(import.meta.url)));
const manifestName='offline-manifest.json';
export async function inventory(dir){
  const out=Object.create(null);
  async function walk(base){for(const e of await readdir(base,{withFileTypes:true})){
    const p=join(base,e.name),key=relative(dir,p).split(sep).join('/');
    if(key===manifestName)continue;
    if(e.isSymbolicLink())throw Error('Symlink not allowed in offline kit: '+key);
    if(e.isDirectory())await walk(p);
    else if(e.isFile()){
      const h=createHash('sha256');for await(const b of createReadStream(p))h.update(b);out[key]=h.digest('hex');
    }else throw Error('Unsupported kit entry: '+key);
  }}await walk(dir);return out;
}
export async function verifyKit(dir,{pythonPath,integrityOnly=false}={}){
  dir=await realpath(dir);
  const mpath=join(dir,manifestName);if(!(await lstat(mpath)).isFile())throw Error('Invalid manifest');
  const manifest=JSON.parse(await readFile(mpath,'utf8'));
  if(manifest.schema!==1||manifest.package!=='dsh-template-center'||typeof manifest.version!=='string'||!manifest.files||typeof manifest.files!=='object'||!Object.hasOwn(manifest.files,'plugin.tgz'))throw Error('Invalid offline manifest');
  const actual=await inventory(dir);const expected=Object.keys(manifest.files);
  if(expected.length!==Object.keys(actual).length||expected.some(k=>!Object.hasOwn(actual,k)||actual[k]!==manifest.files[k]))throw Error('Offline kit integrity verification failed (missing, extra, or modified files)');
  if(integrityOnly)return {manifest};
  if(manifest.platform!==process.platform||manifest.arch!==process.arch)throw Error('Offline kit OS/architecture mismatch');
  const [major,minor]=process.versions.node.split('.').map(Number);if(major<24||(major===24&&minor<9))throw Error('Node.js >=24.9.0 required');
  if(manifest.kind==='self-contained'){
    if(manifest.platform!=='win32'||manifest.arch!=='x64'||manifest.nodeRuntime?.mode!=='bundled'||manifest.nodeRuntime.executable!=='runtime/node/node.exe'||manifest.python?.mode!=='bundled')throw Error('Invalid self-contained Windows runtime metadata');
    for(const p of ['runtime/node/node.exe','runtime/node/LICENSE','runtime/node/npm.cmd','runtime/node/node_modules/npm/bin/npm-cli.js','runtime/node/pnpm.cmd','runtime/pnpm/bin/pnpm.cjs','runtime/python/python.exe','runtime/bundled.json','runtime-provenance.json'])if(!Object.hasOwn(actual,p))throw Error('Missing private runtime file: '+p);
    const nodeExe=join(dir,'runtime','node','node.exe');
    const probe=spawnSync(nodeExe,['--version'],{encoding:'utf8',timeout:5000,windowsHide:true});
    if(probe.status!==0||probe.stdout?.trim()!==manifest.nodeRuntime.version)throw Error('Private Node version mismatch or unavailable');
    const npm=spawnSync(nodeExe,[join(dir,'runtime','node','node_modules','npm','bin','npm-cli.js'),'--version'],{encoding:'utf8',timeout:10000,windowsHide:true});
    if(npm.status!==0||npm.stdout?.trim()!==manifest.nodeRuntime.npmVersion)throw Error('Private npm unavailable or version mismatch');
    const pnpm=spawnSync(nodeExe,[join(dir,'runtime','pnpm','bin','pnpm.cjs'),'--version'],{encoding:'utf8',timeout:10000,windowsHide:true});
    if(pnpm.status!==0||pnpm.stdout?.trim()!=='11.28.5')throw Error('Private pnpm unavailable or version mismatch');
  }
  if(manifest.python?.mode==='bundled'){
    const p=manifest.python.executable;
    if(typeof p!=='string'||!p.startsWith('runtime/python/')||!Object.hasOwn(actual,p))throw Error('Bundled Python executable missing');
    const bundledPath=join(dir,...p.split('/'));
    if(pythonPath&&resolve(pythonPath)!==resolve(bundledPath))throw Error('Bundled runtime kit must use its own Python executable');
    pythonPath=bundledPath;
  }
  const python=await probePython(pythonPath);
  if(!python.ready)throw Error('Full Office support unavailable: '+python.reason+'; supply --python with a local Python executable or use a kit containing one');
  return {manifest,pythonPath,pythonVersion:python.version};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){try{
  const args=process.argv.slice(2);let pythonPath,integrityOnly=false;
  while(args.length){const key=args.shift();if(key==='--python'){pythonPath=args.shift();if(!pythonPath||!isAbsolute(pythonPath))throw Error('--python requires an absolute executable path');}else if(key==='--integrity-only')integrityOnly=true;else throw Error('Unknown argument: '+key);}
  const result=await verifyKit(root,{pythonPath,integrityOnly});
  console.log('Offline kit integrity OK: '+result.manifest.version);
  if(!integrityOnly)console.log('DSH target: '+result.manifest.dsh+'\n'+(result.manifest.kind==='self-contained'?'Embedded Python automatically selected by installed plugin: ':'Set plugin pythonPath: ')+result.pythonPath+' (Python '+result.pythonVersion+')');
}catch(e){console.error(e.message);process.exitCode=1;}}
