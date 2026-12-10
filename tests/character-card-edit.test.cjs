const {appSource}=require('./helpers/app-source.cjs');
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const core = require('../assets/js/tavern-core.js');
const source = appSource();

// Decode one HTML parsing pass, including literal entity-looking character data.
function parsedText(value) {
  const entities = {'&amp;':'&', '&lt;':'<', '&gt;':'>', '&quot;':'"', '&#39;':"'"};
  return value.replace(/&(?:amp|lt|gt|quot|#39);/g, entity => entities[entity]);
}

function editor(card) {
  const elements = new Map(), writes = [];
  let markup;
  const state = vm.createContext({
    TavernCore:core, escapeHtml:core.escapeHtml,
    tavernState:{characterCard:structuredClone(card)},
    document:{getElementById:id => elements.get(id) || null},
    db:{characterCard:{put:async value => writes.push(structuredClone(value))}},
    showToast(){}, closeAllModals(){}, getActiveChat(){ return null; },
    showModal(html) {
      markup = html;
      elements.clear();
      for (const match of html.matchAll(/<input\b[^>]*\bid="([^"]+)"[^>]*\bvalue="([^"]*)"[^>]*>/g)) {
        elements.set(match[1], {value:parsedText(match[2])});
      }
      for (const match of html.matchAll(/<textarea\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/textarea>/g)) {
        elements.set(match[1], {value:parsedText(match[2])});
      }
    }
  });
  for (const name of ['openTavernCharacterModal', 'saveCharacterCard']) {
    const match = source.match(new RegExp('(?:async )?function ' + name + '\\([^]*?\\n\\}'));
    assert.ok(match, name);
    vm.runInContext(match[0], state);
  }
  return {state, elements, writes, markup:() => markup};
}

test('character card fields survive repeated unchanged edit/save cycles without entity corruption', async () => {
  const text = `A&B <正文> "双引号" '单引号' &amp; &lt;`;
  const card = {id:'active', name:text, description:text, personality:text, scenario:text, firstMessage:text, extensions:{note:'preserved'}};
  const app = editor(card);
  const fields = {name:'cc-name', description:'cc-desc', personality:'cc-personality', scenario:'cc-scenario', firstMessage:'cc-firstmsg'};
  for (let cycle = 0; cycle < 3; cycle++) {
    app.state.openTavernCharacterModal();
    for (const [field, id] of Object.entries(fields)) assert.equal(app.elements.get(id).value, card[field], field + ' cycle ' + cycle);
    await app.state.saveCharacterCard();
    for (const field of Object.keys(fields)) {
      assert.equal(app.state.tavernState.characterCard[field], card[field]);
      assert.equal(app.writes.at(-1)[field], card[field]);
    }
    assert.deepEqual(app.writes.at(-1).extensions, card.extensions);
  }
});

test('character card previews and form values keep imported markup inert', () => {
  const payload = `<img src=x onerror=alert(1)>"&'</textarea><script>alert(1)</script>`;
  const app = editor({name:payload, description:payload, personality:payload, scenario:payload, firstMessage:payload});
  app.state.openTavernCharacterModal();
  assert.doesNotMatch(app.markup(), /<img\b|<script\b|onerror="/i);
  assert.match(app.markup(), /class="char-avatar-lg">&lt;<\/div>/);
  for (const id of ['cc-name', 'cc-desc', 'cc-personality', 'cc-scenario', 'cc-firstmsg']) assert.equal(app.elements.get(id).value, payload);
});
