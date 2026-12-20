import { describe, expect, it } from 'vitest';
import { createDemoPlay, createPlayFromTemplate } from '../../data/templates';
import { computeCastingDoubling, computeCharacterStats, computeRhythmInsights, getPlayWordCount } from '../analytics';
import { comparePlays } from '../diffEngine';
import { detectDialoguesInPlay, parseTheatricalPlainText } from '../importers';
import { lintPlayOrthotypography } from '../orthotypography';
import { exportCuesToCSV, extractProductionCues } from '../productionCues';

describe('Taula de dramaturg — Motors dramatúrgics', () => {
  it('calcula paraules, estadístiques de personatges i doblatge', () => {
    const play = createDemoPlay();
    expect(getPlayWordCount(play)).toBeGreaterThan(100);

    const stats = computeCharacterStats(play);
    expect(stats['char-clara'].lineCount).toBe(3);
    expect(stats['char-marc'].lineCount).toBe(3);
    expect(stats['char-regina'].lineCount).toBe(3);

    const casting = computeCastingDoubling(play, 0);
    expect(casting.minActors).toBeGreaterThanOrEqual(2);
    expect(casting.actorGroups.length).toBe(casting.minActors);
  });

  it('extreu cues tècnics de regidoria i genera CSV', () => {
    const play = createDemoPlay();
    const cues = extractProductionCues(play);
    expect(cues.length).toBeGreaterThanOrEqual(5);
    expect(cues.some((c) => c.tag === 'llum')).toBe(true);
    expect(cues.some((c) => c.tag === 'so')).toBe(true);
    expect(cues.some((c) => c.tag === 'attrezzo')).toBe(true);
    expect(cues.some((c) => c.tag === 'vestuari')).toBe(true);

    const csv = exportCuesToCSV(play);
    expect(csv).toContain('Il·luminació');
  });

  it('detecta incidències ortotipogràfiques catalanes (l.l, espais dobles, parèntesis)', () => {
    const play = createDemoPlay();
    play.acts[0].scenes[0].blocks.push({
      id: 'bad-blk',
      type: 'dialogue',
      characterId: 'char-clara',
      characterName: 'CLARA',
      text: 'Això  és una il.lusió (sense tancar',
    });
    const issues = lintPlayOrthotypography(play, 'ca');
    expect(issues.some((i) => i.rule === 'Espais dobles')).toBe(true);
    expect(issues.some((i) => i.rule === 'Ela geminada (l·l)')).toBe(true);
    expect(issues.some((i) => i.rule === 'Acotació sense tancar')).toBe(true);
  });

  it('compara dos esborranys amb diff línia a línia', () => {
    const v1 = createDemoPlay();
    const v2 = structuredClone(v1);
    v2.acts[0].scenes[0].blocks.push({
      id: 'new-line',
      type: 'dialogue',
      characterId: 'char-clara',
      characterName: 'CLARA',
      text: 'Aquesta rèplica és nova del segon esborrany.',
    });
    const diff = comparePlays(v1, v2);
    expect(diff.addedLines).toBeGreaterThan(0);
  });

  it('importa text teatral en format europeu i anglosaxó', () => {
    const imported = parseTheatricalPlainText(
      `ACTE PRIMER\nESCENA 1\n(Llum freda.)\nANNA.- Hola, món.\nJOAN.- Com estàs?`,
      'Obra de prova'
    );
    expect(imported.acts.length).toBe(1);
    expect(imported.characters.length).toBe(2);
    const rhythm = computeRhythmInsights(imported);
    expect(rhythm.scenes[0].replicaCount).toBe(2);
    expect(imported.acts[0].scenes[0].blocks[0].type).toBe('act-heading');
    expect(imported.acts[0].scenes[0].blocks[0].text).toBe('ACTE PRIMER');
  });

  it('detecta abreviatures d’una lletra (B:, J:) i expandeix àlies com Bernat (B)', () => {
    const sample = `ACTE PRIMER\nESCENA 1\nBernat (B) està assegut a una taula. Joan (J) entra.\nB: (veu en Joan) Bon vespre\nJ: Gràcies. No ha estat fàcil.\nB: Clar que ens adaptam.`;
    const imported = parseTheatricalPlainText(sample, 'El mal germà');
    expect(imported.characters.map((c) => c.name)).toEqual(['BERNAT', 'JOAN']);
    const dialogues = imported.acts[0].scenes[0].blocks.filter((b) => b.type === 'dialogue');
    expect(dialogues.length).toBe(3);
    expect(dialogues[0].characterName).toBe('BERNAT');
    expect(dialogues[1].characterName).toBe('JOAN');

    // Also test retroactive detection on existing stage-direction blocks
    const rawPlay = createPlayFromTemplate('El mal germà', 'Josep', 'en-blanc');
    rawPlay.acts[0].scenes[0].blocks = [
      { id: '1', type: 'stage-direction', text: 'Bernat (B) està assegut. Joan (J) entra.' },
      { id: '2', type: 'stage-direction', text: 'B: Bon vespre' },
      { id: '3', type: 'stage-direction', text: 'J: Doncs ja em té aquí.' },
    ];
    const res = detectDialoguesInPlay(rawPlay);
    expect(res.convertedCount).toBe(2);
    expect(res.play.characters.map((c) => c.name)).toEqual(['BERNAT', 'JOAN']);
    expect(res.play.acts[0].scenes[0].blocks[1].type).toBe('dialogue');
    expect(res.play.acts[0].scenes[0].blocks[1].characterName).toBe('BERNAT');
  });

  it('inclou automàticament el títol de cada acte al principi del primer bloc de cada acte', () => {
    const play = createPlayFromTemplate('Obra nova', 'Autor', 'tres-actes');
    expect(play.acts.length).toBe(3);
    for (const act of play.acts) {
      expect(act.scenes[0].blocks[0].type).toBe('act-heading');
      expect(act.scenes[0].blocks[0].text).toBe(act.title.toUpperCase());
      if (act.scenes[1]) {
        expect(act.scenes[1].blocks[0].type).toBe('scene-heading');
      }
    }
  });
});
