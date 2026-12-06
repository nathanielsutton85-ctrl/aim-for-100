// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {createPlanner} from '../scene-planner.mjs';
import {legalPage} from '../legal.mjs';
import {samples,validateProject} from '../lessons.mjs';

const config={AI_ORIGIN:'http://inference.internal:11434',AI_MODEL:'test-model'};
const scene={title:'From a fraction to a percentage',template:'worked',visual:'¼ = 25%',narration:'Multiply a fraction by one hundred to write it as a percentage.',items:['Start with one quarter','Multiply by one hundred','The result is 25%']};
const input={...samples.en,grade:'8',mode:'agrentum1',lang:'en'};
const response=items=>Response.json({message:{content:JSON.stringify({title:'Percentages',scenes:items})}});

test('the configured model supplies the editable rendered scene data',async()=>{
  const service=createPlanner(config,async(url,request)=>{
    assert.equal(url.href,'http://inference.internal:11434/api/chat');
    assert.equal(request.redirect,'error');
    const body=JSON.parse(request.body);
    assert.equal(body.model,'test-model');
    assert.equal(body.stream,false);
    assert.ok(body.format.properties.scenes.items.properties.items);
    const given=JSON.parse(body.messages[1].content);
    assert.equal(given.notes,samples.en.notes);
    assert.equal(given.maximumSeconds,40);
    assert.equal(given.language,'en');
    assert.equal(Object.hasOwn(given,'email'),false);
    return response([scene]);
  });
  const result=await service.create(input);
  assert.equal(result.source,'ai');
  assert.deepEqual(validateProject(result).scenes,[scene]);
});
test('Workers AI uses the fixed endpoint, structured request and the same scene validation',async()=>{
  const cloud={AI_CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32),AI_CLOUDFLARE_TOKEN:'test-token',AI_MODEL:'@cf/qwen/qwen3.8-27b'};
  const reply={title:'Percentages',scenes:[scene]};
  const completion=value=>Response.json({choices:[{message:{content:JSON.stringify(value)}}]});
  const planner=createPlanner(cloud,async(url,options)=>{
    assert.equal(url.href,'https://api.cloudflare.com/client/v4/accounts/'+cloud.AI_CLOUDFLARE_ACCOUNT_ID+'/ai/v1/chat/completions');
    assert.equal(options.headers.Authorization,'Bearer test-token');
    const body=JSON.parse(options.body);
    assert.equal(body.model,cloud.AI_MODEL);
    assert.equal(body.response_format.type,'json_schema');
    assert.equal(body.response_format.json_schema.schema.properties.scenes.items.properties.items.maxItems,4);
    return completion(reply);
  });
  const project=await planner.create(input);
  assert.deepEqual(project.scenes,[scene]);
  await assert.rejects(createPlanner(cloud,async()=>new Response('',{status:429})).create(input),{code:'plannerBusy'});
  await assert.rejects(createPlanner(cloud,async()=>completion({...reply,scenes:[{...scene,template:'shell'}]})).create(input),{code:'plannerInvalid'});
  assert.throws(()=>createPlanner({...cloud,AI_ORIGIN:'https://example.test'}),/without AI_ORIGIN/);
});
test('rejects invalid templates, overlong narration and labels from inference',async()=>{
  for(const bad of [{...scene,template:'run-command'},{...scene,items:['one','one']},
    {...scene,items:['word','A'.repeat(35)]},{...scene,template:'comparison'},
    {...scene,narration:'word '.repeat(85)}]){
    await assert.rejects(createPlanner(config,async()=>response([bad])).create(input),{code:'plannerInvalid'});
  }
  await assert.rejects(createPlanner(config,async()=>response([scene])).create({...input,lang:'he'}),{code:'plannerInvalid'});
  await assert.rejects(createPlanner(config,async()=>new Response('',{status:503})).create(input),{code:'plannerUnavailable'});
});
test('unconfigured planner retains all four offline example drafts',async()=>{
  const service=createPlanner({});
  for(const [lang,sample] of Object.entries(samples)){
    const result=await service.create({...input,...sample,lang});
    assert.equal(result.source,'notes');
    assert.equal(result.scenes[0].items.length,2);
    assert.doesNotThrow(()=>validateProject(result));
  }
});
test('legal page renders all draft sections with safe, configured contact links',()=>{
  const policies=readFileSync(new URL('../POLICIES.md',import.meta.url),'utf8');
  const page=legalPage(policies,'support@example.test');
  for(const section of ['terms','privacy','billing','acceptable-use','copyright','accessibility','ai','cookies','contact'])
    assert.match(page,new RegExp('id="'+section+'"'));
  assert.match(page,/mailto:support@example.test/);
  assert.doesNotMatch(legalPage(policies,'bad"@example.test'),/mailto:/);
  assert.doesNotMatch(legalPage(policies+'\n\n<script>test</script>'),/<script>/);
});
