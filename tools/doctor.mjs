import {health} from '../src/health.js';
const [templateDir,outputDir,pythonPath]=process.argv.slice(2);
if(!templateDir||!outputDir){console.error('Usage: doctor.mjs TEMPLATE_DIR OUTPUT_DIR [DEV_PYTHON_EXECUTABLE]');process.exitCode=1;}
else{const result=await health({templateDir,outputDir,pythonPath});console.log(JSON.stringify(result,null,2));if(!result.office_ready)process.exitCode=1;}
