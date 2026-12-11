import {createServer} from 'node:http';
import {randomBytes,timingSafeEqual} from 'node:crypto';
import {readFile,realpath,lstat} from 'node:fs/promises';
import {isAbsolute} from 'node:path';
import {pathToFileURL} from 'node:url';
import {publish,history,rollback,registeredLoad,deletedTemplates,deleteTemplate,restoreTemplate} from './src/registry.js';
import {scan} from './src/core.js';
const maxBody=36*1024*1024;
async function body(req){if(req.headers['content-type']!=='application/json'||Number(req.headers['content-length'])>maxBody)throw Error('请求格式或大小无效');let size=0,parts=[];for await(const b of req){size+=b.length;if(size>maxBody)throw Error('请求过大');parts.push(b);}return JSON.parse(Buffer.concat(parts).toString('utf8'));}
export async function startAdmin(source){if(!isAbsolute(source))throw Error('请使用模板目录的绝对路径');source=await realpath(source);if(!(await lstat(source)).isDirectory())throw Error('模板目录不存在');const token=randomBytes(32).toString('hex');const html=await readFile(new URL('./admin/index.html',import.meta.url)),js=await readFile(new URL('./admin/app.js',import.meta.url));let origin;
 const server=createServer(async(req,res)=>{res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
 const send=(status,data,type='application/json; charset=utf-8')=>{res.writeHead(status,{'Content-Type':type});res.end(type.startsWith('application/json')?JSON.stringify(data):data);};
 try{if(req.headers.host!==new URL(origin).host||(req.headers.origin&&req.headers.origin!==origin))return send(403,{error:'仅允许本机访问'});const url=new URL(req.url,origin),path=url.pathname;
 if(req.method==='GET'&&path==='/')return send(200,html,'text/html; charset=utf-8');if(req.method==='GET'&&path==='/app.js')return send(200,js,'text/javascript; charset=utf-8');
 const auth=Buffer.from(req.headers.authorization??''),expected=Buffer.from('Bearer '+token);if(auth.length!==expected.length||!timingSafeEqual(auth,expected))return send(401,{error:'管理会话未授权，请使用命令行显示的新链接'});
 if(req.method==='GET'&&path==='/api/templates')return send(200,await scan(source));
 if(req.method==='GET'&&path==='/api/history')return send(200,await history(source,url.searchParams.get('id')));
 if(req.method==='GET'&&path==='/api/file'){const {bytes}=await registeredLoad(source,url.searchParams.get('id'));return send(200,bytes,'application/octet-stream');}
 if(req.method==='POST'&&path==='/api/publish'){const b=await body(req);if(typeof b.data!=='string'||b.data.length>35*1024*1024||!/^[A-Za-z0-9+/]*={0,2}$/.test(b.data))throw Error('文件数据无效');return send(200,await publish(source,{id:b.id,expectedVersion:b.expectedVersion,meta:b.meta,bytes:Buffer.from(b.data,'base64'),note:b.note}));}
 if(req.method==='GET'&&path==='/api/trash')return send(200,await deletedTemplates(source));
 if(req.method==='POST'&&['/api/delete','/api/restore-deleted'].includes(path)){const b=await body(req);if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).some(k=>!['id','expectedVersion','confirm'].includes(k)))throw Error('请求参数无效');return send(200,await (path==='/api/delete'?deleteTemplate:restoreTemplate)(source,b));}
 if(req.method==='POST'&&path==='/api/rollback')return send(200,await rollback(source,await body(req)));
 return send(404,{error:'接口不存在'});
 }catch(e){if(!res.headersSent)send(400,{error:String(e.message).slice(0,500)});else res.end();}});
 server.requestTimeout=30000;server.headersTimeout=10000;await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});origin='http://127.0.0.1:'+server.address().port;return {server,origin,token,url:origin+'/#'+token};}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){try{const {url}=await startAdmin(process.argv[2]??'');console.log('请在本机浏览器打开以下链接（含临时凭据，请勿分享）：\n'+url+'\n完成后关闭命令窗口或按 Ctrl+C。');}catch(e){console.error(e.message);process.exitCode=1;}}
