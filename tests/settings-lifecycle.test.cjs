const {appSource}=require('./helpers/app-source.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

function setup(){
  const nodes=[],timers=[],frames=[],events={};
  let upperDialog=false,upperModal=false;
  function node(id,className,parent){
    const classes=new Set(className.split(' '));
    const el={id,parent,connected:true,classes,classList:{add:name=>classes.add(name),remove:name=>classes.delete(name),contains:name=>classes.has(name)},remove(){this.connected=false;for(const child of nodes.filter(n=>n.parent===this))child.remove();}};
    Object.assign(el,{querySelector:()=>null,setAttribute(){},focus(){},contains:()=>false});
    nodes.push(el);return el;
  }
  const document={
    querySelectorAll(selector){
      if(selector==='.modal-overlay:not([inert])'&&upperModal)return [{id:'modal-test'}];
      return [];
    },
    querySelector(selector){
      if(selector==='dialog[open]')return upperDialog?{}:null;
      if(selector==='.modal-overlay.show')return upperModal?{}:null;
      return nodes.find(n=>n.connected&&n.classes.has(selector.slice(1)))||null;
    },
    getElementById:id=>nodes.find(n=>n.connected&&n.id===id)||null,
    addEventListener:(name,fn)=>{events[name]=fn;},
    body:{insertAdjacentHTML(position,html){
      assert.equal(position,'beforeend');assert.match(html,/id="settings-panel"/);
      node('settings-overlay','settings-overlay show');
      const panel=node('settings-panel','settings-panel show');
      node('settings-body','settings-content-body',panel);
    }}
  };
  const sandbox={document,settingsActiveTab:'core',settingsTabLabels:{core:'核心'},settingsTabIcons:{},settingsTabShortLabels:{core:'核心'},requestAnimationFrame:fn=>frames.push(fn),setTimeout:(fn,ms)=>{timers.push({fn,ms});},renderSettingsTab(){document.getElementById('settings-body').rendered=true;}};
  const source=appSource();
  const start=source.indexOf('function openSettings()'),end=source.indexOf('function switchSettingsTab(',start);
  const focus=source.slice(source.indexOf('var ModalFocus ='),source.indexOf('function showModal(content)'));
  assert.ok(start>0&&end>start&&focus);
  sandbox.closeModal=()=>{};
  vm.createContext(sandbox);
  vm.runInContext(focus+source.slice(start,end),sandbox);
  return {open:sandbox.openSettings,close:sandbox.closeSettings,escape:event=>events.keydown({key:'Escape',preventDefault(){},...event}),nodes,document,timers,
    flushFrames(){while(frames.length)frames.shift()();},
    flushTimers(){while(timers.length)timers.shift().fn();},
    count:id=>nodes.filter(n=>n.connected&&n.id===id).length,
    upper(kind,on){if(kind==='dialog')upperDialog=on;else upperModal=on;}};
}

test('opening settings repeatedly keeps one panel and renders the current body',()=>{
  const s=setup();s.open();s.flushFrames();const first=s.document.getElementById('settings-panel');
  s.open();s.flushFrames();
  assert.equal(first.connected,false);
  for(const id of ['settings-overlay','settings-panel','settings-body'])assert.equal(s.count(id),1);
  assert.equal(s.document.getElementById('settings-body').rendered,true);
  s.close();s.flushTimers();
  for(const id of ['settings-overlay','settings-panel','settings-body'])assert.equal(s.count(id),0);
});

test('reopening during the close animation survives the old removal timer',()=>{
  const s=setup();s.open();s.flushFrames();const old=s.document.getElementById('settings-panel');
  s.close();assert.equal(s.timers[0].ms,350);s.open();s.flushFrames();
  const current=s.document.getElementById('settings-panel');
  assert.notEqual(current,old);s.flushTimers();
  assert.equal(current.connected,true);assert.equal(current.classList.contains('show'),true);
  assert.equal(s.count('settings-panel'),1);assert.equal(s.count('settings-overlay'),1);
  s.close();s.flushTimers();assert.equal(s.count('settings-panel'),0);assert.equal(s.count('settings-overlay'),0);
});

test('Escape used by an input method leaves settings open and ordinary Escape closes it',()=>{
  const s=setup();s.open();s.flushFrames();const panel=s.document.getElementById('settings-panel');
  for(const event of [{isComposing:true},{keyCode:229},{defaultPrevented:true}]){s.escape(event);assert.equal(panel.classList.contains('show'),true);assert.equal(s.timers.length,0);}
  s.escape({});assert.equal(panel.classList.contains('show'),false);s.flushTimers();assert.equal(s.count('settings-panel'),0);
});

for(const kind of ['dialog','modal'])test('Escape in an upper '+kind+' keeps the underlying settings open',()=>{
  const s=setup();s.open();s.flushFrames();const panel=s.document.getElementById('settings-panel');
  s.upper(kind,true);s.escape({});assert.equal(panel.classList.contains('show'),true);assert.equal(s.timers.length,0);
  s.upper(kind,false);s.escape({});assert.equal(panel.classList.contains('show'),false);
});
