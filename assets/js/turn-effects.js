/* Generated from src/turn/turn-effects.mts by npm run build:modules. */
var applyTurnEffects = (function () {
"use strict";
var api = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __commonJS = (cb, mod) => function __require() {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  };
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // assets/js/turn-modules.js
  var require_turn_modules = __commonJS({
    "assets/js/turn-modules.js"(exports, module2) {
      var TurnModules2 = (function() {
        "use strict";
        function create(entries) {
          const ids = /* @__PURE__ */ new Set();
          const modules = entries.map((entry) => {
            if (typeof entry?.id !== "string" || !/^[a-z][a-z0-9-]*$/.test(entry.id)) {
              throw Error("玩法模块标识无效");
            }
            if (ids.has(entry.id)) throw Error("玩法模块重复：" + entry.id);
            ids.add(entry.id);
            for (const hook of ["context", "visible", "parse", "settle", "protect"]) {
              if (entry[hook] !== void 0 && typeof entry[hook] !== "function") {
                throw Error("玩法模块接口无效：" + entry.id + "." + hook);
              }
            }
            if (entry.context && !Number.isSafeInteger(entry.contextOrder)) {
              throw Error("缺少玩法上下文顺序：" + entry.id);
            }
            if (entry.pausedFields !== void 0 && (!entry.feature || !Array.isArray(entry.pausedFields) || entry.pausedFields.some((key) => typeof key !== "string" || !/^[a-z][a-zA-Z0-9]*$/.test(key)))) {
              throw Error("玩法保留字段无效：" + entry.id);
            }
            return { ...entry, pausedFields: [...entry.pausedFields || []] };
          });
          const prompts = modules.filter((m) => m.context).sort((a, b) => a.contextOrder - b.contextOrder);
          const active = (m, d) => !m.feature || !d.enabled || d.enabled(m.feature);
          function context(input, d) {
            const out = { parts: [], afterFormat: [], scene: null };
            for (const m of prompts) if (active(m, d)) m.context(input, d, out);
            return out;
          }
          function visible(text, d) {
            for (const m of modules) if (m.visible) text = m.visible(text, d);
            return text;
          }
          async function settle(turn, d) {
            for (const m of modules) {
              const output = m.parse?.(turn.text, d);
              if (output != null) {
                if (typeof output.cleaned !== "string") throw Error("玩法解析结果无效：" + m.id);
                turn.text = output.cleaned;
              }
              if (!m.settle || !active(m, d)) continue;
              const pending = m.settle(turn, output, d);
              if (pending?.then) {
                await pending;
                turn.check();
              }
            }
          }
          function protect(turn, d) {
            for (const m of modules) m.protect?.(turn, d);
            if (!turn.regenerate) return;
            const current = turn.current.player;
            for (const m of modules) {
              if (!m.pausedFields.length || active(m, d)) continue;
              for (const key of m.pausedFields) {
                if (Object.hasOwn(current, key)) turn.player[key] = d.core.clone(current[key]);
                else delete turn.player[key];
              }
            }
          }
          return Object.freeze({ context, visible, settle, protect });
        }
        function controls(key) {
          return {
            visible: (text, d) => d[key]?.visible(text) ?? text,
            parse: (text, d) => d[key]?.extract(text)
          };
        }
        const clock = (turn, d) => d.clock?.(turn.text, turn.before.player.beautyChronicle?.clock)?.label;
        const residence = {
          id: "residence",
          feature: "residence",
          contextOrder: 60,
          ...controls("residence"),
          pausedFields: ["residence", "sceneAgenda", "breathPractice"],
          context({ player, scene: scene2, worldState }, d, out) {
            if (!d.residence) return;
            out.parts.push(d.residence.protocol, d.residence.context(
              player.residence,
              scene2?.world || worldState,
              scene2?.time ?? d.residenceClock?.() ?? ""
            ));
          },
          settle(turn, output, d) {
            if (!output) return;
            const { player, before, user, text, current, source, notices } = turn;
            let updates = output.updates;
            if (turn.sceneIncluded) {
              const agenda = d.scene.apply(
                player.sceneAgenda,
                updates,
                text,
                before.scene,
                user.id,
                d.residence.state(before.player.residence).places
              );
              if (agenda !== player.sceneAgenda) player.sceneAgenda = agenda;
              updates = d.scene.residenceUpdates(updates, agenda, text, user.id);
            }
            const result = d.residence.apply(player.residence, updates, {
              body: text,
              world: before.scene?.world || current.worldState,
              time: before.scene?.time ?? d.residenceClock?.() ?? "故事日期未明确",
              source
            });
            if (result.changes.length) player.residence = result.state;
            if (output.errors.length || result.errors.length) notices.push("部分驻地记录未通过证据检查，正文已保留");
          }
        };
        const flame = {
          id: "flame",
          feature: "atlas",
          contextOrder: 50,
          ...controls("flame"),
          pausedFields: ["flameChronicle", "flameCase"],
          context({ player }, d, out) {
            if (d.flame) out.parts.push(d.flame.protocol, d.flame.context(player.flameChronicle, d.catalog, player));
          },
          settle(turn, output, d) {
            if (!output) return;
            const { player, text, source, notices } = turn;
            const result = d.flame.apply(player.flameChronicle, output.updates, {
              body: text,
              catalog: d.catalog,
              nodes: d.nodes,
              known: player.exploration?.discovered || [],
              time: d.clock ? clock(turn, d) : d.residenceClock?.() ?? "",
              turn: source,
              playerName: player.name
            });
            if (result.changes.length) player.flameChronicle = result.state;
            if (output.errors.length || result.errors.length) notices.push("部分异火记录未通过证据检查，正文已保留");
          }
        };
        function visibleWorld(text) {
          return String(text ?? "").replace(/<world_action>[\s\S]*?(?:<\/world_action>|$)/gi, "").trim();
        }
        const world = {
          id: "world",
          feature: "world",
          contextOrder: 90,
          pausedFields: ["exploration"],
          visible: visibleWorld,
          parse: (text) => ({ cleaned: visibleWorld(text) }),
          context({ scene: scene2, pureText }, d, out) {
            if (!d.mapContext) return;
            const facts = scene2?.mapFacts ?? d.mapContext();
            if (facts) out.parts.push(facts);
            if (!pureText) out.parts.push('地图行动可选协议：需要建议玩家行动时，可在正文外添加一个 <world_action>{"type":"travel","targetId":"已知地点ID","mode":"walk"}</world_action>，或 type 为 explore/rest/talk（talk 使用 npcId）。只使用地图已确认事实中的ID；不得自动结算、赠送物资或越过入口条件。建议由玩家在地图中确认。');
          }
        };
        const story = {
          id: "story",
          contextOrder: 80,
          ...controls("story"),
          context({ player, pureText }, d, out) {
            if (!d.story) return;
            out.parts.push(d.story.protocol);
            const facts = d.story.context(player.storyQuests);
            if (facts) out.parts.push(facts);
            if (pureText) out.afterFormat.push("纯文本模式的后台元数据例外：仅允许 <quest_updates>、<residence_updates>、<flame_updates>、<summary_updates> 与已启用战斗模式的 <battle_updates> 及其对应闭合标签作为后台元数据块。这些块均为可选，须遵守各自更新协议；需要时在全部纯文本内容之后单独附加，不放入 Markdown 代码块，由前端提取，不作为可见正文。此例外不允许其他标签，可见正文仍按上述纯文本规则输出。");
          },
          settle({ player, chat, text, notices }, output, { story: story2, core }) {
            if (!output) return;
            const visible = text.replace(/<(thinking|think|sum|vars|option|ui_sys|[a-z_]+_updates)\b[^>]*>[\s\S]*?(?:<\/\1>|$)/gi, "");
            const result = story2.apply(
              player.storyQuests,
              output.updates,
              chat.id,
              core.proseText(core.parseOutput(visible).maintext)
            );
            if (result.changes.length || result.ledger.pending?.length) player.storyQuests = result.ledger;
            if (output.errors.length) notices.push("任务块未能解析，本轮正文已保留");
          }
        };
        const summary = {
          id: "summary",
          contextOrder: 10,
          ...controls("summary"),
          context({ player }, { summary: summary2 }, out) {
            if (summary2) out.parts.push(summary2.context(player), summary2.protocol);
          },
          settle(turn, output, d) {
            if (!output) return;
            const result = d.summary.apply(turn.player, output.updates, {
              body: turn.text,
              time: clock(turn, d) ?? "",
              infer: !output.errors.length
            });
            if (result.changes.length) turn.player = result.player;
            if (result.changes.includes("realm")) turn.confirmedRealm = result.player.realm;
            if (output.errors.length || result.errors.length) {
              turn.notices.push("部分概要状态缺少明确依据，正文已保留");
            }
          }
        };
        const battle = {
          id: "battle",
          contextOrder: 110,
          ...controls("battle"),
          context({ player }, d, out) {
            const protocol = d.battle?.context(player, d.battleSettings);
            if (protocol) out.afterFormat.push(protocol);
            else if (d.battle) out.parts.push("【交手】按双方境界、斗气余量、功法斗技、异火、灵魂力量、伤势与地形写出攻防和后果。越阶取胜须有已知底牌、克制或战机，写清代价。切磋可点到为止，遇强敌也可周旋或撤退。关键取舍留给玩家，不虚构绝招，不列数值、算式或战报卡。");
            if (protocol && d.battleSettings?.skillMode === "inline" && d.library) {
              if (out.afterFormat.some((part) => part.startsWith("纯文本模式的后台元数据例外"))) out.afterFormat.push("纯文本模式还允许下述技能谱后台元数据例外。");
              out.afterFormat.push(d.library.protocol);
            }
          },
          settle(turn, output, d) {
            const { chat, player, text, messageId, notices } = turn;
            const result = output && d.battleEnabled !== false ? d.battle.apply(player, output.data, text, messageId, d.battleEnabled) : { player, errors: [] };
            turn.player = result.player;
            if (Array.isArray(chat.pendingBattleSkills)) {
              chat.pendingBattleSkills = chat.pendingBattleSkills.filter((x) => !(result.player.battleSkills || []).some((skill) => skill.name === x.name));
            }
            if (chat.battle?.status !== "report-pending") {
              if (result.offer) chat.battle = result.offer;
              else if (chat.battle?.status === "offered") chat.battle.status = "declined";
            }
            if (output?.errors.length || result.errors.length) notices.push("部分战斗记录缺少明确正文依据，正文已保留");
          }
        };
        const progression = {
          id: "progression",
          feature: "progression",
          contextOrder: 20,
          context({ player }, { cultivation, journey }, out) {
            if (cultivation) {
              const record = cultivation.context(player);
              if (record) out.parts.push(record);
              out.parts.push(cultivation.protocol);
            }
            if (journey) out.parts.push(journey.context(player));
          },
          protect(turn, { cultivation }) {
            if (cultivation) turn.player = cultivation.protectPlayer(turn.before.player, turn.player, turn.confirmedRealm);
          }
        };
        const practice = {
          id: "practice",
          settle({ player, user, text }, _, d) {
            d.recordPractice?.(player, user, text);
          }
        };
        function protectMapVariables(variables, previous, clone, prefix = "") {
          const object = (value) => value && typeof value === "object" && !Array.isArray(value);
          for (const key of /* @__PURE__ */ new Set([...Object.keys(variables), ...Object.keys(previous)])) {
            const path = prefix + key.trim().replace(/\[(?:"([^"]+)"|'([^']+)')\]/g, (_, double, single) => "." + (double ?? single));
            if (/^(?:(?:GameState\.)?player\.)?(?:scenario|exploration|location|locationId|history|worldState|gameTime)(?:$|\.|\[)/i.test(path)) {
              if (Object.hasOwn(previous, key)) variables[key] = clone(previous[key]);
              else delete variables[key];
            } else if (/^(?:GameState|(?:GameState\.)?player)$/i.test(path)) {
              const next = variables[key], old = previous[key];
              if (!object(next) && !object(old)) continue;
              const child = object(next) ? { ...next } : {};
              protectMapVariables(child, object(old) ? old : {}, clone, path + ".");
              if (Object.keys(child).length) variables[key] = child;
              else if (object(next) && !Object.hasOwn(previous, key)) delete variables[key];
              else if (object(next)) variables[key] = object(old) ? child : clone(old);
            }
          }
        }
        const exploration = {
          id: "exploration",
          settle({ regenerate, current, player }, _, deps) {
            if (!regenerate || !current.player.exploration) return;
            for (const key of ["exploration", "inventory", "location", "history"]) {
              if (current.player[key] !== void 0) player[key] = deps.core.clone(current.player[key]);
            }
          },
          protect({ regenerate, current, before, player, variables }, { core }) {
            const saved = regenerate ? current.player : before.player;
            if (saved.scenario === void 0) {
              delete player.scenario;
              return;
            }
            for (const key of ["scenario", "exploration", "location", "history"]) {
              if (Object.hasOwn(saved, key)) player[key] = core.clone(saved[key]);
              else delete player[key];
            }
            protectMapVariables(variables, before.variables, core.clone);
          }
        };
        function applyMeters(player, variables) {
          if (player.gender === "custom" || typeof CreationRules !== "undefined" && CreationRules.isMinor(player)) {
            delete variables.desireLust;
            delete variables.desirePleasure;
            return;
          }
          for (const key of ["desireLust", "desirePleasure"]) {
            if (variables[key] !== void 0 && Number.isFinite(Number(variables[key]))) {
              player[key] = Math.max(0, Math.min(100, Number(variables[key])));
            }
          }
          if (player.desireLust >= 100) player.isInHeat = true;
          else if (player.desireLust < 30) player.isInHeat = false;
          if (player.desirePleasure >= 100) {
            player.desirePleasure = Math.max(0, player.desirePleasure - 40);
            variables.desirePleasure = player.desirePleasure;
            if (player.desireLust < 100) {
              player.desireLust = Math.max(0, (player.desireLust || 0) - 10);
              variables.desireLust = player.desireLust;
            }
          }
        }
        const meters = {
          id: "meters",
          settle({ player, variables }) {
            applyMeters(player, variables);
          }
        };
        const chronicle = {
          id: "chronicle",
          feature: "atlas",
          pausedFields: ["beautyChronicle"],
          async settle({ player, before, text, signal, requestId, notices }, _, d) {
            if (!d.updateChronicle) return;
            player.beautyChronicle = await d.updateChronicle(before.player.beautyChronicle, text, signal, requestId);
            if (player.beautyChronicle.error) notices.push(player.beautyChronicle.error);
          }
        };
        const memory = {
          id: "memory",
          contextOrder: 30,
          context({ memoryTable }, d, out) {
            const text = d.memory?.context(memoryTable);
            if (text) out.parts.push(text);
          }
        };
        const skills = {
          id: "pending-skills",
          contextOrder: 40,
          context({ pendingBattleSkills }, d, out) {
            if (pendingBattleSkills?.length) out.parts.push("【技能待核对】以下仅为历史习得原句，缺少品阶或战斗效果，不是可用战斗技能；勿为补齐格式编造设定：" + JSON.stringify(pendingBattleSkills));
          }
        };
        const roster = {
          id: "roster",
          contextOrder: 70,
          context({ player }, d, out) {
            if (d.roster) out.parts.push(d.roster.context(player.beautyChronicle));
          }
        };
        const openWorld = {
          id: "open-world",
          contextOrder: 100,
          context({ characterCard, openWorldState, userName }, d, out) {
            if (!d.openWorld) return;
            const profile = characterCard?.openWorldProfile || {};
            out.parts.push("【角色卡运行档案】\n身份：" + (profile.identity || characterCard?.name || "角色") + "\n核心动机：" + (profile.motives || []).join("、") + "\n行为底线：" + (profile.boundaries || []).join("、") + "\n可变部分：" + (profile.mutable || []).join("、") + "\n当前意图：" + (profile.currentIntent || "根据场景与对话决定"));
            const facts = d.openWorld.context(openWorldState, { mode: openWorldState.mode, subject: userName });
            if (facts) out.parts.push(facts);
            const events = d.openWorld.openEvents(openWorldState);
            if (events.length) out.parts.push("【开放事件机会】\n" + events.map((e) => "- " + e.title + "：" + e.pressure + (e.opportunities.length ? "\n  可行方向：" + e.opportunities.join("、") : "")).join("\n"));
          }
        };
        const scene = {
          id: "scene",
          contextOrder: 120,
          context({ player, scene: scene2, history }, d, out) {
            if (scene2 && d.scene) out.scene = (compact) => d.scene.context(player.sceneAgenda, scene2, history, compact);
          }
        };
        const standard = create([
          world,
          story,
          residence,
          flame,
          summary,
          battle,
          practice,
          exploration,
          meters,
          chronicle,
          progression,
          memory,
          skills,
          roster,
          openWorld,
          scene
        ]);
        return Object.freeze({ create, standard });
      })();
      if (typeof module2 !== "undefined" && module2.exports) module2.exports = TurnModules2;
    }
  });

  // src/turn/turn-effects.mts
  var turn_effects_exports = {};
  __export(turn_effects_exports, {
    applyTurnEffects: () => applyTurnEffects
  });
  function getStandardModules() {
    if (typeof module !== "undefined" && module.exports) return require_turn_modules().standard;
    return TurnModules.standard;
  }
  async function applyTurnEffects(input, deps) {
    const {
      before,
      working,
      current,
      full,
      regenerate,
      selection,
      sceneIncluded,
      signal,
      requestId,
      modelAudit,
      modelProbeTarget,
      check
    } = input;
    const { core } = deps;
    const modules = deps.modules || getStandardModules();
    const clone = core.clone;
    const notices = [];
    const chat = { ...working, messages: working.messages.slice() };
    if (working.battle) chat.battle = clone(working.battle);
    const user = chat.messages.at(-1);
    const source = chat.id + "|" + (user?.id || user?.content);
    const upstore = deps.parseUpstore(full);
    const legacy = deps.extractVariables(upstore.cleaned);
    const draft = selection.macroDraft;
    const changes = [...draft?.changes ?? [], ...draft?.blocked ?? []];
    const locks = Array.isArray(chat.variableLocks) ? chat.variableLocks.filter((name) => typeof name === "string") : [];
    const options = { locks, changes };
    const variables = deps.mergeVariables(
      core.applyOperations(draft?.local ?? before.variables, upstore.operations, options),
      legacy.updates,
      options
    );
    const proposed = changes.some((row) => row.scope === "local" && !row.blocked) ? clone(variables) : void 0;
    if (Array.isArray(chat.variableLocks)) for (const name of chat.variableLocks) {
      if (typeof name === "string" && Object.hasOwn(before.variables, name)) variables[name] = before.variables[name];
    }
    const turn = {
      player: clone(before.player),
      variables,
      chat,
      user,
      source,
      text: legacy.cleanedText,
      notices,
      before,
      current,
      regenerate,
      sceneIncluded,
      signal,
      requestId,
      check,
      messageId: deps.id()
    };
    if (draft?.shared) turn.player.storyGlobals = clone(draft.shared);
    if (!turn.player.lifeId && current.player.lifeId) turn.player.lifeId = current.player.lifeId;
    await modules.settle(turn, deps);
    check();
    let { text } = turn;
    if (selection.scripts?.length) {
      if (!deps.storeReply) throw Error("reply transform dependency is unavailable");
      text = await deps.storeReply(text, selection.scripts, selection.regexParams);
      check();
    }
    if (!text.trim() || core.storyParts && !core.storyParts(text).some((part) => part.text?.trim())) {
      throw Error("回复缺少正文，本轮未结算，请重试");
    }
    const assistant = deps.message("assistant", text);
    assistant.id = turn.messageId;
    modules.protect(turn, deps);
    core.variableRules?.validate(variables);
    if (draft?.shared) core.variableRules?.validate(draft.shared);
    core.variableRules?.record(chat, changes, user?.id, proposed && { before: before.variables, proposed, after: variables });
    const { player } = turn;
    if (modelAudit) assistant.modelAudit = clone(modelAudit);
    if (modelProbeTarget) assistant.modelProbeTarget = clone(modelProbeTarget);
    deps.completeReport?.(chat, assistant);
    assistant.turnBefore = before;
    chat.messages.push(assistant);
    if (deps.recordMemory) chat.memoryTable = deps.recordMemory(chat.messages, chat.memoryTable);
    chat.loreEffects = selection.effects || [];
    chat.variables = variables;
    chat.playerState = clone(player);
    chat.openWorldState = clone(chat.turnWorldOverride || current.openWorldState || {});
    delete chat.turnWorldOverride;
    chat.updatedAt = deps.now();
    return { chat, player, openWorldState: clone(chat.openWorldState), notices };
  }
  return __toCommonJS(turn_effects_exports);
})();
return api.applyTurnEffects;
})();
if (typeof module !== 'undefined' && module.exports) module.exports = {applyTurnEffects};
