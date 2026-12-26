// Run only in the isolated writer created by game-tabs.browser.cjs.
const assert = require('node:assert/strict');

async function exercise() {
  GameState.phase = 'game';
  GameState.player.name = '合成旅人';
  showView('view-game');
  initGameWorld();
  await createNewTavernChat();
  const input = document.getElementById('tavern-input');
  const preset = TavernWiring.presetFor(getActiveChat(), tavernState.presets, tavernState.tavernSettings);
  preset.settings.stream_openai = false;
  GameState.settings.apis = [{id:'fixture',backend:'openai',url:'https://modules.invalid/v1',model:'fixture',enabled:true}];
  GameState.settings.activeApi = 'fixture';
  const originalFetch = window.fetch, prompts = [];
  const home = '你在屋内调息了一刻，气息渐稳。', fire = '你听说了青莲地心火的传闻。';
  const controls = '<residence_updates>' + JSON.stringify([{action:'record',kind:'rest',title:'调息',evidence:home}]) +
    '</residence_updates><flame_updates>' + JSON.stringify([{rank:19,stage:'heard',evidence:fire}]) +
    '</flame_updates><world_action>{"type":"rest"}</world_action>';
  const records = p => JSON.stringify([p.residence,p.flameChronicle,p.breathPractice,p.beautyChronicle]);
  const flags = text => [ResidenceCore.protocol,FlameCore.protocol,CultivationCore.protocol].map(p => text.includes(p));
  window.fetch = async (url, options) => {
    if (!String(url).startsWith('https://modules.invalid/')) throw Error('unexpected model request');
    prompts.push(JSON.parse(options.body).messages.map(m=>m.content).join('\n'));
    const content = (prompts.length === 1 ? home + fire : '重演时气息散去。') + controls;
    return Response.json({choices:[{message:{content}, finish_reason:'stop'}]});
  };
  try {
    for (const id of ['residence','atlas','progression']) await FeatureRuntime.toggle(id,true);
    input.value = '【静修课 · 数息收气】\n调息片刻。';
    const preview = await prepareTavernRequest(getActiveChat(), input.value, [], true);
    if (prompts.length) throw Error('preview issued a model request');
    if (typeof ResidenceUI !== 'undefined' || typeof JourneyNotes !== 'undefined') throw Error('preview loaded a panel');
    await sendTavernMessage();
    const first = await db.chats.get(getActiveChat().id);
    const player = first.playerState;
    if (first.messages.at(-1)?.content !== home + fire || player?.residence?.events.length !== 1 ||
        player.flameChronicle?.records[19]?.events.length !== 1 || player.breathPractice?.length !== 1) {
      throw Error('missing candidate records: ' + document.getElementById('notifications-container')?.textContent);
    }
    const before = records(player), userId = first.messages.at(-2).id;
    for (const id of ['residence','atlas','progression']) await FeatureRuntime.toggle(id,false);
    await regenerateLastTavern();
    if (typeof ResidenceUI !== 'undefined' || typeof JourneyNotes !== 'undefined') throw Error('turn loaded a panel');
    const replay = await db.chats.get(first.id);
    const main = await db.tavernSettings.get('main');
    return {
      preview:flags(preview.result.systemMsg), prompts:prompts.map(flags),
      reused:replay.messages.length === first.messages.length && replay.messages.at(-2).id === userId,
      body:replay.messages.at(-1).content,
      preserved:[replay.playerState,main.playerState,GameState.player].every(p=>records(p)===before),
      visible:Array.from(document.querySelectorAll('#tavern-messages .msg-maintext')).at(-1)?.textContent
    };
  } finally { window.fetch = originalFetch; }
}

module.exports = async function ({a}) {
  const outcome = await a.run('(' + exercise.toString() + ')()');
  assert.deepEqual(outcome,{
    preview:[true,true,true], prompts:[[true,true,true],[false,false,false]], reused:true,
    body:'重演时气息散去。', preserved:true, visible:'重演时气息散去。'
  });
  console.log('Passed: module preview, enabled settlement, paused replay, saved records and clean prose');
};
