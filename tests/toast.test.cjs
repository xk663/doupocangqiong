'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm');
const {functionSource,appSource}=require('./helpers/app-source.cjs');
const limits=appSource().match(/^var TOAST_LIMIT = [^\n]*$/m)[0];

// A small DOM: enough for showToast's element, class, attribute and query use.
function harness(){
 const timers=[];
 function element(tag){
  const classes=new Set(),attributes={};
  const node={tagName:tag.toUpperCase(),children:[],parentNode:null,textContent:'',attributes,
   classList:{add:c=>classes.add(c),remove:c=>classes.delete(c),contains:c=>classes.has(c)},
   get className(){return [...classes].join(' ');},set className(v){classes.clear();String(v).split(/\s+/).filter(Boolean).forEach(c=>classes.add(c));},
   setAttribute(k,v){attributes[k]=String(v);},getAttribute(k){return attributes[k]??null;},
   appendChild(child){if(child.parentNode)child.parentNode.children.splice(child.parentNode.children.indexOf(child),1);child.parentNode=node;node.children.push(child);return child;},
   remove(){if(node.parentNode){node.parentNode.children.splice(node.parentNode.children.indexOf(node),1);node.parentNode=null;}},
   querySelector(sel){return node.querySelectorAll(sel)[0]||null;},
   querySelectorAll(sel){const out=[];const want=sel.replace(':not(.leaving)','').replace(/^\./,'');const skipLeaving=sel.includes(':not(.leaving)');
    (function walk(n){for(const c of n.children){if(c.classList.contains(want)&&!(skipLeaving&&c.classList.contains('leaving')))out.push(c);walk(c);}})(node);return out;}};
  return node;
 }
 const container=element('div');
 const document={getElementById:id=>id==='notifications-container'?container:null,createElement:element};
 const sandbox={document,setTimeout:(fn,ms)=>{timers.push({fn,ms});return timers.length;},clearTimeout:id=>{if(timers[id-1])timers[id-1].fn=null;}};
 vm.createContext(sandbox);
 vm.runInContext(limits+'\n'+functionSource('showToast')+'\n'+functionSource('dismissToast'),sandbox);
 const run=()=>{while(timers.some(t=>t.fn)){const t=timers.find(t=>t.fn);const fn=t.fn;t.fn=null;fn();}};
 const live=()=>container.children.filter(t=>!t.classList.contains('leaving'));
 return {show:(m,t)=>sandbox.showToast(m,t),container,live,run,timers};
}

test('a repeated message refreshes one toast with a count instead of stacking copies',()=>{
 const h=harness();
 h.show('请选择有效的斗气属性','error');h.show('请选择有效的斗气属性','error');h.show('请选择有效的斗气属性','error');
 assert.equal(h.live().length,1);
 assert.equal(h.live()[0].querySelector('.toast-count').textContent,'×3');
 h.show('请选择有效的斗气属性','info');
 assert.equal(h.live().length,2,'the same text with another type is a different notice');
});

test('at most three toasts stay on screen and the oldest leaves first',()=>{
 const h=harness();
 for(const m of ['一','二','三','四'])h.show(m,'info');
 assert.deepEqual(h.live().map(t=>t.querySelector('.toast-message').textContent),['二','三','四']);
 h.run();assert.equal(h.container.children.length,0,'every toast is removed after its timer');
});

test('errors are alerts, text is never parsed as markup, and unknown types fall back to info',()=>{
 const h=harness();
 h.show('<img src=x onerror=alert(1)>','error');h.show('已保存','success');h.show('提示','nonsense');
 const [error,success,info]=h.live();
 assert.equal(error.getAttribute('role'),'alert');
 assert.equal(success.getAttribute('role'),null,'non-errors rely on the polite live region');
 assert.equal(error.querySelector('.toast-message').textContent,'<img src=x onerror=alert(1)>');
 assert.ok(info.classList.contains('toast-info'));
 assert.ok(h.timers.some(t=>t.ms===5500),'errors stay longer than notes');
});
