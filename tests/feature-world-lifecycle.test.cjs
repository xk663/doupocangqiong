const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const data=require('../assets/js/world-data.js');
const nav=require('../assets/js/world-navigation.js');
const core=require('../assets/js/world-core.js');
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};
const flush=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};
const configuration=value=>({featureModules:{version:1,enabled:{world:value,residence:false,atlas:false,progression:false}}});

function harness({sceneGate,initGates=[],actorMissing=false}={}){
 const nodes=[],renderers=[],scripts=[],subscriptions=new Set(),models=[];
 let commits=0,renderGate;
 class Element{
  constructor(){this.value='';this.hidden=false;this.disabled=false;this.style={};this.dataset={};this.children=new Map();this.listeners=new Map();this.isConnected=true;this.empty=false;this._html='';const classes=new Set();this.classList={add:n=>classes.add(n),remove:n=>classes.delete(n),contains:n=>classes.has(n)};nodes.push(this);}
  set innerHTML(value){this._html=value;this.empty=!value;for(const child of this.children.values())child.disconnect();this.children.clear();}
  get innerHTML(){return this._html;}
  disconnect(){this.isConnected=false;for(const child of this.children.values())child.disconnect();}
  replaceChildren(){this.innerHTML='';}
  querySelector(selector){if(this.empty)return null;if(!this.children.has(selector))this.children.set(selector,new Element());return this.children.get(selector);}
  setAttribute(name,value){this[name]=value;}
  addEventListener(type,listener,options){if(options?.signal?.aborted)return;let set=this.listeners.get(type);if(!set)this.listeners.set(type,set=new Set());set.add(listener);options?.signal?.addEventListener('abort',()=>this.removeEventListener(type,listener),{once:true});}
  removeEventListener(type,listener){this.listeners.get(type)?.delete(listener);}
  fire(type,target){for(const listener of [...(this.listeners.get(type)||[])])listener({target});}
  remove(){this.disconnect();}
 }
 const host=new Element();host.empty=true;
 const state=core.initial(data,'wutan-market','module-lifecycle');
 let ctx={state,player:{name:'生命周期旅人',gender:'female',realm:'斗之气·三段',inventory:[],exploration:state},
  economy:{gold:20},gameTime:{year:1,month:1,day:1,hour:8,minute:0,totalHours:0},worldState:{location:'乌坦城'},questSystem:{quests:[],completed:[],failed:[]}};
 class Renderer{
  constructor(canvas,onSelect,onGround){this.host=canvas;this.onSelect=onSelect;this.onGround=onGround;this.actorReady=true;this.destroyCount=0;this.index=renderers.length;renderers.push(this);}
  async init(){await initGates[this.index]?.promise;this.host.renderer=this;return this;}
  setMotion(value){this.motion=value;}
  render(model){assert.equal(this.destroyCount,0,'a destroyed renderer must never receive another scene');models.push(model);return renderGate?renderGate.promise:Promise.resolve(true);}
  resize(){}
  stopWalking(){}
  destroy(){this.destroyCount++;assert.equal(this.destroyCount,1,'each renderer is disposed once');this.host.replaceChildren();}
 }
 const s={AbortController,WorldCore:core,WorldNavigation:nav,DoupoWorldData:data,PIXI:{},WorldRenderer:Renderer,
  matchMedia:()=>({matches:false}),
  document:{createElement:()=>new Element(),head:{append:element=>scripts.push(element)},getElementById:id=>id==='game-view-worldmap'?host:null,querySelectorAll:()=>[]},
  ...(sceneGate?{loadGameScenes:()=>sceneGate.promise}:{}),...(actorMissing?{}:{WorldActor:class {}})};
 vm.createContext(s);
 for(const file of ['feature-modules.js','feature-runtime.js','world-bridge.js','world-ui.js'])vm.runInContext(fs.readFileSync('assets/js/'+file,'utf8'),s);
 s.FeatureRuntime.init(configuration(true));
 s.WorldMapBridge.configure({read:()=>ctx,commit(next){commits++;ctx=next;},isBusy:()=>false,toast(){}});
 const subscribe=s.WorldMapBridge.subscribe;
 s.WorldMapBridge.subscribe=listener=>{subscriptions.add(listener);const remove=subscribe(listener);return()=>{subscriptions.delete(listener);remove();};};
 return {s,host,nodes,renderers,scripts,subscriptions,models,get commits(){return commits;},get ctx(){return ctx;},
  set renderGate(value){renderGate=value;},enabled(value){s.FeatureRuntime.sync(configuration(value));},
  click(action,id){const target={disabled:false,dataset:{mapAction:action,id},closest(){return this;}};host.fire('click',target);},
  listenerCount:()=>nodes.reduce((sum,node)=>sum+[...node.listeners.values()].reduce((n,set)=>n+set.size,0),0)};
}

test('re-entering the map through the game sidebar preserves the mounted controls and canvas',async()=>{
 const h=harness(),errors=[];
 h.s.GameState={phase:'game'};
 h.s.showToast=message=>errors.push(message);
 const source=fs.readFileSync('assets/js/game-core.js','utf8');
 vm.runInContext(source.slice(source.indexOf('function buildWorldMap()'),source.indexOf('function openRegionDetail(')),h.s);
 // The map root is the host itself, never one of its descendants.
 const find=h.host.querySelector.bind(h.host);
 h.host.querySelector=selector=>selector==='.world-map-root'?null:find(selector);
 const first=await h.s.buildWorldMap();
 const canvas=first.renderer.host,search=h.host.querySelector('input[type=search]');
 search.value='乌坦';search.fire('input',search);
 const second=await h.s.buildWorldMap();
 assert.deepEqual(errors,[]);
 assert.equal(second,first);
 assert.equal(canvas.isConnected,true);
 assert.equal(h.host.querySelector('.world-canvas'),canvas);
 assert.equal(h.host.querySelector('input[type=search]').value,'乌坦');
 assert.equal(h.renderers.length,1);
 assert.equal(h.subscriptions.size,1);
 h.s.WorldMapUI.suspend(h.host);
});
test('panel-only refreshes reuse the current map render instead of rebuilding the scene',async()=>{
 const h=harness(),view=await h.s.WorldMapUI.mount(h.host);await view.renderPromise;
 const renders=h.models.length;
 h.ctx.economy.gold+=1;
 h.s.WorldMapBridge.refresh();
 await flush();
 assert.equal(h.models.length,renders);
 h.s.WorldMapUI.suspend(h.host);
});
test('global route preview reuses the rule path without changing saved map state',async()=>{
 const h=harness(),view=await h.s.WorldMapUI.mount(h.host);await view.renderPromise;
 assert.equal(h.ctx.state.locationId,'wutan-market');
 view.scene='world';view.selected='qingshan';const before=JSON.stringify(h.ctx);view.update();await view.renderPromise;
 const model=h.models.at(-1);assert.deepEqual(model.routeIds,['wutan--wutan-market','wutan--qingshan']);assert.equal(model.routes.length,2);assert.equal(model.showRoutes,true);assert.equal(JSON.stringify(h.ctx),before);
 h.s.WorldMapUI.suspend(h.host);
});

test('closing and reopening the world module disposes the old view and binds each control once',async()=>{
 const h=harness(),first=await h.s.WorldMapUI.mount(h.host);await first.renderPromise;
 assert.equal(h.host.listeners.get('click').size,1);assert.equal(h.subscriptions.size,1);
 const before=JSON.stringify(h.ctx);h.enabled(false);
 assert.equal(h.host.innerHTML,'');assert.equal(h.listenerCount(),0);assert.equal(h.subscriptions.size,0);
 assert.equal(h.renderers[0].destroyCount,1);assert.equal(first.destroyed,true);
 assert.equal(JSON.stringify(h.ctx),before,'closing preserves all saved map state');
 h.enabled(true);const reopened=await h.s.WorldMapUI.mount(h.host);await reopened.renderPromise;
 assert.notEqual(reopened,first);assert.equal(h.host.listeners.get('click').size,1);assert.equal(h.host.listeners.get('change').size,2);assert.equal(h.subscriptions.size,1);
 h.click('appearance','xiaoyixian');assert.equal(h.commits,1);
 first.action('appearance',{id:'xuner'});assert.equal(h.commits,1,'retained references to the old view cannot execute actions');
 h.s.WorldMapUI.suspend(h.host);h.s.WorldMapUI.suspend(h.host);
 assert.equal(h.listenerCount(),0);assert.equal(h.renderers[1].destroyCount,1);
});

test('concurrent mounts share the pending view and never duplicate its renderer or listeners',async()=>{
 const gate=deferred(),h=harness({sceneGate:gate});
 const first=h.s.WorldMapUI.mount(h.host),second=h.s.WorldMapUI.mount(h.host);
 assert.equal(h.renderers.length,0);gate.resolve();
 const [a,b]=await Promise.all([first,second]);assert.equal(a,b);
 assert.equal(h.renderers.length,1);assert.equal(h.host.listeners.get('click').size,1);assert.equal(h.subscriptions.size,1);
 h.s.WorldMapUI.suspend(h.host);
});

test('closing while scene metadata is pending prevents the late mount from rebuilding the host',async()=>{
 const gate=deferred(),h=harness({sceneGate:gate});const pending=h.s.WorldMapUI.mount(h.host);
 h.enabled(false);gate.resolve();assert.equal(await pending,null);
 assert.equal(h.host.innerHTML,'');assert.equal(h.renderers.length,0);assert.equal(h.listenerCount(),0);assert.equal(h.subscriptions.size,0);
});

test('closing while a dependency script is pending prevents late renderer initialization',async()=>{
 const h=harness({actorMissing:true}),pending=h.s.WorldMapUI.mount(h.host);await flush();
 assert.equal(h.scripts.length,1);assert.match(h.scripts[0].src,/world-actor\.js$/);
 h.enabled(false);h.s.WorldActor=class {};h.scripts[0].onload();
 assert.equal(await pending,null);assert.equal(h.renderers.length,0);assert.equal(h.host.innerHTML,'');
 assert.equal(h.listenerCount(),0);assert.equal(h.subscriptions.size,0);
});

test('a renderer finishing after suspension is disposed without clearing or drawing over the reopened view',async()=>{
 const gate=deferred(),h=harness({initGates:[gate]});const pending=h.s.WorldMapUI.mount(h.host);await flush();
 assert.equal(h.renderers.length,1);h.enabled(false);h.enabled(true);
 const reopened=await h.s.WorldMapUI.mount(h.host);await reopened.renderPromise;
 const visible=h.host.innerHTML,models=h.models.length,canvas=reopened.renderer.host;
 gate.resolve();assert.equal(await pending,null);
 assert.equal(h.renderers[0].destroyCount,1);assert.equal(h.renderers[1].destroyCount,0);
 assert.equal(h.host.innerHTML,visible);assert.equal(reopened.renderer.host,canvas);assert.equal(h.models.length,models);
 assert.equal(h.host.listeners.get('click').size,1);assert.equal(h.subscriptions.size,1);
 h.s.WorldMapUI.suspend(h.host);
});

test('failed initialization disposes the partial renderer and leaves the next mount able to retry',async()=>{
 const gate=deferred(),h=harness({initGates:[gate]}),pending=h.s.WorldMapUI.mount(h.host);
 const rejected=assert.rejects(pending,/synthetic renderer failure/);await flush();gate.reject(Error('synthetic renderer failure'));await rejected;
 assert.equal(h.renderers[0].destroyCount,1);assert.equal(h.listenerCount(),0);assert.equal(h.subscriptions.size,0);assert.equal(h.host.innerHTML,'');
 const view=await h.s.WorldMapUI.mount(h.host);await view.renderPromise;
 assert.ok(view.renderer);assert.equal(h.renderers.length,2);assert.equal(h.host.listeners.get('click').size,1);
 h.s.WorldMapUI.suspend(h.host);
});

test('a movement waiting for its render cannot spend resources or restore UI after the module closes',async()=>{
 const h=harness(),view=await h.s.WorldMapUI.mount(h.host);await view.renderPromise;
 const gate=deferred();h.renderGate=gate;view.fog=true;view.update();const before=JSON.stringify(h.ctx);
 const moving=view.move({point:{x:60,y:40},sceneId:view.scene});h.enabled(false);gate.resolve(true);await moving;
 assert.equal(h.commits,0);assert.equal(JSON.stringify(h.ctx),before);assert.equal(h.s.WorldMapBridge.isMoving(),false);
 assert.equal(h.host.innerHTML,'');assert.equal(h.listenerCount(),0);
});

test('disabled modules refuse direct mounts without loading metadata or renderer resources',async()=>{
 const gate=deferred(),h=harness({sceneGate:gate});h.enabled(false);
 assert.equal(await h.s.WorldMapUI.mount(h.host),null);
 assert.equal(h.renderers.length,0);assert.equal(h.scripts.length,0);assert.equal(h.host.innerHTML,'');
});
