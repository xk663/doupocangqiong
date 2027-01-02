/* Generated from src/turn/turn-engine.mts by npm run build:modules. */
var createTurnEngine = (function () {
"use strict";
var api = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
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

  // src/turn/turn-engine.mts
  var turn_engine_exports = {};
  __export(turn_engine_exports, {
    createTurnEngine: () => createTurnEngine
  });
  function createTurnEngine(deps) {
    let active = null;
    const { clone, stamp } = deps;
    function stop() {
      if (active && !active.committed) active.controller.abort();
    }
    function replayInput(chat, baseline) {
      const { content, messages, before } = deps.replay(chat, baseline);
      chat.messages = messages;
      chat.variables = clone(before.variables);
      chat.battle = clone(before.battle || null);
      chat.memoryTable = deps.restoreMemory?.(before.memoryTable || {}, messages.slice(0, -1)) ?? clone(before.memoryTable || {});
      chat.loreEffects = clone(before.loreEffects || []);
      chat.pendingBattleSkills = clone(before.pendingBattleSkills || []);
      chat.turnWorldOverride = clone(before.openWorldState || {});
      const user = messages.at(-1);
      if (chat.battle && user && user.battleReportId === chat.battle.id) chat.battle.reportUserId = user.id;
      return { content, before };
    }
    async function run(command) {
      if (active) return { status: "busy", phase: active.phase, inputSaved: false, committed: false, mirrored: null };
      const { chatId, regenerate } = command;
      const request = {
        id: deps.id(),
        chatId,
        controller: new AbortController(),
        phase: "prepare",
        inputSaved: false,
        committed: false,
        mirrored: null
      };
      active = request;
      const { signal } = request.controller;
      const result = (status) => ({
        status,
        phase: request.phase,
        inputSaved: request.inputSaved,
        committed: request.committed,
        mirrored: request.mirrored
      });
      const owns = () => active === request && deps.isCurrent(request);
      function emit(type, data = {}) {
        deps.emit?.({ type, requestId: request.id, chatId, ...data }, request);
      }
      let baseline;
      function check() {
        if (signal.aborted || !owns()) throw deps.abortError();
        if (baseline !== void 0 && stamp?.() !== baseline) throw Error("生成期间人生进度已变化，本轮未覆盖新进度");
      }
      const context = { signal, requestId: request.id, check };
      try {
        let onResponse2 = function(type, value) {
          if (signal.aborted || !owns() || request.phase !== "response") return;
          if (type === "audit") {
            request.modelAudit = clone(value);
            prepared.modelAudit = clone(value);
          } else if (type === "target") request.modelProbeTarget = clone(value);
          else if (type === "received" || type === "connected" || type === "chunk") emit(type, { value });
        };
        var onResponse = onResponse2;
        emit("start");
        check();
        await deps.ensureConversation(command, signal);
        check();
        const current = deps.capture(command);
        const original = current.chat;
        const working = clone(original);
        baseline = stamp?.();
        let content = command.content;
        let before;
        if (regenerate) {
          ({ content, before } = replayInput(working, baseline));
          request.inputSaved = true;
        } else {
          before = clone({
            loreEffects: working.loreEffects || [],
            variables: working.variables || {},
            player: current.player,
            battle: working.battle || null,
            memoryTable: deps.snapshotMemory?.(working.memoryTable || {}) ?? working.memoryTable ?? {},
            pendingBattleSkills: working.pendingBattleSkills || [],
            openWorldState: current.openWorldState || {}
          });
          const scene = deps.captureScene?.(command);
          if (scene !== void 0) before.scene = scene;
          if (deps.storeInput) {
            content = await deps.storeInput(content, working, context);
            check();
          }
          if (!content.trim()) throw Error("正则处理后的用户输入为空");
          const user = deps.message("user", content);
          user.turnBefore = before;
          deps.attachReport?.(working, user, command);
          working.messages.push(user);
          working.updatedAt = deps.now();
          if (stamp) working.replayStamp = stamp(current.player, working);
          await deps.saveInput(working, check, signal);
          request.inputSaved = true;
          baseline = stamp ? working.replayStamp : void 0;
          check();
          emit("inputSaved", { original, before });
        }
        const generationType = command.generationType || (regenerate ? "regenerate" : "normal");
        working.loreSeed = working.messages.at(-1)?.id || request.id;
        const prepared = await deps.prepare({ working, content, before, generationType, ...context });
        delete working.loreSeed;
        check();
        emit("prepared", { prepared });
        request.phase = "response";
        const full = await deps.generate(prepared, { ...context, onResponse: onResponse2 });
        check();
        emit("complete", { full });
        request.phase = "process";
        if (!full || !full.trim()) throw Error("模型返回空回复，未更新本轮状态");
        const proposal = await deps.applyEffects({
          ...context,
          working,
          current,
          before,
          full,
          regenerate,
          selection: prepared.selection,
          sceneIncluded: prepared.result?.sceneIncluded,
          ...request.modelAudit === void 0 ? {} : { modelAudit: request.modelAudit },
          ...request.modelProbeTarget === void 0 ? {} : { modelProbeTarget: request.modelProbeTarget }
        });
        check();
        const { chat, player, openWorldState, notices } = proposal;
        if (stamp) chat.replayStamp = stamp(player, chat, openWorldState);
        request.phase = "save";
        const saved = await deps.commit({
          chat,
          player,
          ...openWorldState === void 0 ? {} : { openWorldState },
          check,
          signal
        });
        request.committed = saved.committed;
        request.mirrored = saved.mirrored;
        if (owns()) emit("committed", { full, notices });
        return result("committed");
      } catch (error) {
        if (request.committed) {
          emit("displayError", { error });
          return result("committed");
        }
        const cancelled = signal.aborted || error instanceof Error && error.name === "AbortError" || !owns();
        if (owns()) emit(cancelled ? "cancelled" : "failed", { error });
        return result(cancelled ? "cancelled" : "failed");
      } finally {
        if (active === request) {
          try {
            emit("finish");
          } catch (error) {
            deps.onDisplayError?.(error, request);
          } finally {
            active = null;
          }
        }
      }
    }
    return { run, stop, isBusy: () => active !== null };
  }
  return __toCommonJS(turn_engine_exports);
})();
return api.createTurnEngine;
})();
if (typeof module !== 'undefined' && module.exports) module.exports = {createTurnEngine};
