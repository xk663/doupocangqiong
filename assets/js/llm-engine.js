/* Generated from src/llm-engine/index.mts by npm run build:modules. */
var TavernLiteEngine = (function () {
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

  // src/llm-engine/index.mts
  var index_exports = {};
  __export(index_exports, {
    AbortGenerationError: () => AbortGenerationError,
    DexieStorageAdapter: () => DexieStorageAdapter,
    ENGINE_TABLES: () => ENGINE_TABLES,
    ENGINE_VERSION: () => ENGINE_VERSION,
    EngineError: () => EngineError,
    MemoryStorage: () => MemoryStorage,
    OpenAICompatibleProvider: () => OpenAICompatibleProvider,
    TavernEngine: () => TavernEngine,
    createDexieStorage: () => createDexieStorage,
    createMemoryStorage: () => createMemoryStorage,
    estimateTokens: () => estimateTokens,
    executeRegex: () => executeRegex,
    normalizePreset: () => normalizePreset,
    normalizeRegexProfile: () => normalizeRegexProfile,
    normalizeRegexScript: () => normalizeRegexScript,
    normalizeWorldbook: () => normalizeWorldbook,
    resolveMacros: () => resolveMacros,
    sanitize: () => sanitize,
    scanWorldbooks: () => scanWorldbooks,
    serializePreset: () => serializePreset,
    serializeWorldbook: () => serializeWorldbook
  });
  var ENGINE_VERSION = "0.1.0";
  var ENGINE_TABLES = {
    llmPresets: "id, name, updatedAt",
    llmWorldbooks: "id, name, updatedAt",
    llmWorldbookEntries: "[worldbookId+id], worldbookId, updatedAt",
    llmRegexScripts: "id, profileId, [profileId+order]",
    llmRegexProfiles: "id, name, updatedAt",
    llmConnections: "id, name, provider",
    llmSessions: "id, saveId, updatedAt",
    llmMessages: "id, sessionId, [sessionId+sequence]",
    llmVariables: "[sessionId+key], sessionId",
    llmGlobalVariables: "key",
    llmWorldbookState: "[sessionId+worldbookId+entryId], sessionId",
    llmSettings: "key",
    llmSnapshots: "id, sessionId, createdAt"
  };
  var RESERVED_REQUEST_KEYS = /* @__PURE__ */ new Set(["model", "messages", "stream", "temperature", "top_p", "max_tokens"]);
  var LEGACY_GAME_TABLES = {
    lorebooks: "id, name, createdAt",
    presets: "id, name, createdAt",
    characterCard: "id",
    tavernSettings: "id",
    chats: "id, name, characterName, createdAt, updatedAt"
  };
  var SECRET_KEY = /(?:api[-_]?key|authorization|password|secret|token|credential|private[-_]?key|webhook)/i;
  var BLOCKED_PATH = /* @__PURE__ */ new Set(["__proto__", "prototype", "constructor"]);
  function randomId(prefix = "tl") {
    const uuid = globalThis.crypto?.randomUUID?.();
    return uuid ? `${prefix}_${uuid}` : `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;
  }
  function now() {
    return Date.now();
  }
  function clone(value) {
    if (value === void 0 || value === null || typeof value !== "object") return value;
    if (typeof structuredClone === "function") {
      try {
        return structuredClone(value);
      } catch (_) {
      }
    }
    if (Array.isArray(value)) return value.map(clone);
    const output = {};
    for (const [key, item] of Object.entries(value)) {
      if (!BLOCKED_PATH.has(key)) output[key] = clone(item);
    }
    return output;
  }
  function isRecord(value) {
    return !!value && typeof value === "object" && !Array.isArray(value);
  }
  function text(value) {
    return value === void 0 || value === null ? "" : String(value);
  }
  function number(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }
  function int(value, fallback = 0) {
    return Math.trunc(number(value, fallback));
  }
  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }
  function unique(values) {
    return [...new Set(values.filter(Boolean))];
  }
  function estimateTokens(value) {
    const input = text(value);
    const cjk = (input.match(/[\u2e80-\u9fff\uf900-\ufaff]/g) || []).length;
    return Math.max(1, Math.ceil(cjk * 1.5 + (input.length - cjk) / 3) + 4);
  }
  function estimateMessages(messages) {
    return messages.reduce((sum, message) => sum + estimateTokens(message.content) + 4, 0);
  }
  function sanitize(value, options = {}) {
    const redactSecrets = options.redactSecrets !== false;
    if (Array.isArray(value)) return value.map((item) => sanitize(item, options));
    if (!isRecord(value)) return value;
    const output = {};
    for (const [key, item] of Object.entries(value)) {
      if (BLOCKED_PATH.has(key)) continue;
      if (redactSecrets && SECRET_KEY.test(key)) continue;
      output[key] = sanitize(item, options);
    }
    return output;
  }
  function publicContext(raw, fallback = {}) {
    const source = isRecord(raw) ? raw : {};
    const player = isRecord(source.player) ? source.player : isRecord(fallback.player) ? fallback.player : {};
    const scene = source.scene ?? fallback.scene ?? source.worldState ?? fallback.worldState ?? {};
    const game = isRecord(source.game) ? source.game : {};
    const state = {
      player: clone(player),
      scene: clone(scene),
      world: clone(source.world ?? source.worldState ?? fallback.world ?? {}),
      quest: clone(source.quest ?? source.questSystem ?? fallback.quest ?? {}),
      inventory: clone(source.inventory ?? player.inventory ?? []),
      time: clone(source.time ?? source.gameTime ?? fallback.time ?? {}),
      description: text(source.description ?? fallback.description),
      behavior: text(source.behavior ?? source.personality ?? fallback.behavior),
      scenario: text(source.scenario ?? fallback.scenario),
      persona: text(source.persona ?? source.playerDescription ?? player.description ?? fallback.persona),
      // `game` is the explicit nested context when one is supplied. Otherwise
      // expose the complete sanitized snapshot so {{game.someField}} can read
      // ordinary game-state fields without requiring a second wrapper object.
      game: clone(Object.keys(game).length ? game : source)
    };
    return sanitize(state, { redactSecrets: true });
  }
  function getPath(root, path) {
    const parts = text(path).split(".").map((part) => part.trim()).filter(Boolean);
    let current = root;
    for (const part of parts) {
      if (BLOCKED_PATH.has(part) || !isRecord(current) && !Array.isArray(current)) return void 0;
      current = current?.[part];
      if (current === void 0) return void 0;
    }
    return current;
  }
  function valuesEqual(left, right) {
    return JSON.stringify(left) === JSON.stringify(right);
  }
  function eventPayload(type, detail) {
    if (typeof CustomEvent === "function") return new CustomEvent(type, { detail });
    return { type, detail };
  }
  var EngineError = class extends Error {
    constructor(message, code = "ENGINE_ERROR", details = {}) {
      super(message);
      this.name = "TavernEngineError";
      this.code = code;
      Object.assign(this, details);
    }
  };
  var AbortGenerationError = class extends Error {
    constructor(message = "生成已取消") {
      super(message);
      this.name = "AbortError";
    }
  };
  function abortIfNeeded(signal) {
    if (signal?.aborted) throw new AbortGenerationError();
  }
  function createRandom(seed = `${now()}_${Math.random()}`) {
    let state = 2166136261;
    for (const char of text(seed)) state = Math.imul(state ^ char.charCodeAt(0), 16777619) >>> 0;
    return () => {
      state = Math.imul(state ^ state >>> 13, 16777619) >>> 0;
      return (state >>> 0) / 4294967296;
    };
  }
  function normalizeRole(role, fallback = "system") {
    return ["system", "user", "assistant", "developer", "tool"].includes(role) ? role : fallback;
  }
  function normalizeMessage(message, sequence = 0) {
    const raw = text(message?.rawContent ?? message?.content);
    return {
      id: text(message?.id) || randomId("msg"),
      sessionId: text(message?.sessionId),
      sequence: int(message?.sequence, sequence),
      role: normalizeRole(message?.role, "user"),
      rawContent: raw,
      content: text(message?.content ?? raw),
      displayContent: text(message?.displayContent ?? message?.content ?? raw),
      source: text(message?.source || "history"),
      depth: message?.depth == null ? null : int(message.depth),
      metadata: sanitize(message?.metadata || {}, { redactSecrets: true }),
      createdAt: int(message?.createdAt, now())
    };
  }
  function normalizeConnection(input = {}) {
    const row = isRecord(input) ? input : {};
    return {
      id: text(row.id) || randomId("connection"),
      name: text(row.name) || "OpenAI 兼容连接",
      provider: text(row.provider || "openai-compatible"),
      baseUrl: text(row.baseUrl ?? row.url).trim(),
      model: text(row.model).trim(),
      credentialId: row.credentialId ? text(row.credentialId) : void 0,
      apiKey: row.apiKey ? text(row.apiKey) : void 0,
      stream: row.stream !== false,
      timeout: clamp(int(row.timeout, 12e4), 1e3, 6e5),
      headers: sanitize(isRecord(row.headers) ? row.headers : {}, { redactSecrets: false }),
      extraBody: sanitize(isRecord(row.extraBody) ? row.extraBody : {}, { redactSecrets: false }),
      capabilities: isRecord(row.capabilities) ? clone(row.capabilities) : {}
    };
  }
  function promptIdentifier(prompt) {
    return text(prompt?.identifier ?? prompt?.id ?? prompt?.name).trim();
  }
  function normalizePrompt(prompt = {}) {
    const row = isRecord(prompt) ? prompt : {};
    return {
      identifier: promptIdentifier(row) || randomId("prompt"),
      name: text(row.name || row.identifier || "提示词条目"),
      enabled: row.enabled !== false,
      role: normalizeRole(row.role, "system"),
      content: text(row.content ?? row.prompt ?? ""),
      marker: !!row.marker || ["chatHistory", "userInput"].includes(promptIdentifier(row)),
      injectionPosition: row.injectionPosition ?? row.injection_position ?? 0,
      injectionDepth: clamp(int(row.injectionDepth ?? row.injection_depth, 0), 0, 999),
      injectionOrder: int(row.injectionOrder ?? row.injection_order, 100),
      injectionTrigger: Array.isArray(row.injectionTrigger ?? row.injection_trigger) ? clone(row.injectionTrigger ?? row.injection_trigger) : [],
      forbidOverrides: !!(row.forbidOverrides ?? row.forbid_overrides),
      raw: clone(row)
    };
  }
  function normalizePreset(input = {}, options = {}) {
    const source = isRecord(input) ? input : {};
    const sourcePrompts = Array.isArray(source.prompts) ? source.prompts : [];
    const byId = new Map(sourcePrompts.map((row) => [promptIdentifier(row), normalizePrompt(row)]));
    const order = Array.isArray(source.prompt_order) ? source.prompt_order : Array.isArray(source.promptOrder) ? source.promptOrder : [];
    const ordered = [];
    for (const item of order) {
      const id = promptIdentifier(item);
      if (!id) continue;
      const prompt = byId.get(id) || normalizePrompt({ identifier: id });
      if (item.enabled !== void 0) prompt.enabled = item.enabled !== false;
      ordered.push(prompt);
      byId.delete(id);
    }
    ordered.push(...byId.values());
    const identifiers = new Set(ordered.map((prompt) => prompt.identifier));
    for (const id of ["main", "worldInfoBefore", "charDescription", "charPersonality", "scenario", "personaDescription", "dialogueExamples", "chatHistory", "worldInfoAfter", "jailbreak", "userInput"]) {
      if (!identifiers.has(id) && source[id] !== void 0) ordered.push(normalizePrompt({ identifier: id, content: source[id] }));
    }
    const settingsSource = isRecord(source.settings) ? source.settings : source;
    const settings = {
      model: text(settingsSource.model ?? settingsSource.openai_model),
      temperature: number(settingsSource.temperature ?? settingsSource.temp_openai, 0.8),
      top_p: number(settingsSource.top_p ?? settingsSource.top_p_openai, 1),
      max_tokens: Math.max(1, int(settingsSource.max_tokens ?? settingsSource.openai_max_tokens, 1024)),
      max_context: Math.max(256, int(settingsSource.max_context ?? settingsSource.openai_max_context, 32768)),
      frequency_penalty: number(settingsSource.frequency_penalty ?? settingsSource.freq_pen_openai, 0),
      presence_penalty: number(settingsSource.presence_penalty ?? settingsSource.pres_pen_openai, 0),
      stream: settingsSource.stream ?? settingsSource.stream_openai !== false
    };
    return {
      id: text(source.id) || options.id || randomId("preset"),
      name: text(source.name) || "未命名预设",
      prompts: ordered,
      settings,
      tracks: Array.isArray(source.prompt_order) && source.prompt_order.some((item) => Array.isArray(item?.order)) ? clone(source.prompt_order) : void 0,
      unknown: clone(source),
      updatedAt: int(source.updatedAt, now()),
      compatibility: []
    };
  }
  function serializePreset(preset) {
    const model = normalizePreset(preset);
    const unknown = { ...isRecord(model.unknown) ? clone(model.unknown) : {}, ...isRecord(preset?.unknown) ? clone(preset.unknown) : {} };
    const output = { ...unknown, id: model.id, name: model.name };
    output.prompts = model.prompts.map((prompt) => ({
      ...isRecord(prompt.raw) ? prompt.raw : {},
      identifier: prompt.identifier,
      name: prompt.name,
      enabled: prompt.enabled,
      role: prompt.role,
      content: prompt.content,
      marker: prompt.marker,
      injection_position: prompt.injectionPosition,
      injection_depth: prompt.injectionDepth,
      injection_order: prompt.injectionOrder,
      injection_trigger: clone(prompt.injectionTrigger),
      forbid_overrides: prompt.forbidOverrides
    }));
    output.prompt_order = model.prompts.map((prompt) => ({ identifier: prompt.identifier, enabled: prompt.enabled }));
    output.settings = { ...isRecord(unknown.settings) ? unknown.settings : {}, ...model.settings };
    return sanitize(output, { redactSecrets: false });
  }
  function normalizeWorldbook(input = {}, options = {}) {
    const source = isRecord(input) ? input : {};
    let rows = source.entries;
    if (isRecord(rows)) rows = Object.entries(rows).map(([id, entry]) => ({ id, ...isRecord(entry) ? entry : {} }));
    if (!Array.isArray(rows)) rows = [];
    const entries = rows.map((entry, index) => {
      const row = isRecord(entry) ? entry : {};
      const keys = row.keys ?? row.key ?? row.primaryKeys ?? [];
      const secondary = row.secondaryKeys ?? row.secondary_keys ?? row.filter ?? [];
      return {
        id: text(row.id) || `entry_${index + 1}`,
        worldbookId: text(source.id) || options.id || "",
        keys: (Array.isArray(keys) ? keys : [keys]).map(text).filter(Boolean),
        secondaryKeys: (Array.isArray(secondary) ? secondary : [secondary]).map(text).filter(Boolean),
        content: text(row.content),
        enabled: row.enabled !== false && row.disable !== true,
        constant: !!(row.constant ?? row.isConstant),
        selective: !!(row.selective ?? row.selectiveLogic),
        caseSensitive: !!(row.caseSensitive ?? row.case_sensitive),
        wholeWord: !!(row.wholeWord ?? row.matchWholeWords),
        regex: !!(row.regex ?? row.useRegex),
        recursive: row.recursive !== false && row.preventRecursion !== true,
        excludeRecursion: !!row.excludeRecursion,
        probability: row.useProbability || row.probability !== void 0 ? number(row.probability, 100) : 100,
        position: text(row.position || "after"),
        depth: row.depth == null ? null : clamp(int(row.depth), 0, 999),
        order: int(row.order ?? row.insertion_order, 100),
        role: normalizeRole(row.role, "system"),
        conditions: Array.isArray(row.conditions) ? clone(row.conditions) : [],
        group: text(row.group),
        raw: clone(row)
      };
    });
    return {
      id: text(source.id) || options.id || randomId("worldbook"),
      name: text(source.name) || "未命名世界书",
      entries,
      unknown: clone(source),
      updatedAt: int(source.updatedAt, now())
    };
  }
  function serializeWorldbook(worldbook) {
    const model = normalizeWorldbook(worldbook);
    const output = { ...isRecord(model.unknown) ? clone(model.unknown) : {}, ...isRecord(worldbook?.unknown) ? clone(worldbook.unknown) : {}, id: model.id, name: model.name };
    output.entries = model.entries.map((entry) => ({
      ...isRecord(entry.raw) ? entry.raw : {},
      id: entry.id,
      keys: clone(entry.keys),
      secondary_keys: clone(entry.secondaryKeys),
      content: entry.content,
      enabled: entry.enabled,
      constant: entry.constant,
      selective: entry.selective,
      probability: entry.probability,
      position: entry.position,
      depth: entry.depth,
      order: entry.order,
      role: entry.role
    }));
    return sanitize(output, { redactSecrets: false });
  }
  function normalizeRegexScript(input = {}, index = 0) {
    const row = isRecord(input) ? input : {};
    let placement = row.placement;
    if (!Array.isArray(placement)) placement = [int(placement, 0)];
    const inferredStage = placement.includes(1) ? "prompt" : placement.includes(2) ? "output" : placement.includes(3) ? "display" : "input";
    return {
      id: text(row.id) || `regex_${index + 1}`,
      scriptName: text(row.scriptName || row.name) || `正则 ${index + 1}`,
      findRegex: text(row.findRegex ?? row.find ?? ""),
      replaceString: text(row.replaceString ?? row.replace ?? ""),
      trimStrings: Array.isArray(row.trimStrings) ? row.trimStrings.map(text) : [],
      placement: placement.map(int),
      stage: text(row.stage || (row.promptOnly ? "prompt" : row.markdownOnly ? "display" : inferredStage)),
      disabled: !!row.disabled,
      markdownOnly: !!row.markdownOnly,
      promptOnly: !!row.promptOnly,
      runOnEdit: !!row.runOnEdit,
      substituteRegex: int(row.substituteRegex, 0),
      minDepth: row.minDepth == null || row.minDepth === "" ? null : int(row.minDepth),
      maxDepth: row.maxDepth == null || row.maxDepth === "" ? null : int(row.maxDepth),
      raw: clone(row)
    };
  }
  function normalizeRegexProfile(input = {}, options = {}) {
    const source = isRecord(input) ? input : {};
    const rows = Array.isArray(source.scripts) ? source.scripts : Array.isArray(source.regex_scripts) ? source.regex_scripts : Array.isArray(input) ? input : [];
    return {
      id: text(source.id) || options.id || randomId("regex"),
      name: text(source.name) || "默认正则规则",
      scripts: rows.map(normalizeRegexScript),
      updatedAt: int(source.updatedAt, now()),
      unknown: clone(source)
    };
  }
  function parseRegex(pattern) {
    const raw = text(pattern);
    if (raw.length > 8192) throw new EngineError("正则表达式超过 8192 字符", "REGEX_TOO_LARGE");
    const match = raw.match(/^\/([\s\S]*)\/([dgimsuvy]*)$/);
    try {
      return new RegExp(match ? match[1] : raw, match ? match[2] : "g");
    } catch (error) {
      throw new EngineError(`正则无效：${error.message}`, "INVALID_REGEX");
    }
  }
  function replaceGroups(template, match) {
    const named = isRecord(match.at(-1)) ? match.at(-1) : {};
    const groups = match.slice(1, -(named === match.at(-1) ? 3 : 2));
    return text(template).replace(/\$(\d+)|\$<([^>]+)>|\{\{match\}\}/g, (all, index, name) => {
      if (all === "{{match}}") return text(match[0]);
      return text(index ? groups[int(index, 0) - 1] : named[name]);
    });
  }
  function regexApplies(script, stage, depth) {
    if (!script || script.disabled || !script.findRegex || script.stage !== stage) return false;
    if (typeof depth !== "number") return true;
    return !(script.minDepth != null && depth < script.minDepth) && !(script.maxDepth != null && depth > script.maxDepth);
  }
  function executeRegex(value, scripts, stage, options = {}) {
    let output = text(value);
    const trace = [];
    if (output.length > (options.maxInput ?? 5e5)) throw new EngineError("正则输入超过大小上限", "REGEX_INPUT_TOO_LARGE");
    for (const script of scripts || []) {
      if (!regexApplies(script, stage, options.depth)) continue;
      const before = output;
      let matches = 0;
      try {
        const regexp = parseRegex(script.findRegex);
        const replacement = text(script.replaceString);
        output = output.replace(regexp, (...args) => {
          matches++;
          return replaceGroups(replacement, args);
        });
        for (const trim of script.trimStrings || []) output = output.split(text(trim)).join("");
        if (output.length > (options.maxOutput ?? 1e6)) throw new EngineError("正则输出超过大小上限", "REGEX_OUTPUT_TOO_LARGE");
        trace.push({ id: script.id, scriptName: script.scriptName, stage, matches, before, after: output, timedOut: false });
      } catch (error) {
        trace.push({ id: script.id, scriptName: script.scriptName, stage, matches, before, after: before, error: error.message });
        if (options.strict) throw error;
      }
    }
    return { value: output, trace };
  }
  function macroValue(name, context) {
    const values = {
      user: context.user,
      char: context.char,
      persona: context.persona,
      scenario: context.scenario,
      description: context.description,
      time: context.timeLabel,
      date: context.dateLabel,
      lastMessage: context.lastMessage,
      lastUserMessage: context.lastUserMessage
    };
    return Object.hasOwn(values, name) ? values[name] : void 0;
  }
  function resolveMacros(value, context, options = {}) {
    let output = text(value);
    const warnings = [];
    const trace = [];
    const maxCalls = options.maxCalls ?? 128;
    const maxOutput = options.maxOutput ?? 2e5;
    let calls = 0;
    const variables = { ...context.variables || {} };
    const draftVariables = { ...variables };
    const random = context.random || createRandom(context.seed);
    function resolveOnce(input) {
      return input.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (whole, expression) => {
        calls++;
        if (calls > maxCalls) {
          warnings.push("宏调用次数超过上限");
          return whole;
        }
        const parts = text(expression).split("::");
        const command = parts.shift().trim();
        const lower = command.toLowerCase();
        if (lower === "random" && parts.length) {
          const selected = parts[Math.floor(random() * parts.length)] ?? "";
          trace.push({ expression, result: selected });
          return selected;
        }
        if (lower === "roll" && parts[0]) {
          const match = parts[0].match(/^(\d+)d(\d+)(?:\+(\d+))?$/i);
          if (!match) {
            warnings.push(`无法解析骰子宏 {{${expression}}}`);
            return whole;
          }
          const count = clamp(int(match[1]), 1, 100), sides = clamp(int(match[2]), 1, 1e3), bonus = int(match[3], 0);
          let total = bonus;
          for (let i = 0; i < count; i++) total += Math.floor(random() * sides) + 1;
          trace.push({ expression, result: total });
          return text(total);
        }
        if (lower === "getvar" || lower === "getglobalvar") {
          const source = lower === "getvar" ? draftVariables : context.globalVariables || {};
          const result = getPath(source, parts.join("::"));
          if (result === void 0) {
            warnings.push(`变量不存在 ${parts.join("::")}`);
            return "";
          }
          trace.push({ expression, result: text(result) });
          return text(result);
        }
        if (lower === "setvar" && parts[0]) {
          const key = parts.shift().trim();
          if (BLOCKED_PATH.has(key) || !/^[\w.-]+$/.test(key)) {
            warnings.push(`变量名无效 ${key}`);
            return whole;
          }
          const result = parts.join("::");
          draftVariables[key] = result;
          trace.push({ expression, result });
          return result;
        }
        if (lower === "game" || lower.startsWith("game.")) {
          const path = (lower === "game" ? parts.join("::") : command.slice(5)).replace(/^\./, "");
          const result = getPath(context.game, path);
          if (result === void 0) {
            warnings.push(`游戏字段不存在 game.${path}`);
            return whole;
          }
          trace.push({ expression, result: text(result) });
          return text(result);
        }
        const builtIn = macroValue(lower, context);
        if (builtIn !== void 0) {
          trace.push({ expression, result: text(builtIn) });
          return text(builtIn);
        }
        warnings.push(`未解析宏 {{${expression}}}`);
        return whole;
      });
    }
    for (let pass = 0; pass < (options.maxDepth ?? 4); pass++) {
      const next = resolveOnce(output);
      if (next === output || !next.includes("{{")) {
        output = next;
        break;
      }
      output = next;
    }
    if (output.length > maxOutput) throw new EngineError("宏展开结果超过大小上限", "MACRO_OUTPUT_TOO_LARGE");
    return { value: output, warnings, trace, variables: draftVariables };
  }
  function conditionMatches(condition, context) {
    if (!isRecord(condition) || !text(condition.path)) return { ok: false, reason: "条件缺少路径" };
    const actual = getPath(context, condition.path) ?? getPath(context?.game, condition.path);
    const expected = condition.value;
    const operator = text(condition.operator || "equals").toLowerCase();
    let ok = false;
    if (operator === "equals" || operator === "==") ok = valuesEqual(actual, expected);
    else if (operator === "not_equals" || operator === "!=") ok = !valuesEqual(actual, expected);
    else if (operator === "contains") ok = Array.isArray(actual) ? actual.includes(expected) : text(actual).includes(text(expected));
    else if (operator === ">=") ok = number(actual, NaN) >= number(expected, NaN);
    else if (operator === "<=") ok = number(actual, NaN) <= number(expected, NaN);
    else if (operator === ">") ok = number(actual, NaN) > number(expected, NaN);
    else if (operator === "<") ok = number(actual, NaN) < number(expected, NaN);
    else return { ok: false, reason: `不支持的条件运算符 ${operator}` };
    return { ok, reason: `${condition.path} ${operator} ${text(expected)}` };
  }
  function keywordMatches(entry, source) {
    const haystack = entry.caseSensitive ? source : source.toLocaleLowerCase();
    const matchOne = (key) => {
      const value = entry.caseSensitive ? key : key.toLocaleLowerCase();
      if (!value) return false;
      if (entry.regex || /^\/.+\/[a-z]*$/i.test(value)) {
        try {
          const match = value.match(/^\/([\s\S]*)\/([a-z]*)$/i);
          let flags = match ? match[2] : "";
          if (!entry.caseSensitive && !flags.includes("i")) flags += "i";
          return new RegExp(match ? match[1] : value, flags).test(source);
        } catch (_) {
          return false;
        }
      }
      if (entry.wholeWord) return new RegExp(`(?:^|\\b)${value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:$|\\b)`, entry.caseSensitive ? "" : "i").test(source);
      return haystack.includes(value);
    };
    const primary = entry.keys.some(matchOne);
    const secondary = !entry.selective || !entry.secondaryKeys.length || entry.secondaryKeys.every(matchOne);
    return { primary, secondary, matched: primary && secondary };
  }
  function scanWorldbooks(worldbooks, sources, context, options = {}) {
    const activeEntries = [];
    const trace = [];
    const seen = /* @__PURE__ */ new Set();
    const random = context.random || createRandom(context.seed);
    let scanText = sources.join("\n");
    const maxEntries = options.maxEntries ?? 256;
    const maxPasses = options.maxRecursion ?? 8;
    const normalizedBooks = (worldbooks || []).map(normalizeWorldbook);
    for (let pass = 0; pass < maxPasses && activeEntries.length < maxEntries; pass++) {
      let added = 0;
      for (const book of normalizedBooks) {
        const candidates = [...book.entries].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
        for (const entry of candidates) {
          const key = `${book.id}:${entry.id}`;
          if (seen.has(key)) continue;
          const row = { worldbookId: book.id, worldbookName: book.name, ...entry };
          if (!entry.enabled) {
            trace.push({ ...row, active: false, reason: "已禁用" });
            continue;
          }
          const conditions = entry.conditions.map((condition) => conditionMatches(condition, context));
          if (conditions.some((condition) => !condition.ok)) {
            trace.push({ ...row, active: false, reason: "游戏条件未满足", conditions });
            continue;
          }
          const keywords = entry.constant ? { primary: true, secondary: true, matched: true } : keywordMatches(entry, scanText);
          if (!keywords.matched) {
            trace.push({ ...row, active: false, reason: entry.selective && keywords.primary ? "次关键词未满足" : "关键词未命中", keywords });
            continue;
          }
          seen.add(key);
          const chance = clamp(number(entry.probability, 100), 0, 100);
          if (chance < 100 && random() * 100 >= chance) {
            trace.push({ ...row, active: false, reason: "概率未命中", probability: chance });
            continue;
          }
          const macro = resolveMacros(entry.content, context, options);
          context.variables = macro.variables;
          const activated = { ...row, content: macro.value, active: true, reason: entry.constant ? "常驻条目" : "关键词命中", keywords, conditions, macroTrace: macro.trace, chain: activeEntries.map((item) => item.id), pass };
          activeEntries.push(activated);
          trace.push(activated);
          added++;
          if (entry.recursive && !entry.excludeRecursion) scanText += `
${macro.value}`;
          if (activeEntries.length >= maxEntries) break;
        }
        if (activeEntries.length >= maxEntries) break;
      }
      if (!added) break;
    }
    const budget = options.budget ?? Infinity;
    let used = 0;
    const selected = [];
    const evicted = [];
    for (const entry of activeEntries) {
      const cost = estimateTokens(entry.content);
      if (used + cost > budget) {
        evicted.push({ ...entry, active: false, reason: "超出世界书预算", cost });
        continue;
      }
      used += cost;
      selected.push({ ...entry, cost });
    }
    return { entries: selected, trace: [...trace, ...evicted], evicted, estimatedTokens: used };
  }
  function contextForMacros(snapshot, session, input, random, variables, globalVariables) {
    const player = snapshot.player || {};
    const scene = snapshot.scene || {};
    const timeValue = snapshot.time || {};
    const dateLabel = [timeValue.year, timeValue.month, timeValue.day].filter((value) => value !== void 0).join("-") || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    const timeLabel = [timeValue.hour, timeValue.minute].filter((value) => value !== void 0).map((value) => String(value).padStart(2, "0")).join(":") || (/* @__PURE__ */ new Date()).toISOString().slice(11, 16);
    const history = session.messages || [];
    const last = history.at(-1);
    const lastUser = [...history].reverse().find((message) => message.role === "user");
    return {
      user: text(player.name || snapshot.user || "玩家"),
      char: text(snapshot.char || snapshot.character || "叙述者"),
      persona: snapshot.persona,
      scenario: snapshot.scenario || text(scene.description || scene.environment),
      description: snapshot.description,
      timeLabel,
      dateLabel,
      lastMessage: last?.content || "",
      lastUserMessage: lastUser?.content || "",
      game: snapshot,
      variables,
      globalVariables,
      random,
      seed: `${session.id}:${session.revision}:${input}`
    };
  }
  function mapPromptContent(identifier, context) {
    const candidates = {
      charDescription: context.description,
      charPersonality: context.behavior,
      scenario: context.scenario,
      personaDescription: context.persona,
      persona: context.persona
    };
    return Object.hasOwn(candidates, identifier) ? text(candidates[identifier]) : void 0;
  }
  function assembleMessages(preset, context, history, input, worldbook, options = {}) {
    const rows = [];
    const depthRows = [];
    const macroWarnings = [];
    const macroTrace = [];
    const prompts = preset.prompts || [];
    const worldBefore = worldbook.entries.filter((entry) => ["before", "worldInfoBefore", "0"].includes(entry.position));
    const worldAfter = worldbook.entries.filter((entry) => !["before", "worldInfoBefore", "0"].includes(entry.position));
    function add(content, role, source, meta = {}) {
      if (!text(content).trim()) return;
      const macro = resolveMacros(content, context, options);
      macroWarnings.push(...macro.warnings);
      macroTrace.push(...macro.trace);
      context.variables = macro.variables;
      const row = { role: normalizeRole(role), content: macro.value, source, depth: meta.depth ?? null, metadata: meta };
      if (row.depth != null) depthRows.push(row);
      else rows.push(row);
    }
    for (const prompt of prompts) {
      if (!prompt.enabled || prompt.marker) continue;
      const override = mapPromptContent(prompt.identifier, context);
      const content = override !== void 0 && !prompt.forbidOverrides ? override : override !== void 0 && prompt.content ? prompt.content : prompt.content || override;
      if (!content) continue;
      const position = text(prompt.injectionPosition);
      const depth = position === "1" || position === "6" || Number(position) === 1 || Number(position) === 6 ? prompt.injectionDepth : null;
      add(content, prompt.role, `preset:${prompt.identifier}`, { identifier: prompt.identifier, order: prompt.injectionOrder, depth });
    }
    for (const entry of worldBefore) add(entry.content, entry.role, `worldbook:${entry.worldbookId}:${entry.id}`, { entryId: entry.id, worldbookId: entry.worldbookId, depth: entry.depth, order: entry.order });
    for (const message of history) rows.push({ role: normalizeRole(message.role, "user"), content: text(message.content), source: `history:${message.id}`, depth: null, metadata: { messageId: message.id } });
    if (input) rows.push({ role: "user", content: input, source: "input", depth: null, metadata: {} });
    for (const entry of worldAfter) add(entry.content, entry.role, `worldbook:${entry.worldbookId}:${entry.id}`, { entryId: entry.id, worldbookId: entry.worldbookId, depth: entry.depth, order: entry.order });
    const historyCount = history.length;
    for (const row of depthRows) {
      const distance = row.depth == null ? 0 : row.depth;
      const index = clamp(historyCount - distance, 0, rows.length);
      rows.splice(index, 0, row);
    }
    return { messages: rows, macroWarnings, macroTrace, variables: context.variables };
  }
  function buildBudget(messages, preset, options = {}) {
    const maxContext = Math.max(256, int(options.maxContext ?? preset.settings.max_context, 32768));
    const reserve = Math.max(1, int(options.maxOutput ?? preset.settings.max_tokens, 1024));
    const protocol = Math.max(0, int(options.protocolOverhead, 32));
    const safety = Math.max(0, int(options.safetyMargin, 64));
    const limit = maxContext - reserve - protocol - safety;
    if (limit <= 0) throw new EngineError("最大回复长度必须小于上下文容量", "INVALID_CONTEXT_BUDGET");
    let result = messages.map((message) => ({ ...message }));
    const removed = [];
    const cost = () => estimateMessages(result);
    while (cost() > limit) {
      const index = result.findIndex((message2) => message2.source.startsWith("history:"));
      if (index < 0) break;
      const message = result[index];
      result.splice(index, 1);
      removed.push(message.source);
      if (message.role === "user" && result[index]?.role === "assistant" && result[index].source.startsWith("history:")) removed.push(result.splice(index, 1)[0].source);
    }
    const estimatedTokens = cost();
    if (estimatedTokens > limit) throw new EngineError(`固定提示词超过上下文预算（${estimatedTokens}/${limit} tokens）`, "CONTEXT_OVERFLOW", { estimatedTokens, limit });
    return { messages: result, estimatedTokens, limit, removed };
  }
  var MemoryStorage = class {
    constructor(seed = {}) {
      this.tables = /* @__PURE__ */ new Map();
      this.revision = 0;
      for (const [table, rows] of Object.entries(seed)) this.tables.set(table, new Map((Array.isArray(rows) ? rows : []).map((row) => [this.keyFor(table, row), clone(row)])));
    }
    keyFor(table, value) {
      if (table === "llmVariables") return `${value.sessionId}:${value.key}`;
      if (table === "llmWorldbookEntries") return `${value.worldbookId}:${value.id}`;
      if (table === "llmWorldbookState") return `${value.sessionId}:${value.worldbookId}:${value.entryId}`;
      return text(value.id ?? value.key);
    }
    table(name) {
      let table = this.tables.get(name);
      if (!table) this.tables.set(name, table = /* @__PURE__ */ new Map());
      return table;
    }
    async init() {
      return this;
    }
    async get(table, key) {
      return clone(this.table(table).get(text(key))) ?? null;
    }
    async list(table) {
      return [...this.table(table).values()].map(clone);
    }
    async put(table, value) {
      this.table(table).set(this.keyFor(table, value), clone(value));
      return clone(value);
    }
    async bulkPut(table, values) {
      for (const value of values) await this.put(table, value);
    }
    async delete(table, key) {
      this.table(table).delete(text(key));
    }
    async createSession(saveId, defaults = {}) {
      const existing = (await this.list("llmSessions")).find((session) => session.saveId === saveId && !session.closedAt);
      if (existing) return existing;
      return this.put("llmSessions", { id: randomId("session"), saveId: text(saveId), revision: 0, createdAt: now(), updatedAt: now(), ...clone(defaults) });
    }
    async messages(sessionId) {
      return (await this.list("llmMessages")).filter((row) => row.sessionId === sessionId).sort((a, b) => a.sequence - b.sequence);
    }
    async variables(sessionId) {
      const rows = (await this.list("llmVariables")).filter((row) => row.sessionId === sessionId);
      return Object.fromEntries(rows.map((row) => [row.key, row.value]));
    }
    async globals() {
      const rows = await this.list("llmGlobalVariables");
      return Object.fromEntries(rows.map((row) => [row.key, row.value]));
    }
    async worldbookState(sessionId) {
      return (await this.list("llmWorldbookState")).filter((row) => row.sessionId === sessionId);
    }
    async commitTurn(payload) {
      const session = await this.get("llmSessions", payload.sessionId);
      if (!session) throw new EngineError("会话不存在", "SESSION_NOT_FOUND");
      if (session.revision !== payload.expectedRevision) throw new EngineError("会话已发生变化，请重新预览", "STALE_SESSION");
      const existing = await this.messages(session.id);
      const user = normalizeMessage({ ...payload.user, role: "user", sessionId: session.id, sequence: existing.length, source: "user" });
      const assistant = normalizeMessage({ ...payload.assistant, role: "assistant", sessionId: session.id, sequence: existing.length + 1, source: "assistant" });
      await this.put("llmMessages", user);
      await this.put("llmMessages", assistant);
      for (const [key, value] of Object.entries(payload.variables || {})) await this.put("llmVariables", { sessionId: session.id, key, value, updatedAt: now() });
      for (const state of payload.worldbookState || []) await this.put("llmWorldbookState", state);
      session.revision++;
      session.updatedAt = now();
      await this.put("llmSessions", session);
      return { session: clone(session), user: clone(user), assistant: clone(assistant) };
    }
    async removeLastTurn(sessionId) {
      const session = await this.get("llmSessions", sessionId);
      if (!session) throw new EngineError("会话不存在", "SESSION_NOT_FOUND");
      const messages = await this.messages(sessionId);
      const assistant = messages.at(-1);
      const user = messages.at(-2);
      if (!assistant || assistant.role !== "assistant" || !user || user.role !== "user") throw new EngineError("没有可重新生成的上一轮", "NO_TURN");
      const backup = { session: clone(session), messages: [clone(user), clone(assistant)], variables: await this.variables(sessionId), worldbookState: await this.worldbookState(sessionId) };
      this.table("llmMessages").delete(assistant.id);
      this.table("llmMessages").delete(user.id);
      const before = assistant.metadata?.beforeVariables;
      if (before) {
        for (const row of await this.list("llmVariables")) if (row.sessionId === sessionId) this.table("llmVariables").delete(this.keyFor("llmVariables", row));
        for (const [key, value] of Object.entries(before)) await this.put("llmVariables", { sessionId, key, value, updatedAt: now() });
      }
      session.revision++;
      session.updatedAt = now();
      await this.put("llmSessions", session);
      return { session, input: user.rawContent, variables: before || {}, backup };
    }
    async restoreTurn(backup) {
      const sessionId = backup.session.id;
      for (const row of await this.messages(sessionId)) this.table("llmMessages").delete(row.id);
      for (const row of backup.messages) await this.put("llmMessages", row);
      for (const row of await this.list("llmVariables")) if (row.sessionId === sessionId) this.table("llmVariables").delete(this.keyFor("llmVariables", row));
      for (const [key, value] of Object.entries(backup.variables || {})) await this.put("llmVariables", { sessionId, key, value, updatedAt: now() });
      await this.put("llmSessions", backup.session);
      return backup.session;
    }
    async exportData() {
      const data = {};
      for (const table of ENGINE_TABLE_NAMES) data[table] = await this.list(table);
      return sanitize(data, { redactSecrets: true });
    }
  };
  var ENGINE_TABLE_NAMES = Object.keys(ENGINE_TABLES);
  var DexieStorageAdapter = class {
    constructor(options = {}) {
      this.databaseName = options.databaseName || "DoupocangqiongTavern";
      this.db = options.db || null;
      this.Dexie = options.Dexie || globalThis.Dexie;
      if (!this.db && !this.Dexie) throw new EngineError("Dexie 不可用，请传入 db 或加载 Dexie.js", "DEXIE_UNAVAILABLE");
    }
    async init() {
      if (!this.db) this.db = new this.Dexie(this.databaseName);
      if (!ENGINE_TABLE_NAMES.every((name) => this.db.tables?.some((table) => table.name === name))) {
        if (this.db.isOpen?.()) {
          const name = this.db.name || this.databaseName;
          this.db = new this.Dexie(name);
        }
        if (this.db.tables?.length) this.db.version(2).stores({ ...LEGACY_GAME_TABLES, ...ENGINE_TABLES });
        else {
          this.db.version(1).stores(LEGACY_GAME_TABLES);
          this.db.version(2).stores({ ...LEGACY_GAME_TABLES, ...ENGINE_TABLES });
        }
      }
      if (!this.db.isOpen()) await this.db.open();
      return this;
    }
    table(name) {
      const table = this.db[name];
      if (!table) throw new EngineError(`数据库缺少表 ${name}`, "DEXIE_TABLE_MISSING");
      return table;
    }
    async get(table, key) {
      return clone(await this.table(table).get(key)) ?? null;
    }
    async list(table) {
      return (await this.table(table).toArray()).map(clone);
    }
    async put(table, value) {
      await this.table(table).put(clone(value));
      return clone(value);
    }
    async bulkPut(table, values) {
      await this.table(table).bulkPut(values.map(clone));
    }
    async delete(table, key) {
      await this.table(table).delete(key);
    }
    async createSession(saveId, defaults = {}) {
      const existing = await this.table("llmSessions").where("saveId").equals(text(saveId)).filter((row2) => !row2.closedAt).first();
      if (existing) return clone(existing);
      const row = { id: randomId("session"), saveId: text(saveId), revision: 0, createdAt: now(), updatedAt: now(), ...clone(defaults) };
      await this.put("llmSessions", row);
      return row;
    }
    async messages(sessionId) {
      return (await this.table("llmMessages").where("sessionId").equals(sessionId).sortBy("sequence")).map(clone);
    }
    async variables(sessionId) {
      const rows = await this.table("llmVariables").where("sessionId").equals(sessionId).toArray();
      return Object.fromEntries(rows.map((row) => [row.key, row.value]));
    }
    async globals() {
      const rows = await this.table("llmGlobalVariables").toArray();
      return Object.fromEntries(rows.map((row) => [row.key, row.value]));
    }
    async worldbookState(sessionId) {
      return (await this.table("llmWorldbookState").where("sessionId").equals(sessionId).toArray()).map(clone);
    }
    async commitTurn(payload) {
      const tables = ["llmSessions", "llmMessages", "llmVariables", "llmWorldbookState"];
      return this.db.transaction("rw", tables.map((name) => this.table(name)), async () => {
        const session = await this.table("llmSessions").get(payload.sessionId);
        if (!session) throw new EngineError("会话不存在", "SESSION_NOT_FOUND");
        if (session.revision !== payload.expectedRevision) throw new EngineError("会话已发生变化，请重新预览", "STALE_SESSION");
        const existing = await this.messages(session.id);
        const user = normalizeMessage({ ...payload.user, role: "user", sessionId: session.id, sequence: existing.length, source: "user" });
        const assistant = normalizeMessage({ ...payload.assistant, role: "assistant", sessionId: session.id, sequence: existing.length + 1, source: "assistant" });
        await this.table("llmMessages").bulkPut([user, assistant]);
        await this.table("llmVariables").bulkPut(Object.entries(payload.variables || {}).map(([key, value]) => ({ sessionId: session.id, key, value, updatedAt: now() })));
        if (payload.worldbookState?.length) await this.table("llmWorldbookState").bulkPut(payload.worldbookState);
        session.revision++;
        session.updatedAt = now();
        await this.table("llmSessions").put(session);
        return { session: clone(session), user: clone(user), assistant: clone(assistant) };
      });
    }
    async removeLastTurn(sessionId) {
      const session = await this.get("llmSessions", sessionId);
      if (!session) throw new EngineError("会话不存在", "SESSION_NOT_FOUND");
      const messages = await this.messages(sessionId);
      const assistant = messages.at(-1);
      const user = messages.at(-2);
      if (!assistant || assistant.role !== "assistant" || !user || user.role !== "user") throw new EngineError("没有可重新生成的上一轮", "NO_TURN");
      const backup = { session: clone(session), messages: [clone(user), clone(assistant)], variables: await this.variables(sessionId), worldbookState: await this.worldbookState(sessionId) };
      await this.db.transaction("rw", [this.table("llmSessions"), this.table("llmMessages"), this.table("llmVariables")], async () => {
        await this.table("llmMessages").bulkDelete([assistant.id, user.id]);
        const before = assistant.metadata?.beforeVariables;
        await this.table("llmVariables").where("sessionId").equals(sessionId).delete();
        const rows = Object.entries(before || {}).map(([key, value]) => ({ sessionId, key, value, updatedAt: now() }));
        if (rows.length) await this.table("llmVariables").bulkPut(rows);
        session.revision++;
        session.updatedAt = now();
        await this.table("llmSessions").put(session);
      });
      return { session, input: user.rawContent, variables: assistant.metadata?.beforeVariables || {}, backup };
    }
    async restoreTurn(backup) {
      const sessionId = backup.session.id;
      await this.db.transaction("rw", [this.table("llmSessions"), this.table("llmMessages"), this.table("llmVariables")], async () => {
        await this.table("llmMessages").where("sessionId").equals(sessionId).delete();
        await this.table("llmMessages").bulkPut(backup.messages);
        await this.table("llmVariables").where("sessionId").equals(sessionId).delete();
        const rows = Object.entries(backup.variables || {}).map(([key, value]) => ({ sessionId, key, value, updatedAt: now() }));
        if (rows.length) await this.table("llmVariables").bulkPut(rows);
        await this.table("llmSessions").put(backup.session);
      });
      return backup.session;
    }
    async exportData() {
      const data = {};
      for (const table of ENGINE_TABLE_NAMES) data[table] = await this.list(table);
      return sanitize(data, { redactSecrets: true });
    }
  };
  function joinUrl(base, suffix) {
    const value = text(base).trim();
    if (!value) throw new EngineError("连接地址为空", "INVALID_CONNECTION");
    let url;
    try {
      url = new URL(value);
    } catch (_) {
      throw new EngineError("连接地址不是有效 URL", "INVALID_CONNECTION");
    }
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new EngineError("连接地址必须使用 HTTP 或 HTTPS", "INVALID_CONNECTION");
    url.search = "";
    url.hash = "";
    const path = url.pathname.replace(/\/+$/, "");
    const withPath = (nextPath) => {
      url.pathname = nextPath;
      return url.href;
    };
    if (suffix === "models") {
      if (/\/models$/i.test(path)) return withPath(path);
      if (/\/chat\/completions$/i.test(path)) return withPath(path.replace(/\/chat\/completions$/i, "/models"));
      return withPath(`${path}${path.endsWith("/v1") ? "" : "/v1"}/models`);
    }
    if (/\/chat\/completions$/i.test(path)) return withPath(path);
    return withPath(`${path}${path.endsWith("/v1") ? "" : "/v1"}/chat/completions`);
  }
  function abortSignalWithTimeout(signal, timeout) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error("请求超时")), timeout);
    const stop = () => controller.abort(signal?.reason);
    if (signal) {
      if (signal.aborted) stop();
      else signal.addEventListener("abort", stop, { once: true });
    }
    return { signal: controller.signal, cleanup: () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", stop);
    } };
  }
  function responseError(response, operation) {
    const status = response?.status;
    const code = status === 401 || status === 403 ? "AUTH_FAILED" : status === 429 ? "RATE_LIMITED" : status >= 500 ? "PROVIDER_UNAVAILABLE" : "PROVIDER_HTTP_ERROR";
    return new EngineError(`${operation}失败（HTTP ${status}）`, code, { status, retryable: status === 429 || status >= 500 });
  }
  async function readJsonResponse(response) {
    try {
      return await response.json();
    } catch (_) {
      throw new EngineError("模型响应不是有效 JSON", "INVALID_PROVIDER_RESPONSE");
    }
  }
  function extractContent(payload) {
    const choice = payload?.choices?.[0];
    if (typeof choice?.message?.content === "string") return choice.message.content;
    if (typeof choice?.text === "string") return choice.text;
    if (typeof payload?.response === "string") return payload.response;
    if (Array.isArray(payload?.content)) return payload.content.filter((part) => typeof part?.text === "string").map((part) => part.text).join("");
    return "";
  }
  var OpenAICompatibleProvider = class {
    constructor(options = {}) {
      this.fetcher = options.fetcher || globalThis.fetch;
      this.credentials = options.credentials || {};
    }
    keyFor(connection) {
      return connection.apiKey || (connection.credentialId ? this.credentials[connection.credentialId] : "") || "";
    }
    headers(connection) {
      const headers = { "Content-Type": "application/json", Accept: connection.stream ? "text/event-stream, application/json" : "application/json" };
      for (const [key2, value] of Object.entries(connection.headers || {})) if (!/^authorization$|^content-length$/i.test(key2)) headers[key2] = text(value);
      const key = this.keyFor(connection);
      if (key) headers.Authorization = `Bearer ${key}`;
      return headers;
    }
    body(connection, request) {
      const extra = {};
      for (const [key, value] of Object.entries(connection.extraBody || {})) if (!RESERVED_REQUEST_KEYS.has(key)) extra[key] = clone(value);
      return { ...extra, model: request.model || connection.model, messages: request.messages, temperature: request.temperature, top_p: request.top_p, max_tokens: request.max_tokens, stream: request.stream };
    }
    async listModels(connection, signal) {
      if (!this.fetcher) throw new EngineError("当前环境没有 Fetch API", "FETCH_UNAVAILABLE");
      const response = await this.fetcher(joinUrl(connection.baseUrl, "models"), { headers: this.headers({ ...connection, stream: false }), signal });
      if (!response.ok) throw responseError(response, "模型列表查询");
      const data = await readJsonResponse(response);
      const rows = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : Array.isArray(data?.models) ? data.models : [];
      return unique(rows.map((row) => text(typeof row === "string" ? row : row?.id ?? row?.name ?? row?.model)).filter(Boolean));
    }
    async testConnection(connection, signal) {
      const started = now();
      try {
        const models = await this.listModels(connection, signal);
        return { ok: true, latencyMs: now() - started, models };
      } catch (error) {
        return { ok: false, latencyMs: now() - started, error: normalizeError(error) };
      }
    }
    async generate(connection, request, callbacks = {}) {
      if (!this.fetcher) throw new EngineError("当前环境没有 Fetch API", "FETCH_UNAVAILABLE");
      const timeout = abortSignalWithTimeout(request.signal, connection.timeout);
      const stream = request.stream !== false && connection.stream !== false;
      try {
        const response = await this.fetcher(joinUrl(connection.baseUrl), { method: "POST", headers: this.headers(connection), body: JSON.stringify(this.body(connection, { ...request, stream })), signal: timeout.signal });
        if (!response.ok) throw responseError(response, "模型请求");
        const contentType = text(response.headers?.get?.("content-type")).toLowerCase();
        if (!stream || !response.body?.getReader || contentType.includes("application/json")) {
          const data = await readJsonResponse(response);
          const content2 = extractContent(data);
          if (!content2) throw new EngineError("模型响应没有文本内容", "EMPTY_PROVIDER_RESPONSE");
          callbacks.onToken?.(content2);
          return { content: content2, raw: data, complete: true };
        }
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let pending = "";
        let eventData = [];
        let content = "";
        let done = false;
        const accept = (payload) => {
          if (payload === "[DONE]") {
            done = true;
            return;
          }
          let data;
          try {
            data = JSON.parse(payload);
          } catch (_) {
            return;
          }
          const delta = data?.choices?.[0]?.delta?.content ?? data?.choices?.[0]?.text ?? data?.response ?? "";
          if (typeof delta === "string" && delta) {
            content += delta;
            callbacks.onToken?.(delta);
          }
          if (data?.error) throw new EngineError(text(data.error.message || data.error), "PROVIDER_STREAM_ERROR");
        };
        const flushEvent = () => {
          if (eventData.length) {
            const payload = eventData.join("\n");
            eventData = [];
            accept(payload);
          }
        };
        const readLine = (line) => {
          if (line === "") {
            flushEvent();
            return;
          }
          if (line.startsWith("data:")) eventData.push(line.slice(5).replace(/^ /, ""));
        };
        while (true) {
          abortIfNeeded(timeout.signal);
          const part = await reader.read();
          if (part.done) break;
          pending += decoder.decode(part.value, { stream: true });
          const lines = pending.split(/\r?\n/);
          pending = lines.pop() || "";
          for (const line of lines) readLine(line);
        }
        pending += decoder.decode();
        if (pending) readLine(pending);
        flushEvent();
        if (!done) throw new EngineError("流式响应在结束标识前断开，本轮未提交", "STREAM_INCOMPLETE", { content });
        return { content, raw: null, complete: true };
      } catch (error) {
        if (request.signal?.aborted || timeout.signal.aborted) {
          if (request.signal?.aborted) throw new AbortGenerationError();
          throw new EngineError("模型请求超时", "REQUEST_TIMEOUT", { retryable: true });
        }
        throw error;
      } finally {
        timeout.cleanup();
      }
    }
  };
  function normalizeError(error) {
    if (error?.name === "AbortError") return { name: error.name, code: "ABORTED", message: error.message || "生成已取消" };
    return { name: error?.name || "Error", code: error?.code || "ENGINE_ERROR", message: error?.message || text(error) };
  }
  var TavernEngine = class {
    constructor(options = {}) {
      this.storage = options.storage || new MemoryStorage();
      this.provider = options.provider || new OpenAICompatibleProvider({ fetcher: options.fetcher, credentials: options.credentials });
      this.getGameState = options.getGameState || (() => ({}));
      this.getPlayer = options.getPlayer || (() => void 0);
      this.getScene = options.getScene || (() => void 0);
      this.defaults = options.defaults || {};
      this.events = typeof EventTarget === "function" ? new EventTarget() : { addEventListener() {
      }, removeEventListener() {
      }, dispatchEvent() {
      } };
      this.active = /* @__PURE__ */ new Map();
      this.plans = /* @__PURE__ */ new Map();
      this.current = { connectionId: options.connectionId || "", presetId: options.presetId || "", worldbookIds: options.worldbookIds || [], regexProfileId: options.regexProfileId || "" };
      this.connection = {
        use: async (id) => {
          this.current.connectionId = text(id);
          await this.persistCurrent();
          return this.getConnection(id);
        },
        list: async () => this.storage.list("llmConnections"),
        get: (id) => this.getConnection(id),
        models: async (id, signal) => {
          const connection = await this.getConnection(id || this.current.connectionId);
          if (!connection) throw new EngineError("连接不存在", "CONNECTION_NOT_FOUND");
          return this.provider.listModels(connection, signal);
        },
        test: async (id, signal) => {
          const connection = await this.getConnection(id || this.current.connectionId);
          if (!connection) throw new EngineError("连接不存在", "CONNECTION_NOT_FOUND");
          return this.provider.testConnection(connection, signal);
        }
      };
      this.preset = { use: async (id) => {
        this.current.presetId = text(id);
        await this.persistCurrent();
        return this.getPreset(id);
      }, list: async () => this.storage.list("llmPresets"), get: (id) => this.getPreset(id) };
      this.worldbook = { enable: async (ids) => {
        this.current.worldbookIds = unique((ids || []).map(text));
        await this.persistCurrent();
        return this.current.worldbookIds;
      }, list: async () => this.storage.list("llmWorldbooks") };
      this.regex = { use: async (id) => {
        this.current.regexProfileId = text(id);
        await this.persistCurrent();
        return this.getRegexProfile(id);
      }, list: async () => this.storage.list("llmRegexProfiles") };
      this.sessions = { forSave: (saveId) => this.forSave(saveId) };
    }
    addEventListener(...args) {
      return this.events.addEventListener(...args);
    }
    removeEventListener(...args) {
      return this.events.removeEventListener(...args);
    }
    emit(type, detail) {
      this.events.dispatchEvent(eventPayload(type, detail));
    }
    async init() {
      await this.storage.init?.();
      const settings = await this.storage.get("llmSettings", "active");
      if (settings) this.current = { ...this.current, ...settings };
      return this;
    }
    async persistCurrent() {
      const selection = {
        key: "active",
        connectionId: text(this.current.connectionId),
        presetId: text(this.current.presetId),
        worldbookIds: unique((this.current.worldbookIds || []).map(text)),
        regexProfileId: text(this.current.regexProfileId),
        updatedAt: now()
      };
      this.current = { ...this.current, ...selection };
      await this.storage.put("llmSettings", selection);
      return clone(selection);
    }
    async getConnection(id) {
      const row = await this.storage.get("llmConnections", text(id));
      return row ? normalizeConnection(row) : null;
    }
    async getPreset(id) {
      const row = await this.storage.get("llmPresets", text(id));
      return row ? normalizePreset(row) : null;
    }
    async getRegexProfile(id) {
      const row = await this.storage.get("llmRegexProfiles", text(id));
      return row ? normalizeRegexProfile(row) : null;
    }
    async forSave(saveId) {
      const session = await this.storage.createSession(text(saveId));
      return session.id;
    }
    async importPreset(data, options = {}) {
      const model = normalizePreset(data, options);
      await this.storage.put("llmPresets", model);
      return model;
    }
    async importWorldbook(data, options = {}) {
      const model = normalizeWorldbook(data, options);
      await this.storage.put("llmWorldbooks", model);
      for (const entry of model.entries) await this.storage.put("llmWorldbookEntries", { ...entry, worldbookId: model.id });
      return model;
    }
    async importRegexProfile(data, options = {}) {
      const model = normalizeRegexProfile(data, options);
      await this.storage.put("llmRegexProfiles", model);
      for (const [order, script] of model.scripts.entries()) await this.storage.put("llmRegexScripts", { ...script, profileId: model.id, order });
      return model;
    }
    async saveConnection(data) {
      const model = normalizeConnection(data);
      await this.storage.put("llmConnections", model);
      return model;
    }
    async exportConfig() {
      const data = await this.storage.exportData?.() || {};
      return sanitize(data, { redactSecrets: true });
    }
    async buildPlan(options = {}) {
      const session = await this.storage.get("llmSessions", text(options.sessionId));
      if (!session) throw new EngineError("会话不存在", "SESSION_NOT_FOUND");
      const storedMessages = await this.storage.messages(session.id);
      const variables = await this.storage.variables(session.id);
      const globalVariables = await this.storage.globals();
      const rawGame = await Promise.resolve(this.getGameState());
      const rawPlayer = await Promise.resolve(this.getPlayer());
      const rawScene = await Promise.resolve(this.getScene());
      const snapshot = publicContext({ ...isRecord(rawGame) ? rawGame : {}, player: rawPlayer ?? rawGame?.player, scene: rawScene ?? rawGame?.scene }, this.defaults);
      const inputRaw = text(options.input);
      if (!inputRaw.trim()) throw new EngineError("请输入本轮内容", "EMPTY_INPUT");
      const connections = await this.storage.list("llmConnections");
      const presets = await this.storage.list("llmPresets");
      const books = await this.storage.list("llmWorldbooks");
      const profiles = await this.storage.list("llmRegexProfiles");
      const connection = normalizeConnection(connections.find((row) => row.id === (options.connectionId || this.current.connectionId)) || connections[0] || this.defaults.connection || {});
      const preset = normalizePreset(presets.find((row) => row.id === (options.presetId || this.current.presetId)) || presets[0] || this.defaults.preset || {});
      const profile = normalizeRegexProfile(profiles.find((row) => row.id === (options.regexProfileId || this.current.regexProfileId)) || profiles[0] || this.defaults.regexProfile || {});
      const selectedBooks = books.filter((book) => (options.worldbookIds || this.current.worldbookIds || []).includes(book.id));
      const random = createRandom(`${session.id}:${session.revision}:${inputRaw}`);
      const macroContext = contextForMacros(snapshot, { ...session, messages: storedMessages }, inputRaw, random, variables, globalVariables);
      const inputResult = executeRegex(inputRaw, profile.scripts, "input");
      const inputMacro = resolveMacros(inputResult.value, macroContext);
      macroContext.variables = inputMacro.variables;
      const scan = scanWorldbooks(selectedBooks, [...storedMessages.map((message) => message.content), inputMacro.value, snapshot.scenario, snapshot.description], macroContext, { budget: int(options.worldbookBudget, 8192), seed: macroContext.seed });
      const history = storedMessages.map(normalizeMessage);
      const assembled = assembleMessages(preset, macroContext, history, inputMacro.value, scan, { maxCalls: 128 });
      const promptResults = assembled.messages.map((message) => {
        const result = executeRegex(message.content, profile.scripts, "prompt", { depth: message.depth });
        return { ...message, content: result.value, rawContent: message.content, displayContent: message.content, regexTrace: result.trace };
      });
      const budget = buildBudget(promptResults, preset, options);
      const request = {
        model: text(options.model || connection.model || preset.settings.model),
        messages: budget.messages.map((message) => ({ role: normalizeRole(message.role), content: text(message.content) })),
        temperature: number(options.temperature ?? preset.settings.temperature, 0.8),
        top_p: number(options.top_p ?? preset.settings.top_p, 1),
        max_tokens: Math.max(1, int(options.max_tokens ?? preset.settings.max_tokens, 1024)),
        stream: options.stream ?? preset.settings.stream !== false
      };
      if (!request.model) throw new EngineError("未配置模型名称", "MODEL_REQUIRED");
      const plan = {
        id: randomId("plan"),
        engineVersion: ENGINE_VERSION,
        sessionId: session.id,
        revision: session.revision,
        snapshot,
        input: inputRaw,
        transformedInput: inputMacro.value,
        messages: budget.messages,
        request,
        connection: sanitize(connection, { redactSecrets: true }),
        presetId: preset.id,
        regexProfileId: profile.id,
        worldbookIds: selectedBooks.map((book) => book.id),
        activatedEntries: scan.entries,
        worldbookTrace: scan.trace,
        tokenUsage: { estimatedInput: budget.estimatedTokens, contextLimit: budget.limit, worldbook: scan.estimatedTokens, removedHistory: budget.removed.length, mode: "估算" },
        regexTrace: [{ stage: "input", ...inputResult }, ...budget.messages.flatMap((message) => message.regexTrace || [])],
        macroTrace: [...inputMacro.trace, ...assembled.macroTrace],
        variables,
        draftVariables: assembled.variables,
        warnings: [...assembled.macroWarnings, ...inputResult.trace.filter((item) => item.error).map((item) => item.error)],
        compatibility: [...preset.compatibility || []],
        createdAt: now()
      };
      this.plans.set(plan.id, plan);
      return clone({ ...plan, request: sanitize(plan.request, { redactSecrets: true }) });
    }
    async preview(options = {}) {
      const plan = await this.buildPlan(options);
      return { ...clone(plan), planId: plan.id, messages: plan.messages.map((message) => ({ role: message.role, content: message.content, source: message.source, depth: message.depth })) };
    }
    abort({ sessionId } = {}) {
      const active = this.active.get(text(sessionId));
      if (!active) return false;
      active.controller.abort();
      return true;
    }
    async generate(options = {}) {
      const sessionId = text(options.sessionId);
      if (this.active.has(sessionId)) throw new EngineError("该会话已有生成请求，请先停止当前请求", "GENERATION_BUSY");
      let plan = options.planId ? this.plans.get(text(options.planId)) : null;
      if (!plan || plan.sessionId !== sessionId || plan.revision !== (await this.storage.get("llmSessions", sessionId))?.revision || options.input !== void 0 && plan.input !== text(options.input)) plan = await this.buildPlan(options);
      const connection = normalizeConnection(await this.storage.get("llmConnections", plan.connection.id) || this.defaults.connection || {});
      const controller = new AbortController();
      const requestId = randomId("request");
      const active = { controller, requestId };
      this.active.set(sessionId, active);
      const started = now();
      let rawContent = "";
      this.emit("generation:start", { sessionId, requestId, planId: plan.id });
      try {
        const response = await this.provider.generate(connection, { ...plan.request, signal: controller.signal }, { onToken: (chunk) => {
          rawContent += text(chunk);
          options.onToken?.(text(chunk));
          this.emit("generation:delta", { sessionId, requestId, text: text(chunk) });
        } });
        abortIfNeeded(controller.signal);
        if (response?.content) rawContent = text(response.content);
        if (!rawContent) throw new EngineError("模型响应没有文本内容", "EMPTY_PROVIDER_RESPONSE");
        const profile = normalizeRegexProfile(await this.storage.get("llmRegexProfiles", plan.regexProfileId) || {});
        const contentResult = executeRegex(rawContent, profile.scripts, "output");
        const displayResult = executeRegex(contentResult.value, profile.scripts, "display");
        const statusCandidates = [...rawContent.matchAll(/<status>\s*([\s\S]*?)\s*<\/status>/gi)].map((match) => match[1].trim());
        const current = await this.storage.get("llmSessions", sessionId);
        if (!current || current.revision !== plan.revision) throw new EngineError("会话在生成期间发生变化，本轮未提交", "STALE_SESSION");
        const result = await this.storage.commitTurn({ sessionId, expectedRevision: plan.revision, user: { rawContent: plan.input, content: plan.transformedInput, displayContent: plan.transformedInput, metadata: { planId: plan.id } }, assistant: { rawContent, content: contentResult.value, displayContent: displayResult.value, metadata: { planId: plan.id, requestId, beforeVariables: plan.variables, statusCandidates } }, variables: plan.draftVariables });
        const output = { sessionId, requestId, planId: plan.id, rawContent, content: contentResult.value, displayContent: displayResult.value, statusCandidates, regexTrace: [...contentResult.trace, ...displayResult.trace], message: result.assistant, revision: result.session.revision, durationMs: now() - started };
        this.emit("generation:complete", output);
        return output;
      } catch (error) {
        const normalized = normalizeError(error);
        if (normalized.code === "ABORTED" || error?.name === "AbortError") this.emit("generation:abort", { sessionId, requestId, error: normalized });
        else this.emit("generation:error", { sessionId, requestId, error: normalized });
        throw error;
      } finally {
        if (this.active.get(sessionId)?.requestId === requestId) this.active.delete(sessionId);
      }
    }
    async regenerate({ sessionId } = {}) {
      const removed = await this.storage.removeLastTurn(text(sessionId));
      try {
        return await this.generate({ sessionId: text(sessionId), input: removed.input });
      } catch (error) {
        if (removed.backup && this.storage.restoreTurn) await this.storage.restoreTurn(removed.backup);
        throw error;
      }
    }
  };
  function createMemoryStorage(seed) {
    return new MemoryStorage(seed);
  }
  function createDexieStorage(options) {
    return new DexieStorageAdapter(options);
  }
  return __toCommonJS(index_exports);
})();
return api;
})();
var __tavernLiteRoot = typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : null); if (__tavernLiteRoot) __tavernLiteRoot.TavernLiteEngine = TavernLiteEngine;
if (typeof module !== 'undefined' && module.exports) module.exports = TavernLiteEngine;
