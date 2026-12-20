import { diffLines, type Change } from 'diff';
import type { Play } from '../types/play';

export function serializePlayForDiff(play: Play): string {
  const lines: string[] = [];
  lines.push(`# ${play.title} (${play.currentPhaseLabel})`);
  for (const act of play.acts) {
    lines.push('');
    lines.push(`== ${act.title} ==`);
    for (const scene of act.scenes) {
      lines.push(`-- ${scene.title} --`);
      for (const b of scene.blocks) {
        if (b.type === 'dialogue' || b.type === 'aside') {
          const prefix = b.type === 'aside' ? '[APART] ' : '';
          lines.push(`${prefix}${b.characterName || 'PERSONATGE'}: ${b.text}`);
        } else if (b.type === 'stage-direction' || b.type === 'didascalia') {
          lines.push(`(${b.text})`);
        } else {
          lines.push(b.text);
        }
      }
    }
  }
  return lines.join('\n');
}

export interface DiffResult {
  changes: Change[];
  addedLines: number;
  removedLines: number;
  unchangedLines: number;
}

export function comparePlays(olderPlay: Play, newerPlay: Play): DiffResult {
  const a = serializePlayForDiff(olderPlay);
  const b = serializePlayForDiff(newerPlay);
  const changes = diffLines(a, b);
  let addedLines = 0;
  let removedLines = 0;
  let unchangedLines = 0;

  for (const c of changes) {
    const count = c.count ?? c.value.split('\n').filter(Boolean).length;
    if (c.added) addedLines += count;
    else if (c.removed) removedLines += count;
    else unchangedLines += count;
  }

  return { changes, addedLines, removedLines, unchangedLines };
}
