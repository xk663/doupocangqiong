// Local coordinates face right. Both figures share shoulder, wrist and foot anchors.
var BattleStage=(function(){
 'use strict';
 const svg=document.getElementById('duel'),pop=document.getElementById('pop');
 const sides=['player','enemy'],origin={player:174,enemy:466},direction={player:1,enemy:-1};
 const clamp=t=>Math.max(0,Math.min(1,t));
 const smooth=t=>clamp(t)**2*(3-2*clamp(t));
 const span=(t,a,b)=>smooth((t-a)/(b-a));
 function pose(el,transform,opacity=1){
  el.setAttribute('transform',transform);el.setAttribute('opacity',clamp(opacity));
 }
 const spot=(x,y,angle=0)=>`translate(${x} ${y}) rotate(${angle})`;
 const segment=(length,degrees)=>[Math.cos(degrees*Math.PI/180)*length,Math.sin(degrees*Math.PI/180)*length];
 const gradient=(id,a,b)=>`<linearGradient id="${id}" x2=".25" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
 function fighter(side){
  const coat='url(#coat-'+side+')',skin=side==='player'?'#081222':'#1a101a';
  return `<g id="body-${side}" fill="${skin}" color="${side==='player'?'#98eeff':'#ffaf6a'}">
   <g class="human">
    <g class="legs">
     <path d="M-9 -7L-33 22 -57 46 -72 50 -76 56 -48 55 -18 36 3 18 29 26 34 55 58 55 53 50 46 47 45 17 12 -3Z"/>
     <path d="M12 -2L45 17 46 43M-39 29L-54 45" stroke="currentColor" fill="none" stroke-width="2"/>
     <path fill="${coat}" d="M-12 -9Q-37 5 -81 9L-56 13 -88 28 -46 20 -61 34 -17 18 -26 31 6 14 25 34 23 12 8 -5Z"/>
    </g>
    <g class="torso">
     <g class="cape"><path fill="${coat}" d="M7 -38Q-46 -17 -108 -40Q-81 -20 -56 -18Q-95 1 -128 -7Q-98 12 -53 1L-72 14Q-26 6 -9 -10L-18 5 14 -18Z"/>
      <path d="M2 -38Q-53 -12 -107 -40M-56 -17Q-93 2 -127 -7" stroke="currentColor" opacity=".8" fill="none"/></g>
     <g class="rear"><path d="M3 -37L-35 -22 -60 -9 -55 -3 -25 -10 6 -19Z"/>
      <circle class="second" cx="-56" cy="-7" r="13" fill="url(#heat)"/></g>
     <path d="M-14 -6L-21 -28 -1 -42 12 -46 30 -36 19 -17 13 4Z"/>
     <path fill="${coat}" d="M-1 -42L18 -27 24 -40 16 -12 6 0 -10 -8 0 -32Z"/>
     ${side==='player'?`<path d="M4 -43L12 -55 6 -66 13 -70 12 -80 19 -85 27 -79 24 -68Q38 -65 39 -53L35 -52 33 -45 27 -45 23 -36Z"/>
      <path d="M12 -62C-18 -84 -25 -44 -57 -75Q-49 -50 -20 -59Q-41 -41 -83 -71Q-57 -35 -16 -52L-26 -43 13 -58Z"/>
      <path d="M16 -69Q36 -69 39 -53M-28 -51Q-60 -43 -79 -66" fill="none" stroke="currentColor"/>`:
     `<path d="M2 -43L7 -54 4 -64 35 -61 34 -47 26 -42 24 -35Z"/>
      <path d="M-17 -60L14 -79 25 -78 57 -61 54 -56 12 -59 -18 -56Z"/>
      <path d="M-17 -60L14 -79 25 -78 57 -61M34 -55L23 -54" stroke="currentColor" stroke-width="2" fill="none"/>`}
     <path d="M-14 -10L14 -3M-15 -5L13 2" stroke="#eac283" stroke-width="2.6"/>
     <path d="M0 -41L-19 -31 -21 -24" stroke="currentColor" stroke-width="2" fill="none"/>
     <g class="arm">
      <path d="M0 -8L35 -6 37 7 0 9 -6 0Z" fill="${coat}"/>
      <path d="M0 -8H35" stroke="currentColor" stroke-width="2"/>
      <path d="M15 -7V7M19 -7V7" stroke="#dcb977" stroke-width="2"/>
      <g class="wrist">
       <path d="M-2 -7L29 -6 36 -12 40 -10 39 -5 46 -3 43 3 32 6 0 8Z"/>
       <path d="M0 -7H29L35 -11" stroke="currentColor" stroke-width="2" fill="none"/>
       <path d="M24 -6V6M28 -6V6" stroke="#ffd496" stroke-width="2"/>
       <g class="weapon"><path d="M-22 -3H11V3H-22Z" fill="#bb864a"/><path d="M5 -14V14" stroke="#f9d388" stroke-width="4"/>
        <path class="sword" d="M8 -5L89 -7 113 -16Q95 8 8 4Z" fill="#fff5dd"/><path d="M7 0L92 -5" stroke="#ba944e" stroke-width="2"/>
        <path class="maul" d="M6 -14H103L117 4 99 16H6Z" fill="#223449" stroke="#f8cd88" stroke-width="3"/>
       </g>
       <circle class="focus" cx="36" cy="0" r="28" fill="url(#glint)"/>
      </g>
     </g>
    </g>
   </g>
   <g class="beast">
    <path d="M-45 -8Q-92 14 -104 -47Q-88 -22 -54 -28L-21 -40 5 -31 35 -57 41 -76 57 -55 84 -46 73 -28 56 -30 34 -3 53 43 70 55H39L13 11 -28 15 -57 38 -45 55H-77L-73 38 -58 18Z"/>
    <path d="M-61 -22L-22 -40 4 -30 30 -55 41 -75 47 -58M57 -46L68 -45 59 -43Z" stroke="currentColor" stroke-width="3"/>
    <path d="M-9 -26L29 -45 6 -15 -24 -5 0 -22Z" fill="${coat}"/>
   </g>
   <g class="shield" stroke="#ffdf92" fill="none"><ellipse rx="24" ry="66" stroke-width="3" fill="#ffd568" fill-opacity=".2"/><ellipse rx="17" ry="58" stroke-dasharray="7 6"/><path d="M0 -72L10 -3 0 68 -10 -4Z" fill="#ffefb3"/></g>
   <path class="embers" fill="#ff9641" d="M-41 35q-9 -16 4 -31q-6 21 3 17l7 -7q5 14 -14 21M12 34q-9 -14 2 -19l3 -16q14 30 -5 35M-14 14l4 -20 3 9z"/>
  </g>`;
 }
 svg.innerHTML=`<defs>
  ${gradient('coat-player','#347e94','#081628')}${gradient('coat-enemy','#ce492a','#380f20')}
  <radialGradient id="glint"><stop stop-color="#fffce6"/><stop offset=".3" stop-color="var(--energy,#7af2ee)" stop-opacity=".88"/><stop offset="1" stop-color="var(--energy,#7af2ee)" stop-opacity="0"/></radialGradient>
  <radialGradient id="heat"><stop stop-color="#fffac1"/><stop offset=".3" stop-color="#ff712c"/><stop offset="1" stop-color="#fb4359" stop-opacity="0"/></radialGradient>
 </defs>
 <g stroke="#ecce8b" opacity=".36" transform="translate(320 100)">
  <circle r="59"/><circle r="66" stroke-width="2" stroke-dasharray="1 6"/>
  <path d="M0 -84V-44M0 44V84M-83 0H-45M45 0H83M0 -75l4 9 -4 9 -4 -9Z"/>
 </g>
 <path d="M38 182L190 180 243 183 457 180 595 182" stroke="#678497"/>
 ${sides.map(s=>`<ellipse cx="${origin[s]}" cy="181" rx="97" ry="7" fill="#030a13"/>`).join('')}
 <g id="echo"></g>${sides.map(fighter).join('')}<g id="power"></g><g id="shards"></g>`;
 const rigs={};
 for(const side of sides){
  const node=svg.querySelector('#body-'+side),rig={node};
  for(const key of ['torso','arm','wrist','legs','cape','rear','second','weapon','maul','sword','focus','shield','embers']){
   rig[key]=node.querySelector('.'+key);
  }
  rigs[side]=rig;
 }
 const power=svg.querySelector('#power'),echo=svg.querySelector('#echo'),shards=svg.querySelector('#shards');
 function figure(side,view,motion='',load=0,push=0,hit=0,dodge=0,leap=0){
  const r=rigs[side],dir=direction[side],start=origin[side];
  const block=!!view.guard[side]||motion==='guard';
  const heavy=motion==='heavy',slash=motion==='blade'||heavy,step=motion==='step',fusion=motion==='fusion';
  const palm=motion==='palm',fist=motion==='fist',down=view[side].hp<=0;
  const reach=heavy?155:slash?110:fist?154:palm?65:step?83:24;
  const stride=push*reach-load*(fist?25:11)-hit*(block?9:30)-dodge*58;
  const lift=heavy?leap*-49:step?-push*15:load*(fist?21:8);
  const x=start+dir*stride,y=125+lift;
  const lean=down?-65:push*(fist?22:10)-load*(heavy?31:19)-hit*21-dodge*32-(block?10:0);
  const shoulder=block?-16:slash?15+load*43-40*push:15+load*64-(fist?33:23)*push;
  const elbow=block?-71:slash?-25-load*86+38*push:-23-load*124+push*13;
  pose(r.node,`translate(${x} ${y+(down?32:0)}) scale(${dir} 1)`);
  pose(r.legs,`scale(1 ${(56-lift)/56})`);
  pose(r.torso,`rotate(${lean})`);pose(r.cape,`rotate(${push*19-load*8+hit*15} 0 -36)`);
  pose(r.rear,`rotate(${fusion?145*push+56*load:push*27} 0 -34)`);
  r.second.style.display=fusion?'':'none';
  pose(r.arm,spot(12,-33,shoulder));pose(r.wrist,spot(34,0,elbow));
  pose(r.weapon,spot(36,0,-47-load*67+push*(heavy?79:64)),slash?1:0);
  r.maul.style.display=heavy?'':'none';r.sword.style.display=heavy?'none':'';
  pose(r.focus,`translate(36 0) scale(${.35+load*1.2+push*.46}) translate(-36 0)`,['pass','surrender','guard',''].includes(motion)?.28:1);
  pose(r.shield,`translate(75 -17) scale(${1+hit*.4} 1)`,block&&!down?1:0);
  r.embers.setAttribute('opacity',view.status[side].burn?1:0);
  const a=segment(34,lean+shoulder),b=segment(36,lean+shoulder+elbow),c=segment(35.11,lean-70.02);
  return [x+dir*(a[0]+b[0]+c[0]),y+a[1]+b[1]+c[1]];
 }
 const artwork={
  charge:'<circle r="53" fill="url(#glint)"/><circle r="45" stroke="#f7dc9c" stroke-width="3" stroke-dasharray="14 6"/>',
  fan:'<path d="M-150 2Q-35 -9 -25 -70Q28 0 -25 70Q-35 9 -150 2Z" fill="currentColor"/><path d="M-18 -61Q27 -2 -18 61M-8 -43Q19 -1 -8 43M-130 10L-21 2 -77 -12 -16 -6" stroke="white" stroke-width="3"/>',
  ring:'<path d="M-151 -15L-8 -4 -68 -30 -6 -9 -10 12 -123 21 -39 5Z" fill="currentColor"/><ellipse rx="15" ry="39" stroke="white" stroke-width="5"/><ellipse cx="-17" rx="17" ry="32" stroke="currentColor" stroke-width="3"/>',
  crescent:'<path d="M-120 -76Q106 -14 -79 70Q68 -15 -120 -76Z" fill="currentColor"/><path d="M-140 -47Q31 -25 4 24Q10 -16 -140 -47" fill="white"/>',
  quake:'<path d="M-67 -102L5 57 -21 60 -102 -94Z" fill="currentColor"/><path d="M-71 -90L-5 53M-8 48L-48 65 -71 56 -124 71M0 52L35 68 49 60 93 78" stroke="white" stroke-width="4"/>',
  ripple:'<g stroke="currentColor" stroke-width="3"><ellipse rx="20" ry="73"/><ellipse cx="-37" rx="17" ry="61"/><ellipse cx="-73" rx="14" ry="43"/><ellipse cx="-109" rx="11" ry="21"/></g>',
  dragon:'<path d="M-219 10Q-155 -69 -123 -17T-47 -14L-76 -51 -29 -30 -6 -27 12 -3 -2 6 -23 1 -14 16 -4 11 -14 26 -50 15Q-102 59 -139 1T-219 10Z" fill="currentColor"/><path d="M-211 9Q-160 -45 -130 -11T-47 3L-63 15M-39 -17L-17 -12 -31 -10ZM-23 2Q25 -7 23 -44M-45 -22L-60 -63 -34 -29" stroke="white" stroke-width="3"/>',
  orb:'<path d="M-121 -36Q-88 5 -44 -28L-68 -44Q54 -35 3 24Q-30 51 -112 21L-77 13Q-114 -4 -121 -36Z" fill="currentColor"/><circle r="28" fill="url(#heat)"/><circle r="17" fill="#fff8b9"/>',
  bolt:'<path d="M0 -112L-22 -44 -7 -47 -18 4 16 -64 -4 -59 10 -112Z" fill="white"/>',
  wave:'<path d="M-115 0Q-34 -12 -12 -27Q13 0 -12 27Q-34 12 -115 0Z" fill="currentColor"/><circle r="10" fill="white"/>',
  trail:'<g stroke="currentColor" stroke-width="3"><ellipse rx="75" ry="9" cy="62"/><path d="M-161 35L14 45 -112 3M-101 16L-11 26"/></g>',
  ember:'<path d="M0 38Q-43 24 -12 -26L-7 -5 8 -47Q49 24 0 38Z" fill="url(#heat)"/>'
 };
 const colors={neutral:'#d5e0cd',water:'#48dfff',fire:'#ff812f',soul:'#ca94ff',thunder:'#8885ff'};
 const flame='<path d="M-130 -18Q-80 8 -94 -44Q-72 -14 -20 -36L-1 7Q-45 44 -120 26L-62 12Z" fill="#ffb749" opacity=".72"/>';
 const lightning='<path d="M-157 -22L-93 7 -81 -26 -36 1 -12 -57 6 6 -40 25 -64 10 -78 52 -85 28 -127 26M-92 5L-108 -28 -126 -35M-15 -53L-42 -83 -21 -74 -51 -105" stroke="#b8ddff" stroke-width="3"/>';
 const tide='<g transform="translate(-26 0)" stroke="#eaffff" stroke-width="2"><circle r="39"/><circle r="34" stroke-dasharray="7 4"/><path d="M0 -39L34 19H-34ZM0 39L34 -19H-34Z"/></g>';
 const print='<path d="M-29 22L-31 8 -43 -6Q-42 -11 -37 -8L-30 -3 -32 -21Q-29 -26 -26 -21L-23 -9 -23 -25Q-20 -30 -17 -25L-16 -9 -14 -22Q-11 -26 -9 -21L-10 -6 -6 -16Q-1 -18 -2 -12L-5 6 -13 22Z" fill="#fffbd9"/>';
 function prepare({visual:v,event:e},simple){
  svg.dataset.motion=v.motion;svg.dataset.shape=v.shape;svg.dataset.element=v.element;
  const color=colors[v.element];
  svg.style.setProperty('--energy',color);
  power.style.color=color;
  power.innerHTML=(v.element==='fire'?flame:'')+(artwork[v.shape]||'')+
   (v.element==='thunder'?lightning:'')+(v.special==='tide'?tide:'')+(v.motion==='palm'?print:'')+
   (v.motion==='fusion'?'<g stroke="#79faff" stroke-width="6"><ellipse rx="52" ry="18" transform="rotate(-30)"/><ellipse rx="52" ry="18" transform="rotate(30)"/></g>':'');
  if(v.motion==='step')echo.innerHTML=[1,2].map(i=>`<use href="#body-${e.actor}" x="${-direction[e.actor]*i*40}" opacity="${.45/i}"/>`).join('');
  shards.innerHTML=Array.from({length:simple?6:e.critical?32:19},(_,i)=>
   `<path transform="rotate(${137.5*i}) translate(${19+i*2} 0)" fill="${i%3?color:'#fffad6'}" d="M0 0L${12+i%5*5} -2L5 3Z"/>`).join('')+
   (e.blocked?'<ellipse rx="36" ry="67" stroke="#ffe3a7" stroke-width="5"/>':'')+
   (e.interrupted?'<path d="M-10 -60L-28 -16 -3 -9 -35 58 6 6 27 12 11 -9 39 -43Z" fill="#ffbf61"/>':'');
 }
 function clear(){
  power.replaceChildren();echo.replaceChildren();shards.replaceChildren();pop.hidden=true;
  svg.style.removeProperty('--energy');delete svg.dataset.motion;delete svg.dataset.shape;delete svg.dataset.element;
 }
 function rest(view){
  clear();
  svg.classList.toggle('monster',view.kind==='beast');
  for(const side of sides)figure(side,view,view[side].weaponStyle||'');
 }
 function animate(part,t,view,label){
  const {visual:v,event:e,impact}=part,dir=direction[e.actor],age=t-impact;
  const load=span(t,0,impact*.46)*(1-span(t,impact*.46,impact*.78));
  const push=span(t,impact*.41,impact*.82)*(1-span(age,.13,.43));
  const contact=span(age,0,.07)*(1-span(age,e.critical?.23:.14,.42));
  const dodge=e.hit===false?span(age,-.12,.04)*(1-span(age,.16,.4)):0;
  const leap=Math.sin(Math.PI*span(t,impact*.21,impact));
  const [anchorX,anchorY]=figure(e.actor,view,v.motion,load,push,0,0,leap);
  if(e.actor!==e.target)figure(e.target,view,view[e.target].weaponStyle||'',0,0,e.hit?contact:0,dodge);
  const travel=span(t,impact*.63,impact);
  const self=e.target===e.actor;
  const end=origin[e.target]-dir*(e.blocked?73:13);
  const x=self?origin[e.actor]+dir*push*(e.type==='burn'?0:74):anchorX+(end-anchorX)*travel;
  const y=self?109:anchorY+(100-anchorY)*travel-9*Math.sin(travel*Math.PI);
  const flash=span(t,impact*.53,impact*.76)*(1-span(age,.02,.2));
  const scale=(.42+travel*.58)*v.scale;
  pose(power,`translate(${x} ${y}) scale(${dir*scale} ${scale})`,flash);
  pose(shards,`translate(${self?origin[e.actor]:end} 100) scale(${.22+span(age,0,.32)*1.6})`,
   (e.hit||e.type==='burn')?span(age,0,.025)*(1-span(age,.06,.36)):0);
  pop.hidden=age<0||age>.44;
  if(!pop.hidden){
   pop.textContent=label;
   pop.style.left=(e.target==='player'?27:73)+'%';
   pop.style.transform='translate(-50%,'+(-age*73)+'px)';
  }
 }
 return {rest,prepare,animate,clear};
})();
