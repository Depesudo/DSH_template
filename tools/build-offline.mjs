// Connected build only. Run via npm run offline:build -- ... . Never run on isolated targets.
import {mkdtemp,mkdir,cp,readFile,writeFile,rename,rm,lstat,realpath} from 'node:fs/promises';
import {resolve,dirname,join,relative,isAbsolute,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {inventory,verifyKit} from './verify-kit.mjs';
import {verifyPackage,run} from './verify-package.mjs';
import {probePython} from '../src/health.js';
const root=dirname(dirname(fileURLToPath(import.meta.url)));
let stage;
try{
  const args=process.argv.slice(2),opt={};
  while(args.length){const key=args.shift();if(!['--out','--python-dir','--python-exe','--python-path','--pnpm-cli'].includes(key)||!args[0]||args[0].startsWith('--')||Object.hasOwn(opt,key))throw Error('Invalid arguments: '+key);opt[key]=args.shift();}
  const pkg=JSON.parse(await readFile(join(root,'package.json'),'utf8'));
  const [major,minor]=process.versions.node.split('.').map(Number);if(major<24||(major===24&&minor<9))throw Error('Use Node.js >=24.9.0 on the matching build OS/architecture');
  if(!process.env.npm_execpath)throw Error('Run via npm run offline:build');
  const npm=(a,options={})=>run(process.execPath,[process.env.npm_execpath,...a],{cwd:root,...options});
  const out=resolve(opt['--out']??join(root,'dist',`dsh-template-center-${pkg.version}-${process.platform}-${process.arch}-offline`));
  try{await lstat(out);throw Error('Output directory already exists; use a new one');}catch(e){if(e.code!=='ENOENT')throw e;}
  if(opt['--python-exe']&&!opt['--python-dir'])throw Error('--python-exe requires --python-dir');
  await mkdir(dirname(out),{recursive:true});stage=await mkdtemp(join(dirname(out),'.offline-stage-'));
  const kit=join(stage,'kit'),packed=join(stage,'packed'),extract=join(stage,'extract');await mkdir(kit);await mkdir(packed);await mkdir(extract);
  let pythonPath=opt['--python-path'],python;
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
  npm(['test'],{stdio:'inherit'});
  run(pythonPath,['-I','-B',join(root,'test','office_test.py')],{cwd:root,stdio:'inherit'});
  const report=JSON.parse(npm(['pack','--json','--pack-destination',packed]));
  const p=report[0];if(!p?.filename||!p.files)throw Error('Missing npm pack report');
  const paths=new Set(p.files.map(f=>f.path));for(const name of ['@deepseek-ai/schemastery','@deepseek-ai/cosmokit','@standard-schema/spec'])if(!paths.has('node_modules/'+name+'/package.json'))throw Error('Bundled dependency missing: '+name);
  const tgz=join(packed,p.filename);const pnpmCli=opt['--pnpm-cli']??join(npm(['root','-g']).trim(),'pnpm','bin','pnpm.cjs');
  await verifyPackage(tgz,pnpmCli,pythonPath);
  await cp(tgz,join(kit,'plugin.tgz'));
  run('tar',['-xzf',tgz,'-C',extract]);
  const packageDir=join(extract,'package');
  for(const name of ['admin.js','admin','src','package.json','tools','docs','README.md','CHANGELOG.md'])await cp(join(packageDir,name),join(kit,name),{recursive:true,errorOnExist:true,force:false});
  await cp(join(root,'package-lock.json'),join(kit,'build-package-lock.json'));
  const manifest={schema:1,package:pkg.name,version:pkg.version,dsh:pkg.engines.dsh,node:pkg.engines.node,platform:process.platform,arch:process.arch,python,verification:{emptyPnpmStore:true,registry:'http://127.0.0.1:9/',modelAndDshRealDevice:false},files:await inventory(kit)};
  await writeFile(join(kit,'offline-manifest.json'),JSON.stringify(manifest,null,2)+'\n');
  await verifyKit(kit,{pythonPath});
  await rename(kit,out); // verify again after relocation for the portable runtime
  try{await verifyKit(out,{pythonPath:python.mode==='bundled'?undefined:pythonPath});}catch(e){await rm(out,{recursive:true,force:true});throw e;}
  console.log('Offline kit generated: '+out+'\nCopy the entire directory to the isolated target. DSH real-device acceptance remains required.');
}catch(e){console.error(e.message);process.exitCode=1;}finally{if(stage)await rm(stage,{recursive:true,force:true});}
