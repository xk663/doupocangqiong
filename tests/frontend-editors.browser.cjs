const assert = require('node:assert/strict');
module.exports = async function ({a,send}) {
  assert.equal(await a.run(`(async()=>{
    const text = String.fromCharCode(60)+'正文> & '+String.fromCharCode(34,39)+' &amp; &lt;';
    const fields = {name:'cc-name',description:'cc-desc',personality:'cc-personality',scenario:'cc-scenario',firstMessage:'cc-firstmsg'};
    tavernState.characterCard={...tavernState.characterCard};
    for(const key of Object.keys(fields))tavernState.characterCard[key]=text;
    for(let i=0;i<3;i++){
      openTavernCharacterModal();
      for(const key of Object.keys(fields))if(document.getElementById(fields[key]).value!==text)throw Error('corrupt editor '+key);
      if(document.querySelector('.char-avatar-lg').textContent!=='<')throw Error('unsafe avatar');
      await saveCharacterCard();
      for(const key of Object.keys(fields))if(tavernState.characterCard[key]!==text)throw Error('corrupt saved card '+key);
    }
    const raw={player:{name:'合成旅人'},content:String.fromCharCode(34)+'[{'.repeat(150)};
    if(SaveManager.parseBackup(JSON.stringify(raw)).content!==raw.content)throw Error('backup escaped quote');
    openSettings();openSettings();
    if(document.querySelectorAll('#settings-panel').length!==1||!document.querySelector('#settings-body').children.length)throw Error('duplicate or empty settings');
    closeSettings();openSettings();
    await new Promise(r=>setTimeout(r,400));
    if(document.querySelectorAll('#settings-panel.show').length!==1)throw Error('old close timer removed current settings');
    document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,isComposing:true}));
    if(!document.querySelector('#settings-panel.show'))throw Error('IME closed settings');
    const dialog=document.createElement('dialog');dialog.id='editor-regression-dialog';
    document.body.append(dialog);dialog.showModal();
    return true;
  })()`),true);
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27},a.sessionId);
  await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27},a.sessionId);
  assert.equal(await a.run(`(async()=>{
    await new Promise(r=>setTimeout(r,50));
    const dialog=document.querySelector('#editor-regression-dialog');
    if(dialog.open||!document.querySelector('#settings-panel.show'))throw Error('Escape closed both dialog and settings');
    dialog.remove();document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
    await new Promise(r=>setTimeout(r,400));
    return !document.querySelector('#settings-panel')&&!document.querySelector('#settings-overlay');
  })()`),true);
  console.log('Passed: real DOM character-card round trip, escaped backup JSON, settings reopen, IME and nested-dialog Escape');
};
