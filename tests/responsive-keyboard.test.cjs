const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function setup(touch=false){
 const events={},viewEvents={},classes=new Set(),timers=[];
 const style=new Map();
 const document={readyState:'complete',activeElement:null,body:{classList:{add:x=>classes.add(x),remove:x=>classes.delete(x)},style:{getPropertyValue:k=>style.get(k),setProperty:(k,v)=>style.set(k,v),removeProperty:k=>style.delete(k)}},addEventListener:(name,fn)=>events[name]=fn};
 const window={innerWidth:touch?390:1651,innerHeight:touch?844:871,navigator:{maxTouchPoints:touch?5:0},matchMedia:()=>({matches:touch}),addEventListener:(name,fn)=>events['window-'+name]=fn,visualViewport:{height:touch?844:871,scale:1,offsetTop:0,addEventListener:(name,fn)=>viewEvents[name]=fn}};
 const sandbox={window,document,setTimeout:fn=>timers.push(fn)};vm.createContext(sandbox);vm.runInContext(fs.readFileSync('assets/js/responsive-keyboard.js','utf8'),sandbox);
 return {window,document,events,viewEvents,classes,timers,style,manager:window.keyboardManager,focus(type='TEXTAREA'){document.activeElement={tagName:type,type:'text'};events.focus();}};
}
test('desktop input focus and desktop window resizing never collapse navigation',()=>{const s=setup();s.focus();assert.equal(s.classes.has('keyboard-active'),false);s.window.innerHeight=600;s.window.visualViewport.height=600;s.events['window-resize']();assert.equal(s.classes.has('keyboard-active'),false);});
test('touch input focus alone is insufficient; an actual soft-keyboard viewport shrink activates the layout',()=>{const s=setup(true);s.focus();assert.equal(s.classes.size,0);s.window.visualViewport.height=490;s.viewEvents.resize();assert.equal(s.classes.has('keyboard-active'),true);s.window.visualViewport.height=844;s.viewEvents.resize();assert.equal(s.classes.size,0);});
test('content-resizing phone keyboards preserve the closed baseline and restore after dismissal',()=>{const s=setup(true);s.focus();s.window.innerHeight=490;s.window.visualViewport.height=490;s.events['window-resize']();assert.equal(s.manager.isKeyboardVisible,true);s.document.activeElement=null;s.events.blur();s.timers.shift()();assert.equal(s.classes.size,0);s.window.innerHeight=844;s.window.visualViewport.height=844;s.events['window-resize']();s.focus();assert.equal(s.classes.size,0);});
test('pinch zoom, orientation changes and non-text controls do not trigger keyboard mode',()=>{const s=setup(true);s.focus();s.window.visualViewport.scale=2;s.window.visualViewport.height=400;s.viewEvents.resize();assert.equal(s.classes.size,0);s.window.innerWidth=844;s.window.innerHeight=390;s.window.visualViewport.scale=1;s.window.visualViewport.height=390;s.events['window-resize']();assert.equal(s.classes.size,0);s.document.activeElement={tagName:'INPUT',type:'checkbox'};s.window.visualViewport.height=200;s.events.focus();assert.equal(s.classes.size,0);});
test('moving focus between editors retains an already visible soft keyboard',()=>{const s=setup(true);s.focus();s.window.visualViewport.height=490;s.viewEvents.resize();s.events.blur();s.focus('INPUT');s.timers.shift()();assert.equal(s.classes.has('keyboard-active'),true);});
test('the keyboard layout follows the panned visual viewport and clears both overrides',()=>{
 const s=setup(true),viewport=s.window.visualViewport;
 s.focus();
 viewport.height=465;
 s.viewEvents.resize();
 assert.equal(s.style.get('--keyboard-height'),'465px');
 viewport.offsetTop=112;
 s.viewEvents.scroll();
 assert.equal(s.style.get('--keyboard-top'),'112px');
 viewport.height=844;
 viewport.offsetTop=0;
 s.viewEvents.resize();
 assert.equal(s.style.size,0);
});
test('rotating while an overlay keyboard stays open uses the new visible height',()=>{
 const s=setup(true);
 s.focus();
 s.window.innerWidth=844;
 s.window.innerHeight=390;
 s.window.visualViewport.height=175;
 s.events['window-resize']();
 assert.equal(s.style.get('--keyboard-height'),'175px');
 s.events.blur();
 s.focus('BUTTON');
 assert.ok(s.manager.isKeyboardVisible);
 s.timers.shift()();
 assert.equal(s.style.size,0);
});
