import {
  generateAI,
  parseAIJsonResponse,
  type UnifiedContentPart,
  type UnifiedMessage,
} from './aiProvider';
import type { AppSettings, NotebookMessage, Play, PlayNotebookState, ResearchItem } from '../types/play';

export function resolveNotebookState(play: Play): PlayNotebookState {
  const existing = play.notebook;
  if (existing) {
    return existing;
  }
  return {
    externalNotebookUrl: '',
    includeManuscript: true,
    includeDossierAndChars: true,
    selectedResearchIds: play.research.map((r) => r.id),
    messages: [],
  };
}

export interface NotebookStudioPreset {
  id: string;
  label: string;
  prompt: string;
}

export const NOTEBOOK_STUDIO_PRESETS: NotebookStudioPreset[] = [
  {
    id: 'summary',
    label: 'Resum de les fonts',
    prompt:
      'Fes un resum estructurat de totes les fonts seleccionades destacant els temes clau, les connexions més fèrtils per a la dramatúrgia i cita sempre cada font.',
  },
  {
    id: 'timeline',
    label: 'Cronologia i fets',
    prompt:
      'Extreu una cronologia ordenada dels fets, dates, referències històriques o seqüència dramàtica que apareixen a les fonts seleccionades.',
  },
  {
    id: 'continuity',
    label: 'Continuïtat i coherència',
    prompt:
      'Analitza el manuscrit i la fitxa en relació amb les fonts seleccionades: detecta possibles contradiccions, anacronismes, canvis de registre injustificats o fils dramàtics oberts.',
  },
  {
    id: 'cast-guide',
    label: 'Guia per al repartiment',
    prompt:
      'Redacta una guia breu de context històric, atmosfèric i dramatúrgic pensada per a actors, actrius, direcció i escenografia basada en les fonts seleccionades.',
  },
  {
    id: 'questions',
    label: 'Preguntes dramatúrgiques',
    prompt:
      'A partir de les fonts seleccionades, proposa 6 preguntes profundes per enriquir el conflicte, les motivacions dels personatges i el subtext de l’obra.',
  },
];

function serializeManuscriptSource(play: Play): string {
  const lines: string[] = [`[MANUSCRIT DE L’OBRA: "${play.title}" (${play.currentPhaseLabel})]`];
  for (const act of play.acts) {
    lines.push(`\n=== ${act.title} ===`);
    for (const sc of act.scenes) {
      lines.push(`\n--- ${sc.title} ---`);
      if (sc.synopsis) lines.push(`(Sinopsi: ${sc.synopsis})`);
      for (const b of sc.blocks) {
        if (b.type === 'dialogue' || b.type === 'aside') {
          lines.push(`${b.characterName || 'PERSONATGE'}: ${b.text}`);
        } else if (b.type === 'stage-direction' || b.type === 'didascalia') {
          lines.push(`(${b.text})`);
        }
      }
    }
  }
  return lines.join('\n');
}

function serializeDossierSource(play: Play): string {
  const d = play.dossier;
  const parts: string[] = [
    `[FITXA I PERSONATGES DE L’OBRA: "${play.title}"]`,
    d.subtitle ? `Subtítol: ${d.subtitle}` : '',
    d.shortSynopsis ? `Sinopsi breu: ${d.shortSynopsis}` : '',
    d.plotSynopsis ? `Sinopsi argumental: ${d.plotSynopsis}` : '',
    d.themesAndTreatment ? `Temes i tractament: ${d.themesAndTreatment}` : '',
    d.settingNotes ? `Escenari: ${d.settingNotes}` : '',
    d.stagingProposal ? `Posada en escena: ${d.stagingProposal}` : '',
    play.characters.length > 0
      ? `\nPersonatges:\n${play.characters
          .map(
            (c) =>
              `- ${c.name} (${c.roleSubtitle || 'sense rol'}): ${c.description || ''} | Arc: ${c.arc || '—'} | Conflictes: ${c.conflicts || '—'}`
          )
          .join('\n')}`
      : '',
  ];
  return parts.filter(Boolean).join('\n');
}

/**
 * Queries the active AI provider (Gemini API, Local Ollama/LM Studio, or Browser WebGPU)
 * grounded in the selected play sources and research items.
 */
export async function askGeminiNotebook(options: {
  play: Play;
  selectedResearch: ResearchItem[];
  includeManuscript: boolean;
  includeDossierAndChars: boolean;
  history: NotebookMessage[];
  question: string;
  settings: AppSettings;
}): Promise<{ answer: string; usedSourcesCount: number; engineUsed: string }> {
  const sourceParts: UnifiedContentPart[] = [];
  let sourceIndex = 0;

  if (options.includeDossierAndChars) {
    sourceIndex += 1;
    sourceParts.push({
      type: 'text',
      text: `--- FONT ${sourceIndex}: FITXA I PERSONATGES ---\n${serializeDossierSource(options.play)}`,
    });
  }

  if (options.includeManuscript) {
    sourceIndex += 1;
    sourceParts.push({
      type: 'text',
      text: `--- FONT ${sourceIndex}: MANUSCRIT ---\n${serializeManuscriptSource(options.play)}`,
    });
  }

  for (const item of options.selectedResearch) {
    sourceIndex += 1;
    if ((item.type === 'image' || item.type === 'pdf') && item.content.startsWith('data:')) {
      sourceParts.push({
        type: 'text',
        text: `--- FONT ${sourceIndex}: "${item.title}" (${item.type.toUpperCase()}${
          item.tags.length ? `, etiquetes: ${item.tags.join(', ')}` : ''
        }) ---`,
      });
      sourceParts.push({
        type: item.type,
        dataUrl: item.content,
        label: item.title,
      });
      continue;
    }
    sourceParts.push({
      type: 'text',
      text: `--- FONT ${sourceIndex}: "${item.title}" (${item.type}${
        item.sourceUrl ? `, URL: ${item.sourceUrl}` : ''
      }) ---\n${item.content}`,
    });
  }

  if (sourceIndex === 0) {
    throw new Error('Selecciona almenys una font (manuscrit, fitxa o un document d’investigació) a la columna esquerra.');
  }

  const systemInstruction = `Ets el Quadern d'Investigació Dramatúrgica (estil NotebookLM) integrat dins de "Taula de dramaturg".
Regles estrictes:
1. Respon sempre en català (llevat que l'usuari demani un altre idioma).
2. Fonamenta TOTES les teves respostes exclusivament en les fonts proporcionades (documents, PDFs, imatges, Fitxa i Manuscrit).
3. Cita sempre explícitament d'on treus cada dada o observació entre claudàtors, per exemple [Font 1: "..."], [Manuscrit · Escena 2] o [Fitxa].
4. Si una dada NO apareix a les fonts seleccionades, digues-ho clarament en lloc d'inventar-te-la.
5. Actua com un dramaturgista rigorós i respectuós amb la veu autoral: ajuda a contrastar, organitzar i aprofundir sense reescriure l'obra tret que t'ho demanin explícitament.`;

  const messages: UnifiedMessage[] = [
    {
      role: 'user',
      parts: [
        { type: 'text', text: 'Aquí tens les fonts actives del quadern d’investigació d’aquesta obra:' },
        ...sourceParts,
      ],
    },
    {
      role: 'assistant',
      parts: [
        {
          type: 'text',
          text: `He llegit les ${sourceIndex} fonts seleccionades de «${options.play.title}». Què vols consultar o analitzar?`,
        },
      ],
    },
  ];

  // Include recent conversation turns (fewer turns for small-context browser WebGPU models)
  const historyLimit = options.settings.aiProvider === 'browser-webgpu' ? 4 : 8;
  const recent = options.history.slice(-historyLimit);
  for (const msg of recent) {
    if (msg.content.startsWith('⚠️')) continue;
    messages.push({
      role: msg.role === 'user' ? 'user' : 'assistant',
      parts: [{ type: 'text', text: msg.content }],
    });
  }

  messages.push({
    role: 'user',
    parts: [{ type: 'text', text: options.question }],
  });

  const result = await generateAI({
    settings: options.settings,
    systemInstruction,
    messages,
    temperature: 0.35,
  });

  return {
    answer: result.text || 'No s’ha rebut cap resposta del model.',
    usedSourcesCount: sourceIndex,
    engineUsed: result.engineUsed,
  };
}

export interface GeneratedDossierDraft {
  subtitle?: string;
  shortSynopsis?: string;
  plotSynopsis?: string;
  themesAndTreatment?: string;
  characterPresentations?: string;
  settingNotes?: string;
  stagingProposal?: string;
}

/**
 * Generates an editable draft for the play dossier using the active AI provider
 * (Gemini API, Local Ollama/LM Studio, or Browser WebGPU) based on the manuscript and characters.
 */
export async function generateDossierDraftWithGemini(
  play: Play,
  settings: AppSettings
): Promise<GeneratedDossierDraft & { _engineUsed?: string }> {
  const manuscript = serializeManuscriptSource(play);
  const existing = serializeDossierSource(play);
  if (manuscript.length < 60) {
    throw new Error('El manuscrit té massa poc text per generar un esborrany fiable de la fitxa.');
  }

  const langLabel = play.language === 'es' ? 'castellà' : play.language === 'en' ? 'anglès' : 'català';
  const systemInstruction = `Ets un dramaturg i assessor editorial teatral. Analitza el manuscrit proporcionat i redacta un esborrany rigorós i útil de la fitxa de l’obra en ${langLabel}, seguint la normativa ortogràfica pròpia de la llengua (en català, sense majúscules d’estil anglès als títols).
No inventis personatges ni fets que contradiguin el text; si un aspecte no queda clar, redacta una proposta prudent i oberta perquè l’autor la pugui editar.
Respon EXCLUSIVAMENT amb un objecte JSON vàlid amb aquestes claus exactes:
{
  "subtitle": "Subtítol o gènere breu (ex. Comèdia dramàtica en un acte)",
  "shortSynopsis": "Sinopsi breu o logline de 2-3 frases atractiva per a programació.",
  "plotSynopsis": "Sinopsi argumental completa de 1-2 paràgrafs resumint el conflicte i l’evolució.",
  "themesAndTreatment": "Temes principals i tractament dramatúrgic (to, ritme, estil).",
  "characterPresentations": "Presentació breu de cada personatge principal i el seu rol.",
  "settingNotes": "Descripció de l’escenari, espai escènic i atmosfera.",
  "stagingProposal": "Proposta inicial de posada en escena, il·luminació i espai sonor."
}`;

  const result = await generateAI({
    settings,
    systemInstruction,
    messages: [
      {
        role: 'user',
        parts: [{ type: 'text', text: `${existing}\n\n${manuscript.slice(0, 120000)}` }],
      },
    ],
    temperature: 0.4,
    jsonMode: true,
  });

  try {
    const parsed = parseAIJsonResponse<GeneratedDossierDraft>(result.text);
    return { ...parsed, _engineUsed: result.engineUsed };
  } catch {
    throw new Error(
      `La resposta de ${result.engineUsed} no ha retornat un JSON vàlid. Torna-ho a provar o prova un model més capaç.`
    );
  }
}
