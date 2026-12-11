// Reports contain hashes, counts, and limitations, never submitted field values.
import {createHash} from 'node:crypto';
const hash=b=>createHash('sha256').update(b).digest('hex');
export function buildQuality({item,source,output,templateSha,mode,fieldCount,renderer,fontStatus}){
 if(!Buffer.isBuffer(output)||output.length>25*1024*1024||hash(source)!==templateSha)throw Error('生成质量校验失败：文件或模板摘要无效');
 const warnings=[];
 let status,validation;
 if(mode==='copy'){
  if(!output.equals(source))throw Error('原样复制完整性校验失败');
  status='byte_copy_verified';validation={kind:'byte_copy',status:'byte_copy_verified',byte_identical:true};
  warnings.push({code:'copy_not_scanned',message:'仅验证逐字节复制，不代表已解析或扫描恶意内容；只使用可信模板。'});
 }else{
  if(!renderer||renderer.status!=='structural_pass'||renderer.field_count!==fieldCount)throw Error('生成质量校验失败：缺少匹配的结构验证结果');
  status='structural_pass';validation=renderer;
  if(mode==='derive'){
   if(!renderer.derive||renderer.protected_markup_preserved!==true||renderer.approved_regions!==fieldCount)throw Error('派生文档保护性校验失败');
   warnings.push({code:'derive_review_retained_content',message:'已审核区域全部显式替换，其他区域保留原样；请核对未映射的历史业务内容和实际分页。'});
   if(renderer.retained_source_regions)warnings.push({code:'derive_identical_region_text',count:renderer.retained_source_regions,message:'部分审核区域的新值与原值相同，请确认并非残留旧内容。'});
  }
  if(item.format==='xlsx'){
   if(renderer.formula_definitions_preserved)warnings.push({code:'formula_results_not_evaluated',message:'原公式定义已保留；未在插件内计算或核对公式结果及缓存。请在 Office/WPS 重算。'});
   if(renderer.recalculation_requested)warnings.push({code:'recalculation_on_open',message:'已写入打开时重算请求，仍需实际应用程序完成重算。'});
  }
  if(item.format==='pptx')for(const warning of renderer.layout_warnings??[])warnings.push({code:warning.code,location:warning.location,message:warning.code==='possible_text_overflow'?'文字可能超出形状，须实际打开检查。':'无法确定继承的布局大小，须人工检查。'});
  if(['docx','xlsx','pptx','pdf'].includes(item.format))warnings.push({code:'visual_review_required',message:'结构验证不是页面视觉验收；请在实际 Office/WPS/PDF 阅读器检查排版、字体、分页及显示。'});
 }
 if(fontStatus){
   const missing=fontStatus.requiredFonts.filter(f=>f.installed===false).map(f=>f.family);
   if(missing.length)warnings.push({code:'font_not_detected',families:missing,message:'声明字体未在本机字体清单中匹配；可能发生替换，实际渲染器选用情况未验证。'});
   if(fontStatus.fontDetection?.status!=='detected'||fontStatus.fontDetection?.unresolved)warnings.push({code:'font_inventory_incomplete',message:'字体探测或继承解析不完整，不能据此确认版式。'});
 }
 return {schema:1,status,template_id:item.id,template_version:item.version??null,template_sha256:templateSha,format:item.format,mode,output_sha256:hash(output),output_bytes:output.length,submitted_field_count:fieldCount,validation,...(fontStatus??{}),visual_review_required:['docx','xlsx','pptx','pdf'].includes(item.format),business_review_required:true,warnings,created_at:new Date().toISOString()};
}
