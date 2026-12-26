const assert = require('node:assert/strict');

module.exports = async function ({a}) {
  const trace = await a.run(`(async()=>{
    GameState.phase='game';
    GameState.player.name='合成旅人';
    showView('view-game');
    initGameWorld();
    await createNewTavernChat();
    const originalFetch=window.fetch, requests=[], replies=['第一句','续写正文','未完成','重演正文'];
    const input=document.querySelector('#tavern-input');
    const settings=tavernState.tavernSettings;
    const preset=TavernWiring.presetFor(getActiveChat(),tavernState.presets,settings);
    GameState.settings.apis=[{id:'fixture',backend:'openai',url:'https://turn.invalid/v1',model:'fixture',enabled:true}];
    GameState.settings.activeApi='fixture';
    const offset=getActiveChat().messages.length;
    window.fetch=async(url,opts)=>{
      if(!String(url).startsWith('https://turn.invalid/')) throw Error('unexpected request');
      const body=JSON.parse(opts.body);
      requests.push({stream:body.stream,model:body.model,last:body.messages.at(-1).content});
      const text=replies[requests.length-1];
      if(!body.stream)return Response.json({choices:[{message:{content:text},finish_reason:'stop'}]});
      const packet='data: '+JSON.stringify({choices:[{delta:{content:text}}]})+'\\n\\n';
      const stream=new ReadableStream({start(controller){
        controller.enqueue(new TextEncoder().encode(packet));
        opts.signal.addEventListener('abort',()=>controller.error(new DOMException('cancelled','AbortError')),{once:true});
      }});
      return new Response(stream,{headers:{'Content-Type':'text/event-stream'}});
    };
    try {
      preset.settings.stream_openai=false;
      input.value='出发';
      await sendTavernMessage();
      await continueTavernStream();
      preset.settings.stream_openai=true;
      input.value='查看四周';
      const pending=sendTavernMessage();
      for(let i=0;i<400&&!document.querySelector('#tavern-typing')?.textContent.includes('未完成');i++) {
        await new Promise(resolve=>setTimeout(resolve,10));
      }
      if(!document.querySelector('#tavern-typing')?.textContent.includes('未完成')) {
        stopTavernStream();
        throw Error('missing partial response '+JSON.stringify(requests.map(x=>x.stream))+' '+document.querySelector('#notifications-container')?.textContent);
      }
      stopTavernStream();
      await pending;
      const cancelled=await db.chats.get(getActiveChat().id);
      const last=cancelled.messages.at(-1);
      if(last.role!=='user'||last.content!=='查看四周'||tavernState.isSending)throw Error('cancel did not preserve input');
      preset.settings.stream_openai=false;
      await regenerateLastTavern();
      const chat=await db.chats.get(getActiveChat().id);
      const saved=buildGameSnapshot();
      const history=saved.tavern.chats.find(row=>row.id===chat.id).messages.slice(offset);
      return {
        streams:requests.map(row=>row.stream),models:requests.map(row=>row.model),
        inputs:requests.map(row=>['出发','查看四周'].find(word=>row.last.includes(word))||'continue'),
        roles:history.map(row=>row.role),replies:history.filter(row=>row.role==='assistant').map(row=>row.content),
        retryCount:chat.messages.filter(row=>row.id===last.id).length,
        matching:JSON.stringify(history)===JSON.stringify(chat.messages.slice(offset)),
        stopped:document.querySelector('#notifications-container')?.textContent.includes('推演已阻断'),
        busy:tavernState.isSending||GameTransactions.isBusy()
      };
    } finally {window.fetch=originalFetch;}
  })()`);
  console.log('Turn trace',JSON.stringify(trace));
  assert.deepEqual(trace,{
    streams:[false,false,true,false],models:Array(4).fill('fixture'),
    inputs:['出发','continue','查看四周','查看四周'],
    roles:['user','assistant','user','assistant','user','assistant'],
    replies:['第一句','续写正文','重演正文'],retryCount:1,matching:true,stopped:true,busy:false
  });
};
