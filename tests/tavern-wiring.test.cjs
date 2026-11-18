const test=require('node:test'),assert=require('node:assert/strict'),core=require('../assets/js/tavern-core.js'),w=require('../assets/js/tavern-wiring.js');
const book=(id,entries)=>({id,name:id,entries});const e=(id,content,extra={})=>({id,keys:['青莲'],content,enabled:true,...extra});
test('role-card books are selected once, with real player name overriding legacy alias',()=>{const r=w.resolve({player:{name:'测试旅人'},chat:{userName:'玩家',lorebookIds:['c']},card:{lorebookIds:['b','a','a','c'],pausedLorebookIds:['c']},books:[book('a',[e('x','A')]),book('b',[e('x','B')]),book('c',[e('x','C')])],input:'青莲'});assert.equal(r.userName,'测试旅人');assert.equal(r.matches.length,2);assert.equal(r.inactiveBooks[0].name,'c');assert.equal(new Set(r.matches.map(x=>x.bookId)).size,2);});
test('scan settings and trace distinguish disabled, budget and missing keywords',()=>{const r=w.resolve({settings:{loreBudget:2,loreScanDepth:0,loreRecursionDepth:0},card:{lorebookIds:['a']},books:[book('a',[e('disabled','X',{enabled:false}),e('large','VERY_LONG_LORE'.repeat(40)),e('other','N',{keys:['未见']})])],input:'青莲',history:[{role:'user',content:'未见'}]});assert.deepEqual(r.trace.map(x=>x.status),['disabled','budget','no-match']);assert.equal(r.matches.length,0);});
test('prompt regex is applied once on copies and never changes the original saved history',()=>{const history=[{role:'assistant',content:'apple'}],scripts=[{findRegex:'/apple/g',replaceString:'orange',placement:'1'}];const r=w.resolve({player:{name:'甲'},history,input:'apple',regexes:scripts});assert.equal(r.input,'orange');assert.equal(r.history[0].content,'orange');assert.equal(history[0].content,'apple');assert.equal(w.regex('apple',scripts,0,'assistant',0),'apple');assert.equal(w.regex('apple',[{findRegex:'apple',replaceString:'x',placement:2,disabled:true}],1,'user',0),'apple');});
test('depth-injected lore expands the player macro with role and depth preserved',()=>{const plan=core.promptPlan({characterCard:{name:'叙事者'},userName:'测试旅人',location:'乌坦城',lorebookMatches:[{bookName:'世界',position:6,entry:{content:'{{user}}在{{location}}'}}]});assert.equal(plan.depth[0].content,'[世界] 测试旅人在乌坦城');assert.equal(plan.depth[0].depth,4);assert.equal(plan.depth[0].role,'system');});
test('system character-sheet prohibitions do not spuriously activate named lore',()=>{const r=w.resolve({card:{lorebookIds:['b']},books:[book('b',[e('x','UNRELATED')])],input:'打招呼',history:[{role:'system',content:'不自动获得青莲异火'}]});assert.equal(r.matches.length,0);assert.equal(r.history[0].content,'不自动获得青莲异火');});
test('regex supports explicit flags and match macro; invalid expressions stay inert',()=>{assert.equal(w.regex('APPLE apple',[{findRegex:'/apple/gi',replaceString:'[{{match}}]',placement:0}],0,'assistant',0),'[APPLE] [apple]');assert.equal(w.regex('x',[{findRegex:'[',placement:0}],0,'assistant',0),'x');assert.throws(()=>w.pattern('/[/g'));});

test('native regex imports retain placement and independently apply display, prompt and stored modes',async()=>{
  const raw={scriptName:'规则',findRegex:'apple',replaceString:'pear',placement:[1],trimStrings:[],markdownOnly:true};
  const [rule]=w.importScripts(raw,()=> 'new-id');
  assert.equal(rule.id,'new-id');
  assert.equal(w.regex('apple apple',[rule],0,'user',0),'pear apple');
  assert.equal(w.regex('apple',[rule],0,'assistant',0),'apple');
  assert.equal(w.regex('apple',[rule],1,'user',0),'apple');
  assert.equal(await w.stored('apple','user',[rule],{}),'apple');
  assert.equal(await w.stored('apple apple','user',[{...rule,markdownOnly:false}],{}),'pear apple');
  assert.equal(w.regex('apple',[{...rule,minDepth:2}],0,'user',1),'apple');
  assert.throws(()=>w.importScripts({...raw,placement:1},()=> 'x'),/有效/);
});

test('native captures, trim, escaped macros and edit-only guard work in the regex worker',async()=>{
  const rule={findRegex:'/(?<who>{{user}}): (apple)/g',replaceString:'$<who> {{match}} $2 {{char}}',
    substituteRegex:2,trimStrings:['le'],placement:[2],markdownOnly:true,runOnEdit:false};
  const row={text:'A+B: apple',role:'assistant',layer:0,params:{user:'A+B',char:'甲'}};
  assert.deepEqual(await w.run([row,{...row,edit:true}],[rule]),['A+B A+B: app app 甲','A+B: apple']);
});

test('regex stages follow scope order and transform world info after keyword matching',async()=>{
  const script=(findRegex,replaceString,placement)=>({findRegex,replaceString,placement,promptOnly:true});
  const preset={id:'p',st_fields:{extensions:{regex_scripts:[script('market','north',[1])]}}};
  const card={lorebookIds:['b'],extensions:{regex_scripts:[script('north','port',[1]),script('旧正文','新正文',[5])]}};
  const result=await w.resolve({isolatedLore:true,input:'原词',card,presets:[preset],
    regexes:[script('原词','market',[1])],books:[book('b',[{id:'entry',keys:['port'],content:'旧正文'}])]});
  assert.equal(result.input,'port');
  assert.equal(result.matches[0].content,'新正文');
  assert.equal(result.matches[0].entry.content,'旧正文');
});
