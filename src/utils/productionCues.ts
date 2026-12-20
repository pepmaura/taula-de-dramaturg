import type { Play, ProductionCueTag } from '../types/play';

export interface ProductionCue {
  id: string;
  tag: ProductionCueTag;
  actTitle: string;
  sceneId: string;
  sceneTitle: string;
  blockId: string;
  characterName?: string;
  description: string;
}

const TAG_REGEX = /#(attrezzo|llum|so|vestuari|efectes)\b/gi;

export const CUE_META: Record<ProductionCueTag, { label: string; color: string }> = {
  attrezzo: { label: 'Attrezzo', color: '#c98a0b' },
  llum: { label: 'Il·luminació', color: '#e5b80b' },
  so: { label: 'So / Música', color: '#0f7a8a' },
  vestuari: { label: 'Vestuari', color: '#b83280' },
  efectes: { label: 'Efectes / Maquinària', color: '#c93838' },
};

export function extractProductionCues(play: Play): ProductionCue[] {
  const cues: ProductionCue[] = [];
  for (const act of play.acts) {
    for (const scene of act.scenes) {
      for (const block of scene.blocks) {
        const matches = [...block.text.matchAll(TAG_REGEX)];
        for (const m of matches) {
          const tag = m[1].toLowerCase() as ProductionCueTag;
          cues.push({
            id: `${block.id}-${tag}-${m.index ?? 0}`,
            tag,
            actTitle: act.title,
            sceneId: scene.id,
            sceneTitle: scene.title,
            blockId: block.id,
            characterName: block.characterName,
            description: block.text.replace(TAG_REGEX, '').trim(),
          });
        }
      }
    }
  }
  return cues;
}

export function exportCuesToCSV(play: Play): string {
  const cues = extractProductionCues(play);
  const header = ['Acte', 'Escena', 'Departament', 'Personatge', 'Indicació / Cue'];
  const rows = cues.map((c) => [
    c.actTitle,
    c.sceneTitle,
    CUE_META[c.tag].label,
    c.characterName || '—',
    c.description.replace(/"/g, '""'),
  ]);
  return [header, ...rows].map((r) => r.map((cell) => `"${cell}"`).join(',')).join('\n');
}
