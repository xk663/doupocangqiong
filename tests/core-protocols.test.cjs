const {test} = require('node:test');
const assert = require('node:assert/strict');
const core = require('../assets/js/tavern-core.js');
const settings = require('../assets/js/api-settings.js');
const probe = require('../assets/js/model-probe-core.js');

const turns = [{role:'system',content:'规则一'},{role:'user',content:'开始'},{role:'system',content:'规则二'}];
const responses = text => ({status:'completed',output:[{type:'message',content:[{type:'output_text',text}]}]});
const anthropic = text => ({stop_reason:'end_turn',content:[{type:'thinking',thinking:'隐藏'},{type:'text',text}]});
const samples = {
  responses:{suffix:'responses', reply:responses, events:[
    {type:'response.output_text.delta',delta:'山'},
    {type:'response.output_text.delta',delta:'水'},
    {type:'response.completed',response:responses('山水')}
  ]},
  anthropic:{suffix:'messages', reply:anthropic, events:[
    {type:'message_start',message:{model:'example'}},
    {type:'content_block_delta',delta:{type:'thinking_delta',thinking:'隐藏'}},
    {type:'content_block_delta',delta:{type:'text_delta',text:'山'}},
    {type:'content_block_delta',delta:{type:'text_delta',text:'水'}},
    {type:'message_delta',delta:{stop_reason:'end_turn'}},
    {type:'message_stop'}
  ]}
};

function stream(events) {
  const payload = events.map(event=>`event: ${event.type}\r\ndata: ${JSON.stringify(event)}\r\n\r\n`).join('');
  const bytes = new TextEncoder().encode(payload);
  return new Response(new ReadableStream({start(controller){
    for(let offset=0;offset<bytes.length;offset+=7)controller.enqueue(bytes.slice(offset,offset+7));
    controller.close();
  }}),{headers:{'Content-Type':'text/event-stream'}});
}

for(const [backend,sample] of Object.entries(samples)) {
  const api={id:'mock',url:'https://example.invalid/v1',model:'example',apiKey:'dummy',backend};
  test(`${backend} uses its own model list, URL, auth and JSON protocol`, async()=>{
    const expected=api.url+'/'+sample.suffix;
    for(const base of [api.url,expected,api.url+'/models',api.url+'/chat/completions','https://example.invalid']) {
      assert.equal(core.endpoint(base,backend),expected);
      assert.equal(settings.modelsURL({...api,url:base}),api.url+'/models');
    }
    const content=await core.request(api,turns,{max_tokens:60,temperature:0.5,top_p:0.8},null,async(url,options)=>{
      assert.equal(url,expected);
      const body=JSON.parse(options.body);
      assert.equal(body.stream,false);
      assert.equal(body.temperature,0.5);
      if(backend==='responses') {
        assert.equal(options.headers.Authorization,'Bearer dummy');
        assert.deepEqual(body.input,turns);
        assert.equal(body.max_output_tokens,60);
        assert.equal(body.max_tokens,undefined);
        assert.equal(body.store,false);
      } else {
        assert.equal(options.headers['x-api-key'],'dummy');
        assert.equal(options.headers['anthropic-version'],'2023-06-01');
        assert.equal(options.headers.Authorization,undefined);
        assert.deepEqual(body.messages,[turns[1]]);
        assert.equal(body.system,'规则一\n\n规则二');
        assert.equal(body.max_tokens,60);
        assert.equal(body.top_p,undefined);
      }
      return Response.json(sample.reply('山水'));
    });
    assert.equal(content,'山水');
  });
  test(`${backend} accepts complete SSE text once and rejects a truncated reply`,async()=>{
    const chunks=[];
    const text=await core.request(api,turns,{},chunk=>chunks.push(chunk),async()=>stream(sample.events));
    assert.equal(text,'山水');
    assert.deepEqual(chunks,['山','水']);
    await assert.rejects(core.readStream(stream(sample.events.slice(0,-1)),backend,()=>{}),{code:'INCOMPLETE_STREAM'});
    const failed=backend==='responses'?{type:'response.incomplete'}:{type:'message_delta',delta:{stop_reason:'max_tokens'}};
    await assert.rejects(core.readStream(stream([failed]),backend,()=>{}),/未提交/);
    const tool=backend==='responses'?{type:'response.output_item.added',item:{type:'function_call'}}:{type:'content_block_start',content_block:{type:'tool_use'}};
    await assert.rejects(core.readStream(stream([tool]),backend,()=>{}),{code:'PENDING_TOOL_CALL'});
  });
  test(`${backend} probe parses the same text as chat`,async()=>{
    const result=await probe.run(api,api.model,undefined,async(url,options)=>{
      const body=JSON.parse(options.body);
      const prompt=(body.messages||body.input)[0].content;
      const [,left,operator,right]=prompt.match(/Q: (\d+) ([+-]) (\d+) = \?\nA:$/);
      const answer=String(operator==='+'?Number(left)+Number(right):Number(left)-Number(right));
      return Response.json({...sample.reply(answer),model:'reported-model'});
    });
    assert.equal(result.status,'operational');
    assert.equal(result.audit.observedModel,'reported-model');
  });
}

test('an unsupported API type cannot silently issue Chat Completions',()=>{
  assert.throws(()=>core.endpoint('https://example.invalid/v1','unknown'),/不支持/);
});
