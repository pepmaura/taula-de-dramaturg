import mammoth from 'mammoth';
import { CHARACTER_COLORS, DEFAULT_TYPOGRAPHY, defaultStoryChecks } from '../data/templates';
import type { Act, Character, DraftPhase, Play, Scene, ScriptBlock } from '../types/play';
import { makeMonogram } from './analytics';

export interface ImportedResult {
  play: Play;
  drafts?: DraftPhase[];
}

function buildCharactersAndLinkBlocks(acts: Act[]): Character[] {
  const charMap = new Map<string, Character>();
  let order = 1;

  for (const act of acts) {
    for (const scene of act.scenes) {
      for (const b of scene.blocks) {
        if ((b.type === 'dialogue' || b.type === 'aside') && b.characterName) {
          const key = b.characterName.trim().toUpperCase();
          if (!key) continue;
          let ch = charMap.get(key);
          if (!ch) {
            ch = {
              id: crypto.randomUUID(),
              name: key,
              monogram: makeMonogram(key),
              color: CHARACTER_COLORS[(order - 1) % CHARACTER_COLORS.length],
              order,
              roleSubtitle: '',
              description: '',
              arc: '',
              conflicts: '',
              relationships: [],
            };
            charMap.set(key, ch);
            order += 1;
          }
          b.characterId = ch.id;
          b.characterName = ch.name;
        }
      }
    }
  }

  return Array.from(charMap.values());
}

export function parseTheatricalPlainText(rawText: string, fallbackTitle: string): Play {
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  const now = new Date().toISOString();
  const acts: Act[] = [];

  let currentAct: Act = {
    id: crypto.randomUUID(),
    title: 'ACTE PRIMER',
    order: 0,
    scenes: [],
  };
  let currentScene: Scene = {
    id: crypto.randomUUID(),
    title: 'Escena 1',
    synopsis: '',
    order: 0,
    blocks: [],
    rehearsalHistory: [],
  };
  currentAct.scenes.push(currentScene);
  acts.push(currentAct);

  let pendingCharacter: string | null = null;

  const ensureNewAct = (title: string) => {
    if (currentScene.blocks.length === 0 && currentAct.scenes.length === 1 && acts.length === 1) {
      currentAct.title = title;
      return;
    }
    currentAct = {
      id: crypto.randomUUID(),
      title,
      order: acts.length,
      scenes: [],
    };
    currentScene = {
      id: crypto.randomUUID(),
      title: 'Escena 1',
      synopsis: '',
      order: 0,
      blocks: [],
      rehearsalHistory: [],
    };
    currentAct.scenes.push(currentScene);
    acts.push(currentAct);
  };

  const ensureNewScene = (title: string) => {
    if (currentScene.blocks.length === 0) {
      currentScene.title = title;
      return;
    }
    currentScene = {
      id: crypto.randomUUID(),
      title,
      synopsis: '',
      order: currentAct.scenes.length,
      blocks: [],
      rehearsalHistory: [],
    };
    currentAct.scenes.push(currentScene);
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      pendingCharacter = null;
      continue;
    }

    // Act / Cuadro heading
    if (/^(ACTE|ACTO|ACT|QUADRE|CUADRO|PART|PARTE)\b/i.test(line) && line.length < 70) {
      ensureNewAct(line.toUpperCase());
      pendingCharacter = null;
      continue;
    }

    // Scene heading
    if (/^(ESCENA|SCENE)\b/i.test(line) && line.length < 70) {
      ensureNewScene(line);
      pendingCharacter = null;
      continue;
    }

    // European inline dialogue: PERSONATGE.- Text or PERSONATGE: Text
    const euroMatch = line.match(/^([A-ZÀ-ÖØ-Ý0-9\s'·.-]{2,34})(?:\.-|\.—|:)\s*(.+)$/);
    if (euroMatch && euroMatch[1] === euroMatch[1].toUpperCase()) {
      const charName = euroMatch[1].replace(/[.\-—]+$/, '').trim();
      const body = euroMatch[2].trim();
      const block: ScriptBlock = {
        id: crypto.randomUUID(),
        type: 'dialogue',
        characterName: charName,
        text: body,
      };
      currentScene.blocks.push(block);
      pendingCharacter = null;
      continue;
    }

    // Pure stage direction in parentheses or _italics_
    if ((line.startsWith('(') && line.endsWith(')')) || (line.startsWith('_') && line.endsWith('_'))) {
      currentScene.blocks.push({
        id: crypto.randomUUID(),
        type: 'stage-direction',
        text: line.replace(/^[( _]+|[) _]+$/g, '').trim(),
      });
      continue;
    }

    // Anglo/Fountain ALL CAPS character cue line
    if (
      line.length <= 34 &&
      line === line.toUpperCase() &&
      /[A-ZÀ-ÖØ-Ý]/.test(line) &&
      !/[.!?]$/.test(line)
    ) {
      pendingCharacter = line.replace(/[@^]+/g, '').trim();
      continue;
    }

    // Dialogue following ALL CAPS character cue
    if (pendingCharacter) {
      currentScene.blocks.push({
        id: crypto.randomUUID(),
        type: 'dialogue',
        characterName: pendingCharacter,
        text: line,
      });
      continue;
    }

    // Default fallback: stage direction
    currentScene.blocks.push({
      id: crypto.randomUUID(),
      type: 'stage-direction',
      text: line,
    });
  }

  // Ensure every act starts with its act-heading and every scene starts with its scene-heading
  for (const act of acts) {
    act.scenes.forEach((sc, sIdx) => {
      if (!sc.blocks.some((b) => b.type === 'scene-heading')) {
        sc.blocks.unshift({
          id: crypto.randomUUID(),
          type: 'scene-heading',
          text: sc.title.toUpperCase(),
        });
      }
      if (sIdx === 0 && !sc.blocks.some((b) => b.type === 'act-heading')) {
        sc.blocks.unshift({
          id: crypto.randomUUID(),
          type: 'act-heading',
          text: act.title.toUpperCase(),
        });
      }
    });
  }

  const characters = buildCharactersAndLinkBlocks(acts);

  return {
    id: crypto.randomUUID(),
    title: fallbackTitle,
    language: 'ca',
    currentPhaseLabel: 'Importat — 1r Esborrany',
    typography: { ...DEFAULT_TYPOGRAPHY },
    acts,
    characters,
    notes: [],
    research: [],
    dossier: {
      subtitle: '',
      author: '',
      contactEmail: '',
      year: String(new Date().getFullYear()),
      themesAndTreatment: '',
      characterPresentations: '',
      shortSynopsis: '',
      plotSynopsis: '',
      settingNotes: '',
      stagingProposal: '',
      storyChecks: defaultStoryChecks(),
    },
    discarded: [],
    translations: { es: {}, en: {} },
    writingGoalWordsPerDay: 500,
    dailyWordLog: {},
    createdAt: now,
    updatedAt: now,
  };
}

export async function importFileToPlay(file: File): Promise<ImportedResult> {
  const lower = file.name.toLowerCase();
  const baseTitle = file.name.replace(/\.[^.]+$/, '');

  if (lower.endsWith('.json')) {
    const text = await file.text();
    const parsed = JSON.parse(text);
    if (parsed.kind === 'taula-de-dramaturg-backup' && parsed.play) {
      const clonedPlay: Play = { ...parsed.play, id: crypto.randomUUID(), updatedAt: new Date().toISOString() };
      const drafts: DraftPhase[] = Array.isArray(parsed.drafts)
        ? parsed.drafts.map((d: DraftPhase) => ({ ...d, id: crypto.randomUUID(), playId: clonedPlay.id }))
        : [];
      return { play: clonedPlay, drafts };
    }
    if (parsed.kind === 'taula-de-dramaturg-template' && Array.isArray(parsed.structure)) {
      const now = new Date().toISOString();
      const play: Play = {
        id: crypto.randomUUID(),
        title: parsed.name || baseTitle,
        language: 'ca',
        currentPhaseLabel: '1r Esborrany',
        typography: parsed.typography || { ...DEFAULT_TYPOGRAPHY },
        acts: parsed.structure.map((a: { title: string; scenes: Array<{ title: string; synopsis: string }> }, ai: number) => ({
          id: crypto.randomUUID(),
          title: a.title,
          order: ai,
          scenes: (a.scenes || []).map((s, si) => ({
            id: crypto.randomUUID(),
            title: s.title,
            synopsis: s.synopsis || '',
            order: si,
            blocks: [
              ...(si === 0
                ? [{ id: crypto.randomUUID(), type: 'act-heading' as const, text: a.title.toUpperCase() }]
                : []),
              { id: crypto.randomUUID(), type: 'scene-heading' as const, text: s.title.toUpperCase() },
            ],
            rehearsalHistory: [],
          })),
        })),
        characters: [],
        notes: [],
        research: [],
        dossier: {
          subtitle: '',
          author: '',
          contactEmail: '',
          year: String(new Date().getFullYear()),
          themesAndTreatment: '',
          characterPresentations: '',
          shortSynopsis: '',
          plotSynopsis: '',
          settingNotes: '',
          stagingProposal: '',
          storyChecks: defaultStoryChecks(),
        },
        discarded: [],
        translations: { es: {}, en: {} },
        writingGoalWordsPerDay: 500,
        dailyWordLog: {},
        createdAt: now,
        updatedAt: now,
      };
      return { play };
    }
    throw new Error('Format JSON no reconegut per Taula de dramaturg.');
  }

  if (lower.endsWith('.doc')) {
    throw new Error('Els fitxers antics .doc (Word 97-2003) no són compatibles. Obre’l a Word, LibreOffice o Google Docs i desa’l com a .docx.');
  }

  if (lower.endsWith('.docx')) {
    const arrayBuffer = await file.arrayBuffer();
    try {
      const result = await mammoth.extractRawText({ arrayBuffer });
      if (!result.value || !result.value.trim()) {
        throw new Error('El document .docx sembla buit o no conté text llegible.');
      }
      return { play: parseTheatricalPlainText(result.value, baseTitle) };
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      throw new Error(`No s’ha pogut llegir el Word (.docx): ${detail}`);
    }
  }

  // .fountain or .txt
  const text = await file.text();
  const stripped = text.replace(/^(Title|Author|Credit|Source|Draft date|Contact):.*$/gim, '');
  return { play: parseTheatricalPlainText(stripped, baseTitle) };
}
