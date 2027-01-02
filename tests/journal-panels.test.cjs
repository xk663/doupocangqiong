const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const core=require('../assets/js/tavern-core.js');
function setup(){const nodes={},state={HEAVENLY_FLAMES:[],console,escapeHtml:core.escapeHtml,document:{addEventListener(){},getElementById(id){return nodes[id]??=( {innerHTML:'',value:'',focus(){}});}},GameState:{player:{name:'独立玩家',realm:'斗皇 · 二星',soulRealm:'灵境',age:24,gender:'male',race:'human',identity:'wanderer',inventory:[],skills:[{name:'自有功法'}],relationships:[]}},WorldState:{location:'加玛帝国',specificSpot:'石漠城',weather:'晴'},Economy:{gold:17},StudioState:{logs:[]},QuestSystem:{quests:[],completed:[],failed:[]},RACES:[{id:'human',name:'人族'}],IDENTITIES:[{id:'wanderer',name:'散修'}],WorldMapBridge:{isBusy:()=>false},showToast(){},switchGameView(){},showModal(s){state.modal=s;}};vm.createContext(state);
 // Gallery layout and search exercise a life with ten known contacts.
 state.TavernCore=core;
 vm.runInContext(fs.readFileSync('assets/js/beauty-roster.js','utf8'),state);
 state.GameState.player.relationships=state.BeautyRoster.builtin.map(name=>({name,status:'已相识',role:name==='小医仙'?'医者 · 厄难毒体':''}));
 vm.runInContext(fs.readFileSync('assets/js/journal-panels.js','utf8'),state);return{state,nodes,p:state.DoupoPanels};}
test('unavailable panels never substitute a complete catalogue or unconfirmed personal facts',()=>{
 const {state,nodes,p}=setup();
 state.HEAVENLY_FLAMES=[{rank:19,name:'青莲地心火',summary:'莲台'}];
 p.flameView();
 assert.doesNotMatch(nodes['game-view-flames'].innerHTML,/青莲地心火|莲台|二十三种/);
 state.GameState.player.relationships=[{name:'云韵',status:'单方听闻',location:'青山镇',realm:'斗皇',affinity:87}];
 p.person(0);
 assert.match(state.modal,/单方听闻.*青山镇/);
 assert.doesNotMatch(state.modal,/斗皇|87|尚未记录/);
 p.rankings('beauties');
 assert.equal((nodes['game-view-flames'].innerHTML.match(/portrait-card/g)||[]).length,0);
});
test('summary uses actual realm and independent soul state, and escapes saved names',()=>{const{state,p}=setup(),body={};state.GameState.player.name='<img onerror=evil()>';p.summaryBasic(body);assert.ok(body.innerHTML.includes('斗皇 · 二星'));assert.ok(body.innerHTML.includes('灵境'));assert.ok(body.innerHTML.includes('&lt;img'));assert.ok(!body.innerHTML.includes('<img'));assert.ok(!body.innerHTML.includes('斗者 · 三星'));});
test('personnel contains only actual relations; canon index does not create companions',()=>{const{state,nodes,p}=setup();state.GameState.player.relationships=[{name:'<svg onload=evil()>',affinity:-20}];const before=JSON.stringify(state.GameState);p.personnel();p.person(0);assert.equal(JSON.stringify(state.GameState),before);assert.ok(nodes['game-view-personnel'].innerHTML.includes('&lt;svg'));assert.ok(state.modal.includes('-20'));assert.ok(!state.modal.includes('<svg'));assert.ok(!state.modal.includes('忠诚'));});
test('studio plans preserve resources and skill state, and only write a chat draft',()=>{const{state,nodes,p}=setup();const before=JSON.stringify([state.GameState,state.Economy,state.StudioState]);p.studio();assert.ok(nodes['game-view-studio'].innerHTML.includes('石漠城'));for(const key of ['meditation','alchemy','martial','expand'])p.draft(key);assert.ok(nodes['tavern-input'].value.includes('产权'));assert.equal(JSON.stringify([state.GameState,state.Economy,state.StudioState]),before);state.WorldMapBridge.isBusy=()=>true;nodes['tavern-input'].value='保留';p.draft('alchemy');assert.equal(nodes['tavern-input'].value,'保留');});
test('quest ledger escapes imported quests and provides no test reward button',()=>{const{state,nodes,p}=setup();state.QuestSystem.quests=[{id:'map-one',name:'<img>',desc:'<script>',reward:'<svg>'}];p.quests();const s=nodes['game-view-quests'].innerHTML;assert.ok(s.includes('&lt;script&gt;'));assert.ok(!s.includes('<img>'));assert.ok(!s.includes('completeQuest('));assert.ok(!s.includes('添加测试任务'));assert.ok(s.includes('向委托人交付'));});
test('all new scripts parse and the HTML loads the journal once',()=>{const h=fs.readFileSync('index.html','utf8');assert.equal((h.match(/src="assets\/js\/journal-panels.js"/g)||[]).length,1);new vm.Script(fs.readFileSync('assets/js/journal-panels.js','utf8'));});

test('one rankings entry keeps flame and beauty branches in the same pane',()=>{const{p,nodes}=setup();const h=fs.readFileSync('index.html','utf8');assert.ok(!h.includes('id="sidebar-beauties"'));p.rankings();let s=nodes['game-view-flames'].innerHTML;assert.ok(s.includes('<h1>异火榜</h1>'));assert.ok(!s.includes('全部异火'));p.rankings('beauties');s=nodes['game-view-flames'].innerHTML;assert.ok(s.includes('<h1>美人榜</h1>'));assert.ok(s.includes('排行榜分支'));assert.equal(p.rankTab,'beauties');});
test('gallery respects the saved order and hidden entries and escapes original names without rendering every edit form',()=>{
 const {p,nodes,state}=setup();
 state.TavernCore=core;
 vm.runInContext(fs.readFileSync('assets/js/beauty-roster.js','utf8'),state);
 let s=state.BeautyRoster.edit(null,{type:'add',name:'<b>柳知秋</b>',bio:'<script>private</script>'});
 s=state.BeautyRoster.edit(s,{type:'hide',name:'云韵'});
 s=state.BeautyRoster.edit(s,{type:'move',name:'彩鳞',direction:-1});
 s.records['小医仙']={events:[{text:'不应自动展示的经历'}]};
 state.GameState.player.beautyChronicle=s;
 const before=JSON.stringify(s);
 p.rankings('beauties');
 const html=nodes['game-view-flames'].innerHTML;
 assert.equal((html.match(/class="journal-card portrait-card"/g)||[]).length,10);
 assert.match(html,/data-index="0" data-name="&lt;b&gt;柳知秋&lt;\/b&gt;"/);
 assert.match(html,/data-index="1" data-name="彩鳞"/);
 assert.match(html,/data-search="小医仙 医者 · 厄难毒体"/);
 assert.match(html,/1 段经历/);
 assert.doesNotMatch(html,/data-name="云韵"|<b>柳知秋|<script>|不应自动展示的经历|beauty-edit-/);
 assert.equal(JSON.stringify(s),before);
});
test('gallery search matches names and affiliations while preserving the stored sequence',()=>{
 const {state,p,nodes}=setup();
 const cards=['云韵 云岚宗','萧薰儿 古族','纳兰嫣然 云岚宗'].map(search=>({dataset:{search}}));
 state.document.querySelectorAll=()=>cards;
 p.searchBeauty(' 云岚宗 ');
 assert.deepEqual(cards.map(c=>c.hidden),[false,true,false]);
 assert.equal(nodes['beauty-count'].textContent,'2 / 3 位');
 p.searchBeauty('无结果');assert.equal(nodes['beauty-no-match'].hidden,false);
 p.searchBeauty('');assert.equal(nodes['beauty-no-match'].hidden,true);
 assert.ok(cards.every(c=>!c.hidden));
});
test('beauty cards remove every single-character seal and profile sequence label',()=>{const{p,nodes}=setup();p.rankings('beauties');const s=nodes['game-view-flames'].innerHTML;assert.ok(!s.includes('portrait-seal'));assert.ok(!s.includes('人物侧写'));assert.equal((s.match(/class="journal-card portrait-card"/g)||[]).length,10);});
