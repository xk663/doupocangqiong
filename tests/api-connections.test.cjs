const {test} = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const apiSettings = require('../assets/js/api-settings.js');
const chat = require('../assets/js/tavern-core.js');
const probe = require('../assets/js/model-probe-core.js');

function answer(text) {
  const [,a,op,b] = text.match(/Q: (\d+) ([+-]) (\d+) = \?\nA:$/);
  return String(op === '+' ? +a + +b : +a - +b);
}

// Exercise real HTTP serialization and split SSE packets without a provider or an API key.
test('self-hosted OpenAI prefix, listing, probe and chat work together over HTTP', async t => {
  const calls = [];
  const server = http.createServer(async (req,res) => {
    let json = '';
    for await (const chunk of req) json += chunk;
    const body = json && JSON.parse(json);
    calls.push([req.method,req.url,req.headers.authorization,body?.stream]);
    if (req.method === 'GET') {
      res.writeHead(200,{'Content-Type':'application/json'});
      return res.end(JSON.stringify({data:[{id:'demo'}]}));
    }
    const prompt = body.messages[0].content;
    const content = prompt.startsWith('Calculate') ? answer(prompt) : '回到城中';
    if (!body.stream) {
      res.writeHead(200,{'Content-Type':'application/json'});
      return res.end(JSON.stringify({model:'demo',choices:[{message:{content},finish_reason:'stop'}]}));
    }
    res.writeHead(200,{'Content-Type':'text/event-stream'});
    res.write('data: {"model":"demo","choices":[');
    setImmediate(()=>res.end(JSON.stringify({delta:{content}})+']}\n\ndata: [DONE]\n\n'));
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const api = {backend:'openai',model:'demo',apiKey:'test-only',url:`http://127.0.0.1:${server.address().port}/custom/v1/models/?region=local`};
  assert.deepEqual(await apiSettings.fetchModels(api),['demo']);
  assert.equal((await probe.run(api,api.model)).status,'operational');
  const result = await probe.runStream(api,api.model);
  assert.equal(result.status,'operational');
  assert.equal(result.format,'SSE');
  assert.ok(Number.isFinite(result.firstTextMs));
  assert.equal(result.audit.status,'match');
  assert.equal(await chat.request(api,[{role:'user',content:'继续'}],{},()=>{}),'回到城中');
  assert.deepEqual(calls,[['GET','/custom/v1/models?region=local','Bearer test-only',undefined],
    ...[false,true,true].map(stream=>['POST','/custom/v1/chat/completions?region=local','Bearer test-only',stream])]);
});

test('authenticated local services use the same headers for listing, probe and generation',async()=>{
  for (const [backend,list,path] of [['ollama','api/tags','api/chat'],['kobold','api/v1/model','api/v1/generate']]) {
    const prefix='https://gateway.invalid/tenant/';
    const api={backend,url:prefix+list,model:'local',key:'example'};
    const calls=[];
    const fetcher=async(url,init)=>{
      calls.push(url);
      assert.equal(init.headers.Authorization,'Bearer example');
      return Response.json({models:['local'],message:{content:'ok'},results:[{text:'ok'}],done:true});
    };
    await apiSettings.fetchModels(api,fetcher);
    await probe.run(api,'local',null,fetcher);
    assert.equal(await chat.request(api,[],{},null,fetcher),'ok');
    assert.deepEqual(calls,[prefix+list,prefix+path,prefix+path]);
    assert.deepEqual(chat.authHeaders({backend}),{});
  }
});

test('stream probe distinguishes JSON fallback, Gemini SSE, Ollama NDJSON, HTTP errors and interrupted streams',async()=>{
  for (const [backend,format] of [['openai','JSON'],['gemini','SSE'],['ollama','NDJSON']]) {
    const api={backend,url:'https://example.invalid',model:'demo'};
    const check=await probe.runStream(api,api.model,null,async(url,init)=>{
      const body=JSON.parse(init.body);
      const text=answer(body.contents?.[0].parts[0].text || body.messages[0].content);
      if(backend==='gemini'){
        assert.match(url,/:streamGenerateContent\?alt=sse$/);
        return new Response('data: '+JSON.stringify({candidates:[{content:{parts:[{text}]},finishReason:'STOP'}]})+'\n\n');
      }
      assert.equal(body.stream,true);
      if(backend==='ollama')return new Response(JSON.stringify({message:{content:text},done:true})+'\n');
      return Response.json({choices:[{message:{content:text},finish_reason:'stop'}]});
    });
    assert.equal(check.status,'operational');
    assert.equal(check.format,format);
  }
  const api={url:'https://example.invalid',model:'demo'};
  const denied=await probe.runStream(api,api.model,null,async()=>new Response('private error',{status:401}));
  assert.equal(denied.http,401);
  assert.doesNotMatch(JSON.stringify(denied),/private/);
  await assert.rejects(probe.runStream(api,api.model,null,async()=>new Response('data: {"choices":[{"delta":{"content":"1"}}]}\n\n')),/结束标记/);
});

test('pending function calls cannot be mistaken for a complete game turn',async()=>{
  const call={name:'lookup',arguments:'{}'};
  for(const [backend,data] of [
    ['openai',{choices:[{message:{content:'临时',tool_calls:[{function:call}]},finish_reason:'stop'}]}],
    ['openai',{choices:[{message:{content:null},finish_reason:'tool_calls'}]}],
    ['openai',{choices:[{message:{content:'临时',function_call:call}}]}],
    ['gemini',{candidates:[{content:{parts:[{text:'临时'},{functionCall:{name:'lookup',args:{}}}]},finishReason:'STOP'}]}],
    ['ollama',{message:{content:'临时',tool_calls:[{function:call}]},done:true}]
  ]){
    const api={backend,url:'https://example.invalid',model:'demo'};
    await assert.rejects(chat.request(api,[],{},null,async()=>Response.json(data)),/函数调用/);
  }
  const stream=new Response('data: {"choices":[{"delta":{"tool_calls":[{"index":0}]}}]}\n\ndata: [DONE]\n\n');
  await assert.rejects(chat.readStream(stream,'openai'),/函数调用/);
});
