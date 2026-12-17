import {readdir,lstat,readFile,realpath} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {createHash} from 'node:crypto';
import {join,resolve,dirname,relative,isAbsolute,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {probePython,selectSystemPython} from '../src/runtime.js';
import {readLinuxPythonSelection} from '../src/linux-python-selection.js';
import {assertCompatibility} from './compatibility.mjs';
import {assertPortableManifest,auditPortableTree} from './portable-linux.mjs';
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
// Compare all paths and hashes, including dotfiles. Do not silently ignore extras.
export function compareInventory(expected,actual){
  return {
    missing:Object.keys(expected).filter(k=>!Object.hasOwn(actual,k)).sort(),
    extra:Object.keys(actual).filter(k=>!Object.hasOwn(expected,k)).sort(),
    modified:Object.keys(expected).filter(k=>Object.hasOwn(actual,k)&&actual[k]!==expected[k]).sort()
  };
}
export function describeInventoryDiff(diff){
  const lines=['Offline kit integrity verification failed (missing, extra, or modified files)'];
  for(const key of ['missing','extra','modified']){
    lines.push(key.toUpperCase()+' ('+diff[key].length+')');
    for(const p of diff[key].slice(0,40))lines.push('  '+JSON.stringify(p));
    if(diff[key].length>40)lines.push('  ... '+(diff[key].length-40)+' more');
  }
  return lines.join('\n');
}
// Only approved dotfiles in the fixed public runtime distributions may be published.
// The npm .npmrc is empty. Pin hashes, not just names; reject any new hidden file
// until reviewed, rather than publishing arbitrary local credentials.
const approvedHidden=Object.freeze({
  "runtime/node/node_modules/npm/.npmrc":"e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  "runtime/node/node_modules/npm/node_modules/node-gyp/.release-please-manifest.json":"7a8656f11b883202ccfb098d71acc1d213dd363b893511a862b252198aefad4e",
  "runtime/node/node_modules/npm/node_modules/node-gyp/gyp/.release-please-manifest.json":"c0c392a01b5f0a4aa480a4051a89eb9f9bcaa87779cb1767686bbccbdea270ac",
  "runtime/node/node_modules/npm/node_modules/qrcode-terminal/.travis.yml":"e50f9af5c07a5a88650a9158ae2d08efa073d286d4234bd4debd44bf0ad07b57",
  "runtime/node/node_modules/npm/node_modules/sprintf-js/dist/.gitattributes":"5fe8be92b049e572e3f758d827c449428d5d0f4ca5dd0e01ba11de9825535b03",
  "runtime/pnpm/dist/node_modules/.bin/node-gyp":"7ade586ad8b6ae33f45579a6bb70716b49b4cbb4d59f205c7e33d8dde1a42d58",
  "runtime/pnpm/dist/node_modules/.bin/node-which":"69716fc5718966dd11967a1faaf9b659ba8d3b0091f27a7eb7bcae83e5ea20eb",
  "runtime/pnpm/dist/node_modules/.bin/nopt":"041d194efbc6ac7750862934f9118408cf8302cb8a112d6a2f0870d74af04a1c",
  "runtime/pnpm/dist/node_modules/.bin/semver":"3527ccc9575e274ffba83f74bf4980ac378c89b8b157366159dd2508a6d31dcd",
  "runtime/pnpm/dist/node_modules/node-gyp/.release-please-manifest.json":"f88c6931d20e9023fe94321dadf4234f56b49bd4d48ff4fe9f13ccf5f7a4b5c4",
  "runtime/pnpm/dist/node_modules/node-gyp/gyp/.release-please-manifest.json":"070c8bff5eef46612632151175413f1a9bd032ef55dfbb41c157446f71c8e893",
  "runtime/pnpm/dist/node_modules/undici/lib/llhttp/.gitkeep":"e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
});
export function assertPublishableInventory(files){
  for(const [p,sha] of Object.entries(files)){
    if(p.split('/').some(part=>part.startsWith('.'))&&(!Object.hasOwn(approvedHidden,p)||approvedHidden[p]!==sha))
      throw Error('Unapproved hidden distribution file: '+JSON.stringify(p));
  }
}
// Only audited runtime-free Linux lightweight releases are portable.
// Complete runtime kits and older architecture-specific kits remain strict.
export function assertKitPlatform(manifest){
  if(manifest.arch==='any'||manifest.portablePayload!==undefined){
    assertPortableManifest(manifest);
    if(process.platform==='linux')return;
  }else if(manifest.platform===process.platform&&manifest.arch===process.arch)return;
  throw Error('Offline kit OS/architecture mismatch: kit='+manifest.platform+'/'+manifest.arch+'; runtime='+process.platform+'/'+process.arch+'; Node '+process.version+'. For Linux with existing runtimes use the universal Linux lightweight kit.');
}
export async function verifyKit(dir,{pythonPath,integrityOnly=false}={}){
  dir=await realpath(dir);
  const mpath=join(dir,manifestName);if(!(await lstat(mpath)).isFile())throw Error('Invalid manifest');
  const manifest=JSON.parse(await readFile(mpath,'utf8'));
  if(manifest.schema!==1||manifest.package!=='dsh-template-center'||typeof manifest.version!=='string'||!manifest.files||typeof manifest.files!=='object'||!Object.hasOwn(manifest.files,'plugin.tgz'))throw Error('Invalid offline manifest');
  assertCompatibility(manifest);
  if(!/^0\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?$/.test(manifest.version))throw Error('Invalid kit version');
  const actual=await inventory(dir);const diff=compareInventory(manifest.files,actual);
  if(diff.missing.length||diff.extra.length||diff.modified.length)throw Error(describeInventoryDiff(diff));
  if(manifest.arch==='any'||manifest.portablePayload!==undefined){
    assertPortableManifest(manifest);
    await auditPortableTree(dir,{looseKit:true});
  }
  if(integrityOnly)return {manifest};
  const pkg=JSON.parse(await readFile(join(dir,'package.json'),'utf8'));
  if(pkg.name!==manifest.package||pkg.version!==manifest.version||pkg.engines?.dsh!==manifest.dsh)throw Error('Kit package metadata disagrees with compatibility manifest');
  if(pkg.files?.includes('skills')&&!Object.hasOwn(actual,'skills/enterprise-template/SKILL.md'))throw Error('Bundled enterprise skill is missing');
  assertKitPlatform(manifest);
  if(!['self-contained','preinstalled-preview'].includes(manifest.kind)||!['bundled','preinstalled'].includes(manifest.python?.mode))throw Error('Invalid offline kit runtime kind');
  if(manifest.kind==='preinstalled-preview'&&manifest.python.mode!=='preinstalled')throw Error('Lightweight kit must use preinstalled Python');
  const [major,minor]=process.versions.node.split('.').map(Number);if(major<24||(major===24&&minor<9))throw Error('Node.js >=24.9.0 required');
  if(manifest.kind==='self-contained'){
    const windows=manifest.platform==='win32',linux=manifest.platform==='linux';
    const nodePath=windows?'runtime/node/node.exe':'runtime/node/node';
    const pythonExe=windows?'runtime/python/python.exe':'runtime/python/bin/python3';
    if(!(windows&&manifest.arch==='x64'||linux&&['x64','arm64'].includes(manifest.arch))||manifest.nodeRuntime?.mode!=='bundled'||manifest.nodeRuntime.executable!==nodePath||manifest.python?.mode!=='bundled'||manifest.python.executable!==pythonExe)throw Error('Invalid self-contained runtime metadata');
    for(const p of [nodePath,pythonExe,'runtime/node/LICENSE','runtime/node/node_modules/npm/bin/npm-cli.js','runtime/pnpm/bin/pnpm.cjs','runtime/bundled.json','runtime-provenance.json',...(windows?['runtime/node/npm.cmd','runtime/node/pnpm.cmd']:['runtime/bin/pnpm'])])if(!Object.hasOwn(actual,p))throw Error('Missing private runtime file: '+p);
    const bundled=JSON.parse(await readFile(join(dir,'runtime','bundled.json'),'utf8'));
    if(bundled.documents&&(bundled.arch!==manifest.arch||bundled.platform!==manifest.platform||
      !/^([0-9a-f]{64})$/.test(bundled.documents.sha256)||!actual['plugin.tgz']||
      (actual['runtime/document-tools.zip']&&actual['runtime/document-tools.zip']!==bundled.documents.sha256)))throw Error('Document runtime manifest mismatch');
    const nodeExe=join(dir,...nodePath.split('/'));
    const probe=spawnSync(nodeExe,['--version'],{encoding:'utf8',timeout:5000,windowsHide:true});
    if(probe.status!==0||probe.stdout?.trim()!==manifest.nodeRuntime.version)throw Error('Private Node version mismatch or unavailable');
    const npm=spawnSync(nodeExe,[join(dir,'runtime','node','node_modules','npm','bin','npm-cli.js'),'--version'],{encoding:'utf8',timeout:10000,windowsHide:true});
    if(npm.status!==0||npm.stdout?.trim()!==manifest.nodeRuntime.npmVersion)throw Error('Private npm unavailable or version mismatch');
    const pnpm=spawnSync(nodeExe,[join(dir,'runtime','pnpm','bin','pnpm.cjs'),'--version'],{encoding:'utf8',timeout:10000,windowsHide:true});
    if(pnpm.status!==0||pnpm.stdout?.trim()!=='11.28.5')throw Error('Private pnpm unavailable or version mismatch');
    if(linux){
      const shim=spawnSync('pnpm',['--version'],{env:{...process.env,PATH:join(dir,'runtime','bin')},encoding:'utf8',timeout:10000});
      if(shim.status!==0||shim.stdout?.trim()!=='11.28.5')throw Error('Private Linux pnpm executable shim unavailable or version mismatch');
    }
  }
  if(manifest.python?.mode==='bundled'){
    const p=manifest.python.executable;
    if(typeof p!=='string'||!p.startsWith('runtime/python/')||!Object.hasOwn(actual,p))throw Error('Bundled Python executable missing');
    const bundledPath=join(dir,...p.split('/'));
    if(pythonPath&&resolve(pythonPath)!==resolve(bundledPath))throw Error('Bundled runtime kit must use its own Python executable');
    pythonPath=bundledPath;
  }
  if(!pythonPath&&process.platform==='linux'&&manifest.python?.mode==='preinstalled'){
    pythonPath=await readLinuxPythonSelection(manifest.version);
    if(!pythonPath){const auto=await selectSystemPython();if(auto.ready)pythonPath=auto.executable;}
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
  if(!integrityOnly)console.log('Supported Harness versions: '+result.manifest.harnessVersions.join(', ')+'\n'+(result.manifest.python?.mode==='bundled'?'Embedded Python automatically selected by installed plugin: ':'Detected/verified Python (configure explicitly if not auto-detected): ')+result.pythonPath+' (Python '+result.pythonVersion+')');
}catch(e){console.error(e.message);process.exitCode=1;}}
