import type { Character, Play, Scene } from '../types/play';

export function countWords(text: string): number {
  const cleaned = text.trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

export function getSceneWordCount(scene: Scene): number {
  return scene.blocks.reduce((sum, b) => sum + countWords(b.text), 0);
}

export function getPlayWordCount(play: Play): number {
  return play.acts.reduce(
    (actSum, act) => actSum + act.scenes.reduce((sceneSum, sc) => sceneSum + getSceneWordCount(sc), 0),
    0
  );
}

export type TheatricalPace = 'dramatic' | 'natural' | 'comedy';

export const PACE_WPM: Record<TheatricalPace, { label: string; wpm: number; turnPauseSec: number }> = {
  dramatic: { label: 'Dramàtic / pausat (115 par./min)', wpm: 115, turnPauseSec: 1.0 },
  natural: { label: 'Natural teatral (135 par./min)', wpm: 135, turnPauseSec: 0.75 },
  comedy: { label: 'Comèdia / àgil (160 par./min)', wpm: 160, turnPauseSec: 0.45 },
};

export interface DetailedDurationEstimate {
  totalSeconds: number;
  dialogueSeconds: number;
  turnsSeconds: number;
  stageSeconds: number;
  spokenWords: number;
  stageWords: number;
  interventionCount: number;
  turnChanges: number;
  pauseBeats: number;
}

export function computeDetailedSceneDuration(
  scene: Scene,
  pace: TheatricalPace = 'natural'
): DetailedDurationEstimate {
  const cfg = PACE_WPM[pace];
  let spokenWords = 0;
  let stageWords = 0;
  let interventionCount = 0;
  let turnChanges = 0;
  let pauseBeats = 0;
  let lastSpeaker: string | null = null;

  for (const b of scene.blocks) {
    if (b.type === 'dialogue' || b.type === 'aside') {
      const inlineDirs = b.text.match(/\([^)]*\)|\[[^\]]*\]/g) || [];
      for (const d of inlineDirs) {
        stageWords += countWords(d);
        if (/(pausa|silenci|silencio|pause|entra|surt|sale|mutis)/i.test(d)) {
          pauseBeats += 1;
        }
      }
      const cleanSpoken = b.text
        .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
        .replace(/#(attrezzo|llum|so|vestuari|efectes)\b/gi, ' ');
      spokenWords += countWords(cleanSpoken);
      interventionCount += 1;

      const speakerKey = (b.characterId || b.characterName || '').toUpperCase();
      if (lastSpeaker && speakerKey && speakerKey !== lastSpeaker) {
        turnChanges += 1;
      }
      if (speakerKey) lastSpeaker = speakerKey;
    } else if (b.type === 'stage-direction' || b.type === 'didascalia') {
      const cleanStage = b.text.replace(/#(attrezzo|llum|so|vestuari|efectes)\b/gi, ' ');
      stageWords += countWords(cleanStage);
      if (/(pausa|silenci|silencio|pause|entra|surt|sale|mutis|fosc|oscuro)/i.test(cleanStage)) {
        pauseBeats += 1;
      }
    }
  }

  const dialogueSeconds = Math.round((spokenWords / cfg.wpm) * 60);
  const turnsSeconds = Math.round(turnChanges * cfg.turnPauseSec + interventionCount * 0.25);
  // Physical stage actions take ~0.4s per descriptive word + 2.5s per explicit pause/entrance beat
  const stageSeconds = Math.round(stageWords * 0.35 + pauseBeats * 2.5);
  const totalSeconds = Math.max(5, dialogueSeconds + turnsSeconds + stageSeconds);

  return {
    totalSeconds,
    dialogueSeconds,
    turnsSeconds,
    stageSeconds,
    spokenWords,
    stageWords,
    interventionCount,
    turnChanges,
    pauseBeats,
  };
}

export function estimateSceneSeconds(scene: Scene, pace: TheatricalPace = 'natural'): number {
  if (scene.estimatedSeconds && scene.estimatedSeconds > 0) return scene.estimatedSeconds;
  return computeDetailedSceneDuration(scene, pace).totalSeconds;
}

export function estimateScenePages(scene: Scene): number {
  const words = getSceneWordCount(scene);
  return Math.max(0.25, Math.round((words / 220) * 4) / 4);
}

export function formatDuration(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, '0')}m`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function makeMonogram(name: string): string {
  const clean = name.trim().toUpperCase().replace(/[^A-Z0-9À-ÖØ-Ý\s]/g, '');
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).slice(0, 2);
  }
  return clean.slice(0, 2) || '??';
}

export interface CharacterStats {
  characterId: string;
  name: string;
  lineCount: number;
  wordCount: number;
  percentageOfDialogue: number;
  sceneIds: string[];
  actIds: string[];
  avgWordsPerLine: number;
  topRepeatedWords: Array<{ word: string; count: number }>;
  appearances: Array<{
    actId: string;
    actTitle: string;
    sceneId: string;
    sceneTitle: string;
    blockId: string;
    excerpt: string;
  }>;
}

const STOP_WORDS = new Set([
  'el', 'la', 'els', 'les', 'un', 'una', 'uns', 'unes', 'de', 'del', 'dels', 'a', 'al', 'als',
  'i', 'o', 'que', 'en', 'per', 'amb', 'no', 'sí', 'si', 'es', 'és', 'són', 'com', 'més', 'molt',
  'però', 'tot', 'tots', 'tota', 'totes', 'ja', 'hi', 'ho', 'em', 'et', 'li', 'ens', 'us', 'els',
  'que', 'los', 'las', 'por', 'para', 'con', 'una', 'the', 'and', 'you', 'that', 'this', 'with',
  'for', 'not', 'are', 'but', 'have', 'aquest', 'aquesta', 'això', 'quan', 'on', 'qui', 'què', 'jo', 'tu', 'ell', 'ella',
]);

export function computeCharacterStats(play: Play): Record<string, CharacterStats> {
  const result: Record<string, CharacterStats> = {};
  const wordFreqs: Record<string, Map<string, number>> = {};

  for (const ch of play.characters) {
    result[ch.id] = {
      characterId: ch.id,
      name: ch.name,
      lineCount: 0,
      wordCount: 0,
      percentageOfDialogue: 0,
      sceneIds: [],
      actIds: [],
      avgWordsPerLine: 0,
      topRepeatedWords: [],
      appearances: [],
    };
    wordFreqs[ch.id] = new Map();
  }

  let totalDialogueWords = 0;

  for (const act of play.acts) {
    for (const scene of act.scenes) {
      for (const block of scene.blocks) {
        if (block.type !== 'dialogue' && block.type !== 'aside') continue;
        let charId = block.characterId;
        if (!charId && block.characterName) {
          const found = play.characters.find(
            (c) => c.name.trim().toUpperCase() === block.characterName?.trim().toUpperCase()
          );
          charId = found?.id;
        }
        if (!charId || !result[charId]) continue;

        const stat = result[charId];
        const spokenOnly = block.text.replace(/\([^)]*\)/g, ' ');
        const wc = countWords(spokenOnly);
        stat.lineCount += 1;
        stat.wordCount += wc;
        totalDialogueWords += wc;

        if (!stat.sceneIds.includes(scene.id)) stat.sceneIds.push(scene.id);
        if (!stat.actIds.includes(act.id)) stat.actIds.push(act.id);

        stat.appearances.push({
          actId: act.id,
          actTitle: act.title,
          sceneId: scene.id,
          sceneTitle: scene.title,
          blockId: block.id,
          excerpt: block.text.slice(0, 90),
        });

        // Filler / repeated words analysis
        const tokens = spokenOnly
          .toLowerCase()
          .replace(/[^a-zà-öø-ÿ·'-]+/g, ' ')
          .split(/\s+/)
          .filter((w) => w.length >= 4 && !STOP_WORDS.has(w));
        const freq = wordFreqs[charId];
        for (const t of tokens) {
          freq.set(t, (freq.get(t) ?? 0) + 1);
        }
      }
    }
  }

  for (const stat of Object.values(result)) {
    stat.percentageOfDialogue =
      totalDialogueWords > 0 ? Math.round((stat.wordCount / totalDialogueWords) * 1000) / 10 : 0;
    stat.avgWordsPerLine = stat.lineCount > 0 ? Math.round((stat.wordCount / stat.lineCount) * 10) / 10 : 0;
    const freq = wordFreqs[stat.characterId];
    stat.topRepeatedWords = Array.from(freq.entries())
      .filter(([, count]) => count >= 2)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([word, count]) => ({ word, count }));
  }

  return result;
}

export interface SceneRhythmMetric {
  sceneId: string;
  sceneTitle: string;
  actTitle: string;
  dialogueWords: number;
  stageDirectionWords: number;
  dialogueRatio: number; // 0..100
  avgWordsPerReplica: number;
  replicaCount: number;
  warning?: string;
}

export function computeRhythmInsights(play: Play): {
  scenes: SceneRhythmMetric[];
  overallAvgWordsPerReplica: number;
  overallDialogueRatio: number;
  voiceSimilarityWarning: string | null;
} {
  const scenes: SceneRhythmMetric[] = [];
  let totalDialogue = 0;
  let totalStage = 0;
  let totalReplicas = 0;

  for (const act of play.acts) {
    for (const scene of act.scenes) {
      let dlg = 0;
      let stg = 0;
      let reps = 0;
      for (const b of scene.blocks) {
        if (b.type === 'dialogue' || b.type === 'aside') {
          const inlineDirs = b.text.match(/\([^)]*\)/g) || [];
          const inlineWords = inlineDirs.reduce((s, d) => s + countWords(d), 0);
          const cleanDlg = countWords(b.text.replace(/\([^)]*\)/g, ' '));
          dlg += cleanDlg;
          stg += inlineWords;
          reps += 1;
        } else if (b.type === 'stage-direction' || b.type === 'didascalia') {
          stg += countWords(b.text);
        }
      }
      totalDialogue += dlg;
      totalStage += stg;
      totalReplicas += reps;
      const sum = dlg + stg;
      const ratio = sum > 0 ? Math.round((dlg / sum) * 100) : 0;
      const avg = reps > 0 ? Math.round((dlg / reps) * 10) / 10 : 0;

      let warning: string | undefined;
      if (avg > 45 && reps >= 3) {
        warning = 'Rèpliques molt llargues: revisa si hi ha excés d’exposició.';
      } else if (sum > 40 && ratio < 45) {
        warning = 'Alta proporció d’acotacions respecte al diàleg.';
      }

      scenes.push({
        sceneId: scene.id,
        sceneTitle: scene.title,
        actTitle: act.title,
        dialogueWords: dlg,
        stageDirectionWords: stg,
        dialogueRatio: ratio,
        avgWordsPerReplica: avg,
        replicaCount: reps,
        warning,
      });
    }
  }

  // Check if active characters have nearly identical average replica length (voice similarity hint)
  const charStats = Object.values(computeCharacterStats(play)).filter((c) => c.lineCount >= 4);
  let voiceSimilarityWarning: string | null = null;
  if (charStats.length >= 2) {
    const avgs = charStats.map((c) => c.avgWordsPerLine);
    const spread = Math.max(...avgs) - Math.min(...avgs);
    if (spread < 2.2) {
      voiceSimilarityWarning =
        'Els personatges principals tenen una longitud mitjana de rèplica molt similar. Revisa si les seves veus i ritmes es diferencien prou.';
    }
  }

  return {
    scenes,
    overallAvgWordsPerReplica: totalReplicas > 0 ? Math.round((totalDialogue / totalReplicas) * 10) / 10 : 0,
    overallDialogueRatio:
      totalDialogue + totalStage > 0 ? Math.round((totalDialogue / (totalDialogue + totalStage)) * 100) : 0,
    voiceSimilarityWarning,
  };
}

export interface DoublingSuggestion {
  actorIndex: number;
  characters: Character[];
}

/**
 * Computes minimum actors required using greedy graph coloring on character co-occurrence
 * across scenes (with configurable costume-change buffer in adjacent scenes).
 */
export function computeCastingDoubling(
  play: Play,
  costumeChangeBufferScenes = 1
): {
  minActors: number;
  actorGroups: DoublingSuggestion[];
  compatiblePairs: Array<[Character, Character]>;
} {
  const flatScenes: Scene[] = play.acts.flatMap((a) => a.scenes);
  const charSceneIndices = new Map<string, Set<number>>();

  for (const ch of play.characters) {
    charSceneIndices.set(ch.id, new Set());
  }

  flatScenes.forEach((sc, idx) => {
    for (const b of sc.blocks) {
      if ((b.type === 'dialogue' || b.type === 'aside') && b.characterId && charSceneIndices.has(b.characterId)) {
        charSceneIndices.get(b.characterId)!.add(idx);
      }
    }
  });

  const conflictsWith = (idA: string, idB: string): boolean => {
    const setA = charSceneIndices.get(idA) ?? new Set();
    const setB = charSceneIndices.get(idB) ?? new Set();
    for (const idxA of setA) {
      for (const idxB of setB) {
        if (Math.abs(idxA - idxB) <= costumeChangeBufferScenes) {
          return true;
        }
      }
    }
    return false;
  };

  // Sort characters by most scenes first (Welsh-Powell heuristic)
  const sorted = [...play.characters].sort(
    (a, b) => (charSceneIndices.get(b.id)?.size ?? 0) - (charSceneIndices.get(a.id)?.size ?? 0)
  );

  const groups: Character[][] = [];
  for (const ch of sorted) {
    let placed = false;
    for (const g of groups) {
      if (g.every((member) => !conflictsWith(member.id, ch.id))) {
        g.push(ch);
        placed = true;
        break;
      }
    }
    if (!placed) groups.push([ch]);
  }

  const compatiblePairs: Array<[Character, Character]> = [];
  for (let i = 0; i < play.characters.length; i++) {
    for (let j = i + 1; j < play.characters.length; j++) {
      if (!conflictsWith(play.characters[i].id, play.characters[j].id)) {
        compatiblePairs.push([play.characters[i], play.characters[j]]);
      }
    }
  }

  return {
    minActors: groups.length,
    actorGroups: groups.map((characters, idx) => ({ actorIndex: idx + 1, characters })),
    compatiblePairs,
  };
}
