const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../assets/js/tavern-core.js');
const saves = require('../assets/js/save-manager.js');
const quests = require('../assets/js/story-quests.js');
const people = require('../assets/js/beauty-chronicle.js');
const failures = require('../assets/js/tavern-failure-ui.js');

test('absent, unrelated or speculative evidence stays available for review without completing a quest', () => {
  const previous = {active:[{id:'q',name:'寻药',objective:'交付药草'}]};
  for (const [quote,body] of [['你交付了药草。','你走进药铺。'],['茶水已烧开。','茶水已烧开。'],['你可能已经交付药草。','你可能已经交付药草。']]) {
    const result = quests.apply(previous,[{action:'complete',id:'q',evidence:quote}],'c',body).ledger;
    assert.equal(result.active.length,1);
    assert.equal(result.completed.length,0);
    assert.equal(result.pending[0].evidence,quote);
  }
  const quote='你已向掌柜交付药草。';
  assert.equal(quests.apply(previous,[{action:'complete',id:'q',evidence:quote}],'c',quote).ledger.completed.length,1);
});

test('an explicit denial cannot turn into trust, even when a model quotes a positive substring', () => {
  const previous={records:{彩鳞:{trust:'保持观察',events:[]}}};
  for(const [body,evidence] of [['彩鳞并不信任玩家。','彩鳞并不信任玩家。'],['彩鳞不完全信任玩家。','完全信任玩家'],['<think>彩鳞完全信任玩家。</think>她走出房间。','彩鳞完全信任玩家。']]){
    const result=people.apply(previous,JSON.stringify({characters:[{name:'彩鳞',trust:'完全信任',evidence}]}),body,null,'turn');
    assert.equal(result.records.彩鳞.trust,'保持观察');
    assert.equal(result.pending[0].value,'完全信任');
  }
});

test('endpoint credentials are rejected at dispatch and removed from exported settings and diagnostics', () => {
  const url='https://example.invalid/v1?region=cn&api-key=SYNTHETIC_SECRET&token=SYNTHETIC_TOKEN';
  assert.throws(()=>core.endpoint(url,'openai'),/Key 栏/);
  const encoded=saves.serialize({player:{},settings:{apis:[{id:'a',url,apiKey:'SYNTHETIC_HEADER'}]}});
  assert.ok(!encoded.includes('SYNTHETIC'));
  assert.ok(encoded.includes('region=cn'));
  const f=failures.create(),row=f.record({id:'r',chatId:'c',phase:'response'},Error(url));
  assert.ok(!row.message.includes('SYNTHETIC'));
});

test('malformed player fields, missing active chat and excessive nesting fail validation', () => {
  assert.throws(()=>saves.validateShape({player:{inventory:{}}}),/inventory/);
  assert.throws(()=>saves.validateShape({player:{equipment:{weapon:'sword'}}}),/equipment/);
  assert.throws(()=>saves.validateShape({player:{},tavern:{chats:[],presets:[],lorebooks:[],activeChatId:'missing'}}),/activeChatId/);
  assert.throws(()=>saves.parseBackup('['.repeat(150)+'0'+']'.repeat(150)),/嵌套/);
  assert.doesNotThrow(()=>saves.validateShape({player:{name:'旧角色'}}));
});

test('a silent primary channel times out without retry and user cancellation keeps its own cause', async () => {
  const api={url:'https://example.invalid',idleTimeoutSeconds:0.02};
  let requests=0;
  const silent=(url,opts)=>new Promise((resolve,reject)=>{requests++;opts.signal.addEventListener('abort',()=>reject(new DOMException('aborted','AbortError')));});
  await assert.rejects(core.request(api,[],{monitorIdle:true},()=>{},silent),/未返回数据/);
  const ctl=new AbortController(),run=core.request(api,[],{monitorIdle:true,signal:ctl.signal},()=>{},silent);
  ctl.abort();await assert.rejects(run,{name:'AbortError'});
  assert.equal(requests,2);
});
