const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('fs');
function setup(mode){const fields={'person-name':{value:'阿玲'},'person-note':{value:'在药摊聊过灰石草。'},'person-tag':{value:'待了解'},'person-save-status':{textContent:''}},notices=[],writes=[];const s={TavernCore:require('../assets/js/tavern-core.js'),GameState:{phase:'game',player:{name:'云渊',realm:'斗之气三段',relationships:[{name:'苏掌柜',affinity:3,desc:'初次相识'}],exploration:{trust:{'su-trader':1}}}},tavernState:{activeChatId:'a',tavernSettings:{}},DoupoWorldData:{npcs:[{id:'su-trader',name:'苏掌柜'},{id:'guard',name:'林护卫'}]},document:{getElementById:id=>fields[id]},showToast:t=>notices.push(t),closeAllModals(){},saveToLocalStorage:()=>true,db:{tavernSettings:{async put(row){writes.push(row);if(mode==='fail')throw Error('quota');if(mode==='stale')s.tavernState.activeChatId='b';}},async transaction(_,__,cb){await cb();}}};require('./helpers/game-services.cjs')(s);vm.runInContext(fs.readFileSync('assets/js/personnel-ui.js','utf8'),s);return {s,ui:s.PersonnelUI,fields,notices,writes};}
test('reading contacts deduplicates encounters, excludes unmet map NPCs and keeps gameplay untouched',()=>{const {s,ui}=setup();const before=JSON.stringify(s.GameState);const list=ui.contacts(s.GameState.player);assert.equal(list.length,1);assert.equal(list[0].source,'正文关系');assert.equal(JSON.stringify(s.GameState),before);s.GameState.player.relationships=[];assert.equal(ui.contacts(s.GameState.player)[0].source,'地图相识');});
test('notes and stars commit only personal notebook fields and preserve original relationships',async()=>{const {s,ui,fields,writes}=setup(),relations=JSON.stringify(s.GameState.player.relationships);await ui.save();assert.equal(s.GameState.player.personnelNotebook.entries[0].name,'阿玲');assert.equal(s.GameState.player.personnelNotebook.entries[0].tag,'待了解');assert.equal(ui.contacts(s.GameState.player).find(r=>r.name==='阿玲').source,'手动手札');assert.equal(JSON.stringify(s.GameState.player.relationships),relations);await ui.star('阿玲');assert.equal(s.GameState.player.personnelNotebook.entries[0].star,true);assert.equal(writes.length,2);});
for(const mode of ['fail','stale'])test('a '+mode+' notebook transaction never replaces the live player',async()=>{const {s,ui,notices}=setup(mode),old=s.GameState.player;await ui.save();assert.equal(s.GameState.player,old);assert.equal(old.personnelNotebook,undefined);assert.match(notices.at(-1),/未保存/);assert.equal(ui.isBusy(),false);});
test('generation and invalid names block note writes',async()=>{const {s,ui,fields,writes}=setup();s.tavernState.isSending=true;await ui.save();assert.equal(writes.length,0);s.tavernState.isSending=false;fields['person-name'].value=' ';await ui.save();assert.equal(writes.length,0);});
test('unknown notebook formats are preserved rather than replaced by a blank notebook',async()=>{const {s,ui,writes,notices}=setup();s.GameState.player.personnelNotebook={version:2,entries:[{name:'旧记录'}],extra:'preserve'};const before=JSON.stringify(s.GameState.player);await ui.save();assert.equal(JSON.stringify(s.GameState.player),before);assert.equal(writes.length,0);assert.match(notices.at(-1),/保留原数据/);});

test('same-name contacts keep separate hometowns, notes and stars by stable id',async()=>{
 const {s,ui}=setup();
 const p=s.GameState.player;
 p.exploration.trust={};
 p.relationships=['青山镇','乌坦城'].map((location,i)=>({id:'rel-user-'+i,name:'阿岑',role:'伙计',status:'已相识',location,source:'自定前史'}));
 await ui.star('rel-user-1');
 const list=ui.contacts(s.GameState.player);
 assert.equal(list.length,2);
 assert.equal(list[0].star,false);assert.equal(list[1].star,true);
 assert.match(list[0].description,/青山镇/);assert.match(list[1].description,/乌坦城/);
 assert.equal(s.GameState.player.personnelNotebook.entries[0].contactId,'rel-user-1');
});

test('legacy numeric relationship IDs still use the name-keyed notebook',()=>{
 const {ui}=setup();
 const [r]=ui.contacts({relationships:[{id:39,name:'旧识',status:'友好'}],personnelNotebook:{version:1,entries:[{name:'旧识',note:'约在坊市'}]}});
 assert.equal(r.key,'旧识');assert.equal(r.note,'约在坊市');
});
