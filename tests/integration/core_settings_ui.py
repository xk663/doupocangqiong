"""Run the real preferences panel in an isolated Chromium profile using synthetic data."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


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
    expect(pane.locator('#core-cultivation')).to_contain_text('修炼方式')
    choose('backup')
    pane.locator('summary').first.click()
    pane.locator('#discord-webhook-input').fill('unsaved')
    choose('connection')
    button('放弃')
    expect(pane.locator('[data-section=connection]')).to_be_visible()
    assert page.evaluate('!GameState.settings.discordWebhook')
    page.evaluate("GameState.settings.apis[0].apiKey='fixture-key-never-export';GameState.settings.apis[0].key='fixture-key-never-export';GameState.player.name='存档测试'")
    choose('backup')
    with page.expect_download() as downloaded:
        button('导出当前进度')
    progress=downloaded.value.path().read_bytes()
    assert b'fixture-key-never-export' not in progress
    assert page.evaluate('raw => SaveManager.parseBackup(raw).player.name',progress.decode('utf-8'))=='存档测试'
    count=page.evaluate('SaveManager.read().length')
    pane.locator('#core-import').set_input_files({'name':'roundtrip.json','mimeType':'application/json','buffer':progress})
    page.wait_for_function('count => SaveManager.read().length > count',arg=count)
    pane.locator('summary').last.click()
    page.once('dialog',lambda dialog: dialog.accept())
    button('备份配置')
    page.evaluate("GameState.settings.apis[0].name='临时修改'; GameState.settings.apis[0].apiKey='changed'")
    page.once('dialog',lambda dialog: dialog.dismiss())
    button('恢复配置')
    assert page.evaluate('GameState.settings.apis[0].name') == '临时修改'
    page.once('dialog',lambda dialog: dialog.accept())
    button('恢复配置')
    assert page.evaluate('GameState.settings.apis[0].name') == '写入失败时保留'
    assert page.evaluate('GameState.settings.apis[0].apiKey')=='fixture-key-never-export'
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


root = Path(__file__).resolve().parents[2]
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
        browser=runtime.chromium.launch()
        page=browser.new_page(reduced_motion='reduce')
        page.on('pageerror',lambda error: errors.append(str(error)))
        page.route('**/*',handle)
        exercise(page)
        assert len(calls)==5, calls
        assert not errors, errors
        browser.close()
    print('PASS core preferences: five viewports, model list, saved types, retry, drafts, theme, backup, legacy API, route overrides and fallback')
finally:
    server.shutdown()
    server.server_close()
