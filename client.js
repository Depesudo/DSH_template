window.__ModuleLoader__.load({id:'dsh-template-center',factory:(require)=>{
 const {createElement:h,useState,useEffect,useRef,useSyncExternalStore}=require('react');
 const route='api/dsh-template-center/manage';
 const maxFile=25*1024*1024;
 const inputStyle={display:'block',width:'100%',boxSizing:'border-box',padding:'7px 9px',border:'1px solid var(--dsw-alias-settings-card-stroke,#a0a0a0)',borderRadius:6,background:'transparent',color:'inherit'};
 const btnStyle={padding:'6px 10px',border:'1px solid var(--dsw-alias-settings-card-stroke,#a0a0a0)',borderRadius:6,background:'transparent',color:'inherit',cursor:'pointer'};
 const group={display:'flex',gap:8,flexWrap:'wrap',alignItems:'center'};
 const panel={border:'1px solid var(--dsw-alias-settings-card-stroke,#b0b0b0)',borderRadius:10,padding:12,margin:'12px 0',minWidth:0,overflowWrap:'anywhere'};
 const label=(title,control)=>h('label',{style:{display:'block',margin:'10px 0'}},title,control);
 const button=(text,fn,disabled=false,extra={})=>h('button',{type:'button',onClick:fn,disabled,style:btnStyle,...extra},text);
 const field=(value,set,extra={})=>h('input',{value,onChange:e=>set(e.target.value),style:inputStyle,...extra});
 async function api(payload,signal){
   const init={method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload),signal};
   // Same document-relative application transport as DSH's own browser RPC.
   // Electron/worker shells can supply their authenticated fetch hook.
   const carrier=globalThis.__DSH_TRANSPORT__;
   const response=typeof carrier?.fetch==='function'?await carrier.fetch(route,init):await globalThis.fetch(route,init);
   if(!response.ok){
     let message='管理接口不可用 (HTTP '+response.status+')。请确认插件已启用，并检查宿主通信日志。';
     try{const data=await response.json();if(typeof data.error==='string')message=data.error;}catch{}
     throw Error(message);
   }
   return response.json();
 }
 async function encodeFile(file){
   if(!file||file.size<1||file.size>maxFile)throw Error('请选择1字节至25MiB的模板文件');
   const bytes=new Uint8Array(await file.arrayBuffer());
   let data='';for(let i=0;i<bytes.length;i+=16384)data+=String.fromCharCode(...bytes.subarray(i,i+16384));
   return btoa(data);
 }
 function downloadFile(result){
   const raw=atob(result.data),bytes=new Uint8Array(raw.length);
   for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
   const url=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}));
   const link=document.createElement('a');link.href=url;link.download=result.name;
   document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 function Settings({form,snapshot}){
   const [source,S]=useState(snapshot.value?.templateDir??'');
   const [output,O]=useState(snapshot.value?.outputDir??'');
   const [python,P]=useState(snapshot.value?.pythonPath??'');
   const [status,T]=useState(''),[busy,B]=useState(false);
   const disabled=busy||!snapshot.writable;
   return h('form',{onSubmit:async e=>{
     e.preventDefault();if(disabled)return;B(true);
     try{
       const ok=await form.mutate([{op:'set',path:['templateDir'],value:source.trim()},{op:'set',path:['outputDir'],value:output.trim()},{op:'set',path:['pythonPath'],value:python.trim()}],snapshot.revision);
       T(ok?'配置已保存':'保存被拒绝，请重新打开配置');
     }catch(error){T('保存失败：'+String(error?.message??error));}finally{B(false);}
   }},
     h('h4',null,'运行配置'),
     h('p',null,'使用当前宿主的模板及输出目录。留空时使用默认目录；Windows 完整包自动使用内置 Python。'),
     label('模板目录',field(source,S,{disabled,placeholder:'留空使用默认目录'})),
     label('输出目录',field(output,O,{disabled,placeholder:'留空使用默认目录'})),
     label('Python 路径（仅开发包）',field(python,P,{disabled,placeholder:'完整包留空'})),
     h('button',{type:'submit',disabled,style:btnStyle},'保存配置'),
     h('p',{role:'status'},status)
   );
 }
 function Library(){
   const [query,Q]=useState(''),[format,F]=useState('');
   const [list,L]=useState(null),[selected,S]=useState(null),[versions,V]=useState([]);
   const [category,C]=useState('未分类'),[aliases,A]=useState(''),[description,D]=useState(''),[note,N]=useState('');
   const [file,U]=useState(null),[status,T]=useState(''),[busy,B]=useState(false),[ready,R]=useState(null);
   const active=useRef(null),fileInput=useRef(null);
   function clearFile(){U(null);if(fileInput.current)fileInput.current.value='';}
   function reset(){S(null);V([]);C('未分类');A('');D('');N('');clearFile();}
   async function run(fn){
     if(active.current)return;
     const controller=new AbortController();active.current=controller;B(true);
     try{await fn(controller.signal);}
     catch(error){if(!controller.signal.aborted)T(String(error?.message??error));}
     finally{if(active.current===controller){active.current=null;B(false);}}
   }
   async function refresh(signal,offset=0){
     const data=await api({action:'list',query,format,offset},signal);
     signal.throwIfAborted();L(data);T('已加载 '+data.total+' 个模板');
     return data;
   }
   async function choose(item,library,signal){
     const rows=await api({action:'history',library,id:item.id},signal);
     signal.throwIfAborted();
     S(item);V(rows);C(item.category);A((item.aliases??[]).join(', '));D(item.description??'');N('');clearFile();
   }
   useEffect(()=>{
     void run(signal=>refresh(signal));
     return()=>{const controller=active.current;active.current=null;controller?.abort();};
   },[]);
   const reload=(offset=0)=>run(async signal=>{reset();await refresh(signal,offset);});
   async function save(signal){
     if(!list)throw Error('请先刷新模板库');
     if(!selected&&!file)throw Error('请选择模板文件');
     if(!category.trim())throw Error('请填写分类');
     if(!globalThis.confirm(selected?'确认发布新版本？原版本将保留。':'确认登记并发布新模板？'))return;
     const data=file?await encodeFile(file):undefined;
     signal.throwIfAborted();
     const item=await api({action:'publish',library:list.library,
       ...(selected?{id:selected.id,expectedVersion:selected.version}:{}),
       meta:{name:file?.name??selected.name,category:category.trim(),aliases:aliases.split(/[,，]/).map(x=>x.trim()).filter(Boolean),description:description.trim()},
       note:note.trim(),...(data===undefined?{}:{data})},signal);
     const next=await refresh(signal);await choose(item,next.library,signal);T('已发布 '+item.name+' · 版本 '+item.version);
   }
   const revert=v=>run(async signal=>{
     if(!list||!selected)return;
     if(!globalThis.confirm('确认恢复版本 '+v.version+'？将创建一个新版本，当前版本不会丢失。'))return;
     const item=await api({action:'rollback',library:list.library,id:selected.id,targetVersion:v.version,expectedVersion:selected.version},signal);
     const next=await refresh(signal);await choose(item,next.library,signal);T('已回退并生成版本 '+item.version);
   });
   const download=item=>run(async signal=>{
     const result=await api({action:'download',library:list.library,id:item.id,...(item.registered?{expectedVersion:item.version}:{})},signal);
     signal.throwIfAborted();downloadFile(result);T('已请求下载 '+result.name);
   });
   return h('div',{'data-template-manager':''},
     h('h4',null,'模板管理'),
     h('p',null,'直接维护当前模板库，无需启动 CMD、输入目录或打开独立浏览器。注册模板支持历史版本；文件夹直读模板保持原样。'),
     h('div',{style:group},
       button('刷新模板库',()=>reload(),busy),
       button('新建模板',reset,busy||!list),
       button('健康检查',()=>run(async signal=>{const result=await api({action:'health'},signal);signal.throwIfAborted();R(result);T('健康检查已完成');}),busy)),
     h('div',{role:'status','aria-live':'polite',style:{padding:'8px 0'}},busy?'处理中… '+status:status),
     list?h('div',{style:{fontSize:12,opacity:.85}},h('div',null,'模板目录：'+list.template_dir),h('div',null,'输出目录：'+list.output_dir)):null,
     ready?h('div',{style:panel,'data-template-health':''},
       h('strong',null,'运行状态'),
       h('p',null,'核心：'+(ready.core_ready?'就绪':'未就绪')+'；Office：'+(ready.office_ready?'就绪':'未就绪')+'；Python：'+(ready.python?.ready?ready.python.version+' / '+ready.python.source:'未就绪')),
       ready.storage?.ready?null:h('p',null,ready.storage?.reason??'存储不可用'),
       button('关闭检测结果',()=>R(null))):null,
     h('section',{style:panel,'aria-label':'模板库'},
       h('h4',null,'模板库'),
       h('form',{onSubmit:e=>{e.preventDefault();void reload();},style:{...group,marginBottom:10}},
         field(query,Q,{'aria-label':'搜索模板',placeholder:'名称、分类、别名或用途',disabled:busy,style:{...inputStyle,flex:'1 1 160px',width:'auto'}}),
         h('select',{value:format,onChange:e=>F(e.target.value),disabled:busy,'aria-label':'格式筛选',style:btnStyle},...['','docx','xlsx','pptx','pdf','md','txt'].map(x=>h('option',{key:x,value:x},x?x.toUpperCase():'全部格式'))),
         h('button',{type:'submit',disabled:busy,style:btnStyle},'搜索')),
       !list?h('p',null,'尚未读取模板库。若界面不可用，请刷新或查看上方提示。'):
       list.items.length===0?h('p',null,'暂无匹配模板，请上传新模板。'):
       h('div',null,...list.items.map(item=>h('article',{key:item.id,style:{borderTop:'1px solid var(--dsw-alias-settings-card-stroke,#bbb)',padding:'10px 0'}},
         h('strong',null,item.name),h('div',{style:{fontSize:12,opacity:.8}},item.category+' · '+item.format.toUpperCase()+' · '+(item.registered?'版本 '+item.version:'文件夹直读')),
         item.description?h('p',{style:{margin:'5px 0',fontSize:13}},item.description):null,
         h('div',{style:group},
           item.registered?button('编辑 / 历史',()=>run(signal=>choose(item,list.library,signal)),busy,{'aria-label':'编辑 '+item.name}):null,
           button('下载',()=>download(item),busy,{'aria-label':'下载 '+item.name})))))),
       list?h('div',{style:group},
         button('上一页',()=>reload(Math.max(0,list.offset-list.page_size)),busy||list.offset===0),
         h('span',null,(list.total?list.offset+1:0)+'–'+Math.min(list.offset+list.page_size,list.total)+' / '+list.total),
         button('下一页',()=>reload(list.offset+list.page_size),busy||list.offset+list.page_size>=list.total)):null),
     h('section',{style:panel,'aria-label':'模板编辑'},
       h('h4',null,selected?'编辑：'+selected.name:'上传新模板'),
       h('form',{onSubmit:e=>{e.preventDefault();void run(save);}},
         label(selected?'替换模板文件（可不选，仅更新元数据）':'模板文件（最大25MiB）',h('input',{type:'file',ref:fileInput,accept:'.docx,.xlsx,.pptx,.pdf,.md,.txt',disabled:busy||!list,onChange:e=>U(e.target.files?.[0]??null),style:inputStyle})),
         label('分类',field(category,C,{disabled:busy,maxLength:80,required:true})),
         label('别名（逗号分隔）',field(aliases,A,{disabled:busy,maxLength:1600})),
         label('用途说明',h('textarea',{value:description,onChange:e=>D(e.target.value),disabled:busy,maxLength:500,style:inputStyle})),
         label('更新说明',field(note,N,{disabled:busy,maxLength:300})),
         h('div',{style:group},h('button',{type:'submit',disabled:busy||!list||(!selected&&!file),style:btnStyle},selected?'发布新版本':'发布模板'),button('取消 / 新建',reset,busy)))),
     h('section',{style:panel,'aria-label':'历史版本'},
       h('h4',null,'历史版本'),
       selected?h('div',null,...versions.map(v=>h('article',{key:v.version,style:{borderTop:'1px solid var(--dsw-alias-settings-card-stroke,#bbb)',padding:'8px 0'}},
         h('strong',null,'版本 '+v.version+' · '+v.name+(v.version===selected.version?'（当前）':'')),
         h('div',{style:{fontSize:12}},v.publishedAt+' · '+(v.note??'')),
         v.version!==selected.version?button('恢复版本 '+v.version,()=>revert(v),busy):null))):h('p',null,'请选择注册模板查看历史。'))
   );
 }
 function apply(ctx){
   const form=ctx.configForms.get('template-center');
   function Page({view}){
     const snapshot=useSyncExternalStore(l=>form.subscribe(l),()=>form.getSnapshot());
     const [tab,setTab]=useState('manage');
     if(view==='summary')return '企业模板管理与运行配置';
     return h('div',{'data-template-center-page':''},
       h('h3',null,'企业模板中心'),
       h('nav',{style:group,'aria-label':'企业模板中心导航'},
         button('模板管理',()=>setTab('manage'),false,{'aria-pressed':tab==='manage'}),
         button('运行配置',()=>setTab('config'),false,{'aria-pressed':tab==='config'})),
       tab==='manage'?h(Library,{key:snapshot.revision??'unavailable'}):
       snapshot.status==='ready'?h(Settings,{key:snapshot.revision,form,snapshot}):h('p',{role:'status'},'宿主配置暂不可用，请检查插件启用状态。'));
   }
   ctx.effect(()=>ctx.locale.register('templateCenter',{zh:{},en:{}}));
   // Register even when the configuration namespace is unavailable, so the
   // management entry can report its own transport/configuration error.
   ctx.slots.inject('plugins.bundle.config',()=>ctx.slots.register({name:'plugins.bundle.config',key:'dsh-template-center',locale:'templateCenter'},Page));
 }
 return {name:'template-center-client',inject:['configForms','slots','locale'],apply};
}});
