const test=require('node:test');
const assert=require('node:assert/strict');
const core=require('../assets/js/tavern-core.js');
const tools=require('../assets/js/story-tools.js');
const call=(name,args='{}')=>({id:'first',type:'function',function:{name,arguments:args}});
const toolResponse=entry=>Response.json({choices:[{message:{tool_calls:[entry]},finish_reason:'tool_calls'}]});

function run(fetcher,stream=false,controller=new AbortController(),available=3000){
  const coreStub={...core,request:(api,messages,options,onChunk)=>core.request(api,messages,options,onChunk,fetcher)};
  const prepared={result:{messages:[{role:'user',content:'查看'}],budget:{available}}};
  const data=tools.snapshot({name:'云舟',inventory:[{name:'火石',qty:2,hidden:'未解锁'}]},{});
  const options={tools:tools.definitions,signal:controller.signal};
  return tools.generate(coreStub,{url:'https://example.invalid/v1',model:'test'},prepared,options,data,stream?()=>{}:null);
}
test('fragmented SSE tools return only final content, with the matching tool id and public fields',async()=>{
  const calls=[];
  const text=await run(async(url,init)=>{
    const body=JSON.parse(init.body);calls.push(body);
    const rows=calls.length===1?[
      {delta:{content:'临时文本',tool_calls:[{index:0,id:'bag',function:{name:'list_',arguments:'{'}}]}},
      {delta:{tool_calls:[{index:0,function:{name:'inventory',arguments:'}'}}]}},
      {delta:{},finish_reason:'tool_calls'}
    ]:[{delta:{content:'只有正文'},finish_reason:'stop'}];
    return new Response(rows.map(row=>'data: '+JSON.stringify({choices:[row]})+'\n\n').join('')+'data: [DONE]\n\n',{headers:{'content-type':'text/event-stream'}});
  },true);
  assert.equal(text,'只有正文');assert.equal(calls.length,2);
  const result=calls[1].messages.at(-1);
  assert.equal(result.tool_call_id,'bag');assert.match(result.content,/火石/);assert.doesNotMatch(result.content,/未解锁/);
  assert.equal(JSON.parse(result.content).items[0].quantity,'2');
});
test('unapproved names, malformed arguments, repeats and excess budget stop tool requests',async()=>{
  await assert.rejects(run(async()=>toolResponse(call('not_available'))),/未知工具/);
  await assert.rejects(run(async()=>toolResponse(call('list_inventory','{"field":1}'))),/额外参数/);
  await assert.rejects(run(async()=>toolResponse(call('list_inventory'))),/重复调用/);
  await assert.rejects(run(async()=>toolResponse(call('list_inventory')),false,undefined,1),/超出上下文/);
  const controller=new AbortController();
  await assert.rejects(run(async()=>{controller.abort();return toolResponse(call('list_inventory'));},false,controller),{name:'AbortError'});
});
