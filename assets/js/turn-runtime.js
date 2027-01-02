/* Browser adapters for the turn engine. Resolve lazy rules at call time. */
var TurnRuntime = (function () {
  'use strict';
  let engine, draft, preview;
  const element = id => document.getElementById(id);
  const clone = value => TavernCore.clone(value);
  const id = () => crypto.randomUUID();
  const now = () => Date.now();
  const message = (role, text) => createChatMessage(role, text);

  function openingPreset() {
    const id = tavernState.tavernSettings?.activePresetId || GameState.settings.tavernActivePresetId;
    return tavernState.presets.find(p => p.id === id) || tavernState.presets[0];
  }

  // Drafts belong to one life and one chat, even when the view is rebuilt in place.
  const drafts = new Map();
  let life;
  function bindComposer(input, previous) {
    const currentLife = GameState.player.lifeId || '';
    if (life !== currentLife) { drafts.clear(); life = currentLife; }
    const owner = JSON.stringify([life,tavernState.activeChatId || '']);
    if (input === previous && input.draftOwner === owner) return;
    const prior = previous?.draftOwner;
    const unbound = JSON.stringify([life,'']);
    if (prior && prior !== owner && prior !== unbound && previous.value && previous.draftLife === life) {
      drafts.set(prior, {value:previous.value, sceneDraft:previous.sceneDraft,flameDraft:previous.flameDraft});
    }
    const saved = prior === owner || prior === unbound ? previous : drafts.get(owner);
    input.draftOwner = owner;
    input.draftLife = life;
    input.value = saved?.value || '';
    input.sceneDraft = saved?.sceneDraft;
    input.flameDraft = saved?.flameDraft;
    input.retryTarget = null;
    drafts.delete(owner);
    if (typeof SceneDialogue !== 'undefined') SceneDialogue.showBinding();
  }

  function connectionIssue(chat, sceneTarget) {
    try {
      const preset = TavernWiring.presetFor(chat, tavernState.presets, tavernState.tavernSettings);
      const options = TavernCore.presetOptions(preset);
      if (sceneTarget && typeof SceneDialogue !== 'undefined') SceneDialogue.route(options, {target:sceneTarget});
      TavernCore.connection(GameState.settings, options);
      return '';
    } catch (error) { return error.message; }
  }

  function scenarioIssue(chat) {
    if (GameState.player?.scenario === undefined || GameStore.isCreating()) return '';
    try {
      TavernWiring.scenarioBook(GameState.player, chat, tavernState.lorebooks);
      return '';
    } catch (error) {
      return error.message + ' 可查看原记录并在存档管理中导出。';
    }
  }

  function showConnection(issue, attempted, missingScenario = false) {
    const bar = element('tavern-connection');
    const label = bar?.querySelector?.('span');
    if (!label) return;
    const settings = bar.querySelector('button');
    if (settings) settings.hidden = missingScenario;
    bar.hidden = !issue;
    label.textContent = !issue ? '' : missingScenario ? issue : attempted ? issue + ' 行动尚未发送。' :
      '模型未连接';
  }

  function refreshConnection() {
    const input = element('tavern-input');
    if (!input || !element('tavern-connection')) return;
    const target = input.sceneDraft || input.retryTarget;
    const chat=getActiveChat(), missing=scenarioIssue(chat);
    const issue=missing || connectionIssue(chat, target);
    showConnection(issue, false, !!missing);
    for (const label of document.querySelectorAll?.('.msg-option-caption')||[]) {
      label.textContent=issue?'填入草稿':'点击立即推演';
    }
  }

  function preflight(chat, target, regenerate) {
    if (regenerate) {
      try { target = TavernCore.replaySource(chat).before.scene?.target; }
      catch (error) { showToast(error.message, 'info'); return false; }
    }
    const missing = scenarioIssue(chat);
    const issue = missing || connectionIssue(chat, target);
    const input = element('tavern-input');
    if (input) input.retryTarget = issue && regenerate ? target : null;
    showConnection(issue, true, !!missing);
    if (issue) showToast(issue, 'info');
    return !issue;
  }

  function capture() {
    return {
      chat:getActiveChat(), player:clone(GameState.player), openWorldState:clone(GameState.openWorldState || {}),
      worldState:typeof WorldState === 'undefined' ? undefined : clone(WorldState)
    };
  }

  function scenarioMap() {
    if (GameState.player.scenario && typeof WorldMapBridge !== 'undefined') {
      return {mapOnly:true, mapFacts:WorldMapBridge.promptContext()};
    }
  }

  function captureScene({content, chatId, sceneTarget}) {
    if (typeof FlameLinks!=='undefined') FlameLinks.validateDraft(element('tavern-input'),content);
    if (typeof SceneDialogue === 'undefined' || !SceneDialogue.enabled()) return scenarioMap();
    if (sceneTarget) {
      const editor = element('tavern-input');
      if (!editor?.sceneDraft || editor.value.trim() !== content) throw Error('场景草稿已变化，请重新发送');
      if (!editor.sceneDraft.chatId) editor.sceneDraft.chatId = chatId;
      sceneTarget = SceneDialogue.intent(content);
    }
    return SceneDialogue.capture(sceneTarget || null);
  }

  function storeInput(content, working, {presetOverride} = {}) {
    if (typeof TavernWiring === 'undefined' || typeof regexScripts === 'undefined') return content;
    const card = working.characterCard || tavernState.characterCard;
    const preset = TavernWiring.presetFor(working, tavernState.presets, tavernState.tavernSettings, presetOverride);
    return TavernWiring.stored(content, 'user', TavernWiring.scriptsFor(regexScripts, card, preset),
      TavernWiring.parameters(GameState.player, card, WorldState.location + ' · ' + (WorldState.specificSpot || '')));
  }

  // Apply the same two input stages as a normal turn, without saving the
  // draft, assigning a message ID, rolling dice or contacting a provider.
  async function previewRequest(input, presetOverride) {
    if (tavernState.isLoading) throw Error('会话仍在加载，请稍后重试。');
    const chat = getActiveChat();
    const life = GameState.player.lifeId;
    if (typeof FeatureRuntime !== 'undefined') await FeatureRuntime.ensureConversation();
    const working = chat || {};
    const preset = TavernWiring.presetFor(working, tavernState.presets, tavernState.tavernSettings, presetOverride);
    const raw = input.trim() || PresetCore.settings(preset).send_if_empty || '';
    // Match the scene binding against the original draft, before stored regexes.
    let scene;
    if (typeof SceneDialogue !== 'undefined' && SceneDialogue.enabled()) {
      const draft = element('tavern-input');
      scene = SceneDialogue.capture(draft && draft.value.trim() === raw ? SceneDialogue.intent(raw) : null);
    } else scene = scenarioMap();
    const content = raw ? await storeInput(raw, working, {presetOverride}) : '';
    if (raw && !content.trim()) throw Error('正则处理后的用户输入为空');
    const prepared = await TavernWiring.prepared(prepareTavernRequest,
      [working, content, working.messages || [], true, undefined, 'normal', presetOverride, scene], regexScripts);
    if (chat !== getActiveChat() || life !== GameState.player.lifeId) throw Error('会话已切换，请重新预览。');
    return prepared;
  }

  function prepare({working, content, before, generationType}) {
    const scene = typeof SceneDialogue !== 'undefined' && SceneDialogue.enabled() ? before.scene :
      before.player.scenario && before.scene ? {mapOnly:true, mapFacts:before.scene.mapFacts} : undefined;
    const args = [working, content, working.messages.slice(0,-1), false, before.player, generationType, undefined, scene];
    if (typeof TavernWiring === 'undefined') return prepareTavernRequest(...args);
    return TavernWiring.prepared(prepareTavernRequest, args, typeof regexScripts !== 'undefined' ? regexScripts : []);
  }

  async function generate(prepared, {signal, onResponse}) {
    const options = {
      ...prepared.requestOptions, purpose:'primary', monitorIdle:true, signal,
      onConnected:() => onResponse('connected'),
      onResponseText:text => onResponse('received', text),
      onRequestTarget:target => onResponse('target', target),
      onModelAudit:audit => onResponse('audit', audit)
    };
    if(options.tools?.length){
      const target=TavernCore.connection(GameState.settings,options);
      const api=TavernCore.clone(target.api);
      if((api.backend||'openai')!=='openai')throw Error('当前渠道不支持游戏工具');
      options.model=target.model;
      if(typeof ModelProbeCore!=='undefined')options.onRequestTarget(ModelProbeCore.target(api,options.model));
      return StoryTools.generate(TavernCore,api,prepared,options,prepared.toolData,
        options.stream===false?null:chunk=>onResponse('chunk',chunk));
    }
    if (prepared.selection.preset.settings?.stream_openai === false) {
      const data = await callLLM(prepared.result.messages, options);
      return data.choices[0].message.content;
    }
    return callLLMStream(prepared.result.messages, options, chunk => onResponse('chunk', chunk));
  }

  function controls() {
    return {
      story:typeof StoryQuests === 'undefined' ? null : StoryQuests,
      residence:typeof ResidenceCore === 'undefined' ? null : ResidenceCore,
      flame:typeof FlameCore === 'undefined' ? null : FlameCore,
      summary:typeof SummaryCore === 'undefined' ? null : SummaryCore,
      battle:typeof BattleCore === 'undefined' ? null : BattleCore
    };
  }

  function gameplay() {
    return {
      ...controls(),
      enabled:key=>typeof FeatureModules==='undefined'||FeatureModules.isEnabled(key),
      residenceClock:typeof SceneDialogue === 'undefined' ? null : () => SceneDialogue.clock(),
      scene:typeof SceneDialogue === 'undefined' ? null : SceneDialogue,
      catalog:typeof HEAVENLY_FLAMES === 'undefined' ? [] : HEAVENLY_FLAMES,
      cultivation:typeof CultivationCore === 'undefined' ? null : CultivationCore
    };
  }

  function promptContext(opts, characterCard, userName) {
    // Standalone previews can override individual ledgers, including an absent
    // value in an old save. Normal turns pass the full pre-generation player.
    const player = {...(opts.summaryPlayer || GameState.player)};
    if (Object.hasOwn(opts, 'questState')) player.storyQuests = opts.questState;
    if (Object.hasOwn(opts, 'beautyState')) player.beautyChronicle = opts.beautyState;
    if (Object.hasOwn(opts, 'flameState')) player.flameChronicle = opts.flameState;
    if (Object.hasOwn(opts, 'residenceState')) player.residence = opts.residenceState;
    return TurnModules.standard.context({
      player, characterCard, userName, scene:opts.scene?.mapOnly ? undefined : opts.scene, history:opts.history || [],
      worldState:typeof WorldState === 'undefined' ? undefined : WorldState,
      openWorldState:opts.openWorldState || {}, memoryTable:opts.memoryTable || {},
      pendingBattleSkills:opts.pendingBattleSkills, pureText:!!tavernState.tavernSettings?.pureTextMode
    }, {
      ...gameplay(), battleSettings:GameState.settings.battle,library:typeof SkillLibrary==='undefined'?null:SkillLibrary,
      journey:typeof WutanJourneyCore === 'undefined' ? null : WutanJourneyCore,
      memory:typeof MemoryCore === 'undefined' ? null : MemoryCore,
      roster:typeof BeautyRoster === 'undefined' ? null : BeautyRoster,
      mapContext:typeof WorldMapBridge === 'undefined' ? null : () => opts.scene?.mapFacts ?? WorldMapBridge.promptContext(),
      openWorld:typeof OpenWorldRuntime === 'undefined' ? null : OpenWorldRuntime
    });
  }

  async function applyEffects(input) {
    const block=typeof SkillLibrary==='undefined'?null:SkillLibrary.extract(input.full);
    const proposal=await applyTurnEffects(block?.present?{...input,full:block.cleaned}:input, {
      ...gameplay(), core:TavernCore, id, now, message, parseUpstore, extractVariables, mergeVariables,
      recordMemory:typeof MemoryCore==='undefined' ? undefined : MemoryCore.record,
      nodes:typeof DoupoWorldData === 'undefined' ? [] : DoupoWorldData.nodes,
      battleEnabled:typeof BattleCore !== 'undefined' && BattleCore.settings(GameState.settings.battle).enabled,
      recordPractice:typeof PracticeCore === 'undefined' ? null : (player, user, text) => {
        PracticeCore.recordPractice(player, user, text, TavernCore);
      },
      completeReport:typeof BattleBridge === 'undefined' ? null : BattleBridge.completeReport,
      clock:typeof BeautyChronicle === 'undefined' ? null : (text, prior) => BeautyChronicle.clock(text, prior),
      updateChronicle:typeof BeautyChronicle === 'undefined' ? null : (previous, text, signal, requestId) =>
        BeautyChronicle.update(previous, text, clone(GameState.settings.beautyApi), signal, requestId),
      storeReply:(text, scripts, params) => TavernWiring.stored(text, 'assistant', scripts, params)
    });
    if(typeof SkillForge!=='undefined')SkillForge.settle(proposal,block,tavernState.activeRequest?.forge,input.regenerate);
    return proposal;
  }

  function visible(text) {
    return TurnModules.standard.visible(text, controls());
  }

  function nearEnd(list) {
    return list && list.scrollHeight - list.clientHeight - list.scrollTop <= 48;
  }

  function scrollEnd(list) {
    const behavior = list.style.scrollBehavior;
    list.style.scrollBehavior = 'auto';
    list.scrollTop = list.scrollHeight;
    list.style.scrollBehavior = behavior;
  }

  // Measure before *each* layout change, including the initial waiting placeholder.
  // Synchronous writes leave later user scrolling and source navigation in control.
  function updatePreview(list, update) {
    const follow = nearEnd(list);
    update();
    if (follow) scrollEnd(list);
  }

  function paint(tag, text) {
    if (tag !== 'maintext') return;
    const node = element('tavern-typing');
    if (!node) return;
    const body = TavernCore.visibleUpstore(visible(text), true);
    updatePreview(node.parentElement, () => {
      node.textContent = TavernCore.proseText(TavernCore.visibleBranches(body, true), true);
    });
  }

  function startPreview(prepared) {
    tavernState.lastRequestInspection = prepared;
    const {estimatedTokens, removedMessages} = prepared.result;
    tavernState.lastPromptStats = {estimatedTokens, removedMessages, estimateOnly:true};
    const messages = element('tavern-messages');
    if (messages) {
      const typing = document.createElement('div');
      typing.id = 'tavern-typing';
      typing.className = 'msg-maintext typing';
      typing.textContent = '正在等待模型响应…';
      updatePreview(messages, () => messages.appendChild(typing));
    }
    const parser = StreamParser();
    parser.onTag(paint);
    let pending = '', nextPaint = 0;
    return {
      feed(chunk) {
        pending += chunk;
        if (now() < nextPaint) return;
        parser.feed(pending);
        pending = '';
        nextPaint = now() + 48;
      },
      finish() {
        if (pending) parser.feed(pending);
        parser.flushBuffer();
      }
    };
  }

  function inputSaved({original, before}) {
    const input = element('tavern-input');
    if (draft && input && input.draftOwner === draft.owner && input.value === draft.value) {
      input.value = '';
      delete input.sceneDraft;
      delete input.flameDraft;
      if (typeof SceneDialogue !== 'undefined') SceneDialogue.showBinding();
    }
    takeSnapshot(original.messages, before.variables, original.battle || null);
    if (typeof TimeRewind !== 'undefined' && typeof SaveManager !== 'undefined') SaveManager.persistRewind();
    renderTavernMessages();
  }

  function committed(event, request) {
    if (typeof TavernFailureUI !== 'undefined') TavernFailureUI.clear(request.chatId);
    if (typeof FlameUI !== 'undefined') FlameUI.refreshActive?.();
    if (typeof FlameLinks !== 'undefined') FlameLinks.refresh();
    for (const notice of event.notices) showToast(notice, 'info');
    if (!request.mirrored) showToast('本轮已保存到数据库，本地备份写入失败，请导出备份','info');
    if (typeof WorldMapBridge !== 'undefined' && !tavernState.tavernSettings?.pureTextMode) {
      try { WorldMapBridge.offerProposal(event.full, request.chatId); }
      catch (error) { showToast('本轮已保存，地图建议未能显示：'+error.message,'info'); }
    }
  }

  function finish(request) {
    draft = preview = null;
    tavernState.activeRequest = null;
    tavernState.streamAbortController = null;
    tavernState.isSending = false;
    setTavernSendingUI(false);
    const list = element('tavern-messages');
    const here = request.chatId === tavernState.activeChatId && request.lifeId === GameState.player.lifeId;
    if(here&&request.committed&&typeof StoryAssist!=='undefined')StoryAssist.afterTurn(getActiveChat());
    if(here&&request.committed&&request.forge&&typeof SkillForge!=='undefined')SkillForge.afterCommit(request.forge);
    const reading = here && request.failed && list && !nearEnd(list);
    renderTavernMessages();
    updateTavernInfo();
    const jump = element('tavern-failure-jump');
    if (reading && jump && list.querySelector?.('.msg-request-error')) {
      jump.hidden = false;
      jump.onclick = () => {
        jump.hidden = true;
        if (request.chatId !== tavernState.activeChatId || list !== element('tavern-messages')) return;
        scrollEnd(list);
        list.querySelector('.failure-reason')?.focus({preventScroll:true});
      };
    }
    if (request.committed && ['conflict','mismatch'].includes(request.modelAudit?.status) &&
        request.chatId === tavernState.activeChatId && typeof ModelRouteUI !== 'undefined') {
      ModelRouteUI.notify(request.modelAudit);
    }
    if (typeof WorldMapBridge !== 'undefined') WorldMapBridge.refresh();
  }

  function emit(event, request) {
    if (event.type === 'start') {
      if(typeof SkillForge!=='undefined')SkillForge.cancel();
      request.lifeId = GameState.player.lifeId;
      const jump = element('tavern-failure-jump');
      if (jump) jump.hidden = true;
      tavernState.activeRequest = request;
      tavernState.streamAbortController = request.controller;
      tavernState.isSending = true;
      setTavernSendingUI(true);
      return;
    }
    if (tavernState.activeRequest !== request) return;
    if (event.type === 'finish') return finish(request);
    if (event.chatId !== tavernState.activeChatId) return;
    const failures = typeof TavernFailureUI === 'undefined' ? null : TavernFailureUI;
    switch (event.type) {
      case 'inputSaved': return inputSaved(event);
      case 'prepared':
        if(typeof SkillForge!=='undefined')request.forge=SkillForge.capture(event.prepared);
        preview = startPreview(event.prepared); break;
      case 'connected': {
        const node = element('tavern-typing');
        if (node) updatePreview(node.parentElement, () => { node.textContent = '已连接，等待正文…'; });
        break;
      }
      case 'received': failures?.capture(request, event.value); break;
      case 'chunk': preview.feed(event.value); break;
      case 'complete': failures?.complete(request, event.full); preview.finish(); break;
      case 'committed': return committed(event, request);
      case 'displayError': showToast('本轮已保存，界面更新失败，请刷新查看','info'); break;
      case 'cancelled':
        showToast(request.inputSaved ? '推演已阻断，可用重演天机重试本轮' : '推演已阻断，本次输入尚未保存，可重新发送','info');
        break;
      case 'failed': {
        request.failed = true;
        const chat = getActiveChat();
        if (request.inputSaved && chat?.replayStamp) {
          // A failed regeneration still has the previous assistant reply at the tail.
          const last = chat.messages.at(-1);
          const user = last?.role === 'assistant' ? chat.messages.at(-2) : last;
          if (user?.role === 'user') {
            request.inputId = user.id;
            request.replayStamp = chat.replayStamp;
          }
        }
        const failure = failures?.record(request, event.error);
        showToast('推演失败：' + (failure?.message || event.error.message), 'error');
        break;
      }
    }
  }

  function create() {
    const guarded = typeof ReplayGuard !== 'undefined';
    return createTurnEngine({
      clone, id, now, message, capture, captureScene, storeInput, prepare, generate, applyEffects, emit,
      snapshotMemory:typeof MemoryCore==='undefined' ? undefined : MemoryCore.snapshot,
      restoreMemory:typeof MemoryCore==='undefined' ? undefined : MemoryCore.restore,
      onDisplayError(error, request) {
        showToast(request.committed ? '本轮已保存，界面更新失败，请刷新查看' : '界面更新失败，请刷新查看','info');
      },
      abortError:TavernCore.abortError,
      isCurrent:request => tavernState.activeRequest === request && request.chatId === tavernState.activeChatId &&
        request.lifeId === GameState.player.lifeId && !!getActiveChat(),
      async ensureConversation(command, signal) {
        if (typeof FeatureRuntime !== 'undefined') await FeatureRuntime.ensureConversation({signal});
        TavernCore.checkAbort(signal);
        // Read existing exploration through the bridge's transient context. Only a
        // new world needs a baseline, and replay must use the original turn as-is.
        if (!command.regenerate && typeof WorldMapBridge !== 'undefined' &&
            command.chatId === tavernState.activeChatId && !GameState.player.exploration) {
          WorldMapBridge.ensure();
        }
      },
      stamp:guarded ? getTavernReplayStamp : undefined,
      replay(chat, stamp) {
        if (guarded) ReplayGuard.assertCurrent(chat.replayStamp, stamp);
        return TavernCore.regeneration(chat);
      },
      attachReport(chat, user, command) {
        if (typeof BattleBridge !== 'undefined') BattleBridge.attachReport(chat, user, command);
      },
      saveInput:(chat, check, signal) => GameTransactions.saveInput(chat, check, signal),
      commit:proposal => GameTransactions.commit(proposal)
    });
  }

  function run(command, composer) {
    if (!engine) engine = create();
    if (!engine.isBusy()) draft = composer ? {owner:composer.draftOwner, value:composer.value} : null;
    return engine.run(command);
  }
  return {openingPreset, bindComposer, connectionIssue, preflight, refreshConnection, previewRequest, run, stop:() => engine?.stop(), isBusy:() => !!engine?.isBusy(), promptContext, visible, paint};
})();
