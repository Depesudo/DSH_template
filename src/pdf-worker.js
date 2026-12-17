import {parentPort,workerData} from 'node:worker_threads';
import {createHash} from 'node:crypto';
import {PDFDocument,PDFName,PDFDict,PDFArray,PDFStream,PDFTextField,PDFCheckBox,PDFDropdown,PDFRadioGroup,PDFOptionList,PDFSignature,StandardFonts} from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
const max=25*1024*1024;
const fieldId=(name,kind)=>'pdf#field:'+createHash('sha256').update(kind+'\0'+name).digest('hex');
const forbiddenKeys=new Set(['/AA','/JS','/OpenAction','/EmbeddedFiles','/RichMediaContent','/ByteRange','/XFA','/Launch']);
const forbiddenNames=new Set(['/Sig','/JavaScript','/Launch','/RichMedia','/EmbeddedFile','/GoToR','/SubmitForm','/ImportData']);
function guard(doc){
 const seen=new Set();let count=0;
 function visit(x,depth=0){
  if(!x||seen.has(x))return;
  if(depth>64||++count>200000)throw Error('PDF 对象结构超限');
  seen.add(x);
  if(x instanceof PDFStream)visit(x.dict,depth+1);
  else if(x instanceof PDFDict){
   for(const [k,v] of x.entries()){
    const key=String(k),value=String(v instanceof PDFName?v:'');
    if(forbiddenKeys.has(key)||(['/Type','/S','/FT','/Subtype'].includes(key)&&forbiddenNames.has(value)))throw Error('不处理签名、XFA、脚本、外部操作或嵌入附件 PDF');
    visit(v,depth+1);
   }
  }else if(x instanceof PDFArray)for(const v of x.asArray())visit(v,depth+1);
 }
 const objects=doc.context.enumerateIndirectObjects();
 if(objects.length>30000||doc.getPageCount()>300)throw Error('PDF 页数或对象数量超限');
 for(const [,obj] of objects)visit(obj);
}
function fields(doc){
 if(!doc.catalog.get(PDFName.of('AcroForm')))return {form:null,entries:[]};
 const form=doc.getForm();
 if(form.hasXFA())throw Error('不支持 XFA 表单');
 const list=form.getFields();if(list.length>200)throw Error('PDF 表单字段数量超过200');
 const ids=new Set(),entries=[];
 for(const field of list){
  if(field instanceof PDFSignature)throw Error('不填写包含签名字段的 PDF');
  const writable=!field.isReadOnly();
  const name=field.getName();
  if(!name||name.length>300||/[\x00-\x1f\x7f]/.test(name))continue;
  let kind,options=[];
  if(field instanceof PDFTextField&&!field.isPassword()&&!field.isRichFormatted())kind='text';
  else if(field instanceof PDFCheckBox)kind='checkbox';
  else if(field instanceof PDFDropdown&&!field.isMultiselect()) {kind='choice';options=field.getOptions();}
  else if(field instanceof PDFRadioGroup){kind='radio';options=field.getOptions();}
  else if(field instanceof PDFOptionList&&!field.isMultiselect()){kind='choice';options=field.getOptions();}
  if(!kind||options.length>100||options.some(x=>typeof x!=='string'||x.length>500))continue;
  const id=fieldId(name,kind);if(ids.has(id))throw Error('重复 PDF 字段标识');ids.add(id);
  entries.push({id,name,label:name.slice(0,80),kind,options,field,writable});
 }
 return {form,entries};
}
function current(e){
 if(e.kind==='text')return e.field.getText()??'';
 if(e.kind==='checkbox')return e.field.isChecked()?'true':'false';
 const v=e.field.getSelected();return Array.isArray(v)?v.join('\0'):(v??'');
}
function publicReport(doc,entries){
 const writable=entries.filter(e=>e.writable),exposed=writable.slice(0,80);
 return {fields:[],candidates:exposed.map(({id,label,kind,options})=>({id,label,kind,options})),snippets:[],partNames:{},
  structure:[{kind:'pdf_pages',location:'pdf',text:'PDF · '+doc.getPageCount()+' 页'},...exposed.slice(0,79).map(e=>({kind:'pdf_field',location:e.id,text:e.label}))],
  preview_limited:writable.length>80,warnings:writable.length?['仅审核并填写受支持的 AcroForm 字段；静态 PDF、扫描件和签名不自动修改。中文填写可使用完整包内置字体，或指定获准嵌入的字体。']:['没有受支持的可填写表单字段，PDF 只支持原样复制；扫描件可另用本地 OCR 预览。']};
}
async function main(){
 const {mode,bytes,values,bindings,font}=workerData;
 const doc=await PDFDocument.load(bytes,{ignoreEncryption:false,updateMetadata:false,throwOnInvalidObject:true});
 guard(doc);
 const {form,entries}=fields(doc);
 if(mode==='analyze')return publicReport(doc,entries);
 if(mode!=='fill'||!form||!values||typeof values!=='object'||!bindings||typeof bindings!=='object')throw Error('PDF 请求无效');
 const available=new Map(entries.filter(e=>e.writable).slice(0,80).map(e=>[e.id,e])),selected=Object.entries(bindings);
 if(!selected.length||selected.length>80||new Set(selected.map(([,k])=>k)).size!==selected.length||Object.keys(values).length!==selected.length||selected.some(([id,k])=>!available.has(id)||!Object.hasOwn(values,k)||typeof values[k]!=='string'||values[k].length>100000))throw Error('PDF 字段绑定或数据无效');
 const original=new Map(entries.map(e=>[e.id,current(e)])),permissions=new Map(entries.map(e=>[e.id,e.writable])),expected=new Map();
 let appearanceFont,charset;
 async function getFont(){
  if(appearanceFont)return appearanceFont;
  if(font){doc.registerFontkit(fontkit);appearanceFont=await doc.embedFont(font,{subset:true});}
  else appearanceFont=await doc.embedFont(StandardFonts.Helvetica);
  charset=new Set(appearanceFont.getCharacterSet());return appearanceFont;
 }
 async function checkedFont(text){const f=await getFont();if([...text].some(ch=>!['\r','\n'].includes(ch)&&!charset.has(ch.codePointAt(0))))throw Error('所选 PDF 字体缺少字符；请配置经许可且包含所需字形的字体');return f;}
 for(const [id,key] of selected){
  const e=available.get(id),v=values[key],field=e.field;
  if(e.kind==='text'){
   if(v.length>10000||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(v)||(!field.isMultiline()&&/[\r\n]/.test(v)))throw Error('PDF 文本超限或字段不支持换行');
   const limit=field.getMaxLength();if(limit!==undefined&&v.length>limit)throw Error('PDF 字段长度超限');
   field.setText(v);field.updateAppearances(await checkedFont(v));expected.set(id,v);
  }else if(e.kind==='checkbox'){
   if(!['true','false'].includes(v))throw Error('PDF 复选框须为 true 或 false');
   if(v==='true')field.check();else field.uncheck();
   field.defaultUpdateAppearances();expected.set(id,v);
  }else{
   if(!e.options.includes(v))throw Error('PDF 选项不在模板允许范围内');
   field.select(v);
   if(e.kind==='radio')field.defaultUpdateAppearances();else field.updateAppearances(await checkedFont(v));
   expected.set(id,v);
  }
 }
 const output=await doc.save({updateFieldAppearances:false,addDefaultPage:false,useObjectStreams:false});
 if(!output.length||output.length>max)throw Error('PDF 输出超限');
 const reread=await PDFDocument.load(output,{ignoreEncryption:false,updateMetadata:false,throwOnInvalidObject:true});
 guard(reread);
 if(reread.getPageCount()!==doc.getPageCount())throw Error('PDF 页数变化');
 const afterEntries=fields(reread).entries,after=new Map(afterEntries.map(e=>[e.id,current(e)]));
 if(after.size!==original.size||afterEntries.some(e=>permissions.get(e.id)!==e.writable))throw Error('PDF 字段结构或权限变化');
 for(const [id,before] of original)if(after.get(id)!==(expected.has(id)?expected.get(id):before))throw Error('PDF 表单读回核对失败');
 return {bytes:output,report:{kind:'pdf_acroform',status:'structural_pass',field_count:expected.size,pages:reread.getPageCount(),unchanged_supported_fields:original.size-expected.size}};
}
try{parentPort.postMessage({ok:true,result:await main()});}catch(e){parentPort.postMessage({ok:false,error:String(e?.message??e).slice(0,300)});}
