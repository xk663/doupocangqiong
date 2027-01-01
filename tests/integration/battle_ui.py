"""Optional browser regression. Requires Python Playwright and its Chromium build."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect
import os
import re

root = Path(__file__).resolve().parents[2]
class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

def shot(page, name):
    if os.getenv("BATTLE_SCREENSHOTS"):
        path = Path(os.environ["BATTLE_SCREENSHOTS"])
        path.mkdir(exist_ok=True, parents=True)
        page.screenshot(path=path / (name + ".png"))

server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=root))
Thread(target=server.serve_forever, daemon=True).start()
url = "http://127.0.0.1:%d/" % server.server_port
errors = []
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    def fresh(width=390, height=844, real=False, reduced=False):
        page = browser.new_page(viewport=dict(width=width,height=height),
                                reduced_motion="reduce" if reduced else "no-preference")
        page.set_default_timeout(4000)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda msg: errors.append(msg.text) if "跳过不可用" in msg.text else None)
        page.route("https://**/*", lambda route: route.abort())
        page.goto(url + ("index.html" if real else "tests/fixtures/battle.html"), wait_until="domcontentloaded")
        return page

    def duel(page):
        page.frame_locator(".battle-overlay iframe").locator("#battle").wait_for()
        f = next(f for f in page.frames if "assets/battle/index.html" in f.url)
        f.locator("#battle").wait_for()
        return f

    def check_targets(scope):
        small = scope.locator('button:visible').evaluate_all("""buttons => buttons
            .filter(button => button.offsetWidth < 44 || button.offsetHeight < 44)
            .map(button => [button.id || button.innerText, button.offsetWidth, button.offsetHeight])""")
        assert not small, small

    def check_layout(f):
        sizes = f.evaluate("""() => ({
            screen:[innerWidth,innerHeight],
            body:[document.body.scrollWidth,document.body.scrollHeight],
            confirm: document.querySelector('#confirm').getBoundingClientRect().bottom,
            clipped:[...document.querySelectorAll('.tools,.heads,.decision,#tracks,.paper,.moves,.course,button')]
                .filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+2).map(e=>e.id||e.className)
        })""")
        print(sizes,flush=True)
        assert sizes['body'][0] <= sizes['screen'][0] and not sizes['clipped']
        assert sizes['confirm'] <= sizes['screen'][1]
        assert f.locator('#confirm').evaluate("""button => {
            const box = button.getBoundingClientRect();
            return box.top >= 0 && button.contains(document.elementFromPoint(box.x+box.width/2, box.y+box.height/2));
        }""")
        check_targets(f.locator('#battle'))

    for w,h in ((390,844),(320,568),(736,820),(1024,768),(568,320),(620,850),(876,889),(1280,800),(844,390)):
        p=fresh(w,h,True)
        p.locator('#btn-settings').click()
        p.locator('.settings-tab-btn[title="战斗"]').click()
        p.locator('#battle-practice').wait_for()
        if w in [390,736,876,1280,844] and os.getenv('BATTLE_SCREENSHOTS'):
            p.wait_for_timeout(480)
            shot(p,"settings-"+str(w))
        assert p.locator('#settings-body').evaluate("el=>el.scrollWidth<=el.clientWidth+1")
        check_targets(p.locator('.battle-settings'))
        p.locator('#battle-practice').click()
        f=duel(p)
        shot(p,"practice-"+str(w))
        check_targets(p.locator('.battle-modal-bar'))
        check_layout(f)
        p.close()

    def check_exchange(frame):
        expect(frame.locator('#player')).to_contain_text('106 / 1042')
        expect(frame.locator('#player')).to_contain_text('90 / 517')
        expect(frame.locator('#enemy')).to_contain_text('150 / 883')

    # Unpublished preferences and live rehearsal never affect the fixture record.
    p=fresh()
    p.locator('#preferences').click()
    snapshot="JSON.stringify([GameState,tavernState.chats,record,localStorage,calls])"
    initial=p.evaluate(snapshot)
    header=p.locator('.battle-settings header')
    for text in ('355','575','试一回合'):
        expect(header).to_contain_text(text)
    expect(p.locator('#battle-save')).to_be_disabled()
    expect(p.locator('.battle-settings footer')).to_contain_text('已保存')
    risks={'[data-action="attack"]':'557','[data-action="guard"]':'278','#favorite':'249'}
    for mode in ('static','simple','full'):
        p.locator(f'[data-value="{mode}"]').click()
        p.locator('#battle-practice').click()
        f=duel(p)
        expect(f.locator('#enemy-intent')).to_contain_text('蓄力')
        if mode=='static':
            for selector,risk in risks.items():
                f.locator(selector).click()
                expect(f.locator(selector)).to_have_attribute('aria-pressed','true')
                expect(f.locator('#risk')).to_contain_text(risk)
                expect(f.locator('#player')).to_contain_text('355 / 1042')
                expect(f.locator('#player')).to_contain_text('165 / 517')
                expect(f.locator('#enemy')).to_contain_text('575 / 883')
            for stat in ('82%','425',r'75\s*斗气',r'冷却\s*2'):
                expect(f.locator('#forecast')).to_contain_text(re.compile(stat))
        f.locator('#confirm').click()
        check_exchange(f)
        expect(f.locator('#replay')).to_be_visible(visible=mode!='static')
        p.locator('.battle-modal-bar button').click()
        assert initial==p.evaluate(snapshot)
    p.locator('#battle-enabled').uncheck()
    p.locator('#battle-intent').uncheck()
    expect(header).to_contain_text('试试你的第一招')
    assert not re.search('蓄力|重击|挡还是断',header.inner_text())
    expect(p.locator('#battle-save')).to_be_enabled()
    p.locator('[data-value="0.5"]').click()
    p.locator('#battle-practice').click()
    f=duel(p)
    expect(f.locator('[data-action="attack"]')).to_have_attribute('aria-pressed','true')
    for selector in risks:
        f.locator(selector).click()
        assert not re.search('蓄力|重击|普攻|打断后|557|278|249',f.locator('#risk').inner_text())
    expect(f.locator('#forecast')).to_contain_text('425')
    expect(f.locator('#enemy-intent')).to_be_hidden()
    assert not f.locator('#enemy-intent').text_content()
    expect(f.locator('#rate')).to_have_text('0.5×')
    f.locator('#skillsButton').click()
    assert not re.search('蓄力|重击|普攻|打断后|预计承伤',f.locator('#skillList').inner_text())
    f.locator('#closeSkills').click()
    f.locator('#confirm').click()
    expect(f.locator('#duel')).to_have_attribute('data-motion','palm')
    expect(f.locator('#player')).to_contain_text('90 / 517')
    expect(f.locator('#enemy')).to_contain_text('575 / 883')
    expect(f.locator('#pop')).to_contain_text('425')
    assert f.locator('#pop').evaluate("""pop => {
        const shot=pop.getBoundingClientRect(), stage=pop.parentElement.getBoundingClientRect();
        return shot.top >= stage.top && shot.bottom <= stage.bottom && shot.right <= stage.right;
    }""")
    shot(p,'palm-hit')
    expect(f.locator('#duel')).to_have_attribute('data-motion','blade')
    expect(f.locator('#pop')).to_contain_text('249')
    f.locator('#skip').click()
    check_exchange(f)
    expect(f.locator('#favorite')).to_be_disabled()
    expect(f.locator('#favorite small')).to_contain_text('冷却 2 次')
    f.locator('#replay').click()
    f.locator('#skip').click()
    check_exchange(f)
    f.locator('#confirm').click()
    expect(f.locator('#duel')).to_have_attribute('data-motion','fist')
    f.wait_for_function("""() => {
        const pop = document.querySelector('#pop');
        return !pop.hidden && pop.textContent.includes('150') && !pop.textContent.includes('462');
    }""")
    expect(f.locator('#resultTitle')).to_contain_text('获胜')
    expect(f.locator('#recent')).to_contain_text('150')
    assert '462' not in f.locator('#recent').inner_text()
    assert f.locator('#preview').is_hidden()
    f.locator('#copy').click()
    expect(f.locator('#player')).to_contain_text('355 / 1042')
    for i,motion in enumerate(['fist','blade','step','pulse','heavy','pulse','soul','fusion'],1):
        f.locator('#skillsButton').click()
        f.locator('#skillList button').nth(i).click()
        f.locator('#confirm').click()
        expect(f.locator('#duel')).to_have_attribute('data-motion',motion)
        if i==1:
            expect(f.locator('#duel')).to_have_attribute('data-shape','dragon')
            f.wait_for_function("Number(document.querySelector('#power').getAttribute('opacity'))>.95")
            shot(p,'thunder')
        f.locator('#skip').click()
        f.locator('#reset').click()
        expect(f.locator('#player')).to_contain_text('355 / 1042')
    p.locator('.battle-modal-bar button').click()
    assert initial==p.evaluate(snapshot)
    assert not p.locator('#battle-enabled').is_checked()
    p.locator('[data-value="static"]').click()
    assert p.locator('[data-value="2"]').is_disabled()
    p.locator('#save-fail').click()
    p.locator('#battle-save').click()
    expect(p.locator('.battle-settings footer')).to_contain_text('失败')
    assert initial==p.evaluate(snapshot)
    p.locator('#save-fail').click()
    p.locator('#battle-enabled').check()
    p.locator('#battle-save').click()
    p.reload()
    p.locator('#new-offer').click()
    expect(p.locator('#battle-banner')).to_contain_text('拦住你')
    p.locator('#battle-banner button').first.click()
    f=duel(p)
    assert f.locator('#rate').is_hidden()
    assert f.locator('#enemy-intent').is_hidden()
    f.locator('#enemy').click()
    expect(f.locator('#stats')).to_contain_text('基础速度')
    f.locator('#details button').click()
    p.context.set_offline(True)
    p.evaluate("failSave=true")
    f.locator('#confirm').click()
    expect(f.locator('#recent')).to_contain_text('模拟存储空间不足')
    assert p.evaluate("getActiveChat().battle.revision")==0
    p.evaluate("failSave=false")
    f.locator('[data-action="guard"]').click()
    f.locator('#confirm').click()
    p.wait_for_function("getActiveChat().battle.revision===1")
    saved=p.evaluate("JSON.stringify(getActiveChat().battle)")
    p.context.set_offline(False)
    p.reload()
    p.locator('#battle-banner button').first.click()
    f=duel(p)
    assert saved==p.evaluate("JSON.stringify(getActiveChat().battle)")
    f.locator('#surrender').click()
    f.locator('#cancelSurrender').click()
    f.locator('#surrender').click()
    f.locator('#confirmSurrender').click()
    expect(f.locator('#resultTitle')).to_contain_text('认输')
    p.evaluate("failNetwork=true")
    f.locator('#aftermath button').first.click()
    expect(f.locator('#report')).to_be_visible()
    report=f.locator('#report').input_value()
    assert '玩家战后意图' in report
    shot(p,'report')
    f.locator('#copy').click()
    p.wait_for_function("calls===1 && !tavernState.isSending")
    p.locator('#battle-banner button').first.click()
    f=duel(p)
    assert f.locator('#report').input_value()==report
    assert f.locator('#aftermath button').count()==0
    p.evaluate("failNetwork=false")
    f.locator('#copy').click()
    p.wait_for_function("calls===2 && !tavernState.isSending")
    assert p.evaluate("getActiveChat().battle.status")=='reported', p.locator('#status').inner_text()
    assert p.evaluate("getActiveChat().messages.filter(x=>x.battleReportId).length")==1
    assert p.evaluate("GameState.player.stateChanges.length")==1
    p.close()
    print("Practice, motion, save failure, reload, offline play and report retry passed",flush=True)
    # Legacy race mode, missing sprite, night theme, hidden intent, and reduced motion.
    p=fresh(320,568,reduced=True)
    p.route('**/avatars/**',lambda route:route.abort())
    p.evaluate("""() => {
        document.documentElement.dataset.theme="night";
        GameState.settings.battle={enabled:false,animation:true,playback:2,autoReport:true,showIntent:false};
    }""")
    p.locator('#preferences').click()
    assert p.locator('#battle-animation').is_checked()
    assert p.locator('[data-value="1"]').is_disabled()
    p.locator('#battle-practice').click()
    f=duel(p)
    expect(f.locator('body')).to_have_attribute('data-theme','night')
    expect(f.locator('.runner-sprite.missing')).to_have_count(2)
    check_layout(f)
    f.locator('[data-action="guard"]').click()
    assert '557' not in f.locator('#risk').text_content()
    f.locator('#confirm').click()
    expect(f.locator('#player')).to_contain_text('77 / 1042')
    assert f.locator('#replay').is_hidden()
    f.locator('#confirm').click()
    expect(f.locator('#resultTitle')).to_contain_text('落败')
    assert p.evaluate('calls')==0
    p.close()

    # The original source is kept. Cancelling confirmation cannot publish any skill.
    p=fresh()
    p.evaluate("""() => {
        const c=getActiveChat();
        GameState.player.skills=[{name:'无名步'}];
        c.messages.push({role:'assistant',id:'m1',content:'你已掌握《踏星》。你已掌握玄阶《落日》，拔剑攻击。'});
        record.chats=[structuredClone(c)];
    }""")
    p.locator('#preferences').click()
    ledger=p.locator('.bp-ledger summary')
    expect(ledger).to_contain_text('1 招可补录')
    expect(ledger).to_contain_text('2 招待核对')
    ledger.click()
    p.once('dialog',lambda d:d.dismiss())
    p.get_by_text('核对并补录',exact=False).click()
    assert p.evaluate('GameState.player.battleSkills') is None
    p.once('dialog',lambda d:d.accept())
    p.get_by_text('核对并补录',exact=False).click()
    expect(ledger).to_contain_text('已收录 1')
    assert p.evaluate("GameState.player.battleSkills[0].messageId")=='m1'
    assert p.evaluate("getActiveChat().pendingBattleSkills.length")==2
    p.locator('[data-pin]').first.click()
    expect(ledger).to_contain_text('常用 · 落日')
    p.locator('#battle-save').click()
    assert p.evaluate('GameState.settings.battle.preferredSkill===GameState.player.battleSkills[0].id')
    p.locator('#new-offer').click()
    p.locator('#battle-banner button').first.click()
    f=duel(p)
    f.locator('#confirm').wait_for()
    expect(f.locator('#favorite')).to_contain_text('落日')
    p.locator('.battle-modal-bar button').click()
    p.evaluate("""() => {
        const b=getActiveChat().battle;
        delete b.state.events;
        b.state.player.skills[0].name='长'.repeat(40);
        b.state.enemyIntent={type:'attack'};
        b.state.enemy.hit=.2;
        b.seed='seed';
        record.chats=[structuredClone(getActiveChat())];
        persist();
    }""")
    p.reload()
    p.locator('#battle-banner button').first.click()
    f=duel(p)
    assert f.locator('#replay').is_hidden()
    f.locator('#favorite').click()
    check_layout(f)
    expect(f.locator('#forecast')).to_contain_text('命中')
    f.locator('[data-action="pass"]').click()
    f.locator('#confirm').click()
    expect(f.locator('#pop')).to_have_text('闪避')
    f.locator('#skip').click()
    assert p.evaluate('getActiveChat().battle.state.player.hp===getActiveChat().battle.state.player.maxHp')
    p.close()

    # Enemy opening / multiple strikes, no skills, beast silhouette and long names.
    p=fresh(320,568)
    p.evaluate("""() => {
        GameState.player.name='名'.repeat(39);
        GameState.player.baseStats={endurance:100};
        GameState.settings.battle.mode='simple';
        const c=getActiveChat(),enemyName='兽'.repeat(39);
        c.messages=[{id:'intro',role:'assistant',content:'遭遇'}];
        c.battle={status:'offered',id:'multi',sourceMessageId:'intro',enemyName,kind:'beast',realm:'斗者',enemyStats:{speed:100},seed:'multi'};
        record.chats=[structuredClone(c)];render();
    }""")
    p.locator('#battle-banner button').first.click()
    f=duel(p)
    assert p.evaluate("getActiveChat().battle.state.events.filter(x=>x.type!=='meter').length")>=2
    f.locator('#skip').click()
    assert f.locator('#favorite').is_hidden() and f.locator('#skillsButton').is_hidden()
    assert f.locator('#body-enemy .beast').is_visible()
    check_layout(f)
    f.locator('[data-action="pass"]').click()
    f.locator('#confirm').click()
    f.locator('#skip').wait_for()
    current=p.evaluate("JSON.stringify(getActiveChat().battle)")
    p.locator('.battle-modal-bar button').click()
    p.locator('#battle-banner button').first.click()
    f=duel(p)
    assert f.locator('#skip').is_hidden()
    f.locator('#replay').click()
    f.locator('#skip').click()
    assert current==p.evaluate("JSON.stringify(getActiveChat().battle)")
    p.evaluate('record.chats[0].battle.revision+=1')
    f.locator('#confirm').click()
    expect(f.locator('#recent')).to_contain_text('其他页面已更新战斗')
    assert current==p.evaluate("JSON.stringify(getActiveChat().battle)")
    p.locator('.battle-modal-bar button').click()
    p.locator('#preferences').click()
    assert p.locator('#battle-enabled').is_disabled()
    p.close()

    # A lethal opening settles before playback; automatic continuation is single-shot.
    p=fresh()
    p.evaluate("""() => {
        GameState.settings.battle.autoReport=true;
        GameState.player.combatVitals={hpRatio:.01,qiRatio:1};
        const c=getActiveChat();
        c.messages=[{id:'m',role:'assistant',content:'遭遇'}];
        c.battle={id:'opening',seed:'opening',sourceMessageId:'m',status:'offered',enemyName:'强敌',realm:'斗帝'};
        record.chats=[structuredClone(c)];render();
    }""")
    p.locator('#battle-banner button').first.click()
    f=duel(p)
    assert p.evaluate('GameState.player.combatVitals.hpRatio')==0
    assert p.evaluate('calls')==0
    f.locator('#skip').click()
    expect(f.locator('#reportHint')).to_contain_text('自动发送')
    p.wait_for_function("getActiveChat().battle.status==='reported'",timeout=7000)
    assert p.evaluate('calls')==1
    assert p.evaluate('GameState.player.stateChanges.length')==1
    p.locator('#new-offer').click()
    assert p.locator('#battle-banner button').first.is_disabled()
    p.locator('#battle-banner button').last.click()
    expect(p.locator('#battle-banner')).to_be_hidden()
    p.close()
    print('Legacy, reduced motion, night theme, skill audit, opening, concurrency and automatic reports passed',flush=True)
    print(errors)
    browser.close()
server.shutdown()
assert not errors,errors
