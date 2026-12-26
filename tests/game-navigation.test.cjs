const {appSource}=require('./helpers/app-source.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function setup(features){
 const ids=['tavern','worldmap','studio','personnel','summary','flames','quests'],views={},buttons={},rendered=[];
 function element(active=false){const classes=new Set(active?['active']:[]);return {classes,changes:0,attrs:{},classList:{toggle(name,on){if(classes.has(name)!==on){on?classes.add(name):classes.delete(name);this.owner.changes++;}}},setAttribute(k,v){this.attrs[k]=v;},removeAttribute(k){delete this.attrs[k];}};}
 for(const id of ids){views[id]=element(id==='tavern');views[id].classList.owner=views[id];buttons[id]=element(id==='tavern');buttons[id].classList.owner=buttons[id];}buttons.tavern.attrs['aria-current']='page';
 const sandbox={document:{getElementById:id=>views[id.replace('game-view-','')],querySelector:selector=>buttons[selector.match(/data-view="([^"]+)"/)?.[1]],querySelectorAll:selector=>selector==='.game-subview'?Object.values(views):Object.values(buttons)},summaryActiveTab:'overview',renderEconomyBar(){},renderTimeDisplay(){}};
 for(const [fn,id] of [['buildTavern','tavern'],['buildWorldMap','worldmap'],['buildStudio','studio'],['buildPersonnel','personnel'],['buildPlayerSummary','summary'],['buildFlamesView','flames'],['buildQuestsView','quests']])sandbox[fn]=()=>rendered.push(id);
 const notices=[];sandbox.showToast=message=>notices.push(message);if(features)sandbox.FeatureRuntime=features;
 const source=appSource(),start=source.indexOf('var gameViewRevision ='),end=source.indexOf('\n// ==============================',start);assert.ok(start>0&&end>start);vm.createContext(sandbox);vm.runInContext(source.slice(start,end),sandbox);
 return {views,buttons,rendered,notices,switchView:sandbox.switchGameView};
}
test('view switching keeps exactly one visible view and selects its own navigation button',()=>{const s=setup();for(const id of ['worldmap','personnel','studio','summary','flames','quests','tavern']){s.switchView(id,s.buttons.worldmap);assert.deepEqual(Object.keys(s.views).filter(k=>s.views[k].classes.has('active')),[id]);assert.deepEqual(Object.keys(s.buttons).filter(k=>s.buttons[k].attrs['aria-current']==='page'),[id]);assert.deepEqual(Object.keys(s.buttons).filter(k=>s.buttons[k].classes.has('active')),[id]);assert.equal(s.rendered.at(-1),id);}});
test('clicking the current view does not restart its visibility and an unknown view cannot blank the UI',()=>{const s=setup();s.switchView('tavern',s.buttons.tavern);assert.equal(s.views.tavern.changes,0);s.switchView('missing');assert.equal(s.views.tavern.changes,0);assert.equal(s.buttons.tavern.attrs['aria-current'],'page');assert.equal(s.views.tavern.classes.has('active'),true);});

test('slow optional loading cannot steal navigation from a later chat selection',async()=>{
 let finish;const pending=new Promise(resolve=>{finish=resolve;});
 const s=setup({forView:id=>id==='worldmap'?'world':null,enabled:()=>true,ensureView:id=>id==='worldmap'?pending:Promise.resolve()});
 const map=s.switchView('worldmap');assert.ok(s.views.tavern.classes.has('active'));
 await s.switchView('personnel');finish();assert.equal(await map,false);
 assert.ok(s.views.personnel.classes.has('active'));assert.ok(!s.rendered.includes('worldmap'));
});
test('disabled optional navigation and failed loads keep the previous view and allow retry',async()=>{
 let enabled=false,fail=true,loads=0;
 const s=setup({forView:id=>id==='studio'?'residence':null,enabled:()=>enabled,async ensureView(){loads++;if(fail)throw Error('离线');}});
 assert.equal(await s.switchView('studio'),false);assert.equal(loads,0);assert.ok(s.views.tavern.classes.has('active'));
 enabled=true;assert.equal(await s.switchView('studio'),false);assert.match(s.notices.at(-1),/重试/);assert.ok(s.views.tavern.classes.has('active'));
 fail=false;assert.equal(await s.switchView('studio'),true);assert.ok(s.views.studio.classes.has('active'));assert.equal(loads,2);
});
test('disabling a module while a navigation is waiting cannot open its stale view',async()=>{
 let enabled=true,finish;const pending=new Promise(resolve=>{finish=resolve;});
 const s=setup({forView:()=> 'world',enabled:()=>enabled,ensureView:()=>pending});
 const map=s.switchView('worldmap');enabled=false;finish();assert.equal(await map,false);assert.ok(s.views.tavern.classes.has('active'));
});
