'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const engineApi = require('../assets/js/llm-engine.js');

function setup(options = {}) {
  const storage = engineApi.createMemoryStorage();
  const engine = new engineApi.TavernEngine({
    storage,
    provider: options.provider,
    getGameState: () => ({
      player: {name: '萧遥', level: 3, location: '王城', inventory: ['地图']},
      scene: {description: '夜色笼罩王城'},
      world: {time: 21},
      description: '这是一个修行世界。',
      behavior: '叙述要保持克制。',
      scenario: '玩家刚抵达王城。',
      persona: '谨慎的旅人。'
    }),
    getPlayer: () => ({name: '萧遥', level: 3, location: '王城'}),
    getScene: () => ({description: '夜色笼罩王城'})
  });
  return {engine, storage};
}

async function configured(options = {}) {
  const h = setup(options);
  await h.engine.init();
  await h.engine.saveConnection({id: 'mock', name: '模拟连接', baseUrl: 'https://example.test/v1', model: 'mock-model', stream: true});
  await h.engine.importPreset({
    id: 'story', name: '故事预设', settings: {temperature: 0.7, top_p: 0.9, max_tokens: 128, max_context: 2048},
    prompts: [
      {identifier: 'main', enabled: true, role: 'system', content: '{{description}} 玩家是 {{user}}。'},
      {identifier: 'scenario', enabled: true, role: 'system', content: '{{scenario}}'},
      {identifier: 'chatHistory', enabled: true, marker: true},
      {identifier: 'userInput', enabled: true, marker: true}
    ],
    prompt_order: [{identifier: 'main'}, {identifier: 'scenario'}, {identifier: 'chatHistory'}, {identifier: 'userInput'}]
  });
  await h.engine.importWorldbook({id: 'main-book', name: '主世界书', entries: [{id: 'night', keys: ['王城'], content: '夜间规则：城门将在子时关闭。', constant: false, position: 'before'}]});
  await h.engine.importRegexProfile({id: 'rules', name: '测试规则', scripts: [
    {id: 'input-trim', scriptName: '输入替换', findRegex: '森林', replaceString: '王城', stage: 'input'},
    {id: 'output-mark', scriptName: '输出处理', findRegex: '秘密', replaceString: '线索', stage: 'output'},
    {id: 'display-hide', scriptName: '显示隐藏', findRegex: '<status>[\\s\\S]*?<\\/status>\\s*', replaceString: '', stage: 'display'}
  ]});
  await h.engine.connection.use('mock');
  await h.engine.preset.use('story');
  await h.engine.worldbook.enable(['main-book']);
  await h.engine.regex.use('rules');
  const sessionId = await h.engine.sessions.forSave(options.saveId || 'save-a');
  return {...h, sessionId};
}

test('preview compiles a request without writing history', async () => {
  const h = await configured();
  const preview = await h.engine.preview({sessionId: h.sessionId, input: '我去森林看看'});
  assert.match(preview.planId, /^plan_/);
  assert.equal(preview.request.model, 'mock-model');
  assert.equal(preview.request.messages.at(-1).content, '我去王城看看');
  assert.ok(preview.messages.some(message => message.content.includes('夜间规则')));
  assert.equal((await h.storage.messages(h.sessionId)).length, 0);
  assert.equal(preview.activatedEntries[0].id, 'night');
  assert.equal(preview.tokenUsage.mode, '估算');
});

test('generation commits raw, persistent and display content after the provider completes', async () => {
  const provider = {generate: async (_connection, _request, callbacks) => {
    callbacks.onToken('<status>HP:80</status>');
    callbacks.onToken('这里有一个秘密。');
    return {content: '<status>HP:80</status>这里有一个秘密。'};
  }};
  const h = await configured({provider});
  const events = [];
  h.engine.addEventListener('generation:complete', event => events.push(event.detail));
  const result = await h.engine.generate({sessionId: h.sessionId, input: '进入森林'});
  assert.equal(result.rawContent, '<status>HP:80</status>这里有一个秘密。');
  assert.equal(result.content, '<status>HP:80</status>这里有一个线索。');
  assert.equal(result.displayContent, '这里有一个线索。');
  const messages = await h.storage.messages(h.sessionId);
  assert.equal(messages.length, 2);
  assert.equal(messages[1].rawContent, result.rawContent);
  assert.equal(messages[1].content, result.content);
  assert.equal(messages[1].displayContent, result.displayContent);
  assert.equal(events.length, 1);
});

test('abort leaves no formal turn and emits an abort event', async () => {
  let release;
  const provider = {generate: async (_connection, _request, callbacks) => {
    callbacks.onToken('临时文本');
    await new Promise(resolve => { release = resolve; });
    callbacks.onToken('迟到文本');
    return {content: '临时文本迟到文本'};
  }};
  const h = await configured({provider});
  const aborts = [];
  h.engine.addEventListener('generation:abort', event => aborts.push(event.detail));
  const pending = h.engine.generate({sessionId: h.sessionId, input: '测试取消'});
  while (!release) await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.engine.abort({sessionId: h.sessionId}), true);
  release();
  await assert.rejects(pending, error => error.name === 'AbortError');
  assert.equal((await h.storage.messages(h.sessionId)).length, 0);
  assert.equal(aborts.length, 1);
});

test('different saves have independent sessions and histories', async () => {
  const provider = {generate: async (_connection, request, callbacks) => {
    const value = `回复：${request.messages.at(-1).content}`;
    callbacks.onToken(value);
    return {content: value};
  }};
  const h = await configured({provider});
  const second = await h.engine.sessions.forSave('save-b');
  await h.engine.generate({sessionId: h.sessionId, input: '甲'});
  await h.engine.generate({sessionId: second, input: '乙'});
  assert.deepEqual((await h.storage.messages(h.sessionId)).map(message => message.rawContent), ['甲', '回复：甲']);
  assert.deepEqual((await h.storage.messages(second)).map(message => message.rawContent), ['乙', '回复：乙']);
});

test('OpenAI-compatible provider handles UTF-8 chunks and SSE completion', async () => {
  const chunks = [
    'data: {"choices":[{"delta":{"content":"你"}}]}\n\n',
    'data: {"choices":[{"delta":{"content":"好"}}]}\n',
    '\ndata: [DONE]\n\n'
  ];
  const encoder = new TextEncoder();
  const response = {ok: true, body: new ReadableStream({
    start(controller) { for (const chunk of chunks) controller.enqueue(encoder.encode(chunk)); controller.close(); }
  })};
  const provider = new engineApi.OpenAICompatibleProvider({fetcher: async () => response});
  const received = [];
  const result = await provider.generate({baseUrl: 'https://example.test/v1', model: 'mock', stream: true, timeout: 1000}, {model: 'mock', messages: [{role: 'user', content: 'hi'}], stream: true}, {onToken: value => received.push(value)});
  assert.equal(result.content, '你好');
  assert.deepEqual(received, ['你', '好']);
});

test('OpenAI-compatible provider accepts JSON fallback while streaming is enabled', async () => {
  const provider = new engineApi.OpenAICompatibleProvider({fetcher: async () => ({
    ok: true,
    headers: {get: name => name.toLowerCase() === 'content-type' ? 'application/json' : null},
    body: new ReadableStream(),
    json: async () => ({choices: [{message: {content: '普通 JSON 回复'}}]})
  })});
  const result = await provider.generate({baseUrl: 'https://example.test/v1', model: 'mock', stream: true, timeout: 1000}, {model: 'mock', messages: [], stream: true});
  assert.equal(result.content, '普通 JSON 回复');
});

test('preset and worldbook serialization retain unknown fields', () => {
  const preset = engineApi.normalizePreset({id: 'p', name: 'P', futureField: {keep: true}, prompt_order: [{identifier: 'main'}], prompts: [{identifier: 'main', content: 'x'}]});
  const serializedPreset = engineApi.serializePreset(preset);
  assert.deepEqual(serializedPreset.futureField, {keep: true});
  const book = engineApi.normalizeWorldbook({id: 'b', name: 'B', futureField: 9, entries: [{id: 'e', keys: ['x'], content: 'y'}]});
  assert.equal(engineApi.serializeWorldbook(book).futureField, 9);
});

test('setvar macros stay drafts during preview and commit only after generation', async () => {
  const provider = {generate: async (_connection, request, callbacks) => {
    const value = `变量已进入请求：${request.messages.map(message => message.content).join('|')}`;
    callbacks.onToken(value);
    return {content: value};
  }};
  const h = await configured({provider});
  await h.engine.importPreset({id: 'macro-preset', name: '宏预设', settings: {max_context: 2048, max_tokens: 128}, prompts: [
    {identifier: 'main', role: 'system', content: '{{setvar::mood::镇定}} 当前状态：{{getvar::mood}}'},
    {identifier: 'chatHistory', marker: true}, {identifier: 'userInput', marker: true}
  ]});
  await h.engine.preset.use('macro-preset');
  const preview = await h.engine.preview({sessionId: h.sessionId, input: '读取 {{getvar::mood}}'});
  assert.ok(preview.request.messages.some(message => message.content.includes('镇定')));
  assert.deepEqual(await h.storage.variables(h.sessionId), {});
  await h.engine.generate({sessionId: h.sessionId, planId: preview.planId, input: '读取 {{getvar::mood}}'});
  assert.equal((await h.storage.variables(h.sessionId)).mood, '镇定');
});

test('regenerate restores the previous formal turn when the replacement request fails', async () => {
  let fail = false;
  const provider = {generate: async (_connection, request, callbacks) => {
    if (fail) throw new Error('模拟 provider 失败');
    const value = `回复：${request.messages.at(-1).content}`; callbacks.onToken(value); return {content: value};
  }};
  const h = await configured({provider});
  await h.engine.generate({sessionId: h.sessionId, input: '保留这一轮'});
  const before = await h.storage.messages(h.sessionId);
  fail = true;
  await assert.rejects(h.engine.regenerate({sessionId: h.sessionId}), /模拟 provider 失败/);
  assert.deepEqual(await h.storage.messages(h.sessionId), before);
});

test('URL normalization removes trailing slash duplication for model and chat endpoints', async () => {
  const calls = [];
  const provider = new engineApi.OpenAICompatibleProvider({fetcher: async (url) => {
    calls.push(String(url));
    return {ok: true, json: async () => ({choices: [{message: {content: 'ok'}}], data: []})};
  }});
  const connection = {baseUrl: 'https://example.test/v1/', stream: true};
  await provider.listModels(connection);
  await provider.generate(connection, {model: 'mock', messages: [{role: 'user', content: 'hi'}], stream: false});
  assert.deepEqual(calls, ['https://example.test/v1/models', 'https://example.test/v1/chat/completions']);
});

test('regex replacement supports numbered and named capture groups', () => {
  const result = engineApi.executeRegex(
    '姓名：萧遥，境界：斗者',
    [{id: 'groups', scriptName: '组合字段', findRegex: '姓名：(?<name>[^，]+)，境界：([^]+)', replaceString: '$<name>/$2/{{match}}', stage: 'output'}],
    'output'
  );
  assert.equal(result.value, '萧遥/斗者/姓名：萧遥，境界：斗者');
});

test('legacy regex placement three maps to display processing', () => {
  const script = engineApi.normalizeRegexScript({id: 'display', placement: [3], findRegex: '秘密', replaceString: '线索'});
  assert.equal(script.stage, 'display');
  assert.equal(engineApi.executeRegex('秘密', [script], 'display').value, '线索');
});

test('game macros and worldbook conditions can read the public game snapshot', () => {
  const macro = engineApi.resolveMacros('{{game.player.level}}', {game: {player: {level: 3}}});
  assert.equal(macro.value, '3');
  const result = engineApi.scanWorldbooks([
    {id: 'book', name: '条件书', entries: [{id: 'entry', keys: ['FOREST'], regex: true, conditions: [{path: 'player.level', operator: '>=', value: 3}], content: '可见'}]}
  ], ['forest'], {game: {player: {level: 3}}, random: () => 0});
  assert.equal(result.entries.length, 1);
});

test('worldbook probability is evaluated once after a matching entry fails', () => {
  const result = engineApi.scanWorldbooks([
    {id: 'book', entries: [{id: 'entry', keys: ['森林'], probability: 50, content: '随机条目'}]}
  ], ['森林'], {random: () => 0.99}, {maxRecursion: 8});
  assert.equal(result.entries.length, 0);
  assert.equal(result.trace.filter(row => row.reason === '概率未命中').length, 1);
});

test('custom providers may return content without streaming callbacks', async () => {
  const h = await configured({provider: {generate: async () => ({content: '直接返回的文本'})}});
  const result = await h.engine.generate({sessionId: h.sessionId, input: '测试直接返回'});
  assert.equal(result.rawContent, '直接返回的文本');
  assert.equal((await h.storage.messages(h.sessionId)).at(-1).content, '直接返回的文本');
});

test('selected engine configuration survives a new engine instance', async () => {
  const h = await configured();
  const restored = new engineApi.TavernEngine({storage: h.storage});
  await restored.init();
  assert.equal(restored.current.connectionId, 'mock');
  assert.equal(restored.current.presetId, 'story');
  assert.deepEqual(restored.current.worldbookIds, ['main-book']);
  assert.equal(restored.current.regexProfileId, 'rules');
});
