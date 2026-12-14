import {test} from 'node:test';
import assert from 'node:assert/strict';
import {apply} from '../index.js';

test('M3 template_verify is registered with explicit source-bound policy contract',async()=>{
 const tools=[];
 apply({tools:{register(tool){tools.push(tool);}}},{});
 const tool=tools.find(x=>x.name==='template_verify');
 assert(tool,'template_verify must be registered as a real DSH tool');
 assert.match(tool.description,/administrator-reviewed/);
 assert.equal(tool.parameters.properties.policy.type,'object');
 assert(tool.parameters.required.includes('id'));
 assert(tool.parameters.required.includes('sha256'));
 assert(tool.parameters.required.includes('version'));
 assert(tool.parameters.required.includes('outputPath'));
 assert(tool.parameters.required.includes('policy'));
 await assert.rejects(tool.execute({}),/参数无效/);
 await assert.rejects(tool.execute({id:'x',sha256:'x',version:1,outputPath:'/tmp/output.pdf'}),/参数无效/);
 await assert.rejects(tool.execute({id:'x',sha256:'x',version:'1',outputPath:'/tmp/output.pdf',policy:{}}),/参数无效/);
});
