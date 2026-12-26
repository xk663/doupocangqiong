import {methods} from './practice-methods.mts';
export {methods};

export interface PracticeEntry {
  turn: string;
  method: string;
  observation: string;
}

interface ProseReader {
  parseOutput(text: string): {maintext: string};
  proseText(text: string): string;
}

export function recordPractice(
  player: {breathPractice?: PracticeEntry[]},
  user: {id: string; content?: string} | undefined,
  body: string,
  core: ProseReader
): void {
  if (!user) return;
  const method = Object.values(methods).find(([label]) => user.content?.startsWith('【静修课 · ' + label + '】'));
  if (!method) return;
  const metadata = /<(think|thinking|sum|vars|option|ui_sys|[a-z_]+_updates)\b[^>]*>[\s\S]*?(?:<\/\1>|$)/gi;
  const visible = core.proseText(core.parseOutput(body.replace(metadata, '')).maintext);
  const sentences = visible.match(/[^。！？\n]+[。！？]?/g) || [];
  const quote = sentences.filter(s => /周天|散气|吐纳|换息|气息|经脉|突破|指点/.test(s))
    .slice(-2).join('').slice(0, 360);
  if (!quote) return;
  const previous = (player.breathPractice || []).filter(row => row.turn !== user.id);
  player.breathPractice = previous.concat({turn:user.id, method:method[0], observation:quote}).slice(-12);
}
