"""Run the real preferences panel in an isolated Chromium profile using synthetic data."""
import json
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check_fresh_import(browser, raw):
    page = browser.new_page(reduced_motion='reduce', viewport={'width':390, 'height':844})
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.route('**/*', handle)
    page.goto(origin)
    page.locator('#btn-settings').click()
    page.locator('[data-core-page=backup]').click()
    expect(page.locator('[data-backup-time]')).to_contain_text('尚无本机副本')
    page.once('dialog', lambda dialog: dialog.accept())
    page.locator('#config-import').set_input_files({'name':'transfer.json','mimeType':'application/json','buffer':raw})
    expect(page.locator('[data-backup-status]')).to_contain_text('已导入')
    page.reload()
    page.wait_for_function('typeof db !== "undefined" && db && !tavernState.isLoading')
    assert page.evaluate('''async () => {
        const api = GameState.settings.apis[0], card = tavernState.characterCard;
        const preset = tavernState.presets.find(row => row.id === 'fixture-preset');
        return api.model === 'changed-model' && !api.apiKey && !api.key && preset.settings.apiId === api.id
            && !GameState.settings.beautyApi.apiKey && Theme.current() === 'night'
            && card.lorebookIds.includes('fixture-book') && card.pausedLorebookIds.includes('fixture-book')
            && card.extensions.regex_scripts[0].id === 'card-rule'
            && regexScripts.some(row => row.id === 'fixture-regex')
            && !GameState.player.lifeId && !tavernState.chats.length && !await db.chats.count()
            && !localStorage.getItem(SAVES_KEY) && !await db.lorebooks.get('private-book-not-config');
    }''')
    page.close()


def exercise_config_backup(page, pane):
    backup = pane.locator('[data-section=backup]')
    status = backup.locator('[data-backup-status]')
    button = lambda label: backup.get_by_role('button', name=label, exact=True)
    fixture_key = 'fixture-key-never-export'
    page.evaluate('''async key => {
        const primary = GameState.settings.apis[0];
        Object.assign(primary, {apiKey:key, key});
        Object.assign(GameState.settings, {discordWebhook:'hook-not-config',
            beautyApi:{url:primary.url, backend:primary.backend, apiKey:key, enabled:false},
            sceneDialogue:{enabled:false, map:primary.id, residence:''}});
        Object.assign(GameState.player, {name:'player-not-config', lifeId:'life-not-config'});
        const chat = createChatSession({messages:[createChatMessage('user','message-not-config')]});
        await GameTransactions.startChat(chat, tavernState.tavernSettings);
        const book = createLorebook({id:'fixture-book', entries:[createLorebookEntry({content:'备份条目'})]});
        const privateBook = createLorebook({id:'private-book-not-config', scenarioOwner:{lifeId:chat.lifeId}});
        const preset = createPreset({id:'fixture-preset'});
        preset.prompts[0].content = '备份提示词';
        preset.settings.apiId = primary.id;
        preset.st_fields = {extensions:{regex_scripts:[{id:'preset-rule',findRegex:'preset'}],
            custom_include_headers:key, messages:['message-not-config']}};
        Object.assign(tavernState.characterCard, {description:'card-not-config',
            extensions:{regex_scripts:[{id:'card-rule',findRegex:'card'}]},
            lorebookIds:[book.id], pausedLorebookIds:[book.id]});
        await db.characterCard.put(tavernState.characterCard);
        tavernState.lorebooks.push(book, privateBook);
        tavernState.presets.push(preset);
        regexScripts.push({id:'fixture-regex', scriptName:'测试替换', placement:[2], findRegex:'/测试/g', replaceString:'备份正则'});
        await db.lorebooks.bulkPut([book, privateBook]);
        await db.presets.put(preset);
        if (!saveToLocalStorage() || !SaveManager.create()) throw Error('无法创建测试进度');
    }''', fixture_key)

    def progress():
        return page.evaluate('''async () => {
            const {settings, ...runtime} = GameStorage.readRuntime();
            const {activeChatId, playerState, runtimeState} = await db.tavernSettings.get('main');
            return {runtime, activeChatId, playerState, runtimeState, player:GameState.player,
                stamp:GameStorage.readRuntime().settings.playerSavedAt, snapshots:TimeRewind.snapshots,
                rewind:await db.tavernSettings.get('rewind:life-not-config'),
                active:tavernState.activeChatId, chats:tavernState.chats, savedChats:await db.chats.toArray(),
                privateBook:await db.lorebooks.get('private-book-not-config'), saves:localStorage.getItem(SAVES_KEY)};
        }''')

    def change_config():
        page.evaluate('''async () => {
            GameState.settings.apis[0].name = '临时修改';
            const book = tavernState.lorebooks.find(row => row.id === 'fixture-book');
            const preset = tavernState.presets.find(row => row.id === 'fixture-preset');
            book.entries[0].content = preset.prompts[0].content = '已改动';
            regexScripts.find(row => row.id === 'fixture-regex').replaceString = '已改动';
            await db.lorebooks.put(book);
            await db.presets.put(preset);
            if (!saveToLocalStorage()) throw Error('无法写入测试配置');
        }''')

    def check_config():
        live, stored = page.evaluate('''async () => {
            const fields = (settings, book, preset, scripts) => [settings.apis[0].name, book.entries[0].content,
                preset.prompts[0].content, scripts.find(row => row.id === 'fixture-regex').replaceString];
            const saved = GameStorage.readRuntime().settings;
            return [fields(GameState.settings, tavernState.lorebooks.find(row => row.id === 'fixture-book'),
                tavernState.presets.find(row => row.id === 'fixture-preset'), regexScripts),
                fields(saved, await db.lorebooks.get('fixture-book'), await db.presets.get('fixture-preset'), saved.regexScripts)];
        }''')
        assert live == stored == ['写入失败时保留', '备份条目', '备份提示词', '备份正则']

    pane.locator('[data-core-page=backup]').click()
    expect(backup.locator('#discord-webhook-input, #core-import')).to_have_count(0)
    page.once('dialog', lambda dialog: dialog.accept())
    button('备份到本机').click()
    expect(button('恢复本机备份')).to_be_enabled()
    with page.expect_download() as downloaded:
        button('导出配置').click()
    raw = downloaded.value.path().read_bytes()
    config = json.loads(raw)
    assert config['type'] == 'doupo-config' and config['version'] == 1
    assert config['settings']['apis'][0]['model'] == 'changed-model'
    assert not {'chats','snapshots','player','worldState','gameTime','saves','runtimeState'}.intersection(config)
    for marker in [fixture_key, 'player-not-config', 'life-not-config', 'message-not-config', 'private-book-not-config',
                   'card-not-config', 'hook-not-config']:
        assert marker.encode() not in raw
    assert config['card']['regexScripts'][0]['id'] == 'card-rule'
    preset = next(row for row in config['presets'] if row['id'] == 'fixture-preset')
    assert preset['settings']['apiId'] == config['settings']['apis'][0]['id']
    assert preset['st_fields']['extensions']['regex_scripts'][0]['id'] == 'preset-rule'
    for field, identifier in [('lorebooks','fixture-book'), ('presets','fixture-preset'), ('regexScripts','fixture-regex')]:
        assert any(row['id'] == identifier for row in config[field])
    check_fresh_import(page.context.browser, raw)

    checkbox = backup.locator('[data-include-keys]')
    checkbox.check()
    page.once('dialog', lambda dialog: dialog.accept())
    with page.expect_download() as downloaded:
        button('导出配置').click()
    with_keys = json.loads(downloaded.value.path().read_bytes())
    assert with_keys['settings']['apis'][0]['apiKey'] == fixture_key
    assert with_keys['settings']['beautyApi']['apiKey'] == fixture_key
    assert 'discordWebhook' not in with_keys['settings']
    expect(checkbox).not_to_be_checked()

    page.evaluate('''async () => {
        Object.assign(GameState.settings.apis[0], {apiKey:'changed', key:'changed'});
        const local = createLorebook({id:'only-local'});
        tavernState.lorebooks.push(local);
        await db.lorebooks.put(local);
        Object.assign(tavernState.characterCard, {description:'updated-card', extensions:{}});
        await db.characterCard.put(tavernState.characterCard);
        GameState.player.name = '备份后的人物';
        const chat = getActiveChat();
        chat.messages.push(createChatMessage('assistant','备份后的消息'));
        await GameTransactions.commit({chat, player:GameState.player});
        if (!SaveManager.create()) throw Error('无法保存新进度');
    }''')
    change_config()
    before = progress()
    page.once('dialog', lambda dialog: dialog.dismiss())
    button('恢复本机备份').click()
    expect(status).to_contain_text('已取消')
    assert page.evaluate('GameState.settings.apis[0].name') == '临时修改'

    def stored_config():
        return page.evaluate('''async () => [localStorage.getItem('doupo_runtime'), localStorage.getItem('doupo_settings'),
            await db.lorebooks.get('fixture-book'), await db.presets.get('fixture-preset'),
            await db.characterCard.get('active'), await db.tavernSettings.get('main'), GameState.settings, regexScripts]''')

    saved = stored_config()
    page.evaluate('''() => {
        const original = Storage.prototype.setItem;
        Storage.prototype.setItem = function(key, value) {
            if (key === 'doupo_settings') {
                Storage.prototype.setItem = original;
                throw new DOMException('quota', 'QuotaExceededError');
            }
            return original.call(this, key, value);
        };
    }''')
    page.once('dialog', lambda dialog: dialog.accept())
    button('恢复本机备份').click()
    expect(status).to_contain_text('空间不足')
    assert stored_config() == saved and progress() == before
    page.evaluate('''() => {
        const stage = GameStorage.stageSettings;
        GameStorage.stageSettings = (...args) => {
            GameStorage.stageSettings = stage;
            const rollback = stage(...args);
            Dexie.currentTransaction.abort();
            return rollback;
        };
    }''')
    page.once('dialog', lambda dialog: dialog.accept())
    button('恢复本机备份').click()
    expect(status).to_contain_text('操作失败')
    assert stored_config() == saved and progress() == before
    page.once('dialog', lambda dialog: dialog.accept())
    button('恢复本机备份').click()
    expect(status).to_contain_text('已恢复')
    assert page.evaluate('GameState.settings.apis[0].apiKey') == fixture_key
    assert page.evaluate('''async () => {
        const selected = await db.characterCard.get('active');
        return selected.description === 'updated-card' && selected.extensions.regex_scripts[0].id === 'card-rule'
            && !!await db.lorebooks.get('only-local') && tavernState.lorebooks.some(book => book.id === 'only-local');
    }''')
    check_config()
    assert progress() == before

    change_config()
    before = progress()
    with page.expect_file_chooser() as chooser:
        button('导入配置').click()
    assert chooser.value.element.get_attribute('id') == 'config-import'
    page.once('dialog', lambda dialog: dialog.accept())
    chooser.value.set_files({'name':'roundtrip.json','mimeType':'application/json','buffer':raw})
    expect(status).to_contain_text('已导入')
    check_config()
    assert progress() == before
    assert page.evaluate('GameState.settings.apis[0].apiKey') == fixture_key

    def upload(data):
        backup.locator('#config-import').set_input_files({'name':'test.json', 'mimeType':'application/json',
                                                          'buffer':json.dumps(data).encode()})

    saved = stored_config()
    upload({'type':'doupo-save', 'version':2, 'player':{}})
    expect(status).to_contain_text('存档管理')
    assert stored_config() == saved
    config['lorebooks'].append({'id':'private-book-not-config','name':'冲突','entries':[]})
    page.once('dialog', lambda dialog: dialog.accept())
    upload(config)
    expect(status).to_contain_text('冲突')
    assert stored_config() == saved and progress() == before
    config['lorebooks'].pop()
    config['settings']['apis'][0]['url'] = 'https://other.invalid/v1'
    config['settings']['beautyApi']['backend'] = 'gemini'
    page.once('dialog', lambda dialog: dialog.accept())
    upload(config)
    expect(status).to_contain_text('已导入')
    assert page.evaluate('''() => {
        const settings = GameStorage.readRuntime().settings;
        return !settings.apis[0].apiKey && !settings.apis[0].key && !settings.beautyApi.apiKey;
    }''')
    assert progress() == before
    page.evaluate('''data => localStorage.setItem('doupo_api_backup', JSON.stringify(data))''', with_keys['settings'])
    page.reload()
    page.locator('#btn-settings').click()
    pane.locator('[data-core-page=backup]').click()
    expect(button('恢复本机备份')).to_be_enabled()
    before = progress()
    page.once('dialog', lambda dialog: dialog.accept())
    button('恢复旧版接口').click()
    expect(status).to_contain_text('已恢复旧版接口')
    assert page.evaluate('GameState.settings.apis[0].apiKey') == fixture_key
    assert page.evaluate('GameState.settings.beautyApi.backend') == 'gemini'
    check_config()
    assert progress() == before


def exercise(page):
    page.set_default_timeout(4500)
    page.goto(origin)
    page.locator('#btn-settings').click()
    pane = page.locator('.core-pane')
    choose = lambda name: pane.locator(f'[data-core-page="{name}"]').click()
    button = lambda label: pane.get_by_role('button', name=label, exact=True).click()
    def set_field(name, value):
        field = pane.locator(f'input[data-field="{name}"]')
        field.fill(value)
        field.blur()

    def fits():
        assert page.locator('#settings-body').evaluate('node => node.scrollWidth <= node.clientWidth + 1')

    def add():
        button('＋ 添加接口')
        expect(pane.locator('[data-backend]')).to_have_text(['OpenAI 兼容','OpenAI Responses','Anthropic 兼容','Gemini 兼容'])
        expect(pane.locator('[data-backend][aria-pressed=true]')).to_have_text('OpenAI 兼容')

    for width, height in [(320,640),(390,844),(844,390),(768,900),(1440,940)]:
        page.set_viewport_size({'width':width, 'height':height})
        choose('connection')
        fits()
        add()
        fits()
        set_field('url','https://fixture.invalid/v1')
        for backend in ['responses','gemini','openai','anthropic']:
            pane.locator(f'[data-backend="{backend}"]').click()
            expect(pane.locator('[data-field="url"]')).to_have_value('https://fixture.invalid/v1')
            expect(pane.locator('[aria-pressed=true][data-backend]')).to_have_attribute('data-backend',backend)
            fits()
        button('查询模型')
        expect(pane.locator('input[data-field=model]')).to_have_value('fixture-one')
        expect(pane.locator('[id^=api-model-query]')).to_be_enabled()
        pane.locator('select[data-field=model]').select_option('fixture-two')
        expect(pane.locator('input[data-field=model]')).to_have_value('fixture-two')
        button('完成')
        fits()
        for section in ['rules','reading','backup']:
            choose(section)
            fits()
    choose('connection')
    pane.locator('[data-edit-id]').first.click()
    expect(pane.locator('[data-backend=anthropic]')).to_have_attribute('aria-pressed','true')
    page.evaluate('window.originalSave=saveToLocalStorage;saveToLocalStorage=()=>false')
    set_field('name','写入失败时保留')
    expect(pane.locator('#api-save-status')).to_contain_text('保存失败')
    set_field('model','retry-model')
    expect(pane.locator('[id^=api-model-query]')).to_be_disabled()
    expect(pane.get_by_role('button', name='路由测试')).to_be_disabled()
    assert page.evaluate('GameState.settings.apis[0].name') != '写入失败时保留'
    assert page.evaluate('GameState.settings.apis[0].model') == 'fixture-two'
    page.evaluate('saveToLocalStorage=window.originalSave')
    button('重试保存')
    assert page.evaluate('GameState.settings.apis[0].name') == '写入失败时保留'
    assert page.evaluate('GameState.settings.apis[0].model') == 'retry-model'
    expect(pane.locator('[id^=api-model-query]')).to_be_enabled()
    button('路由测试')
    probe=page.locator('.model-probe-dialog')
    expect(probe).to_contain_text('可能产生一次模型调用费用')
    probe.get_by_role('button',name='关闭').click()
    page.evaluate("ApiSettings.recordTest(GameState.settings.apis[0],'模拟已通过')")
    expect(pane.locator('[data-probe-status]')).to_contain_text('模拟已通过')
    set_field('model','changed-model')
    expect(pane.locator('[data-probe-status]')).to_have_text('尚未测试')
    button('完成')
    choose('rules')
    expect(pane.locator('[data-rule]')).to_have_count(4)
    pane.locator('[data-rule=semantic]').click()
    button('编辑自定义')
    draft='草稿</textarea><b>仅文本</b>\n第二行'
    text=pane.locator('textarea')
    text.fill(draft)
    page.keyboard.press('Escape')
    button('继续编辑')
    expect(text).to_have_value(draft)
    choose('backup')
    button('保存并离开')
    expect(pane.locator('[data-section=backup]')).to_be_visible()
    choose('rules')
    pane.locator('[data-rule=semantic]').click()
    button('使用默认')
    assert page.evaluate('GameState.settings.protocols.semantic.customContent')==draft
    assert page.evaluate('GameState.settings.protocols.semantic.content')!=draft
    page.reload()
    page.locator('#btn-settings').click()
    choose('rules')
    pane.locator('[data-rule=semantic]').click()
    button('恢复自定义')
    expect(text).to_have_value(draft)
    button('编辑自定义')
    text.fill('未保存')
    page.locator('[onclick*="switchSettingsTab"][onclick*="presets"]').first.click()
    button('继续编辑')
    expect(text).to_have_value('未保存')
    button('返回列表')
    button('放弃')
    expect(pane.locator('[data-rule]')).to_have_count(4)
    assert page.evaluate('GameState.settings.protocols.semantic.content')==draft
    choose('reading')
    button('玄墨夜')
    assert page.evaluate('Theme.effective()')=='night'
    exercise_config_backup(page, pane)
    page.evaluate("GameState.settings.apis.push({id:'old',backend:'ollama',model:'old-model',enabled:true,url:'http://localhost:11434'});openConnectionSettings()")
    expect(pane.locator('[data-edit-id=old]')).to_have_count(0)
    assert page.evaluate("GameState.settings.apis.at(-1).backend")== 'ollama'
    page.keyboard.press('Escape')
    expect(page.locator('#settings-panel')).to_have_count(0)
    page.evaluate('''() => {
        const [first,second]=GameState.settings.apis;
        second.name='地图通道';
        tavernState.presets=[{id:'default',name:'示例预设',settings:{apiId:first.id,openai_model:'custom-model'}}];
        openConnectionSettings();
    }''')
    expect(pane.locator('.core-notice')).to_have_count(0)
    page.evaluate("GameState.phase='game';openConnectionSettings()")
    expect(pane.locator('.core-notice')).to_contain_text('custom-model，由预设「示例预设」指定')
    page.evaluate('''() => {
        const input=document.getElementById('tavern-input') || document.body.appendChild(document.createElement('textarea'));
        input.id='tavern-input';
        input.sceneDraft={source:'map'};
        GameState.settings.sceneDialogue={enabled:true,map:GameState.settings.apis[1].id};
        openConnectionSettings();
    }''')
    expect(pane.locator('.core-notice')).to_contain_text('地图通道 · fixture-two，由地图交谈指定')
    page.evaluate("GameState.settings.sceneDialogue.map='missing';openConnectionSettings()")
    expect(pane.locator('.core-notice')).to_contain_text('场景 API 已停用或移除')
    assert page.evaluate('GameState.settings.sceneDialogue.map')=='missing'
    page.evaluate("GameState.settings.sceneDialogue.enabled=false;tavernState.presets[0].settings.apiId='missing';GameState.settings.apis[0].enabled=false;openConnectionSettings()")
    expect(pane.locator('.core-notice')).to_contain_text('指定接口已停用或移除')
    expect(pane.locator('#connection-heading')).to_contain_text('回退接口')


def exercise_cultivation(page):
    page.goto(origin)
    page.locator('#btn-settings').click()
    pane = page.locator('.core-pane')
    choose = lambda name: pane.locator(f'[data-core-page="{name}"]').click()
    guide = pane.locator('[data-section=rules] #core-cultivation')

    def fits():
        assert page.locator('#settings-body').evaluate('node => node.scrollWidth <= node.clientWidth + 1')

    choose('rules')
    expect(guide).to_contain_text('创角后，可在修行概要选择修炼方式')
    expect(guide.locator('button')).to_have_count(0)
    choose('reading')
    expect(pane.locator('[data-section=reading] #core-cultivation')).to_have_count(0)
    page.evaluate("""() => {
        GameState.phase = 'game';
        showView('view-game');
        Object.assign(GameState.player,{realm:'斗之气·三段', talents:['e2']});
        delete GameState.player.cultivation;
    }""")
    choose('rules')
    expect(guide).to_contain_text('境界怎么提升？')
    expect(guide).to_contain_text('当前人生 · 自由叙事')
    expect(guide).to_contain_text('2 金币、3 历练和 2 个游戏小时')
    expect(guide).to_contain_text('+32.5')
    for width, height in [(320,640),(390,844),(844,390),(876,889),(1280,800)]:
        page.set_viewport_size({'width':width, 'height':height})
        fits()
    jump=guide.get_by_role('button',name='去修行概要切换')
    page.evaluate('''() => {
        const original=FeatureRuntime.ensureView;
        FeatureRuntime.ensureView=() => new Promise(resolve => {
            window.finishSummary=() => {FeatureRuntime.ensureView=original;resolve();};
        });
    }''')
    jump.click()
    expect(jump).to_be_disabled()
    choose('reading')
    page.evaluate('finishSummary()')
    expect(pane.locator('[data-section=reading]')).to_be_visible()
    page.evaluate("GameState.player.cultivation={mode:'rules', xp:6, progress:95}")
    choose('rules')
    expect(guide).to_contain_text('修炼一次 +5')
    choose('reading')
    page.evaluate("GameState.player.realm='斗者·一星'")
    choose('rules')
    expect(guide).to_contain_text('已到达本版规则修炼终点')
    choose('reading')
    page.evaluate("GameState.player.realm='斗之气·三段';GameState.player.cultivation.progress=32.5")
    snapshot='JSON.stringify([GameState.player,Economy,GameTime,GameState.settings.battle])'
    before=page.evaluate(snapshot)
    choose('rules')
    expect(guide).to_contain_text('当前人生 · 规则修炼')
    jump.click()
    expect(page.locator('#settings-panel')).to_have_count(0)
    expect(page.locator('#game-view-summary .cultivation-modes [aria-pressed=true]')).to_have_text('规则修炼')
    expect(page.locator('#game-view-summary .cultivation-actions button').first).to_be_visible()
    expect(page.locator('#game-view-summary .cultivation-cost')).to_contain_text('进展 +32.5')
    assert page.evaluate(snapshot)==before


parser = argparse.ArgumentParser()
parser.add_argument('--cultivation', action='store_true', help='Only check the cultivation guide and summary navigation')
parser.add_argument('--firefox', action='store_true', help='Run the same preferences flow in Firefox')
parser.add_argument('--root', type=Path, default=Path(__file__).resolve().parents[2])
args = parser.parse_args()
root = args.root.resolve()
server = ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=root))
Thread(target=server.serve_forever,daemon=True).start()
origin = 'http://127.0.0.1:%d/' % server.server_port
errors=[]
calls=[]


def handle(route):
    request=route.request
    if request.url.startswith(origin):
        route.continue_()
    elif request.url == 'https://fixture.invalid/v1/models' and request.method == 'GET':
        calls.append(request.url)
        route.fulfill(json={'data':[{'id':'fixture-one'},{'id':'fixture-two'}]},headers={'Access-Control-Allow-Origin':'*'})
    else:
        if request.url.startswith('https://fixture.invalid/'):
            errors.append('Unexpected request: '+request.method+' '+request.url)
        route.abort()


try:
    with sync_playwright() as runtime:
        browser=(runtime.firefox if args.firefox else runtime.chromium).launch()
        page=browser.new_page(reduced_motion='reduce')
        page.on('pageerror',lambda error: errors.append(str(error)))
        page.route('**/*',handle)
        exercise_cultivation(page)
        assert not calls, calls
        if not args.cultivation:
            page.close()
            page=browser.new_page(reduced_motion='reduce')
            page.on('pageerror',lambda error: errors.append(str(error)))
            page.route('**/*',handle)
            exercise(page)
            assert len(calls)==5, calls
        assert not errors, errors
        browser.close()
    print('PASS cultivation guide navigation' if args.cultivation else 'PASS core preferences: model list, saved types, retry, drafts, theme, backup, legacy API, route overrides, fallback and cultivation guide navigation')
finally:
    server.shutdown()
    server.server_close()
