// Local font inventory only. A detected family is not proof that WPS/Office
// selects that face; no font download, embedding or automatic substitution.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {join,isAbsolute} from 'node:path';
import {access} from 'node:fs/promises';
const exec=promisify(execFile);
const normalize=s=>String(s).normalize('NFKC').trim().toLowerCase();
let cached,at=0,pending;
async function probe(){
 try{
  let executable,args,source;
  if(process.platform==='linux'){
   for(const p of ['/usr/bin/fc-list','/bin/fc-list'])try{await access(p);executable=p;break;}catch{}
   if(!executable)return {status:'unknown',source:'fontconfig_unavailable',families:[]};
   args=['--format=%{family}\n'];source='fontconfig';
  }else if(process.platform==='win32'){
   const root=process.env.SystemRoot||'C:\\Windows';
   if(!isAbsolute(root))return {status:'unknown',source:'windows_font_inventory_unavailable',families:[]};
   executable=join(root,'System32','WindowsPowerShell','v1.0','powershell.exe');
   args=['-NoLogo','-NoProfile','-NonInteractive','-Command','[Console]::OutputEncoding=[System.Text.UTF8Encoding]::new($false); Add-Type -AssemblyName System.Drawing; $fonts=New-Object System.Drawing.Text.InstalledFontCollection; $fonts.Families | ForEach-Object { $_.Name }'];
   source='windows_gdi';
  }else return {status:'unknown',source:'unsupported_platform',families:[]};
  const {stdout}=await exec(executable,args,{timeout:5000,maxBuffer:1024*1024,windowsHide:true,encoding:'utf8'});
  const families=[...new Set(stdout.split(/[,\r\n]+/).map(s=>s.trim()).filter(s=>s&&s.length<=160))];
  return families.length&&families.length<=20000?{status:'detected',source,families}:{status:'unknown',source,families:[]};
 }catch{return {status:'unknown',source:'local_font_probe_failed',families:[]};}
}
export async function fontInventory(){
 if(cached&&Date.now()-at<60000)return cached;
 if(!pending)pending=probe().then(x=>{cached=x;at=Date.now();return x;}).finally(()=>{pending=undefined;});
 return pending;
}
export function compareFonts(profile,inventory){
 const detected=inventory.status==='detected',names=new Set(inventory.families.map(normalize));
 return {requiredFonts:(profile?.fonts??[]).map(family=>({family,installed:detected?names.has(normalize(family)):null})),
  fontDetection:{status:inventory.status,source:inventory.source,unresolved:profile?.unresolved_fonts===true||profile?.truncated===true,
   interpretation:'Inventory matching only; actual renderer selection and glyph coverage are not verified.'}};
}
export async function requiredFontStatus(profile){return compareFonts(profile,await fontInventory());}
