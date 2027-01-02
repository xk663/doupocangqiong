import type { TurnAbortSignal, TurnChat, TurnMessage, TurnProposal, TurnSnapshot } from './turn-engine.mts';

declare const module: { exports: unknown } | undefined;
declare function require(path: string): { standard: TurnSettlementModules };
declare const TurnModules: { standard: TurnSettlementModules };

export interface TurnSettlementState {
  player: Record<string, unknown>;
  variables: Record<string, unknown>;
  chat: TurnChat;
  user: TurnMessage | undefined;
  source: string;
  text: string;
  notices: string[];
  before: TurnSnapshot;
  current: { chat: TurnChat; player: Record<string, unknown>; openWorldState?: Record<string, unknown>; [key: string]: unknown };
  regenerate: boolean | undefined;
  sceneIncluded: boolean | undefined;
  signal: TurnAbortSignal;
  requestId: string;
  check(): void;
  messageId: string;
}

export interface TurnSettlementModules {
  settle(turn: TurnSettlementState, deps: TurnEffectsDependencies): void | Promise<void>;
  protect(turn: TurnSettlementState, deps: TurnEffectsDependencies): void;
}

interface VariableEdit {
  name: string;
  scope: 'local' | 'shared';
  source: string;
  from: string;
  to: string;
  blocked?: boolean;
}
interface VariableOptions {
  locks: string[];
  changes: VariableEdit[];
}
export interface TurnEffectsInput {
  before: TurnSnapshot;
  working: TurnChat;
  current: TurnSettlementState['current'];
  full: string;
  regenerate: boolean | undefined;
  selection: { scripts?: unknown[]; regexParams?: unknown; effects?: unknown[];
    macroDraft?: {local?: Record<string,unknown>; shared?: Record<string,unknown>;
      changes?: VariableEdit[]; blocked?: VariableEdit[] } };
  sceneIncluded?: boolean;
  signal: TurnAbortSignal;
  requestId: string;
  modelAudit?: unknown;
  modelProbeTarget?: unknown;
  check(): void;
}

export interface TurnEffectsDependencies {
  core: {
    clone<T>(value: T): T;
    applyOperations(variables: Record<string, unknown>, operations: unknown[], options: VariableOptions): Record<string, unknown>;
    storyParts?(text: string): {text?: string}[];
    variableRules?: {
      validate(values: Record<string, unknown>): void;
      record(chat: TurnChat, changes: VariableEdit[], turnId?: string,
        settlement?: {before: Record<string, unknown>; proposed: Record<string, unknown>; after: Record<string, unknown>}): void;
    };
  };
  modules?: TurnSettlementModules;
  parseUpstore(text: string): { cleaned: string; operations: unknown[] };
  extractVariables(text: string): { cleanedText: string; updates: Record<string, unknown> };
  mergeVariables(left: Record<string, unknown>, right: Record<string, unknown>, options: VariableOptions): Record<string, unknown>;
  id(): string;
  message(role: string, content: string): TurnMessage;
  now(): number;
  storeReply?(text: string, scripts: unknown[], regexParams: unknown): Promise<string>;
  completeReport?(chat: TurnChat, assistant: TurnMessage): void;
  recordMemory?(messages: TurnMessage[], previous: TurnChat['memoryTable']): Record<string,unknown>;
}

function getStandardModules(): TurnSettlementModules {
  if (typeof module !== 'undefined' && module.exports) return require('../../assets/js/turn-modules.js').standard;
  return TurnModules.standard;
}

async function applyTurnEffects(input: TurnEffectsInput, deps: TurnEffectsDependencies): Promise<TurnProposal> {
  const { before, working, current, full, regenerate, selection, sceneIncluded,
    signal, requestId, modelAudit, modelProbeTarget, check } = input;
  const { core } = deps;
  const modules = deps.modules || getStandardModules();
  const clone = core.clone;
  const notices: string[] = [];
  const chat: TurnChat = { ...working, messages: working.messages.slice() };
  if (working.battle) chat.battle = clone(working.battle);
  const user = chat.messages.at(-1);
  const source = chat.id + '|' + (user?.id || user?.content);
  const upstore = deps.parseUpstore(full);
  const legacy = deps.extractVariables(upstore.cleaned);
  const draft = selection.macroDraft;
  const changes = [...(draft?.changes ?? []), ...(draft?.blocked ?? [])];
  const locks = Array.isArray(chat.variableLocks) ? chat.variableLocks.filter(name=>typeof name==='string') : [];
  const options = {locks, changes};
  const variables = deps.mergeVariables(core.applyOperations(draft?.local ?? before.variables, upstore.operations, options),
    legacy.updates, options);
  const proposed = changes.some(row=>row.scope==='local' && !row.blocked) ? clone(variables) : undefined;
  if (Array.isArray(chat.variableLocks)) for (const name of chat.variableLocks) {
    if (typeof name === 'string' && Object.hasOwn(before.variables,name)) variables[name] = before.variables[name];
  }
  const turn: TurnSettlementState = {
    player: clone(before.player), variables, chat, user, source, text: legacy.cleanedText, notices,
    before, current, regenerate, sceneIncluded, signal, requestId, check, messageId: deps.id()
  };
  if (draft?.shared) turn.player.storyGlobals = clone(draft.shared);
  if (!turn.player.lifeId && current.player.lifeId) turn.player.lifeId = current.player.lifeId;
  await modules.settle(turn, deps);
  check();
  let { text } = turn;
  if (selection.scripts?.length) {
    if (!deps.storeReply) throw Error('reply transform dependency is unavailable');
    text = await deps.storeReply(text, selection.scripts, selection.regexParams);
    check();
  }
  if (!text.trim() || (core.storyParts && !core.storyParts(text).some(part=>part.text?.trim()))) {
    throw Error('回复缺少正文，本轮未结算，请重试');
  }
  const assistant = deps.message('assistant', text);
  assistant.id = turn.messageId;
  modules.protect(turn, deps);
  core.variableRules?.validate(variables);
  if (draft?.shared) core.variableRules?.validate(draft.shared);
  core.variableRules?.record(chat, changes, user?.id, proposed && {before:before.variables, proposed, after:variables});
  const { player } = turn;
  if (modelAudit) assistant.modelAudit = clone(modelAudit);
  if (modelProbeTarget) assistant.modelProbeTarget = clone(modelProbeTarget);
  deps.completeReport?.(chat, assistant);
  assistant.turnBefore = before;
  chat.messages.push(assistant);
  if (deps.recordMemory) chat.memoryTable = deps.recordMemory(chat.messages,chat.memoryTable);
  chat.loreEffects = selection.effects || [];
  chat.variables = variables;
  chat.playerState = clone(player);
  chat.openWorldState = clone(chat.turnWorldOverride || current.openWorldState || {});
  delete chat.turnWorldOverride;
  chat.updatedAt = deps.now();
  return { chat, player, openWorldState: clone(chat.openWorldState as Record<string, unknown>), notices };
}

export { applyTurnEffects };
