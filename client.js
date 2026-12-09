window.__ModuleLoader__.load({id:'dsh-template-center',factory:(require)=>{
 const {createElement:h,useState,useEffect,useRef,useSyncExternalStore}=require('react');
 const route='api/dsh-template-center/manage';
 const maxFile=25*1024*1024;
 const styles="\n [data-template-center-page]{container-type:inline-size;min-width:0;max-width:100%;font-size:13px;line-height:1.55;--tc-line:var(--dsw-alias-settings-card-stroke,color-mix(in srgb,currentColor 16%,transparent));--tc-soft:color-mix(in srgb,currentColor 5%,transparent);--tc-accent:#4169d8;--tc-on-accent:#fff;color:inherit}\n [data-template-center-page] *{box-sizing:border-box}\n [data-template-center-page] h3,[data-template-center-page] h4,[data-template-center-page] p{margin:0}\n [data-template-center-page] h3{font-size:21px;font-weight:650;letter-spacing:-.02em}\n [data-template-center-page] h4{font-size:15px;font-weight:650;margin-bottom:8px}\n [data-template-center-page] .tc-header{padding:15px 0 12px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}\n [data-template-center-page] .tc-muted{opacity:.72;font-size:12px;margin-top:4px}\n [data-template-center-page] .tc-pill{border:1px solid var(--tc-line);border-radius:99px;padding:3px 9px;font-size:11px;white-space:nowrap;opacity:.9}\n [data-template-center-page] .tc-nav{display:flex;gap:5px;flex-wrap:wrap;padding:4px;background:var(--tc-soft);border:1px solid var(--tc-line);border-radius:12px;margin:0 0 16px}\n [data-template-center-page] .tc-nav button{flex:1 1 auto;border-color:transparent!important;white-space:nowrap}\n [data-template-center-page] .tc-nav button[aria-pressed=true]{background:color-mix(in srgb,var(--tc-accent) 16%,transparent)!important;border-color:color-mix(in srgb,var(--tc-accent) 48%,transparent)!important;font-weight:650}\n [data-template-center-page] button{font:inherit;min-height:33px;transition:background .12s,border-color .12s;white-space:normal}\n [data-template-center-page] button:hover:not(:disabled){background:var(--tc-soft)!important;border-color:color-mix(in srgb,currentColor 35%,transparent)!important}\n [data-template-center-page] button:disabled{opacity:.48;cursor:not-allowed!important}\n [data-template-center-page] button.tc-primary{background:var(--tc-accent)!important;color:var(--tc-on-accent)!important;border-color:var(--tc-accent)!important;font-weight:600}\n [data-template-center-page] button.tc-primary:hover:not(:disabled){background:#3256c0!important}\n [data-template-center-page] :is(button,input,select,textarea):focus-visible{outline:2px solid var(--tc-accent);outline-offset:2px}\n [data-template-center-page] :is(input,select,textarea){font:inherit;min-height:34px;max-width:100%}\n [data-template-center-page] textarea{min-height:76px;resize:vertical}\n [data-template-center-page] input::file-selector-button{font:inherit;padding:5px 8px;margin-right:8px;border:1px solid var(--tc-line);border-radius:6px;background:var(--tc-soft);color:inherit;cursor:pointer}\n [data-template-center-page] .tc-card{border:1px solid var(--tc-line);border-radius:12px;padding:14px;margin:0;min-width:0;overflow-wrap:anywhere}\n [data-template-center-page] .tc-toolbar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:10px 0}\n [data-template-center-page] .tc-status{font-size:12px;min-height:30px;padding:6px 10px;border-radius:8px;background:var(--tc-soft);overflow-wrap:anywhere}\n [data-template-center-page] .tc-status:empty{display:none}\n [data-template-center-page] .tc-paths{font-size:12px;opacity:.8;overflow-wrap:anywhere;border:1px solid var(--tc-line);border-radius:9px;padding:9px 12px}\n [data-template-center-page] .tc-paths summary{cursor:pointer;font-weight:600}\n [data-template-manager]{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;min-width:0}\n [data-template-manager] > *{min-width:0}\n [data-template-center-page] .tc-item{border-top:1px solid var(--tc-line);padding:12px 0;display:grid;gap:6px;overflow-wrap:anywhere}\n [data-template-center-page] .tc-item[data-selected=true]{border-radius:8px;background:color-mix(in srgb,var(--tc-accent) 9%,transparent);padding-inline:9px}\n [data-template-center-page] .tc-item .tc-meta{opacity:.76;font-size:12px}\n [data-template-center-page] .tc-item strong{font-size:13px}\n [data-template-center-page] .tc-field{display:grid;gap:5px;margin:12px 0;font-weight:550;min-width:0}\n [data-template-center-page] .tc-field :is(input,textarea){font-weight:400}\n [data-template-center-page] .tc-batch-row{display:grid;gap:7px;padding:12px 0;border-top:1px solid var(--tc-line);overflow-wrap:anywhere;min-width:0}\n [data-template-center-page] .tc-batch-row select{width:100%;min-width:0}\n [data-template-center-page] .tc-batch-row[data-state=success] .tc-result{color:inherit;font-weight:650}\n [data-template-center-page] .tc-batch-row[data-state=failed] .tc-result,[data-template-center-page] .tc-batch-row[data-state=unknown] .tc-result{font-weight:650;text-decoration:underline;text-decoration-style:dotted}\n [data-template-center-page] .tc-batch-list{max-height:480px;overflow-y:auto;min-width:0;margin-top:10px}\n [data-template-center-page] .tc-batch-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding-top:10px;border-top:1px solid var(--tc-line)}\n @container (min-width:780px){\n  [data-template-manager]{grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);align-items:start}\n  [data-template-manager] > :not(section){grid-column:1/-1}\n  [data-template-manager] > section[aria-label=\"模板库\"]{grid-column:1;grid-row:span 2}\n  [data-template-manager] > section[aria-label=\"模板编辑\"],[data-template-manager] > section[aria-label=\"历史版本\"]{grid-column:2}\n  [data-template-center-page] .tc-batch-row{grid-template-columns:minmax(0,1fr) minmax(0,1.5fr);align-items:center}\n }\n";
 const inputStyle={display:'block',width:'100%',boxSizing:'border-box',padding:'7px 9px',border:'1px solid var(--dsw-alias-settings-card-stroke,#a0a0a0)',borderRadius:6,background:'transparent',color:'inherit'};
 const btnStyle={padding:'6px 10px',border:'1px solid var(--dsw-alias-settings-card-stroke,#a0a0a0)',borderRadius:6,background:'transparent',color:'inherit',cursor:'pointer'};
 const group={display:'flex',gap:8,flexWrap:'wrap',alignItems:'center'};
 const panel={minWidth:0};
 const label=(title,control)=>h('label',{className:'tc-field'},title,control);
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
     throw Object.assign(Error(message),{status:response.status});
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
   return h('form',{className:'tc-card',onSubmit:async e=>{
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
     h('button',{type:'submit',disabled,style:btnStyle,className:'tc-primary'},'保存配置'),
     h('p',{role:'status',className:'tc-status'},status)
   );
 }
 function Library(){
   const [query,Q]=useState(''),[format,F]=useState('');
   const [list,L]=useState(null),[selected,S]=useState(null),[versions,V]=useState([]);
   const [category,C]=useState('未分类'),[aliases,A]=useState(''),[description,D]=useState(''),[note,N]=useState('');
   const [file,U]=useState(null),[status,T]=useState(''),[busy,B]=useState(false),[ready,R]=useState(null);
   const [preview,setPreview]=useState(null),[definitions,setDefinitions]=useState([]);
   const active=useRef(null),fileInput=useRef(null);
   function clearPreview(){setPreview(null);setDefinitions([]);}
   function clearFile(){U(null);clearPreview();if(fileInput.current)fileInput.current.value='';}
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
   async function analyze(signal){
     if(!list||(!selected&&!file))throw Error('请先选择模板文件或注册模板');
     const report=file?await api({action:'analyze-upload',library:list.library,name:file.name,data:await encodeFile(file)},signal):
       await api({action:'analyze-existing',library:list.library,id:selected.id,expectedVersion:selected.version},signal);
     signal.throwIfAborted();
     const prior=selected?.fieldDefinitions??[];
     const defs=file?report.fieldDefinitions.map(d=>prior.find(p=>!p.candidate&&p.key===d.key)??d):report.fieldDefinitions;
     setPreview(report);setDefinitions(defs);T('解析完成，请核对字段定义和候选区域');
   }
   const updateDefinition=(index,patch)=>setDefinitions(old=>old.map((d,i)=>i===index?{...d,...patch}:d));
   function addCandidate(candidate){
     if(definitions.some(d=>d.candidate===candidate.id))return;
     let n=1;while(definitions.some(d=>d.key==='field_'+n))n++;
     setDefinitions(old=>[...old,{key:'field_'+n,label:candidate.label,type:'text',required:true,instructions:'',candidate:candidate.id}]);
   }
   function renderPreview(){
     if(!preview)return null;
     const candidateRows=preview.candidates.map(candidate=>h('div',{key:candidate.id,className:'tc-item'},
       h('strong',null,candidate.label),h('div',{className:'tc-meta'},candidate.id),
       button('添加字段',()=>addCandidate(candidate),busy||definitions.some(d=>d.candidate===candidate.id),{'aria-label':'添加字段 '+candidate.label})));
     const definitionRows=definitions.map((d,i)=>h('fieldset',{key:d.candidate??d.key,className:'tc-item',style:{border:'1px solid var(--tc-line)',borderRadius:8,margin:'8px 0',padding:8,minWidth:0}},
       h('legend',null,'字段 '+(i+1)),
       label('字段键',field(d.key,value=>updateDefinition(i,{key:value}),{disabled:busy||!d.candidate,maxLength:64,'aria-label':'字段键 '+(i+1)})),
       label('字段名称',field(d.label,value=>updateDefinition(i,{label:value}),{disabled:busy,maxLength:80,'aria-label':'字段名称 '+(i+1)})),
       label('字段类型',h('select',{value:d.type,disabled:busy,style:inputStyle,onChange:e=>updateDefinition(i,{type:e.target.value}),'aria-label':'字段类型 '+(i+1)},...Object.entries({text:'文本',long_text:'长文本',number:'数字',date:'日期'}).map(([key,name])=>h('option',{key,value:key},name)))),
       h('label',{style:group},h('input',{type:'checkbox',checked:d.required,disabled:busy,onChange:e=>updateDefinition(i,{required:e.target.checked}),'aria-label':'必填 '+(i+1)}),'必填'),
       label('填写要求',field(d.instructions,value=>updateDefinition(i,{instructions:value}),{disabled:busy,maxLength:300,'aria-label':'填写要求 '+(i+1)})),
       d.candidate?button('移除映射',()=>setDefinitions(old=>old.filter(x=>x.candidate!==d.candidate)),busy):null));
     return h('div',{className:'tc-card','data-template-analysis':''},
       h('strong',null,'解析结果：'+preview.fields.length+' 个占位符 / '+preview.candidates.length+' 个候选区域'),
       preview.preview_limited?h('p',{className:'tc-muted'},'结构预览已达到上限，仅展示部分内容。'):null,
       preview.snippets.length?h('details',{className:'tc-paths'},h('summary',null,'查看本地结构片段'),...preview.snippets.map((s,i)=>h('div',{key:i},s.part+'：'+s.text))):null,
       candidateRows.length?h('div',null,h('p',{className:'tc-muted'},'仅添加确认需要填写的区域；替换文件后需重新确认空白区域映射。'),...candidateRows):null,
       definitionRows.length?h('div',null,...definitionRows):h('p',{className:'tc-muted'},'尚无可填写字段，可原样复制。'));
   }
   async function save(signal){
     if(!list)throw Error('请先刷新模板库');
     if(!selected&&!file)throw Error('请选择模板文件');
     if(!category.trim())throw Error('请填写分类');
     if(file&&!preview){await analyze(signal);return;}
     if(preview&&definitions.some(d=>!d.label.trim()||!d.key.trim()))throw Error('请填写字段名称和键');
     if(!globalThis.confirm(preview?'确认当前字段定义与填写规则并发布？旧版本将保留，未确认候选区域不会自动填写。':selected?'确认发布新版本？原版本将保留。':'确认登记并发布新模板？'))return;
     const data=file?await encodeFile(file):undefined;
     signal.throwIfAborted();
     const item=await api({action:'publish',library:list.library,
       ...(selected?{id:selected.id,expectedVersion:selected.version}:{}),
       meta:{name:file?.name??selected.name,category:category.trim(),aliases:aliases.split(/[,，]/).map(x=>x.trim()).filter(Boolean),description:description.trim()},
       note:note.trim(),...(data===undefined?{}:{data}),...(preview?{analysisSha:preview.sha256,fieldDefinitions:definitions,confirmFieldChange:true}:{})},signal);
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
     h('p',{className:'tc-muted'},'搜索、上传、维护版本及下载。文件夹直读模板保持原样。'),
     h('div',{style:group},
       button('刷新模板库',()=>reload(),busy),
       button('新建模板',reset,busy||!list,{className:'tc-primary'}),
       button('健康检查',()=>run(async signal=>{const result=await api({action:'health'},signal);signal.throwIfAborted();R(result);T('健康检查已完成');}),busy)),
     h('div',{role:'status','aria-live':'polite',className:'tc-status'},busy?'处理中… '+status:status),
     list?h('details',{className:'tc-paths'},h('summary',null,'当前模板目录与输出目录'),h('div',null,'模板目录：'+list.template_dir),h('div',null,'输出目录：'+list.output_dir)):null,
     ready?h('div',{style:panel,className:'tc-card','data-template-health':''},
       h('strong',null,'运行状态'),
       h('p',null,'核心：'+(ready.core_ready?'就绪':'未就绪')+'；Office：'+(ready.office_ready?'就绪':'未就绪')+'；Python：'+(ready.python?.ready?ready.python.version+' / '+ready.python.source:'未就绪')),
       ready.storage?.ready?null:h('p',null,ready.storage?.reason??'存储不可用'),
       button('关闭检测结果',()=>R(null))):null,
     h('section',{style:panel,className:'tc-card','aria-label':'模板库'},
       h('h4',null,'模板库'),
       h('form',{onSubmit:e=>{e.preventDefault();void reload();},style:{...group,marginBottom:10}},
         field(query,Q,{'aria-label':'搜索模板',placeholder:'名称、分类、别名或用途',disabled:busy,style:{...inputStyle,flex:'1 1 160px',width:'auto'}}),
         h('select',{value:format,onChange:e=>F(e.target.value),disabled:busy,'aria-label':'格式筛选',style:btnStyle},...['','docx','xlsx','pptx','pdf','md','txt'].map(x=>h('option',{key:x,value:x},x?x.toUpperCase():'全部格式'))),
         h('button',{type:'submit',disabled:busy,style:btnStyle},'搜索')),
       !list?h('p',null,'尚未读取模板库。若界面不可用，请刷新或查看上方提示。'):
       list.items.length===0?h('p',null,'暂无匹配模板，请上传新模板。'):
       h('div',null,...list.items.map(item=>h('article',{key:item.id,className:'tc-item','data-selected':selected?.id===item.id},
         h('strong',null,item.name),h('div',{className:'tc-meta'},item.category+' · '+item.format.toUpperCase()+' · '+(item.registered?'版本 '+item.version:'文件夹直读')),
         item.description?h('p',{style:{margin:'5px 0',fontSize:13}},item.description):null,
         h('div',{style:group},
           item.registered?button('编辑 / 历史',()=>run(signal=>choose(item,list.library,signal)),busy,{'aria-label':'编辑 '+item.name}):null,
           button('下载',()=>download(item),busy,{'aria-label':'下载 '+item.name}))))),
       list?h('div',{style:group},
         button('上一页',()=>reload(Math.max(0,list.offset-list.page_size)),busy||list.offset===0),
         h('span',null,(list.total?list.offset+1:0)+'–'+Math.min(list.offset+list.page_size,list.total)+' / '+list.total),
         button('下一页',()=>reload(list.offset+list.page_size),busy||list.offset+list.page_size>=list.total)):null),
     h('section',{style:panel,className:'tc-card','aria-label':'模板编辑'},
       h('h4',null,selected?'编辑：'+selected.name:'上传新模板'),
       h('form',{onSubmit:e=>{e.preventDefault();void run(save);}},
         label(selected?'替换模板文件（可不选，仅更新元数据）':'模板文件（最大25MiB）',h('input',{type:'file',ref:fileInput,accept:'.docx,.xlsx,.pptx,.pdf,.md,.txt',disabled:busy||!list,onChange:e=>{U(e.target.files?.[0]??null);clearPreview();},style:inputStyle})),
         h('div',{style:group},button('解析模板',()=>run(analyze),busy||!list||(!file&&!selected))),
         h('p',{className:'tc-muted'},'解析在本机进行。上传文件须先解析；已有字段可点击解析模板维护。'),
         renderPreview(),
         label('分类',field(category,C,{disabled:busy,maxLength:80,required:true})),
         label('别名（逗号分隔）',field(aliases,A,{disabled:busy,maxLength:1600})),
         label('用途说明',h('textarea',{value:description,onChange:e=>D(e.target.value),disabled:busy,maxLength:500,style:inputStyle})),
         label('更新说明',field(note,N,{disabled:busy,maxLength:300})),
         h('div',{style:group},h('button',{type:'submit',disabled:busy||!list||(!selected&&!file),style:btnStyle,className:'tc-primary'},selected?'发布新版本':'发布模板'),button('取消 / 新建',reset,busy)))),
     h('section',{style:panel,className:'tc-card','aria-label':'历史版本'},
       h('h4',null,'历史版本'),
       selected?h('div',null,...versions.map(v=>h('article',{key:v.version,className:'tc-item'},
         h('strong',null,'版本 '+v.version+' · '+v.name+(v.version===selected.version?'（当前）':'')),
         h('div',{style:{fontSize:12}},v.publishedAt+' · '+(v.note??'')),
         v.version!==selected.version?button('恢复版本 '+v.version,()=>revert(v),busy):null))):h('p',null,'请选择注册模板查看历史。'))
   );
 }

 // One request per file: keep the host body limit and original registry write
 // lock/version checks. Never silently add a template or overwrite a direct file.
 function Batch({onBusy}){
   const [rows,setRows]=useState([]),[targets,setTargets]=useState([]),[library,setLibrary]=useState('');
   const [note,setNote]=useState(''),[status,setStatus]=useState(''),[busy,setBusy]=useState(false),[finished,setFinished]=useState(false);
   const active=useRef(null),stop=useRef(false),picker=useRef(null);
   const supported=new Set(['docx','xlsx','pptx','pdf','md','txt']);
   const format=name=>name.includes('.')?name.split('.').at(-1).toLowerCase():'';
   const targetById=new Map(targets.map(item=>[item.id,item]));
   const counts=new Map();
   for(const row of rows)if(row.target)counts.set(row.target,(counts.get(row.target)??0)+1);
   const duplicate=[...counts.values()].some(n=>n>1);
   const matched=rows.filter(row=>row.target).length;
   const update=(index,patch)=>setRows(old=>old.map((row,i)=>i===index?{...row,...patch}:row));
   useEffect(()=>()=>{const controller=active.current;active.current=null;controller?.abort();},[]);
   async function run(work){
     if(active.current)return;
     const controller=new AbortController();active.current=controller;setBusy(true);onBusy(true);
     try{await work(controller.signal);}
     catch(error){if(!controller.signal.aborted)setStatus(String(error?.message??error));}
     finally{if(active.current===controller){active.current=null;setBusy(false);onBusy(false);}}
   }
   async function prepare(files,signal){
     setRows([]);setTargets([]);setLibrary('');setFinished(false);setStatus('');
     if(!files.length)return;
     if(files.length>50||files.reduce((n,f)=>n+f.size,0)>250*1024*1024)throw Error('每批最多50个文件，总大小不得超过250MiB。请分批选择。');
     const result=await api({action:'batch-candidates'},signal);
     signal.throwIfAborted();
     const items=result.items;
     setTargets(items);setLibrary(result.library);
     setRows(files.map(file=>{
       const fmt=format(file.name),valid=supported.has(fmt)&&file.size>0&&file.size<=maxFile;
       const exact=valid?items.filter(item=>item.format===fmt&&item.name.toLowerCase()===file.name.toLowerCase()):[];
       return {file,format:fmt,valid,target:exact.length===1?exact[0].id:'',state:'pending',hint:!valid?'不支持的格式或文件大小':exact.length>1?'多个同名模板，请指定目标':exact.length===1?'唯一同名匹配':'未匹配，请选择同格式模板或跳过'};
     }));
     setStatus('匹配完成，请核对每个目标及当前版本。');
   }
   async function execute(signal){
     if(finished||duplicate||!matched||!library)return;
     if(!globalThis.confirm('确认批量发布 '+matched+' 个模板的新版本？其余 '+(rows.length-matched)+' 个文件将跳过。每项独立保存，旧版本保留；不是全有或全无操作。'))return;
     stop.current=false;setFinished(true);
     let success=0,failed=0,unknown=0;
     for(let index=0;index<rows.length;index++){
       const row=rows[index];if(!row.target)continue;
       if(stop.current||signal.aborted)break;
       const item=targetById.get(row.target);
       if(!row.valid||!item||item.format!==row.format)continue;
       update(index,{state:'running',hint:'正在发布…'});
       setStatus('正在发布 '+(success+failed+unknown+1)+' / '+matched+'：'+row.file.name);
       let data;
       try{data=await encodeFile(row.file);signal.throwIfAborted();}
       catch(error){if(signal.aborted)break;failed++;update(index,{state:'failed',hint:'读取文件失败：'+String(error?.message??error)});continue;}
       try{
         const published=await api({action:'publish',library,id:item.id,expectedVersion:item.version,
           meta:{name:item.name,category:item.category,aliases:item.aliases??[],description:item.description??''},note:note.trim()||'批量版本替换',data},signal);
         signal.throwIfAborted();success++;
         update(index,{state:'success',hint:'已发布：v'+item.version+' → v'+published.version});
       }catch(error){
         if(signal.aborted)break;
         const message=String(error?.message??error);
         if(error?.status===400){failed++;update(index,{state:'failed',hint:message});if(message.includes('目录已变化'))break;}
         else{unknown++;update(index,{state:'unknown',hint:'结果未确认，请检查历史版本：'+message});break;}
       }
     }
     if(signal.aborted)return;
     setStatus('批量完成：成功 '+success+'，失败 '+failed+'，未确认 '+unknown+'，未执行 '+(rows.length-success-failed-unknown));
   }
   return h('section',{className:'tc-card','aria-label':'批量版本替换','data-template-batch':''},
     h('h4',null,'批量版本替换'),
     h('p',{className:'tc-muted'},'选择一批新文件，按文件名匹配已注册模板，也可手动指定同格式目标。保留原分类、别名、用途和旧版本；直读文件不会被覆盖。'),
     label('选择新版模板（最多50个，每个25MiB，总计250MiB）',h('input',{type:'file',ref:picker,multiple:true,accept:'.docx,.xlsx,.pptx,.pdf,.md,.txt',disabled:busy,style:inputStyle,onChange:e=>{const files=Array.from(e.target.files??[]);void run(signal=>prepare(files,signal));}})),
     label('统一更新说明',field(note,setNote,{disabled:busy||finished,maxLength:300,placeholder:'例如：2027年统一模板修订'})),
     h('div',{role:'status','aria-live':'polite',className:'tc-status'},status),
     rows.length?h('div',{className:'tc-toolbar'},h('strong',null,'待核对 '+rows.length+' 项'),h('span',{className:'tc-pill'},'已选择 '+matched),h('span',{className:'tc-pill'},'跳过 '+(rows.length-matched))):null,
     duplicate?h('p',{role:'alert'},'同一个目标被多个文件选择，请调整映射后再发布。'):null,
     rows.length?h('div',{className:'tc-batch-list'},...rows.map((row,index)=>{
       const item=targetById.get(row.target),clash=row.target&&counts.get(row.target)>1;
       const options=targets.filter(target=>target.format===row.format);
       return h('article',{key:index,className:'tc-batch-row','data-state':row.state},
         h('div',null,h('strong',null,row.file.name),h('div',{className:'tc-muted'},(row.file.size/1024).toFixed(1)+' KiB')),
         h('div',null,h('select',{value:row.target,'aria-label':'目标模板 '+row.file.name+' '+(index+1),disabled:busy||finished||!row.valid,style:inputStyle,onChange:e=>update(index,{target:e.target.value})},
           h('option',{value:''},'不替换 / 跳过'),...options.map(target=>h('option',{key:target.id,value:target.id},target.category+' / '+target.name+' · v'+target.version+' · '+target.id.slice(-6)))),
           item?h('div',{className:'tc-muted'},'当前 v'+item.version+' → 计划 v'+(item.version+1)):null,
           h('div',{className:'tc-result tc-muted'},clash?'目标重复，请调整':row.state==='pending'&&!finished?(row.target?'已匹配，待发布':row.hint):row.state==='pending'?'未执行':row.hint)));
     })):null,
     h('div',{className:'tc-batch-actions'},
       button('确认批量发布',()=>run(execute),busy||finished||duplicate||!matched,{className:'tc-primary'}),
       busy&&finished?button('停止后续',()=>{stop.current=true;setStatus('正在完成当前项，之后停止。');}):null,
       button('清空 / 重新选择',()=>{setRows([]);setTargets([]);setLibrary('');setNote('');setStatus('');setFinished(false);if(picker.current)picker.current.value='';},busy)),
     h('p',{className:'tc-muted'},'批量更新逐项解析校验；占位符变化或已有空白区域映射的模板需在编辑页单独确认。失败不覆盖旧版本。若连接中断，先核对历史再重试。')
   );
 }

 function apply(ctx){
   const form=ctx.configForms.get('template-center');
   function Page({view}){
     const snapshot=useSyncExternalStore(l=>form.subscribe(l),()=>form.getSnapshot());
     const [tab,setTab]=useState('manage'),[locked,setLocked]=useState(false);
     if(view==='summary')return '企业模板管理与运行配置';
     return h('div',{'data-template-center-page':''},
       h('style',null,styles),
       h('header',{className:'tc-header'},h('div',null,h('h3',null,'企业模板中心'),h('p',{className:'tc-muted'},'统一维护企业模板、版本与运行环境')),h('span',{className:'tc-pill'},'本地管理 · 离线可用')),
       h('nav',{className:'tc-nav','aria-label':'企业模板中心导航'},
         button('模板管理',()=>setTab('manage'),locked,{'aria-pressed':tab==='manage'}),
         button('批量替换',()=>setTab('batch'),locked,{'aria-pressed':tab==='batch'}),
         button('运行配置',()=>setTab('config'),locked,{'aria-pressed':tab==='config'})),
       tab==='manage'?h(Library,{key:snapshot.revision??'unavailable'}):tab==='batch'?h(Batch,{onBusy:setLocked}):
       snapshot.status==='ready'?h(Settings,{key:snapshot.revision,form,snapshot}):h('p',{role:'status'},'宿主配置暂不可用，请检查插件启用状态。'));
   }
   ctx.effect(()=>ctx.locale.register('templateCenter',{zh:{},en:{}}));
   // Register even when the configuration namespace is unavailable, so the
   // management entry can report its own transport/configuration error.
   ctx.slots.inject('plugins.bundle.config',()=>ctx.slots.register({name:'plugins.bundle.config',key:'dsh-template-center',locale:'templateCenter'},Page));
 }
 return {name:'template-center-client',inject:['configForms','slots','locale'],apply};
}});
