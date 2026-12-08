import {rename,lstat} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';

// A verified kit may still be briefly held open by Windows after runtime probes.
// Retry only transient rename errors; never replace an existing destination.
export async function relocateKit(source,destination,{move=rename,stat=lstat,wait=delay,retries=8}={}){
  for(let attempt=0;;attempt++){
    try{await stat(destination);throw Error('Destination already exists; refusing to overwrite');}
    catch(e){if(e.code!=='ENOENT')throw e;}
    try{await move(source,destination);return;}
    catch(e){
      if(!['EPERM','EBUSY','EACCES'].includes(e.code)||attempt>=retries)throw e;
      console.warn('Retrying kit relocation after '+e.code+' ('+(attempt+1)+'/'+retries+')');
      await wait(Math.min(250*2**attempt,2000));
    }
  }
}
