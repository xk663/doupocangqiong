'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');

const base = new URL(process.argv[2] || process.env.FLAME_BASE_URL || 'http://127.0.0.1:8090/');
const output = path.resolve(process.argv[3] || path.join(__dirname, '../../output/flame-phase3'));
const lotus = '.fire-row[data-rank="19"]';
const failure = '林岚尝试炼化青莲地心火失败，原因是经脉受损，消耗了血莲丹。';
const success = '林岚成功收服了青莲地心火。';
const loss = '林岚失去了青莲地心火。';

async function ready(page) {
  await page.waitForFunction(() => typeof tavernState !== 'undefined' && !tavernState.isLoading &&
    db && !initializeGamePage.pending && GameStore.canWrite());
}

async function openRefinement(page) {
  if (!await page.locator('#sidebar-flames').isVisible()) await page.click('#sidebar-more');
  await page.click('#sidebar-flames');
  if (await page.locator('.fire-back').isVisible()) await page.click('.fire-back');
  await page.click(lotus);
  await page.click('#fire-tab-refine');
  await page.locator('#fire-panel-refine').waitFor();
  assert.equal(await page.textContent('#fire-name'), '青莲地心火');
}

async function settle(page, stage, kind, evidence) {
  const record = await page.evaluate(async ({stage, kind, evidence}) => {
    const player = GameState.player;
    const day = (player.flameChronicle?.records[19]?.events.length || 0) + 1;
    const update = {rank:19, stage, kind, source:'confirmed', evidence, holder:stage === 'owned' ? player.name : ''};
    const {cleaned, updates} = FlameCore.extract(evidence + '<flame_updates>' + JSON.stringify([update]) + '</flame_updates>');
    const outcome = FlameCore.apply(player.flameChronicle, updates, {
      body:cleaned, playerName:player.name, catalog:HEAVENLY_FLAMES, turn:'fixture-' + day, time:`1年3月${day}日`
    });
    if (outcome.errors.length) throw Error(outcome.errors.join('；'));
    const flameChronicle = JSON.parse(JSON.stringify(outcome.state));
    await GameTransactions.commit({player:{...player, flameChronicle}});
    FlameUI.render();
    return GameState.player.flameChronicle.records[19];
  }, {stage, kind, evidence});
  assert.equal(record.stage, stage, evidence);
  assert.equal(record.events.at(-1).evidence, evidence);
  return record;
}

async function reload(page, expected) {
  await page.reload();
  await ready(page);
  await page.evaluate(() => continueGame());
  assert.deepEqual(await page.evaluate(() => GameState.player.flameChronicle.records[19]), expected);
  await openRefinement(page);
}

async function capture(page, name, focus) {
  await page.evaluate(() => document.fonts.ready);
  await page.locator('.fire-art').evaluate(image => image.decode());
  if (focus) await focus.evaluate(element => element.scrollIntoView({block:'center', behavior:'instant'}));
  const overflow = await page.locator('#fire-atlas, #fire-detail, #fire-panel-refine').evaluateAll(elements =>
    elements.filter(element => element.scrollWidth > element.clientWidth + 1).map(element => element.id));
  assert.deepEqual(overflow, [], name + ' horizontal overflow: ' + overflow.join(', '));
  await page.screenshot({path:path.join(output, name + '.png'), fullPage:true, animations:'disabled'});
}

async function exercise(browser, mobile) {
  const device = mobile ? 'mobile' : 'desktop';
  const viewport = mobile ? {width:390,height:844} : {width:1440,height:960};
  const context = await browser.newContext({viewport, isMobile:mobile, hasTouch:mobile, reducedMotion:'reduce'});
  try {
    const errors = [];
    await context.route('**/*', route => {
      const request = route.request(), url = new URL(request.url());
      if (url.origin === base.origin && request.method() === 'GET') return route.continue();
      if (url.pathname === '/api/presence/heartbeat') return route.fulfill({status:404});
      errors.push(request.method() + ' ' + url.pathname);
      return route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base.href);
    await ready(page);
    await page.evaluate(async () => {
      GameState.phase = 'game';
      Object.assign(GameState.player, {
        name:'林岚', race:'human', realm:'斗师 · 三星', soulRealm:'凡境', condition:'轻伤',
        skills:[{name:'焚诀', type:'功法'}], inventory:[{id:'blood-lotus', name:'血莲丹', qty:1}]
      });
      showView('view-game');
      await initGameWorld();
      await createNewTavernChat();
    });
    const snapshot = () => page.evaluate(() => JSON.stringify([GameState.player, getActiveChat().messages]));
    const editor = page.locator('#tavern-input'), panel = page.locator('#fire-panel-refine');
    const collect = panel.getByRole('button', {name:/搜集材料/});
    const attempt = panel.getByRole('button', {name:/冒险尝试/});
    async function review(name, evidence) {
      const before = await snapshot(), input = await editor.inputValue();
      await panel.getByRole('button', {name}).click();
      const history = panel.locator('#fire-attempts');
      assert.equal(await history.evaluate(section => section === document.activeElement), true);
      assert.ok((await history.innerText()).includes(evidence));
      assert.equal(await editor.inputValue(), input);
      assert.equal(await snapshot(), before);
    }
    const original = await snapshot();
    await editor.fill('已有行动草稿');
    await openRefinement(page);
    assert.equal(await attempt.count(), 0);
    assert.equal(await snapshot(), original);
    await settle(page, 'contact', 'discovery', '林岚接触到了青莲地心火的本体。');
    const prepared = await snapshot();
    const checklist = await panel.innerText();
    for (const item of ['焚诀','血莲丹','冰灵寒泉','纳灵','轻伤','风险']) assert.ok(checklist.includes(item), item);
    assert.match(checklist, /血莲丹[\s\S]{0,50}×\s*1/);
    assert.equal(await attempt.isVisible(), true);
    await capture(page, device + '-refine');
    await capture(page, device + '-materials', panel.getByText('冰灵寒泉').filter({visible:true}).last());
    await collect.click();
    assert.equal(await editor.inputValue(), '已有行动草稿');
    assert.match(await page.textContent('#notifications-container'), /已有草稿/);
    await page.click('#sidebar-tavern');
    await editor.fill('');
    await openRefinement(page);
    for (const flag of ['isLoading', 'isSending']) {
      await page.evaluate(key => { tavernState[key] = true; }, flag);
      await collect.click();
      assert.equal(await editor.inputValue(), '');
      assert.equal(await panel.isVisible(), true);
      assert.match(await page.textContent('#notifications-container'), /等|加载|发送中/);
      await page.evaluate(key => { tavernState[key] = false; }, flag);
    }
    await collect.click();
    await editor.waitFor();
    const draft = await editor.inputValue();
    for (const fact of ['青莲地心火','冰灵寒泉','纳灵','轻伤','风险']) assert.ok(draft.includes(fact), draft);
    assert.equal(await editor.isEditable(), true);
    assert.equal(await snapshot(), prepared);
    await editor.fill('');
    await openRefinement(page);
    await attempt.click();
    await editor.waitFor();
    assert.match(await editor.inputValue(), /冒险|尝试/);
    assert.equal(await snapshot(), prepared);
    await editor.fill('');
    await openRefinement(page);
    await settle(page, 'failed', 'failure', failure);
    const failed = await snapshot();
    await review(/复盘/, failure);
    const retry = panel.getByRole('button', {name:/重新筹备/});
    await retry.click();
    await editor.waitFor();
    const retryDraft = await editor.inputValue();
    assert.match(retryDraft, /重新安排准备|重新筹备/);
    assert.ok(retryDraft.includes(failure));
    assert.equal(await snapshot(), failed);
    await openRefinement(page);
    await retry.click();
    assert.equal(await panel.isVisible(), true);
    assert.equal(await editor.inputValue(), retryDraft);
    assert.equal(await snapshot(), failed);
    await page.click('#sidebar-tavern');
    await editor.fill('');
    await openRefinement(page);
    const owned = await settle(page, 'owned', 'refine', success);
    assert.equal(owned.holder, '林岚');
    await reload(page, owned);
    assert.equal(await attempt.count(), 0);
    await review(/回看/, success);
    assert.ok((await panel.textContent()).includes(failure));
    assert.ok((await panel.textContent()).includes(success));
    const lost = await settle(page, 'lost', 'loss', loss);
    assert.equal(lost.holder, '');
    assert.equal(lost.events.length, 4);
    await reload(page, lost);
    for (const evidence of [failure, success, loss]) assert.ok((await panel.textContent()).includes(evidence), evidence);
    assert.equal(await attempt.count(), 0);
    await capture(page, device + '-history', panel.locator(':scope > :last-child'));
    const condition = '<em data-flame-test="condition">轻伤</em>';
    await page.evaluate(value => {
      GameState.player.condition = value;
      FlameUI.render();
    }, condition);
    assert.ok((await panel.innerText()).includes(condition));
    assert.equal(await panel.locator('[data-flame-test]').count(), 0);
    if (mobile) {
      await page.click('.fire-back');
      assert.equal(await page.locator(lotus).isVisible(), true);
    }
    assert.deepEqual(errors, []);
    console.log(device + ' passed: preparation, drafts, failure, ownership, loss and reload');
  } finally { await context.close(); }
}

async function main() {
  assert.ok(['localhost','127.0.0.1'].includes(base.hostname), 'Use a local npm start URL');
  const browser = await chromium.launch({headless:true});
  try {
    await exercise(browser, false);
    await exercise(browser, true);
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
