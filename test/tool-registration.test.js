import {test} from 'node:test';
import assert from 'node:assert/strict';
import {apply} from '../index.js';

test('M3 template_verify is registered with saved-policy-by-default contract',async()=>{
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
 assert.equal(tool.parameters.required.includes('policy'),false);
 await assert.rejects(tool.execute({}),/参数无效/);
 await assert.rejects(tool.execute({id:'x',sha256:'x',version:'1',outputPath:'/tmp/output.pdf',policy:{}}),/参数无效/);
});

test('M4 template family read tools are registered read-only',async()=>{
 const tools=[];
 apply({tools:{register(tool){tools.push(tool);}}},{});
 const list=tools.find(x=>x.name==='template_family_list');
 const detail=tools.find(x=>x.name==='template_family_detail');
 assert(list&&detail);
 assert.deepEqual(detail.parameters.required,['id']);
 assert.equal(Object.keys(list.parameters.properties).length,0);
 await assert.rejects(detail.execute({}),/参数无效/);
});

test('M4.2 template_generate exposes optional family ID and revision',async()=>{
 const tools=[];
 apply({tools:{register(tool){tools.push(tool);}}},{});
 const tool=tools.find(x=>x.name==='template_generate');
 assert(tool);
 assert.equal(tool.parameters.properties.familyId.type,'string');
 assert.equal(tool.parameters.properties.familyRevision.type,'integer');
 assert.equal(tool.parameters.required.includes('familyId'),false);
 assert.equal(tool.parameters.required.includes('familyRevision'),false);
 await assert.rejects(tool.execute({id:'x',sha256:'x',familyId:'family-invalid'}),/参数无效|模板族标识无效|必须同时指定/);
});
