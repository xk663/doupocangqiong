/* Generated from src/gameplay/practice-core.mts by npm run build:modules. */
var PracticeCore = (function () {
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

  // src/gameplay/practice-core.mts
  var practice_core_exports = {};
  __export(practice_core_exports, {
    methods: () => methods,
    recordPractice: () => recordPractice
  });

  // src/gameplay/practice-methods.mts
  var methods = {
    breath: ["数息收气", "我把一周天拆作三段，只在换息时留意斗气散在哪一段。先试一遍，若气息不稳便停下。"],
    posture: ["换势复练", "我保持原来的吐纳节奏，只放松肩肘，比较同一处经脉在换势前后的滞涩。"],
    mentor: ["请人听息", "我先确认附近是否有愿意指点、也懂这门功法的人。如能请教，请其听我走半个周天，指出一处可复验的偏差。"],
    verify: ["复验并尝试过关", "我按上次观察重走原来的周天，再撤去刚才的辅助，试能否独立稳住。若仍散气，记下与上次不同之处；只有积累与身体条件确实足够，才尝试正式突破。"]
  };

  // src/gameplay/practice-core.mts
  function recordPractice(player, user, body, core) {
    if (!user) return;
    const method = Object.values(methods).find(([label]) => user.content?.startsWith("【静修课 · " + label + "】"));
    if (!method) return;
    const metadata = /<(think|thinking|sum|vars|option|ui_sys|[a-z_]+_updates)\b[^>]*>[\s\S]*?(?:<\/\1>|$)/gi;
    const visible = core.proseText(core.parseOutput(body.replace(metadata, "")).maintext);
    const sentences = visible.match(/[^。！？\n]+[。！？]?/g) || [];
    const quote = sentences.filter((s) => /周天|散气|吐纳|换息|气息|经脉|突破|指点/.test(s)).slice(-2).join("").slice(0, 360);
    if (!quote) return;
    const previous = (player.breathPractice || []).filter((row) => row.turn !== user.id);
    player.breathPractice = previous.concat({ turn: user.id, method: method[0], observation: quote }).slice(-12);
  }
  return __toCommonJS(practice_core_exports);
})();
return api;
})();
if (typeof module !== 'undefined' && module.exports) module.exports = PracticeCore;
