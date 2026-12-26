/* Generated from src/turn/replay-guard.mts by npm run build:modules. */
var ReplayGuard = (function () {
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

  // src/turn/replay-guard.mts
  var replay_guard_exports = {};
  __export(replay_guard_exports, {
    assertCurrent: () => assertCurrent,
    stamp: () => stamp
  });
  function canonical(value) {
    if (Array.isArray(value)) return value.map(canonical);
    if (value && typeof value === "object") {
      const keys = Object.keys(value).sort().filter((key) => value[key] !== void 0);
      return Object.fromEntries(keys.map((key) => [key, canonical(value[key])]));
    }
    return value;
  }
  function stamp(state) {
    const text = JSON.stringify(canonical(state));
    let a = 2166136261, b = 5381;
    for (let i = 0; i < text.length; i++) {
      a = Math.imul(a ^ text.charCodeAt(i), 16777619);
      b = Math.imul(b, 33) ^ text.charCodeAt(i);
    }
    return "v1:" + text.length + ":" + (a >>> 0).toString(36) + ":" + (b >>> 0).toString(36);
  }
  function assertCurrent(saved, current) {
    if (!saved) throw Error("此旧回合没有重演校验记录，请先回溯到对应时间点，或发送新消息继续");
    if (saved !== current) throw Error("此回合之后的人生进度或会话记录已变化，已阻止重演覆盖。请先使用时空回溯，或发送新消息继续");
  }
  return __toCommonJS(replay_guard_exports);
})();
return api;
})();
if (typeof module !== 'undefined' && module.exports) module.exports = ReplayGuard;
