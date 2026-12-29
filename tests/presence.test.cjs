'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {createMonitor, retryDelay, beijingTime, shiftDay, weekEnding} = require('../assets/js/presence.js');
const flush = () => new Promise(resolve => setImmediate(resolve));

test('history uses Beijing time and leaves missing days blank, including leap days and year boundaries', () => {
  assert.equal(beijingTime(Date.parse('2026-12-31T16:00:00Z')), '2027-01-01 00:00');
  assert.equal(shiftDay('2028-03-01',-1),'2028-02-29');
  assert.equal(shiftDay('2027-01-01',-1),'2026-12-31');
  const report={date:'2027-01-02',since:'2026-12-31',days:[{date:'2027-01-02',active:1},{date:'2026-12-31',active:2}]};
  assert.deepEqual(weekEnding(report), [report.days[0],{date:'2027-01-01'},report.days[1]]);
  assert.equal(weekEnding({...report,since:'2026-12-01'}).length,7);
  assert.deepEqual(weekEnding({...report,since:null}),[]);
});

function fixture() {
  let clock = 0, seq = 0;
  const jobs = new Map(), calls = [], arrivals = [];
  const f = {writer:true, home:true, visible:true, connected:true, generating:false, online:1, calls, arrivals};
  f.respond = () => Response.json({online:f.online, asOf:clock, nextHeartbeatSeconds:30});
  const monitor = createMonitor({
    ready:()=>f.writer, visible:()=>f.visible, connected:()=>f.connected,
    generating:()=>f.generating, onTitle:()=>f.home, random:()=>0.5, now:()=>clock,
    later:(fn,ms)=>{jobs.set(++seq,{at:clock+ms,fn});return seq;}, cancel:id=>jobs.delete(id),
    paint(status,sample,age,arrival){ f.status=status; f.age=age; if(arrival) arrivals.push(clock); },
    request(path,options){
      calls.push({path,options,at:clock});
      return f.respond(options.signal);
    }
  });
  f.change = async state => {Object.assign(f,state); monitor.update(); await flush();};
  f.activity = async () => {monitor.interact(); await flush();};
  f.advance = async ms => {
    const stop=clock+ms;
    for(let n=0; n<2000; n++) {
      const [id,next]=[...jobs].sort((a,b)=>a[1].at-b[1].at)[0] || [];
      if(!next || next.at>stop){clock=stop;return;}
      jobs.delete(id);
      clock=next.at;
      next.fn();
      await flush();
    }
    assert.fail('timer loop');
  };
  return f;
}

test('foreground writer starts after boot, heartbeat has no body, switching views never stops counting',async()=>{
  const f=fixture();
  await f.change({writer:false});
  await f.advance(60_000);
  assert.equal(f.calls.length,0);
  await f.change({writer:true});
  const {path,options}=f.calls[0];
  assert.equal(path,'/api/presence/heartbeat');
  assert.equal(options.method,'POST');
  assert.equal(options.body,undefined);
  assert.equal(options.headers,undefined);
  assert.equal(options.mode,'same-origin');
  assert.equal(options.credentials,'same-origin');
  assert.equal(options.referrerPolicy,'same-origin');
  assert.equal(options.cache,'no-store');
  await f.change({home:false});
  await f.advance(30_000);
  await f.advance(3000);
  await f.change({home:true});
  await f.change({home:true});
  assert.deepEqual(f.calls.map(c=>c.at),[60_000,90_000,93_000]);
  await f.change({visible:false});
  await f.advance(100_000);
  assert.equal(f.calls.length,3);
  await f.change({visible:true});
  assert.equal(f.calls.length,4);
  await f.change({writer:false});
  await f.advance(100_000);
  assert.equal(f.calls.length,4);
});

test('15 minutes of foreground reading pauses, active generation extends it, input resumes immediately',async()=>{
  const f=fixture();
  await f.change({});
  await f.advance(900_000);
  assert.equal(f.status,'idle');
  assert.equal(f.calls.length,30);
  await f.advance(90_000);
  assert.equal(f.calls.length,30);
  await f.activity();
  assert.equal(f.calls.length,31);
  assert.equal(f.status,'live');
  await f.change({generating:true});
  await f.advance(930_000);
  assert.equal(f.status,'live');
  f.generating=false;
  await f.advance(1000);
  assert.equal(f.status,'idle');
});

test('only consecutive 1 to 2 samples on title animate, excluding reconnects and stale samples',async()=>{
  const f=fixture();
  await f.change({});
  f.online=2;
  await f.advance(30_000);
  f.online=1;
  await f.advance(30_000);
  f.online=3;
  await f.advance(30_000);
  f.online=1;
  await f.advance(30_000);
  await f.change({connected:false});
  assert.equal(f.status,'recent');
  await f.change({online:2,connected:true});
  await f.change({home:false,online:1});
  await f.advance(30_000);
  await f.change({home:true,online:2});
  f.online=1;
  await f.advance(30_000);
  await f.change({visible:false});
  await f.advance(100_000);
  await f.change({online:2,visible:true});
  assert.deepEqual(f.arrivals,[30_000]);
});

test('temporary errors respect Retry-After even across visibility changes and expire the last success',async()=>{
  const f=fixture();
  await f.change({});
  f.respond=()=>new Response(null,{status:429,headers:{'Retry-After':'130'}});
  await f.advance(30_000);
  assert.equal(f.status,'recent');
  await f.change({visible:false});
  await f.change({visible:true});
  await f.advance(59_999);
  assert.equal(f.status,'recent');
  await f.advance(1);
  assert.equal(f.status,'lost');
  await f.advance(69_999);
  assert.equal(f.calls.length,2);
  f.respond=()=>Response.json({online:2,asOf:160_000,nextHeartbeatSeconds:30});
  await f.advance(1);
  assert.equal(f.status,'live');
  assert.deepEqual(f.arrivals,[]);
  assert.equal(retryDelay(new Date(20_000).toUTCString(),5000),15_000);
});

test('timeouts, invalid zero and server errors back off without overlapping, hidden tabs abort',async()=>{
  const f=fixture();
  f.respond=signal=>new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(Error('cancelled'))));
  await f.change({});
  await f.change({});
  await f.advance(9000);
  assert.equal(f.calls.length,1);
  await f.advance(1000);
  assert.equal(f.status,'lost');
  await f.advance(5000);
  assert.equal(f.calls.length,2);
  await f.change({visible:false});
  assert.ok(f.calls.at(-1).options.signal.aborted);
  f.respond=()=>Response.json({online:0,asOf:20_000,nextHeartbeatSeconds:30});
  await f.change({visible:true});
  assert.equal(f.status,'lost');
  f.respond=()=>new Response(null,{status:503});
  await f.advance(10_000);
  assert.equal(f.status,'lost');
  assert.equal(f.calls.length,4);
});

test('an unrecognized 403 retries without telling a signed-in player to log in',async()=>{
  const f=fixture();
  const ok=f.respond;
  f.respond=()=>new Response('Gateway unavailable',{status:403});
  await f.change({});
  assert.equal(f.status,'lost');
  f.respond=ok;
  await f.advance(5000);
  assert.equal(f.status,'live');
});

test('authorization loss or disabling the feature stops all heartbeats on already open pages',async()=>{
  for(const status of [401,403,404,410]) {
    const f=fixture();
    await f.change({});
    f.respond=()=>Response.json({error:'Authorization required'},{status});
    await f.advance(30_000);
    await f.change({connected:false});
    await f.change({connected:true});
    await f.advance(950_000);
    await f.activity();
    assert.equal(f.calls.length,2);
    assert.equal(f.status,status<404?'expired':'disabled');
  }
});
