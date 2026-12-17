// Connected build only. Run via npm run offline:build -- ... . Never run on isolated targets.
import {createHash} from 'node:crypto';
import {mkdtemp,mkdir,cp,readFile,writeFile,rename,rm,lstat,realpath} from 'node:fs/promises';
import {resolve,dirname,join,relative,isAbsolute,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {inventory,verifyKit,assertPublishableInventory,compareInventory,describeInventoryDiff} from './verify-kit.mjs';
import {verifyPackage,run} from './verify-package.mjs';
import {probePython} from '../src/health.js';
import {relocateKit} from './relocate-kit.mjs';
import {auditPortableTree,portablePolicy} from './portable-linux.mjs';
import {harnessVersions,harnessRange,desktopTargets} from './compatibility.mjs';
const root=dirname(dirname(fileURLToPath(import.meta.url)));
let stage,stagedRuntime;
try{
  const args=process.argv.slice(2),opt={};
  while(args.length){const key=args.shift();if(!['--out','--python-dir','--python-exe','--python-path','--pnpm-cli','--node-dir','--runtime-record'].includes(key)||!args[0]||args[0].startsWith('--')||Object.hasOwn(opt,key))throw Error('Invalid arguments: '+key);opt[key]=args.shift();}
  const pkg=JSON.parse(await readFile(join(root,'package.json'),'utf8'));
  if(pkg.engines.dsh!==harnessRange)throw Error('Plugin compatibility matrix and package engines.dsh disagree');
  const [major,minor]=process.versions.node.split('.').map(Number);if(major<24||(major===24&&minor<9))throw Error('Use Node.js >=24.9.0 on the matching build OS/architecture');
  if(!process.env.npm_execpath)throw Error('Run via npm run offline:build');
  const npm=(a,options={})=>run(process.execPath,[process.env.npm_execpath,...a],{cwd:root,...options});
  const portable=process.platform==='linux'&&!opt['--node-dir'];
  const out=resolve(opt['--out']??join(root,'dist',`dsh-template-center-${pkg.version}-${process.platform}-${portable?'portable':process.arch}-offline`));
  try{await lstat(out);throw Error('Output directory already exists; use a new one');}catch(e){if(e.code!=='ENOENT')throw e;}
  const full=Boolean(opt['--node-dir']);
  console.log('Offline kit build target: '+process.platform+'/'+process.arch+' '+process.version+' '+(full?'self-contained':'preinstalled-preview'));
  if(process.platform==='win32'&&!full)throw Error('Windows default requires --node-dir and --python-dir; use tools/prepare-windows-runtime.ps1');
  const windows=process.platform==='win32',linux=process.platform==='linux';
  if(full&&(!(windows&&process.arch==='x64'||linux&&['x64','arm64'].includes(process.arch))||!opt['--python-dir']||!opt['--runtime-record']))throw Error('Full kit requires Windows x64 or Linux x64/arm64, approved Node/Python directories and runtime provenance record');
  if(portable&&opt['--python-dir'])throw Error('Linux portable lightweight build requires preinstalled Python, not a bundled runtime');
  if(opt['--python-dir']&&opt['--python-path'])throw Error('Choose exactly one Python input');
  if(opt['--python-exe']&&!opt['--python-dir'])throw Error('--python-exe requires --python-dir');
  await mkdir(dirname(out),{recursive:true});stage=await mkdtemp(join(dirname(out),'.offline-stage-'));
  const kit=join(stage,'kit'),packed=join(stage,'packed'),extract=join(stage,'extract');await mkdir(kit);await mkdir(packed);await mkdir(extract);
  let pythonPath=opt['--python-path'],python;
  if(full){
    const preparer=windows?'python':'python3';
    run(preparer,[join(root,'tools','prepare-documents.py')],{cwd:root,timeout:1200000,stdio:'inherit'});
  }
  if(opt['--python-dir']){
    const src=await realpath(opt['--python-dir']);await inventory(src); // reject links and unusual files before copy
    const dest=join(kit,'runtime','python');await mkdir(dirname(dest),{recursive:true});await cp(src,dest,{recursive:true,errorOnExist:true,force:false});
    const rel=opt['--python-exe']??(process.platform==='win32'?'python.exe':'bin/python3');
    if(isAbsolute(rel)||rel.split(/[\\/]/).some(s=>!s||s==='..'||s==='.'))throw Error('Invalid relative Python executable');
    pythonPath=join(dest,...rel.split(/[\\/]/));python={mode:'bundled',executable:relative(kit,pythonPath).split(sep).join('/')};
  }else{python={mode:'preinstalled'};if(!pythonPath)throw Error('Supply --python-path with an absolute local Python executable, or --python-dir with an approved portable runtime');}
  const probe=await probePython(pythonPath);if(!probe.ready)throw Error(probe.reason);python.version=probe.version;
  // Use a checked-in lock if present. The resolved build lock is carried with the kit.
  let locked=false;try{locked=(await lstat(join(root,'package-lock.json'))).isFile();}catch(e){if(e.code!=='ENOENT')throw e;}
  console.log('Resolving bundled npm dependencies on connected build host');
  npm([locked?'ci':'install','--ignore-scripts','--no-audit','--no-fund']);
  npm(['test'],{stdio:'inherit',env:{...process.env,TEST_PYTHON_PATH:pythonPath}});
  run(pythonPath,['-I','-B',join(root,'test','office_test.py')],{cwd:root,stdio:'inherit'});
  if(full){
    if(python.executable!==(windows?'runtime/python/python.exe':'runtime/python/bin/python3'))throw Error('Unexpected bundled Python executable');
    const runtime=join(root,'runtime');
    // Refuse to overwrite an existing source runtime, and clean up only our staging copy.
    await mkdir(runtime,{recursive:false});stagedRuntime=runtime;
    await cp(join(kit,'runtime','python'),join(runtime,'python'),{recursive:true,force:false,errorOnExist:true});
    const archive=join(root,'dist','document-tools.zip');
    const sha256=createHash('sha256').update(await readFile(archive)).digest('hex');
    await cp(archive,join(runtime,'document-tools.zip'));
    const metadata=join(root,'dist','document-stage','payload');
    await cp(join(metadata,'licenses'),join(kit,'third-party-licenses'),{recursive:true});
    await cp(join(metadata,'sources.json'),join(kit,'document-sources.json'));
    const marker=JSON.stringify({platform:process.platform,arch:process.arch,python:python.version,documents:{sha256}})+'\n';await writeFile(join(runtime,'bundled.json'),marker);await writeFile(join(kit,'runtime','bundled.json'),marker);
  }
  const originalRuntime=full?await inventory(join(kit,'runtime','python')):null;
  const report=JSON.parse(npm(['pack','--json','--pack-destination',packed]));
  const p=report[0];if(!p?.filename||!p.files)throw Error('Missing npm pack report');
  const paths=new Set(p.files.map(f=>f.path));if(!paths.has('skills/enterprise-template/SKILL.md'))throw Error('Bundled enterprise skill omitted by npm pack');for(const name of ['@deepseek-ai/schemastery','@deepseek-ai/cosmokit','@standard-schema/spec'])if(!paths.has('node_modules/'+name+'/package.json'))throw Error('Bundled dependency missing: '+name);
  const tgz=join(packed,p.filename);const pnpmCli=opt['--pnpm-cli']??join(npm(['root','-g']).trim(),'pnpm','bin','pnpm.cjs');
  let nodeRuntime,provenance;
  if(full){
    if(!paths.has('runtime/bundled.json')||!paths.has('runtime/document-tools.zip'))throw Error('Embedded runtime marker omitted by npm pack');
    for(const name of (windows?['python.exe','python312.dll','python312.zip','LICENSE.txt']:['bin/python3','lib/python3.12/xml/dom/minidom.py']))if(!paths.has('runtime/python/'+name))throw Error('Embedded Python file omitted by npm pack: '+name);
    const src=await realpath(opt['--node-dir']);if(windows)await inventory(src);
    const nodeDir=join(kit,'runtime','node');await mkdir(nodeDir);
    const nodeName=windows?'node.exe':'node',nodeExe=join(nodeDir,nodeName);
    if(windows){for(const name of ['node.exe','LICENSE','npm.cmd'])await cp(join(src,name),join(nodeDir,name));}
    else{await cp(join(src,'bin','node'),nodeExe);await cp(join(src,'LICENSE'),join(nodeDir,'LICENSE'));}
    // Linux vendor trees contain package-manager .bin links and non-runtime dotfiles.
    // Exclude hidden metadata on Linux and validate the resulting executable tools.
    const publicFiles=path=>!path.split(sep).at(-1).startsWith('.');
    await mkdir(join(nodeDir,'node_modules'));await cp(join(src,...(windows?['node_modules','npm']:['lib','node_modules','npm'])),join(nodeDir,'node_modules','npm'),{recursive:true,force:false,errorOnExist:true,...(linux?{filter:publicFiles}:{})});
    nodeRuntime={mode:'bundled',executable:'runtime/node/'+nodeName,version:run(nodeExe,['--version']).trim(),npmVersion:run(nodeExe,[join(nodeDir,'node_modules','npm','bin','npm-cli.js'),'--version']).trim()};
    const pnpmRoot=dirname(dirname(await realpath(pnpmCli)));
    const pnpmDir=join(kit,'runtime','pnpm');if(windows)await inventory(pnpmRoot);await cp(pnpmRoot,pnpmDir,{recursive:true,force:false,errorOnExist:true,...(linux?{filter:publicFiles}:{})});
    const pnpmVersion=run(nodeExe,[join(pnpmDir,'bin','pnpm.cjs'),'--version']).trim();if(pnpmVersion!=='11.28.5')throw Error('Expected pnpm 11.28.5');
    if(windows)await writeFile(join(nodeDir,'pnpm.cmd'),'@echo off\r\n"%~dp0node.exe" "%~dp0..\\pnpm\\bin\\pnpm.cjs" %*\r\n');
    if(linux){
      // Separate shim directory: the host keeps its own Node version.
      const bin=join(kit,'runtime','bin');await mkdir(bin);
      await writeFile(join(bin,'pnpm'),'#!/bin/sh\nset -eu\nbase=$(CDPATH= cd -- "${0%/*}" && pwd)\nexec "$base/../node/node" "$base/../pnpm/bin/pnpm.cjs" "$@"\n',{mode:0o755});
    }
    provenance=JSON.parse((await readFile(opt['--runtime-record'],'utf8')).replace(/^\uFEFF/,''));
    if(provenance.node?.version!=='24.9.0'||nodeRuntime.version!=='v'+provenance.node.version||provenance.python?.version!==(windows?'3.12.10':'3.12.12')||python.version!==provenance.python.version||![provenance.node.sha256,provenance.python.sha256].every(v=>/^[a-f0-9]{64}$/.test(v??'')))throw Error('Runtime provenance/version mismatch');
    await writeFile(join(kit,'runtime-provenance.json'),JSON.stringify({...provenance,pnpmVersion},null,2)+'\n');
  }
  if(full){const nodeDir=join(kit,'runtime','node');const cleanPath=windows?nodeDir+';'+join(process.env.SystemRoot??'C:\\Windows','System32'):nodeDir;const env={...process.env,Path:cleanPath,PATH:cleanPath};run(join(kit,...nodeRuntime.executable.split('/')),[join(root,'tools','verify-package.mjs'),tgz,join(kit,'runtime','pnpm','bin','pnpm.cjs'),pythonPath,'bundled'],{env,stdio:'inherit',timeout:600000});}else await verifyPackage(tgz,pnpmCli,pythonPath);
  await cp(tgz,join(kit,'plugin.tgz'));
  run('tar',['-xzf',tgz,'-C',extract]);
  const packageDir=join(extract,'package');
  if(portable){const audit=await auditPortableTree(packageDir);console.log('PORTABLE LINUX PAYLOAD AUDIT: '+JSON.stringify(audit)+'; entire TGZ including bundled dependencies is UTF-8 source/data, no native runtime or install hooks.');}
  if(full){if(createHash('sha256').update(await readFile(join(packageDir,'runtime','document-tools.zip'))).digest('hex')!==JSON.parse(await readFile(join(kit,'runtime','bundled.json'),'utf8')).documents.sha256)throw Error('Packed document tools digest mismatch');if(!(await readFile(join(packageDir,'runtime','bundled.json'))).equals(await readFile(join(kit,'runtime','bundled.json'))))throw Error('Embedded runtime marker mismatch');const packedRuntime=await inventory(join(packageDir,'runtime','python'));const expected=await inventory(join(kit,'runtime','python'));const check=(before,after,where)=>{const diff=compareInventory(before,after);if(diff.missing.length||diff.extra.length||diff.modified.length)throw Error(where+'\n'+describeInventoryDiff(diff));};check(originalRuntime,expected,'Runtime changed during verification');check(originalRuntime,packedRuntime,'Embedded Python content differs from verified runtime');}
  for(const name of ['admin.js','admin','src','skills','package.json','tools','docs','README.md','CHANGELOG.md'])await cp(join(packageDir,name),join(kit,name),{recursive:true,errorOnExist:true,force:false});
  await cp(join(root,'package-lock.json'),join(kit,'build-package-lock.json'));
  const manifest={schema:1,package:pkg.name,version:pkg.version,dsh:pkg.engines.dsh,harnessVersions,desktopTargets,node:pkg.engines.node,platform:process.platform,arch:portable?'any':process.arch,kind:full?'self-contained':'preinstalled-preview',python,...(nodeRuntime?{nodeRuntime}:{}),verification:{emptyPnpmStore:true,registry:'http://127.0.0.1:9/',modelAndDshRealDevice:false},files:await inventory(kit)};
  if(portable){
    await auditPortableTree(kit,{looseKit:true});
    manifest.portablePayload={policy:portablePolicy,archiveSha256:manifest.files['plugin.tgz']};
  }
  assertPublishableInventory(manifest.files);
  await writeFile(join(kit,'offline-manifest.json'),JSON.stringify(manifest,null,2)+'\n');
  await verifyKit(kit,{pythonPath});
  await relocateKit(kit,out); // verify again after relocation for the portable runtime
  try{await verifyKit(out,{pythonPath:python.mode==='bundled'?undefined:pythonPath});}catch(e){await rm(out,{recursive:true,force:true});throw e;}
  if(full){
    try{const exe=join(out,...nodeRuntime.executable.split('/'));
      run(exe,[join(out,'tools','verify-kit.mjs')],{env:{...process.env,Path:join(out,'runtime','node'),PATH:join(out,'runtime','node')}});
    }catch(e){await rm(out,{recursive:true,force:true});throw e;}
  }
  console.log('Offline kit generated: '+out+'\nCopy the entire directory to the isolated target. DSH real-device acceptance remains required.');
}catch(e){console.error(e.message);process.exitCode=1;}finally{if(stagedRuntime)await rm(stagedRuntime,{recursive:true,force:true});if(stage)await rm(stage,{recursive:true,force:true});}
