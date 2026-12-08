import {createInterface} from 'node:readline/promises';
import {startAdmin} from '../admin.js';
import {verifyKit} from './verify-kit.mjs';
import {dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
try{
  await verifyKit(dirname(dirname(fileURLToPath(import.meta.url))),{integrityOnly:true});
  let dir=process.argv[2];if(!dir){const io=createInterface({input:process.stdin,output:process.stdout});try{dir=(await io.question('Template directory (absolute path): ')).trim().replace(/^"|"$/g,'');}finally{io.close();}}
  const {url}=await startAdmin(dir);console.log('Open this link on this computer only (private session token):\n'+url+'\nClose this window to stop.');
}catch(e){console.error(e.message);process.exitCode=1;}
