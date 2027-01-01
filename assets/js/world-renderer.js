class WorldRenderer {
 // Sample CSS only on mount or theme change. Leave the underlying artwork untouched.
 static palette(host){
  const css=typeof getComputedStyle==='function'?getComputedStyle(host):null;
  const colors={label:0x254938,halo:0xfff9e4,pin:0xf9f5e4,rim:0x668269,selected:0x315e4c,
   visited:0x5f8c6a,route:0xfff3be,road:0x607c63,fog:0xeaf0d9,accent:0xc9ad67,leader:0x365945,
   npcShadow:0x334b3a,npcBody:0x9b6446,npcHead:0xe4cba0};
  if(css)for(const key of Object.keys(colors)){
   const hex=css.getPropertyValue('--map-'+key).trim();
   if(/^#[0-9a-f]{6}$/i.test(hex))colors[key]=parseInt(hex.slice(1),16);
  }
  return colors;
 }
 static labelPlan(nodes,{selected,zoom,scale,width,height,W,H,pan}){
  const major=new Set(['wutan','qingshan','shimo','capital','tager','blackcorner','outer','tianya','zhongzhou','holy-pill','beast-region','ancient-city']);
  const boxes=[],result=[],offsetX=(width-W*scale)/2+pan.x,offsetY=(height-H*scale)/2+pan.y;
  const sorted=nodes.map(n=>({n,priority:n.id===selected?100:major.has(n.id)?80:['city','town','region','macro-region','academy'].includes(n.type)?50:20})).sort((a,b)=>b.priority-a.priority||a.n.id.localeCompare(b.n.id));
  for(const {n,priority} of sorted){
   const x=n.x*W*scale/100+offsetX,y=n.y*H*scale/100+offsetY,font=priority===100?17:16,text=n.name;
   const visible=x>=0&&x<=width&&y>=0&&y<=height;
   const item={id:n.id,text,font,visible:false,dx:0,dy:14};result.push(item);if(!visible)continue;
   const w=Math.min(width-8,[...text].length*font+8),h=font*1.45,candidates=[[0,14],[0,-h-14],[w/2+14,-h/2],[-w/2-14,-h/2],[w/2+10,14],[-w/2-10,-h-14]];
   // Every on-screen public point retains its full name. Search outward only when neighbours collide.
   const place=([dx,dy])=>{const box={x:Math.max(4,Math.min(width-w-4,x+dx-w/2)),y:Math.max(4,Math.min(height-h-4,y+dy)),w,h};
    if(boxes.some(b=>box.x<b.x+b.w+6&&box.x+box.w+6>b.x&&box.y<b.y+b.h+4&&box.y+box.h+4>b.y))return false;
    boxes.push(box);Object.assign(item,{visible:true,dx:box.x+w/2-x,dy:box.y-y,box});return true;
   };
   if(candidates.some(place))continue;
   for(let radius=28;!item.visible&&radius<=Math.max(width,height);radius+=28){
    for(let angle=0;angle<16;angle++){
     if(place([Math.cos(angle*Math.PI/8)*radius,Math.sin(angle*Math.PI/8)*radius]))break;
    }
   }
   if(!item.visible){
    // Short screens can leave horizontal gaps that a radial search never visits.
    const xs=[4,width-w-4],ys=[4,height-h-4];
    for(const b of boxes){xs.push(b.x+b.w+3,b.x-w-3);ys.push(b.y+b.h+2,b.y-h-2);}
    xs.sort((a,b)=>Math.abs(a+w/2-x)-Math.abs(b+w/2-x));
    ys.sort((a,b)=>Math.abs(a+h/2-y)-Math.abs(b+h/2-y));
    outer:for(const top of ys)for(const left of xs){
     if(left<4||top<4||left+w>width-4||top+h>height-4)continue;
     if(boxes.some(b=>left<b.x+b.w+2&&left+w+2>b.x&&top<b.y+b.h+1&&top+h+1>b.y))continue;
     const box={x:left,y:top,w,h};boxes.push(box);
     Object.assign(item,{visible:true,dx:left+w/2-x,dy:top-y,box});break outer;
    }
   }
  }
  return result;
 }
 constructor(host,select,onGround){this.onGround=onGround;this.follow=true;this.host=host;this.select=select;this.W=DoupoWorldData.worldWidth;this.H=DoupoWorldData.worldHeight;this.zoom=1;this.pan={x:0,y:0};this.pointers=new Map();this.heldKeys=new Set();this.cleanups=[];this.motion=!matchMedia('(prefers-reduced-motion: reduce)').matches;this.generation=0;this.pending=new Set();this.active=true;this.colors=WorldRenderer.palette(host);}
 async init(){
  // File URLs can display local images, but cannot fetch/upload them as WebGL textures.
  // Choose the existing image/CSS renderer before Pixi attempts to load any assets.
  if(globalThis.location?.protocol==='file:'){
   this.fallback('直接打开本地文件时使用轻量地图，行走与人物切换仍然可用');
  }else try{
   if(new URLSearchParams(location.search).get('mapRenderer')==='lightweight')throw Error('lightweight');
   this.app=new PIXI.Application();await this.app.init({backgroundAlpha:0,antialias:true,resolution:Math.min(devicePixelRatio||1,1.5),autoDensity:true,autoStart:false,preference:'webgl'});
   this.host.dataset.renderer='pixi';this.host.appendChild(this.app.canvas);this.canvas=this.app.canvas;this.world=new PIXI.Container();this.app.stage.addChild(this.world);this.app.ticker.maxFPS=30;
   this.app.ticker.add(t=>{if(!this.active)return;if(this.actor&&!this.walking&&this.actorPosition)this.actor.pose(this.actorPosition,this.actorDirection||0,0,(this.time||0)*1000,false,this.motion);this.time=(this.time||0)+t.deltaMS/1000;for(const item of this.animated||[]){item.obj.y=item.y+Math.sin(this.time*1.3+item.phase)*1.2;}if(this.playerHalo)this.playerHalo.alpha=.35+Math.sin(this.time*2)*.15;});
   this.bind(this.canvas,'webglcontextlost',e=>{
    e.preventDefault();this.fallback('图形设备暂不可用，已切换轻量地图');
   });
   this.bind(this.canvas,'webglcontextrestored',()=>this.restoreGraphics());
  }catch{this.fallback('使用轻量地图，地点与旅行功能仍然可用');}
  if(typeof MutationObserver!=='undefined'){
   this.themeObserver=new MutationObserver(()=>{
    if(this.destroyed)return;
    this.colors=WorldRenderer.palette(this.host);
    if(this.layers&&this.mode!=='dom'){
     this.paintOverlays(this.model,true);
     this.labelLayoutKey=null;this.transform();
     if(this.walking)this.paintTrail(this.walking.path);
     this.draw(true);
    }
   });
   this.themeObserver.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
  }
  this.installInput();
  // Updating DOM labels can change scroll metrics. Paint after observer delivery, once per frame.
  this.resizeObserver=new ResizeObserver(()=>{
   if(!this.resizeFrame&&!this.destroyed)this.resizeFrame=requestAnimationFrame(()=>{
    this.resizeFrame=0;this.resize();
   });
  });
  this.resizeObserver.observe(this.host);
  this.visibilityObserver=new IntersectionObserver(entries=>{
   if(this.destroyed)return;
   this.intersecting=entries.at(-1)?.isIntersecting;
   this.active=this.intersecting&&!document.hidden;
   if(this.active)this.resize();
   this.syncTicker();
  });this.visibilityObserver.observe(this.host);
  this.bind(document,'visibilitychange',()=>{this.active=!document.hidden&&this.intersecting!==false&&!!this.host.getClientRects().length;
   if(this.active)this.resize();this.syncTicker();});
  this.resize();return this;
 }
 bind(el,event,cb,options){el.addEventListener(event,cb,options);this.cleanups.push(()=>el.removeEventListener(event,cb,options));}
 fallback(reason){
  if(this.fallbackEl)return;this.generation++;this.cancelPending();this.stopWalking('renderer');this.mode='dom';if(this.app?.renderer){this.app.stop();if(this.app.canvas)this.app.canvas.hidden=true;}
  this.fallbackEl=document.createElement('div');this.fallbackEl.className='world-fallback';this.fallbackEl.style.width=this.W+'px';this.fallbackEl.style.height=this.H+'px';this.host.appendChild(this.fallbackEl);this.canvas=this.fallbackEl;
  this.host.dataset.renderer='lightweight';this.host.setAttribute('aria-description',reason);this.onFallback?.(reason);
  const model=this.requestedModel||this.model;
  if(model)this.render(model).catch(e=>this.onError?.(e.message));
 }
 async restoreGraphics(){
  if(this.destroyed||!this.fallbackEl||!this.app?.renderer)return;
  if(this.walking||this.pending.size){this.restorePending=true;return;}
  this.restorePending=false;
  const model=this.requestedModel||this.model;
  if(!model)return;
  // Leave the DOM map in place until the restored WebGL scene commits.
  this.mode='pixi';
  try{await this.render(model);}
  catch(error){this.onError?.(error.message);}
 }
 installInput(){
  const el=this.host;
  this.bind(el,'pointerdown',e=>{if(e.target.closest('button')||e.button>0)return;el.focus?.({preventScroll:true});this.pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});e.target.setPointerCapture?.(e.pointerId);this.last={x:e.clientX,y:e.clientY};this.dragOrigin={...this.last};this.moved=this.pointers.size>1;this.pinch=null;});
  this.bind(el,'pointermove',e=>{
   if(!this.pointers.has(e.pointerId))return;this.pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
   if(this.pointers.size===2){const p=[...this.pointers.values()],dist=Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y);if(this.pinch&&dist>0)this.zoomAt(dist/this.pinch,(p[0].x+p[1].x)/2-el.getBoundingClientRect().left,(p[0].y+p[1].y)/2-el.getBoundingClientRect().top);this.pinch=dist;this.moved=true;return;}
   if(!this.moved&&Math.hypot(e.clientX-this.dragOrigin.x,e.clientY-this.dragOrigin.y)<6)return;this.moved=true;this.manualCameraUntil=performance.now()+1200;const dx=e.clientX-this.last.x,dy=e.clientY-this.last.y;const before=this.pan.x;
   this.pan.x+=dx;this.pan.y+=dy;this.last={x:e.clientX,y:e.clientY};this.transform();
   const remainder=dx-(this.pan.x-before);
   if(Math.abs(remainder)>.01)this.onPanSheet?.(remainder);
  });
  // Use one native pointer path for both renderers. Pixi hit testing can miss taps
  // after the scrollable map changes layout; dragging must never start a trip.
  const end=e=>{if(this.pointers.has(e.pointerId)&&!this.moved&&Math.hypot(e.clientX-this.dragOrigin.x,e.clientY-this.dragOrigin.y)<6&&e.type==='pointerup'&&!e.target.closest('button'))this.tapAt(e.clientX,e.clientY);this.pointers.delete(e.pointerId);this.pinch=null;if(this.pointers.size)this.last=[...this.pointers.values()][0];};this.bind(el,'pointerup',end);this.bind(el,'pointercancel',end);
  this.bind(el,'wheel',e=>{e.preventDefault();const rect=el.getBoundingClientRect();this.zoomAt(Math.exp(-e.deltaY*.001),e.clientX-rect.left,e.clientY-rect.top);},{passive:false});
  const keyOf=key=>({ArrowLeft:'a',ArrowRight:'d',ArrowUp:'w',ArrowDown:'s'}[key]||key.toLowerCase());
  this.bind(el,'keydown',e=>{if(e.target!==el||e.ctrlKey||e.metaKey||e.altKey)return;const key=keyOf(e.key);if(key==='escape'){e.preventDefault();this.releaseKeys();if(this.onStop)this.onStop();else this.stopWalking();return;}if(['w','a','s','d'].includes(key)){e.preventDefault();if(this.model?.scene.id==='world'){if(this.heldKeys.has(key))return;this.heldKeys.add(key);this.keyboardTarget();return;}const steps={w:[0,-7],a:[-7,0],s:[0,7],d:[7,0]},v=steps[key],p=this.actorPosition||this.model?.pose;if(p&&(!this.walking||this.lastMoveKey!==key)){this.lastMoveKey=key;this.onGround?.({x:p.x+v[0],y:p.y+v[1]});}return;}if(e.key==='+'||e.key==='=')this.zoomAt(1.2);if(e.key==='-')this.zoomAt(.8);});
  this.bind(el,'keyup',e=>{const key=keyOf(e.key);this.lastMoveKey=null;if(!this.heldKeys.delete(key))return;e.preventDefault();if(this.heldKeys.size)this.keyboardTarget();else this.releaseKeys();});
  this.bind(el,'blur',()=>this.releaseKeys());
  this.bind(document,'visibilitychange',()=>{if(document.hidden){this.stopWalking('hidden');this.releaseKeys();}});
 }
 tapAt(clientX,clientY){
  const rect=this.host.getBoundingClientRect(),scale=(this.fit||.5)*this.zoom,x=clientX-rect.left,y=clientY-rect.top;
  if(!this.width||!this.height||x<0||y<0||x>rect.width||y>rect.height)return;
  const ox=(this.width-this.W*scale)/2+this.pan.x,oy=(this.height-this.H*scale)/2+this.pan.y;
  const contains=b=>b&&x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h;
  if(this.mode!=='dom'){
   // Select the text the user sees, even when it is close to another marker.
   const hit=this.tapTargets?.find(record=>contains(record.box));
   if(hit){this.select(hit.node.id);return;}
   let person=null,nearest=Math.max(14,20*scale);
   for(const {npc,left,top} of this.personPositions(this.model?.npcs||[])){
    const distance=Math.hypot(x-ox-left*scale,y-oy-top*scale);
    if(distance<=nearest){nearest=distance;person=npc;}
   }
   if(person){this.select(person.locationId,person.id);return;}
   for(const record of [...(this.tapTargets||[])].reverse()){
    const px=ox+record.node.x*this.W*scale/100,py=oy+record.node.y*this.H*scale/100;
    const label=record.box||(this.model?.scene.id==='world'?null:{x:px-record.text.width*scale/2,y:py+17*scale,w:record.text.width*scale,h:record.text.height*scale});
    if(Math.hypot(x-px,y-py)<=Math.max(12,15*scale)||contains(label)){this.select(record.node.id);return;}
   }
  }
  const point={x:(x-ox)/scale/this.W*100,y:(y-oy)/scale/this.H*100};
  if(point.x>=0&&point.x<=100&&point.y>=0&&point.y<=100)this.onGround?.(point);
 }
 keyboardTarget(){
  const keys=this.heldKeys,p=this.actorPosition||this.model?.pose,dx=Number(keys.has('d'))-Number(keys.has('a')),dy=Number(keys.has('s'))-Number(keys.has('w'));if(!p)return;
  if(!dx&&!dy){if(this.keyboardDriving){this.keyboardDriving=false;if(this.onStop)this.onStop();else this.stopWalking();}return;}
  const distance=Math.min(dx>0?(100-p.x)/dx:dx<0?-p.x/dx:Infinity,dy>0?(100-p.y)/dy:dy<0?-p.y/dy:Infinity);if(distance<.15)return;
  this.keyboardDriving=true;this.onGround?.({x:Math.max(0,Math.min(100,p.x+dx*distance)),y:Math.max(0,Math.min(100,p.y+dy*distance)),input:'keyboard'});
 }
 releaseKeys(){this.heldKeys.clear();if(!this.keyboardDriving)return;this.keyboardDriving=false;if(this.onStop)this.onStop();else this.stopWalking();}
 resize(){if(this.destroyed)return;const r=this.host.getBoundingClientRect();if(!r.width||!r.height)return;this.width=r.width;this.height=r.height;this.fit=Math.min(r.width/this.W,r.height/this.H);if(this.app?.renderer&&this.mode!=='dom')this.app.renderer.resize(r.width,r.height);this.transform(false);this.draw(true);}
 transform(redraw=true){
  if(!Number.isFinite(this.width)||!Number.isFinite(this.height)||this.width<=0||this.height<=0)return;
  const scale=(this.fit||.5)*this.zoom;
  const boundX=Math.max(0,(this.W*scale-this.width)/2),boundY=Math.max(0,(this.H*scale-this.height)/2);this.pan.x=Math.max(-boundX,Math.min(boundX,this.pan.x));this.pan.y=Math.max(-boundY,Math.min(boundY,this.pan.y));
  const x=(this.width-this.W*scale)/2+this.pan.x,y=(this.height-this.H*scale)/2+this.pan.y;
  if(this.world){this.world.scale.set(scale);this.world.position.set(x,y);if(!this.labelRecords?.length)for(const item of this.labels||[])item.alpha=1;}
  if(this.fallbackEl){
   this.fallbackEl.style.transform=`translate(${x}px,${y}px) scale(${scale})`;
  }
  this.layoutLabels(scale);
  this.sizeAvatar();if(redraw)this.draw();
 }
 layoutLabels(scale){
  if(!this.labelRecords?.length)return;const key=[scale.toFixed(4),this.pan.x.toFixed(1),this.pan.y.toFixed(1),this.width,this.height].join(':');if(this.labelLayoutKey===key)return;this.labelLayoutKey=key;
  // Scale the individual glyphs and dots, never their shared native button.
  if(this.mode==='dom')this.fallbackEl.style.setProperty?.('--pin-scale',String(1/scale));
  const placements=WorldRenderer.labelPlan(this.labelRecords.map(r=>r.node),{selected:this.labelSelected,zoom:this.zoom,scale,width:this.width,height:this.height,W:this.W,H:this.H,pan:this.pan}),byId=new Map(placements.map(p=>[p.id,p]));
  for(const record of this.labelRecords){const p=byId.get(record.node.id);record.box=p.visible?p.box:null;if(record.text){record.text.visible=p.visible;record.text.text=p.text;if(record.text.style)record.text.style.fontSize=p.font;record.text.scale.set(1/scale);record.text.x=p.dx/scale;record.text.y=p.dy/scale;record.text.alpha=1;}
   const end={x:Math.max(p.dx-p.box?.w/2||0,Math.min(p.dx+p.box?.w/2||0,0)),y:Math.max(p.dy,Math.min(p.dy+p.font*1.45,0))},length=Math.hypot(end.x,end.y),leader=p.visible&&length>8&&(Math.abs(p.dx)>20||p.dy>30||p.dy<-40);
   if(record.dot)record.dot.hitArea={contains:(x,y)=>Math.hypot(x,y)<=18/scale};
   if(record.text?.parent){if(!record.leader){record.leader=new PIXI.Graphics();record.leader.eventMode='none';if(record.text.parent.addChildAt)record.text.parent.addChildAt(record.leader,0);else record.text.parent.addChild(record.leader);}record.leader.clear?.();if(leader)record.leader.moveTo(0,0).lineTo(end.x/scale,end.y/scale).stroke({color:this.colors.leader,width:1/scale,alpha:.65});}
   if(record.button){
    record.label.hidden=!p.visible;record.label.textContent=p.text;record.label.style.fontSize=p.font+'px';
    record.label.style.left=(12+p.dx)/scale+'px';record.label.style.top=(12+p.dy)/scale+'px';
    if(!record.leader){record.leader=document.createElement('span');record.leader.className='world-label-leader';record.button.appendChild(record.leader);}
    record.leader.hidden=!leader;record.leader.style.width=length+'px';
    record.leader.style.transform='rotate('+Math.atan2(end.y,end.x)+'rad) scale(var(--pin-scale))';
   }
  }
  this.host.dataset.visibleLabels=String(placements.filter(p=>p.visible).length);
 }
 actorCanvasPoint(){
  const p=this.actorPosition;if(!p||!Number.isFinite(this.width)||!Number.isFinite(this.height))return null;
  const scale=(this.fit||.5)*this.zoom;
  return {x:(this.width-this.W*scale)/2+this.pan.x+p.x*this.W*scale/100,
   y:(this.height-this.H*scale)/2+this.pan.y+p.y*this.H*scale/100};
 }
 zoomAt(factor,x=this.width/2,y=this.height/2){
  const old=(this.fit||.5)*this.zoom;this.zoom=Math.max(1,Math.min(5,this.zoom*factor));const next=(this.fit||.5)*this.zoom;
  const oldX=(this.width-this.W*old)/2+this.pan.x,oldY=(this.height-this.H*old)/2+this.pan.y;
  this.pan.x=x-(x-oldX)*next/old-(this.width-this.W*next)/2;this.pan.y=y-(y-oldY)*next/old-(this.height-this.H*next)/2;this.transform();
 }
 reset(){this.zoom=1;this.pan={x:0,y:0};this.transform();}
 centerActor(){const p=this.actorPosition;if(!p)return;this.zoom=Math.max(1.6,this.zoom);const scale=(this.fit||.5)*this.zoom;this.pan.x=-(p.x/100*this.W-this.W/2)*scale;this.pan.y=-(p.y/100*this.H-this.H/2)*scale;this.transform();}
 focus(id){const n=this.model?.nodes.find(n=>n.id===id);if(!n)return;this.zoom=Math.max(this.model.scene.id==='world'?2.4:1.4,this.zoom);this.pan.x=-(n.x/100*this.W-this.W/2)*(this.fit||.5)*this.zoom;this.pan.y=-(n.y/100*this.H-this.H/2)*(this.fit||.5)*this.zoom;this.transform();}
 draw(force=false){if(this.active&&this.app?.renderer&&this.mode!=='dom'&&(force||!this.app.ticker.started))this.app.render();}
 syncTicker(){if(!this.app||this.mode==='dom')return;const animated=!!this.animated?.length||this.actor?.form==='flight';if(this.active&&this.motion&&animated)this.app.start();else{this.app.stop();if(this.active)this.draw();}}
 setMotion(value){
  this.motion=value;
  if(this.actorPosition&&!this.walking)this.setActorPose(this.actorPosition,this.actorDirection,0);
  this.syncTicker();
 }
 cancelPending(){for(const ticket of this.pending||[])this.disposePending(ticket);}
 disposePending(ticket){if(!ticket||ticket.done)return;ticket.done=true;this.pending.delete(ticket);if(ticket.actor)ticket.actor.closed=this.destroyed;ticket.actor?.destroy();ticket.world?.destroy({children:true});ticket.background?.release();ticket.staging?.destroy?.({children:true});ticket.staging?.replaceChildren?.();}
 valid(ticket){return !this.destroyed&&!ticket.done&&ticket.generation===this.generation;}
 markActor(model){this.actorReady=true;this.host.dataset.actorLoading='false';this.host.dataset.actorError='false';this.host.dataset.actorAvatar=this.actor?.avatar.id||'';this.host.dataset.actorForm=this.actor?.form||'';this.host.dataset.actorX=this.actorPosition?.x??'';this.host.dataset.actorY=this.actorPosition?.y??'';this.host.setAttribute('aria-description',this.actor?this.actor.avatar.name+' · '+WorldNavigation.forms[this.actor.form].label:'此地区暂未显示角色');this.onReady?.();}
 retireWorld(actor,world,background){if(world&&actor?.root?.parent===world)world.removeChild(actor.root);actor?.destroy();world?.destroy({children:true});background?.release();}
 // A ticket owns only newly allocated resources. Keep the committed scene interactive
 // until every pending texture has loaded, including when the user changes avatars twice.
 layerKeys(model){
  const {scene,nodes,npcs,routes,routeIds,avatar,form}=model;
  return {
   scene:JSON.stringify([this.mode==='dom',scene.id,scene.art,scene.width,scene.height]),
   markers:JSON.stringify(nodes.map(n=>[n.id,n.name,n.x,n.y,n.known,n.type])),
   routes:JSON.stringify([model.showRoutes,routes.map(e=>[e.id,e.a,e.b]),routeIds]),
   npcs:JSON.stringify(npcs.map(n=>[n.id,n.name,n.locationId,n.x,n.y])),
   actor:model.pose?JSON.stringify([avatar?.id,form,avatar?.sheets?.[form]]):null
  };
 }
 async prepareLayers(model,ticket){
  const {width:W,height:H,dom}=ticket;
  if(ticket.sceneChanged){
   if(dom){
    const img=document.createElement('img');
    img.alt=model.scene.name+'无字地形图';img.width=W;img.height=H;
    const fog=document.createElement('div');fog.className='world-fog';
    const routes=document.createElementNS('http://www.w3.org/2000/svg','svg');
    routes.setAttribute('viewBox','0 0 '+W+' '+H);routes.setAttribute('aria-hidden','true');
    routes.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
    ticket.layers={dom,background:img,fog,routes};
    await WorldActor.loadDOMImage(model.scene.art,img);
   }else{
    const lease=await WorldActor.acquire(model.scene.art,'background');
    if(!this.valid(ticket)){lease.release();if(this.destroyed)WorldActor.trimAssets(true);return;}
    ticket.background=lease;
    const stage=ticket.world=new PIXI.Container();stage.eventMode='none';
    const background=new PIXI.Sprite(lease.texture);background.width=W;background.height=H;
    const fog=new PIXI.Graphics(),routes=new PIXI.Graphics();
    const places=new PIXI.Container(),people=new PIXI.Container();
    for(const layer of [background,fog,routes,places,people])stage.addChild(layer);
    ticket.layers={dom,background,fog,routes,places,people};
   }
  }
  if(!this.valid(ticket)||!ticket.actorChanged||!model.pose)return;
  const parent=ticket.staging=dom?document.createElement('div'):new PIXI.Container();
  ticket.actor=new WorldActor({world:dom?null:parent,fallback:dom?parent:null,
   worldWidth:W,worldHeight:H,avatar:model.avatar||WorldNavigation.avatar('male'),form:model.form});
  await ticket.actor.init();
 }
 createMarkers(model){
  const {dom,places}=this.layers,records=[];
  for(const old of this.tapTargets||[]){
   if(dom)old.button.remove();else old.marker.destroy({children:true});
  }
  for(const node of model.nodes){
   if(!node.known)continue;
   if(dom){
    const button=document.createElement('button'),label=document.createElement('span');
    button.type='button';button.title=node.name;button.setAttribute('aria-label',node.name);
    button.style.left=node.x+'%';button.style.top=node.y+'%';
    button.onclick=()=>this.select(node.id);
    label.className='world-pin-label';button.appendChild(label);this.fallbackEl.appendChild(button);
    records.push({node,button,label});
   }else{
    const marker=new PIXI.Container(),dot=new PIXI.Graphics();
    marker.position.set(node.x*this.W/100,node.y*this.H/100);
    const text=new PIXI.Text({text:node.name,style:{fontFamily:['Noto Serif SC','Source Han Serif SC','Songti SC','Microsoft YaHei','serif'],fontSize:16,
     fontWeight:'500',fill:this.colors.label,stroke:{color:this.colors.halo,width:3},align:'center'}});
    text.anchor.set(.5,0);marker.addChild(dot);marker.addChild(text);places.addChild(marker);
    records.push({node,marker,text,dot});
   }
  }
  this.tapTargets=this.labelRecords=records;
  this.labels=records.map(r=>r.text).filter(Boolean);
  this.labelLayoutKey=null;
 }
 personPositions(npcs){
  return npcs.map(npc=>{
   const group=npcs.filter(person=>person.locationId===npc.locationId);
   const offset=(group.indexOf(npc)-(group.length-1)/2)*96;
   return {npc,offset,left:npc.x*this.W/100+(group.length===1?25:offset),top:npc.y*this.H/100-15};
  });
 }
 createPeople(npcs){
  const {dom,people}=this.layers,c=this.colors;
  for(const pin of this.pins||[]){if(dom)pin.remove();else pin.destroy({children:true});}
  this.pins=[];this.animated=[];
  for(const {npc,offset,left,top} of this.personPositions(npcs)){
   if(dom){
    const button=document.createElement('button');button.type='button';
    button.className='world-fallback-pin world-fallback-npc';button.textContent=npc.name;
    button.setAttribute('aria-label','交互人物 '+npc.name);
    button.style.left=(npc.x+offset*100/this.W)+'%';button.style.top=(npc.y-4)+'%';
    button.onclick=()=>this.select(npc.locationId,npc.id);
    this.fallbackEl.appendChild(button);this.pins.push(button);
   }else{
    const pin=new PIXI.Container();
    pin.position.set(left,top);
    pin.addChild(new PIXI.Graphics().ellipse(0,16,10,4).fill({color:c.npcShadow,alpha:.25})
     .moveTo(-6,13).lineTo(0,-2).lineTo(6,13).closePath().fill(c.npcBody).circle(0,-5,5).fill(c.npcHead));
    people.addChild(pin);this.pins.push(pin);
    this.animated.push({obj:pin,y:pin.y,phase:WorldCore.hash(npc.id)%20});
   }
  }
 }
 paintRoutes(model,points){
  const {routes,dom}=this.layers,c=this.colors;
  if(dom)routes.replaceChildren();else routes.clear?.();
  for(const edge of model.routes){
   const a=points.get(edge.a),b=points.get(edge.b),highlight=model.routeIds.includes(edge.id);
   if(!a||!b||(!highlight&&!model.showRoutes))continue;
   const x=a.x*this.W/100,y=a.y*this.H/100,u=b.x*this.W/100,v=b.y*this.H/100;
   const cx=(x+u)/2,cy=(y+v)/2-15;
   if(dom){
    const line=document.createElementNS('http://www.w3.org/2000/svg','path');
    line.setAttribute('d',`M ${x} ${y} Q ${cx} ${cy} ${u} ${v}`);
    line.setAttribute('fill','none');line.setAttribute('stroke',highlight?'var(--map-route)':'var(--map-road)');
    line.setAttribute('stroke-width',highlight?'6':'2');routes.appendChild(line);
   }else{
    if(highlight)routes.moveTo(x,y).quadraticCurveTo(cx,cy,u,v).stroke({color:c.road,width:10,alpha:.9});
    routes.moveTo(x,y).quadraticCurveTo(cx,cy,u,v).stroke({color:highlight?c.route:c.road,width:highlight?6:2,alpha:highlight?.98:.22});
   }
  }
 }
 paintOverlays(model,themeChanged=false){
  const {dom,fog}=this.layers,c=this.colors,points=new Map(model.nodes.map(n=>[n.id,n]));
  if(themeChanged||this.layers.fogEnabled!==!!model.fog){
   if(dom)fog.hidden=!model.fog;
   else{
    fog.clear?.();
    if(model.fog)fog.rect(0,0,this.W,this.H).fill({color:c.fog,alpha:.12});
   }
   this.layers.fogEnabled=!!model.fog;
  }
  if(themeChanged||this.layers.routeKey!==this.keys.routes){
   this.paintRoutes(model,points);this.layers.routeKey=this.keys.routes;
  }
  this.labelSelected=model.selected;
  for(const record of this.tapTargets){
   const n=points.get(record.node.id),selected=n.id===model.selected,visited=!!n.visited;
   record.node=n;
   if(!themeChanged&&record.selected===selected&&record.visited===visited)continue;
   record.selected=selected;record.visited=visited;
   if(dom){
    record.button.className='world-fallback-pin world-landmark'+(selected?' selected':'')+(visited?' visited':'');
    record.button.setAttribute('aria-pressed',String(selected));
   }else{
    const {dot,text}=record;
    dot.clear?.();
    dot.circle(0,0,selected?15:10).fill({color:selected?c.selected:c.pin,alpha:.96}).stroke({color:selected?c.accent:c.rim,width:2});
    if(visited)dot.circle(0,0,4).fill(c.visited);
    if(text.style){text.style.fill=c.label;text.style.stroke={color:c.halo,width:3};text.style.fontWeight=selected?'600':'500';}
   }
  }
 }
 commitLayers(model,ticket){
  const {keys,dom,sceneChanged,actorChanged}=ticket;
  const sceneSwitched=this.committedScene!==model.scene.id;
  if(sceneChanged){
   this.retireWorld(this.actor,this.world,this.backgroundLease);
   this.backgroundLease=ticket.background;this.world=ticket.world;
   this.layers=ticket.layers;this.W=ticket.width;this.H=ticket.height;
   this.tapTargets=[];this.pins=[];
   if(dom){
    this.fallbackEl.style.width=this.W+'px';this.fallbackEl.style.height=this.H+'px';
    this.fallbackEl.replaceChildren(this.layers.background,this.layers.fog,this.layers.routes);
   }else{
    this.app.stage.addChild(this.world);
    if(this.fallbackEl){
     this.fallbackEl.remove();this.fallbackEl=null;
     this.canvas=this.app.canvas;this.canvas.hidden=false;
     this.host.dataset.renderer='pixi';this.onFallback?.();
    }
   }
   if(sceneSwitched){this.zoom=1;this.pan={x:0,y:0};}
  }
  if(sceneChanged||keys.markers!==this.keys.markers){
   this.createMarkers(model);this.layers.routeKey=null;
  }
  if(sceneChanged||keys.npcs!==this.keys.npcs)this.createPeople(model.npcs);
  if(actorChanged){
   if(!sceneChanged)this.actor?.destroy();
   this.actor=ticket.actor||null;
   this.actorRoot=this.actor?.root||null;
   if(this.actor){
    if(dom){this.fallbackEl.appendChild(this.actor.dom);this.actor.fallback=this.fallbackEl;}
    else{this.world.addChild(this.actorRoot);this.actor.world=this.world;}
    ticket.staging.destroy?.({children:false});
   }
  }
  this.keys=keys;this.model=model;this.committedScene=model.scene.id;
  this.paintOverlays(model);
  if(model.pose)this.setActorPose(model.pose,model.pose.direction||0,0,0,false);
  else this.actorPosition=null;
  if(sceneChanged)this.resize();else this.transform(false);
  this.markActor(model);this.syncTicker();
 }
 async render(model){
  if(this.destroyed)return false;
  this.cancelPending();
  this.requestedModel=model;this.actorReady=false;this.host.dataset.actorLoading='true';
  const keys=this.layerKeys(model),sceneChanged=keys.scene!==this.keys?.scene;
  const ticket={generation:++this.generation,done:false,keys,dom:this.mode==='dom',sceneChanged,
   actorChanged:sceneChanged||keys.actor!==this.keys.actor,
   width:model.scene.width||DoupoWorldData.worldWidth,height:model.scene.height||DoupoWorldData.worldHeight};
  this.pending.add(ticket);
  try{
   if(sceneChanged||ticket.actorChanged)await this.prepareLayers(model,ticket);
   if(!this.valid(ticket))return false;
   this.commitLayers(model,ticket);
   ticket.done=true;this.pending.delete(ticket);
   if(this.restorePending&&!this.walking)this.restoreGraphics();
   return true;
  }catch(error){
   if(!this.valid(ticket))return false;
   this.disposePending(ticket);
   if(this.fallbackEl)this.mode='dom';
   this.actorReady=false;this.host.dataset.actorLoading='false';this.host.dataset.actorError='true';
   const message=this.actor?'新角色或地图载入失败，已保留原画面，请重试。':'角色或地图载入失败，请重试或检查登录状态。';
   this.host.setAttribute('aria-description',message);
   throw Error(message,{cause:error});
  }
 }
 sizeAvatar(){const scale=(this.fit||.5)*this.zoom,height=Math.min(270,(this.width<600?58:78)/scale);this.actor?.size(height);}
 setActorPose(p,direction=0,frame=0,time=0,redraw=true){this.actorPosition={x:p.x,y:p.y};this.actorDirection=direction;this.actor?.pose(p,direction,frame,time,!!this.walking,this.motion);this.sizeAvatar();if(redraw)this.draw();}
 stopWalking(reason='stop'){if(this.walking){cancelAnimationFrame(this.walking.raf);const walk=this.walking;this.walking=null;this.host.dataset.walking='false';walk.finish({completed:false,reason,position:{...this.actorPosition}});this.clearWalkingPath();this.setActorPose(this.actorPosition,this.actorDirection,0);}}
 clearWalkingPath(){if(this.walkLine){this.walkLine.destroy();this.walkLine=null;}if(this.walkTarget){this.walkTarget.destroy();this.walkTarget=null;}this.domTrail?.remove();this.domTrail=null;}
 paintTrail(path){
  this.clearWalkingPath();
  const target=path.at(-1);
  if(this.mode!=='dom'&&this.world){this.walkLine=new PIXI.Graphics();this.walkLine.moveTo(path[0].x*this.W/100,path[0].y*this.H/100);for(const p of path.slice(1))this.walkLine.lineTo(p.x*this.W/100,p.y*this.H/100);this.walkLine.stroke({color:this.colors.route,width:4,alpha:.8});this.world.addChild(this.walkLine);this.walkTarget=new PIXI.Graphics().circle(0,0,18).stroke({color:this.colors.road,width:4}).circle(0,0,7).fill(this.colors.route);this.walkTarget.position.set(target.x*this.W/100,target.y*this.H/100);this.world.addChild(this.walkTarget);if(this.actorRoot)this.world.addChild(this.actorRoot);}
  else if(this.fallbackEl){this.domTrail=document.createElement('div');this.domTrail.className='world-walking-target';this.domTrail.style.left=target.x+'%';this.domTrail.style.top=target.y+'%';this.fallbackEl.appendChild(this.domTrail);}
 }
 animatePath(points,options={}){
  this.stopWalking();if(!points?.length)return Promise.resolve({completed:false});const path=points.map(p=>({...p}));let total=0;const lengths=[];for(let i=1;i<path.length;i++){const n=WorldNavigation.distance(path[i-1],path[i]);lengths.push(n);total+=n;}
  if(total<.01)return Promise.resolve({completed:true,position:path.at(-1)});
  const duration=options.duration||Math.max(350,total/WorldNavigation.forms[options.mode||this.model.form||'walk'].speed*1000),target=path.at(-1);this.host.dataset.walking='true';
  this.paintTrail(path);
  return new Promise(finish=>{const walk={finish,path,elapsed:0,last:performance.now(),raf:0};this.walking=walk;
   const tick=now=>{if(this.walking!==walk||this.destroyed)return;const dt=Math.min(60,now-walk.last);walk.last=now;if(!this.host.getClientRects().length){this.stopWalking('hidden');return;}if(document.hidden){this.stopWalking('hidden');return;}
    walk.elapsed+=dt;const progress=Math.min(1,walk.elapsed/duration),p=WorldNavigation.sample(path,progress),direction=p.direction,frame=this.motion?[0,1,0,2][Math.floor(walk.elapsed/135)%4]:0;this.setActorPose(p,direction,frame,walk.elapsed);
    if(this.follow&&this.zoom>1.05&&now>(this.manualCameraUntil||0)){const scale=(this.fit||.5)*this.zoom,dx=(p.x/100*this.W-this.W/2)*scale+this.pan.x,dy=(p.y/100*this.H-this.H/2)*scale+this.pan.y,alpha=1-Math.exp(-dt/140);if(Math.abs(dx)>this.width*.22)this.pan.x-=dx*alpha;if(Math.abs(dy)>this.height*.24)this.pan.y-=dy*alpha;this.transform();}
    if(this.follow&&now>(this.manualCameraUntil||0))this.onFollow?.();
    options.onProgress?.(progress,p);if(progress<1)walk.raf=requestAnimationFrame(tick);else{this.walking=null;this.host.dataset.walking='false';this.clearWalkingPath();this.setActorPose(target,direction,0);finish({completed:true,position:target});}
   };walk.raf=requestAnimationFrame(tick);
  });
 }
 destroy(){
  if(this.destroyed)return;
  this.destroyed=true;this.generation++;this.stopWalking('hidden');this.cancelPending();
  if(this.resizeFrame)cancelAnimationFrame(this.resizeFrame);
  this.themeObserver?.disconnect();this.resizeObserver?.disconnect();this.visibilityObserver?.disconnect();
  for(const clean of this.cleanups.splice(0))clean();
  this.retireWorld(this.actor,this.world,this.backgroundLease);
  WorldActor.trimAssets(true);
  if(this.app?.renderer||this.app?.ticker)this.app.destroy(true,{children:true,texture:false});
  this.host.replaceChildren();
  this.actor=this.actorRoot=this.world=this.layers=this.backgroundLease=null;
  this.app=this.canvas=this.fallbackEl=this.model=this.requestedModel=null;
  this.labelRecords=this.tapTargets=this.pins=this.animated=this.labels=[];
  this.heldKeys.clear();this.pointers.clear();
 }
}
