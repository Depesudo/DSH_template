import {documentHealth} from './document-tools.js';
import {roots} from './core.js';

import {resolvePython} from './runtime.js';
import {fontInventory} from './fonts.js';
export {probePython} from './runtime.js';
export async function health(config={}) {
  let storage;
  try{const dirs=await roots(config);storage={ready:true,template_dir:dirs.source,output_dir:dirs.output};}catch(e){storage={ready:false,reason:e?.message??'Template and output directories are unavailable'};}
  const python=await resolvePython(config);
  let pdfReady=false;try{import.meta.resolve('pdf-lib');import.meta.resolve('@pdf-lib/fontkit');pdfReady=true;}catch{}
  const fonts=await fontInventory();
  const document_tools=await documentHealth(config);
  const pdf_text_ready=storage.ready&&python.ready&&document_tools.pdfTextPath.ready;
  return {storage,python,document_tools,pdf_text_ready,docx_layout_ready:pdf_text_ready&&document_tools.sofficePath.ready,
    preview_ready:pdf_text_ready&&document_tools.pdfCairoPath.ready,font_inventory:{status:fonts.status,source:fonts.source,detected_count:fonts.families.length},core_ready:storage.ready,office_ready:storage.ready&&python.ready,pdf_ready:storage.ready&&pdfReady,network_required:false,notes:['Plugin tools use local files and local Python only. DSH and the selected model are separate prerequisites.','PDF supports reviewed AcroForm fields; static/scanned PDFs are copy-only. Full kits include a Chinese form font. Scans without a text layer require separate OCR.']};
}
