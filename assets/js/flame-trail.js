/* Read-only projections. A lead is a question, never a turn or a map discovery. */
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./flame-core.js'), require('./flame-archive.js'));
  else root.FlameTrail = factory(root.FlameCore, root.FlameArchive);
})(typeof globalThis !== 'undefined' ? globalThis : this, function(core, archive) {
  'use strict';
  const steps = {
    unknown:['查阅资料','先查手边可读的材料，或向能接触到的人打听。'],
    heard:['核对出处','先问清消息最初由谁传出，再找一份独立证词核对。'],
    traced:['核查现场','核对留下痕迹的时间与地点，确认火种是否还在原处。'],
    contact:['辨认火种','回想亲眼所见，辨明本体、子火、幼火或残迹，再核实归属。'],
    attempt:['复核准备','回看尝试经过，核实哪些准备还有效，哪些结果尚未明朗。'],
    owned:['回看收服经过','核对收服时的火种形态，分清后来的消息是否另有所指。'],
    failed:['复盘失败','查清上次尝试在哪一步受阻，核对伤势和缺失的条件。'],
    lost:['追查去向','从最后一次确认持有的时刻查起，核实失去原因和之后的去向。']
  };

  const {eventsFor,nodeFor}=core;
  function describe(f, record) {
    const stage = record?.stage || 'unknown', holder = record?.holder || '';
    const history = record?.events || [];
    const control = record?.control;
    // Older saves may retain the ownership evidence separately from recent entries.
    const includeControl = control?.id && ['owned','lost'].includes(stage) &&
      !history.some(e => e.id === control.id);
    const events = eventsFor(f,includeControl ? [control,...history] : history);
    const owned = stage === 'owned';
    const discovered = !['unknown','heard'].includes(stage);
    const recorded = stage !== 'unknown' || !!holder || events.length > 0;
    const firsthand = e => e.usable && ['seen','confirmed'].includes(e.source);
    // Keep later rumors in the timeline. A review of an attempt should start with its own evidence.
    const kind = {owned:'refine', lost:'loss', failed:'failure', attempt:'refine', contact:'discovery'}[stage];
    const relevant = (owned || stage === 'lost') && control?.id
      ? events.find(e => e.id === control.id && firsthand(e))
      : kind && events.findLast(e => firsthand(e) && e.kind === kind);
    const lead = relevant || (discovered && events.findLast(firsthand)) || events.findLast(e => e.usable);
    const [action, guidance] = steps[stage === 'heard' && !lead ? 'unknown' : stage];
    return {...record, stage, holder, events, recorded, discovered, owned, action, guidance, lead};
  }
  function read(catalog, value) {
    const {records} = core.state(value);
    return Object.fromEntries(catalog.map(f => [f.rank, describe(f, records[f.rank])]));
  }

  function direction(rank, event) {
    if (rank === 19 && event?.usable && ['seen','confirmed'].includes(event.source) &&
        /空莲台|空荡荡的莲台|莲台(?:上|中央|中)?(?:已|早已)?(?:空无一物|空了|空空如也)/.test(event.evidence) &&
        !/传闻|听说|据说|假如|若是|或许|可能|并未|未见|没有/.test(event.evidence)) {
      return {topic:'空莲台与火种去向', question:'莲心的火种是否被人先一步取走？能否从采摘痕迹和出入时刻查明去向？'};
    }
    if (rank === 19 && event?.usable) {
      return /青光|反光/.test(event.evidence)
        ? {topic:'青光与地火', question:'青光出现时，附近可有持续的热痕或熔岩涌动？目击者能否排除反光，辨认出莲心的青焰？'}
        : {topic:'莲心的青焰', question:'追问火焰与莲座的细节，有人亲见青火从莲心升起吗？最后一次确认火种去向是在何时？'};
    }
    const {topic, question} = archive[rank];
    return {topic, question};
  }
  function inquiry(f, r, kind, index) {
    const chosen = index === undefined ? undefined : r.events[index];
    if (index !== undefined && !chosen?.usable) return '';
    const {topic, question} = direction(f.rank, chosen);
    const instruction = kind === 'ask' ? '向眼下能接触到的人打听，先问消息的出处。' :
      chosen && ['rumor','told'].includes(chosen.source) ? steps.heard[1] : r.guidance;
    const lines = ['【异火行动 · '+f.name+'】', instruction];
    if (chosen) {
      const meta = [core.sources[chosen.source], chosen.time || '时间未明', chosen.place].filter(Boolean);
      lines.push('所选记录（'+meta.join(' · ')+'）','「'+chosen.evidence+'」');
    }
    lines.push('待查 · '+topic, question);
    if (f.rank === 19 && topic.includes('旧案')) lines.push('沙井青光是抄本旧案，先核实抄本出处，不能据此认定此生地点或火种归属。');
    lines.push('只依据此生可查的人和事求证，允许消息有误、无从查证或火种已易主。先不移动或收服。');
    return lines.join('\n');
  }
  return {read, direction, nodeFor, inquiry};
});
