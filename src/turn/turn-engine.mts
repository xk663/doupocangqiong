export type TurnPhase = 'prepare' | 'response' | 'process' | 'save';
export type TurnStatus = 'busy' | 'cancelled' | 'failed' | 'committed';

export interface TurnAbortSignal {
  readonly aborted: boolean;
}

export interface TurnAbortController {
  readonly signal: TurnAbortSignal;
  abort(): void;
}

declare const AbortController: { new(): TurnAbortController };

export interface TurnCommand {
  chatId: string;
  content: string;
  regenerate?: boolean;
  generationType?: string;
  [key: string]: unknown;
}

export interface TurnResult {
  status: TurnStatus;
  phase: TurnPhase;
  inputSaved: boolean;
  committed: boolean;
  mirrored: boolean | null;
}

export interface TurnRequest {
  id: string;
  chatId: string;
  controller: TurnAbortController;
  phase: TurnPhase;
  inputSaved: boolean;
  committed: boolean;
  mirrored: boolean | null;
  modelAudit?: unknown;
  modelProbeTarget?: unknown;
}

export interface TurnChat {
  messages: TurnMessage[];
  variables?: Record<string, unknown>;
  battle?: Record<string, unknown> | null;
  memoryTable?: Record<string, unknown>;
  loreEffects?: unknown[];
  pendingBattleSkills?: unknown[];
  turnWorldOverride?: Record<string, unknown>;
  updatedAt?: number;
  replayStamp?: unknown;
  loreSeed?: string;
  [key: string]: unknown;
}

export interface TurnMessage {
  role?: string;
  id?: string;
  content?: string;
  turnBefore?: TurnSnapshot;
  battleReportId?: string;
  [key: string]: unknown;
}

export interface TurnSnapshot {
  player: Record<string, unknown>;
  variables: Record<string, unknown>;
  battle: Record<string, unknown> | null;
  memoryTable: Record<string, unknown>;
  loreEffects: unknown[];
  pendingBattleSkills: unknown[];
  openWorldState: Record<string, unknown>;
  scene?: unknown;
}

export interface TurnCaptured {
  chat: TurnChat;
  player: Record<string, unknown>;
  openWorldState?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface TurnPrepared {
  selection?: unknown;
  result?: { sceneIncluded?: boolean; [key: string]: unknown };
  modelAudit?: unknown;
  [key: string]: unknown;
}

export interface TurnProposal {
  chat: TurnChat;
  player: Record<string, unknown>;
  openWorldState?: Record<string, unknown>;
  notices: string[];
}

export interface TurnEvent {
  type: string;
  requestId: string;
  chatId: string;
  [key: string]: unknown;
}

export interface TurnContext {
  signal: TurnAbortSignal;
  requestId: string;
  check(): void;
  onResponse?: (type: string, value: unknown) => void;
  [key: string]: unknown;
}

export interface TurnEngineDependencies {
  id(): string;
  clone<T>(value: T): T;
  stamp?: (...values: unknown[]) => unknown;
  isCurrent(request: TurnRequest): boolean;
  capture(command: TurnCommand): TurnCaptured;
  captureScene?(command: TurnCommand): unknown;
  snapshotMemory?(table: Record<string,unknown>): Record<string,unknown>;
  restoreMemory?(table: Record<string,unknown>, messages: TurnMessage[]): Record<string,unknown>;
  ensureConversation(command: TurnCommand, signal: TurnAbortSignal): Promise<void>;
  message(role: string, content: string): TurnMessage;
  now(): number;
  storeInput?(content: string, working: TurnChat, context: TurnContext): Promise<string>;
  attachReport?(working: TurnChat, user: TurnMessage, command: TurnCommand): void;
  saveInput(working: TurnChat, check: () => void, signal: TurnAbortSignal): Promise<void>;
  prepare(input: { working: TurnChat; content: string; before: TurnSnapshot; generationType: string } & TurnContext): Promise<TurnPrepared>;
  generate(prepared: TurnPrepared, context: TurnContext): Promise<string>;
  applyEffects(input: {
    working: TurnChat;
    current: TurnCaptured;
    before: TurnSnapshot;
    full: string;
    regenerate: boolean | undefined;
    selection: unknown;
    sceneIncluded: boolean | undefined;
    modelAudit?: unknown;
    modelProbeTarget?: unknown;
  } & TurnContext): Promise<TurnProposal>;
  commit(input: { chat: TurnChat; player: Record<string, unknown>; openWorldState?: Record<string, unknown>; check: () => void; signal: TurnAbortSignal }): Promise<{ committed: boolean; mirrored: boolean }>;
  replay(chat: TurnChat, baseline: unknown): { content: string; messages: TurnMessage[]; before: TurnSnapshot };
  abortError(): Error;
  emit?(event: TurnEvent, request: TurnRequest): void;
  onDisplayError?(error: unknown, request: TurnRequest): void;
}

export interface TurnEngine {
  run(command: TurnCommand): Promise<TurnResult>;
  stop(): void;
  isBusy(): boolean;
}

function createTurnEngine(deps: TurnEngineDependencies): TurnEngine {
  let active: TurnRequest | null = null;
  const { clone, stamp } = deps;

  function stop(): void {
    if (active && !active.committed) active.controller.abort();
  }

  function replayInput(chat: TurnChat, baseline: unknown): { content: string; before: TurnSnapshot } {
    const { content, messages, before } = deps.replay(chat, baseline);
    chat.messages = messages;
    chat.variables = clone(before.variables);
    chat.battle = clone(before.battle || null);
    chat.memoryTable = deps.restoreMemory?.(before.memoryTable || {}, messages.slice(0,-1)) ?? clone(before.memoryTable || {});
    chat.loreEffects = clone(before.loreEffects || []);
    chat.pendingBattleSkills = clone(before.pendingBattleSkills || []);
    chat.turnWorldOverride = clone(before.openWorldState || {});
    const user = messages.at(-1);
    if (chat.battle && user && user.battleReportId === chat.battle.id) chat.battle.reportUserId = user.id;
    return { content, before };
  }

  async function run(command: TurnCommand): Promise<TurnResult> {
    if (active) return { status: 'busy', phase: active.phase, inputSaved: false, committed: false, mirrored: null };
    const { chatId, regenerate } = command;
    const request: TurnRequest = {
      id: deps.id(), chatId, controller: new AbortController(), phase: 'prepare',
      inputSaved: false, committed: false, mirrored: null
    };
    active = request;
    const { signal } = request.controller;
    const result = (status: TurnStatus): TurnResult => ({ status, phase: request.phase, inputSaved: request.inputSaved,
      committed: request.committed, mirrored: request.mirrored });
    const owns = (): boolean => active === request && deps.isCurrent(request);
    function emit(type: string, data: Record<string, unknown> = {}): void {
      deps.emit?.({ type, requestId: request.id, chatId, ...data }, request);
    }
    let baseline: unknown;
    function check(): void {
      if (signal.aborted || !owns()) throw deps.abortError();
      if (baseline !== undefined && stamp?.() !== baseline) throw Error('生成期间人生进度已变化，本轮未覆盖新进度');
    }
    const context: TurnContext = { signal, requestId: request.id, check };
    try {
      emit('start');
      check();
      await deps.ensureConversation(command, signal);
      check();
      const current = deps.capture(command);
      const original = current.chat;
      const working = clone(original);
      baseline = stamp?.();
      let content = command.content;
      let before: TurnSnapshot;
      if (regenerate) {
        ({ content, before } = replayInput(working, baseline));
        request.inputSaved = true;
      } else {
        before = clone({
          loreEffects: working.loreEffects || [], variables: working.variables || {},
          player: current.player, battle: working.battle || null,
          memoryTable: deps.snapshotMemory?.(working.memoryTable || {}) ?? working.memoryTable ?? {},
          pendingBattleSkills: working.pendingBattleSkills || [], openWorldState: current.openWorldState || {}
        });
        const scene = deps.captureScene?.(command);
        if (scene !== undefined) before.scene = scene;
        if (deps.storeInput) {
          content = await deps.storeInput(content, working, context);
          check();
        }
        if (!content.trim()) throw Error('正则处理后的用户输入为空');
        const user = deps.message('user', content);
        user.turnBefore = before;
        deps.attachReport?.(working, user, command);
        working.messages.push(user);
        working.updatedAt = deps.now();
        if (stamp) working.replayStamp = stamp(current.player, working);
        await deps.saveInput(working, check, signal);
        request.inputSaved = true;
        baseline = stamp ? working.replayStamp : undefined;
        check();
        emit('inputSaved', { original, before });
      }
      const generationType = command.generationType || (regenerate ? 'regenerate' : 'normal');
      working.loreSeed = working.messages.at(-1)?.id || request.id;
      const prepared = await deps.prepare({ working, content, before, generationType, ...context });
      delete working.loreSeed;
      check();
      emit('prepared', { prepared });

      request.phase = 'response';
      function onResponse(type: string, value: unknown): void {
        if (signal.aborted || !owns() || request.phase !== 'response') return;
        if (type === 'audit') {
          request.modelAudit = clone(value);
          prepared.modelAudit = clone(value);
        } else if (type === 'target') request.modelProbeTarget = clone(value);
        else if (type === 'received' || type === 'connected' || type === 'chunk') emit(type, { value });
      }
      const full = await deps.generate(prepared, { ...context, onResponse });
      check();
      emit('complete', { full });
      request.phase = 'process';
      if (!full || !full.trim()) throw Error('模型返回空回复，未更新本轮状态');
      const proposal = await deps.applyEffects({
        ...context, working, current, before, full, regenerate,
        selection: prepared.selection, sceneIncluded: prepared.result?.sceneIncluded,
        ...(request.modelAudit === undefined ? {} : { modelAudit: request.modelAudit }),
        ...(request.modelProbeTarget === undefined ? {} : { modelProbeTarget: request.modelProbeTarget })
      });
      check();
      const { chat, player, openWorldState, notices } = proposal;
      if (stamp) chat.replayStamp = stamp(player, chat, openWorldState);
      request.phase = 'save';
      const saved = await deps.commit({ chat, player,
        ...(openWorldState === undefined ? {} : { openWorldState }), check, signal });
      request.committed = saved.committed;
      request.mirrored = saved.mirrored;
      if (owns()) emit('committed', { full, notices });
      return result('committed');
    } catch (error) {
      if (request.committed) {
        emit('displayError', { error });
        return result('committed');
      }
      const cancelled = signal.aborted || (error instanceof Error && error.name === 'AbortError') || !owns();
      if (owns()) emit(cancelled ? 'cancelled' : 'failed', { error });
      return result(cancelled ? 'cancelled' : 'failed');
    } finally {
      if (active === request) {
        try { emit('finish'); }
        catch (error) { deps.onDisplayError?.(error, request); }
        finally { active = null; }
      }
    }
  }

  return { run, stop, isBusy: () => active !== null };
}

export { createTurnEngine };
