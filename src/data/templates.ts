import type { CoverConfig, Play, StoryCheckItem, TypographyConfig } from '../types/play';

export const DEFAULT_COVER_CONFIG: CoverConfig = {
  style: 'classic',
  accentColor: '#4c358f',
  epigraph: '',
  companyOrProduction: '',
  anonymousMode: false,
  pseudonym: '',
  showPhase: true,
  showYear: true,
  showContact: true,
};

export const DEFAULT_TYPOGRAPHY: TypographyConfig = {
  fontFamily: 'Georgia, "Times New Roman", serif',
  fontSize: 14,
  lineHeight: 1.45,
  pageMarginMm: 22,
  formatPreset: 'european',
  characterSeparator: ':',
};

export const CHARACTER_COLORS = [
  '#7c5cff',
  '#c93838',
  '#0f7a8a',
  '#c98a0b',
  '#2f855a',
  '#b83280',
  '#3182ce',
  '#d9534f',
  '#6b46c1',
  '#dd6b20',
];

export function defaultStoryChecks(): StoryCheckItem[] {
  return [
    { id: 'sc-1', question: 'Quina és la premissa o pregunta dramàtica central de l’obra?', answer: '', checked: false },
    { id: 'sc-2', question: 'Què desitja amb urgència el protagonista i què li ho impedeix?', answer: '', checked: false },
    { id: 'sc-3', question: 'El conflicte comença prou aviat (sense exposició excessiva)?', answer: '', checked: false },
    { id: 'sc-4', question: 'Cada escena fa avançar l’acció o altera la relació de poder?', answer: '', checked: false },
    { id: 'sc-5', question: 'L’antagonista té una motivació creïble i una veritat pròpia?', answer: '', checked: false },
    { id: 'sc-6', question: 'Els personatges tenen veus i ritmes diferenciats?', answer: '', checked: false },
    { id: 'sc-7', question: 'El subtext diu més que el text literal en les escenes clau?', answer: '', checked: false },
    { id: 'sc-8', question: 'Hi ha un punt de no retorn clar i un clímax inevitable però sorprenent?', answer: '', checked: false },
  ];
}

export interface PlayTemplate {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  acts: Array<{ title: string; scenes: Array<{ title: string; synopsis: string }> }>;
}

export const PLAY_TEMPLATES: PlayTemplate[] = [
  {
    id: 'tres-actes',
    name: 'Obra en 3 actes',
    subtitle: 'Plantejament · Nus · Desenllaç',
    description: 'Estructura clàssica de peça teatral amb tres actes dividida en escenes.',
    acts: [
      {
        title: 'ACTE PRIMER',
        scenes: [
          { title: 'Escena 1 — El món ordinari i el detonant', synopsis: 'Presentació dels personatges i irrupció del conflicte.' },
          { title: 'Escena 2 — El primer compromís', synopsis: 'El protagonista pren una decisió irreversible.' },
        ],
      },
      {
        title: 'ACTE SEGON',
        scenes: [
          { title: 'Escena 1 — Complicacions creixents', synopsis: 'Nous obstacles posen a prova les aliances.' },
          { title: 'Escena 2 — Punt mitjà i revelació', synopsis: 'Un secret o gir redefineix les regles del joc.' },
        ],
      },
      {
        title: 'ACTE TERCER',
        scenes: [
          { title: 'Escena 1 — Clímax', synopsis: 'Enfrontament final entre forces oposades.' },
          { title: 'Escena 2 — Epíleg', synopsis: 'El nou equilibri després de la tempesta.' },
        ],
      },
    ],
  },
  {
    id: 'dos-actes',
    name: 'Obra en 2 actes',
    subtitle: 'Acte primer · Acte segon',
    description: 'Estructura contemporània en dos actes separats per un entreacte o gir central.',
    acts: [
      { title: 'ACTE PRIMER', scenes: [{ title: 'Escena 1', synopsis: 'Obertura i desenvolupament del conflicte.' }] },
      { title: 'ACTE SEGON', scenes: [{ title: 'Escena 1', synopsis: 'Crisi i resolució.' }] },
    ],
  },
  {
    id: 'un-acte-llarg',
    name: 'Peça llarga en un acte',
    subtitle: 'Un sol acte · Diverses escenes',
    description: 'Peça teatral de durada completa estructurada en un sol acte dividit en escenes.',
    acts: [
      {
        title: 'ACTE ÚNIC',
        scenes: [
          { title: 'Escena 1 — Plantejament', synopsis: 'Presentació dels personatges i irrupció del conflicte.' },
          { title: 'Escena 2 — Desenvolupament', synopsis: 'Creixement de la tensió i gir central.' },
          { title: 'Escena 3 — Clímax i desenllaç', synopsis: 'Resolució final del conflicte.' },
        ],
      },
    ],
  },
  {
    id: 'microteatre',
    name: 'Peça breu / Microteatre',
    subtitle: '15–20 minuts · Unitat d’espai i temps',
    description: 'Format d’una sola escena per a sales petites o espais no convencionals.',
    acts: [
      {
        title: 'ACTE ÚNIC',
        scenes: [{ title: 'Escena única', synopsis: 'Acció contínua en temps real.' }],
      },
    ],
  },
  {
    id: 'monoleg',
    name: 'Monòleg teatral',
    subtitle: '1 intèrpret · Moviments interns',
    description: 'Peça per a una sola veu estructurada en tres moviments emocionals.',
    acts: [
      {
        title: 'MOVIMENT I — INVOCACIÓ',
        scenes: [{ title: 'Entrada a escena', synopsis: 'Relació directa amb el públic.' }],
      },
      {
        title: 'MOVIMENT II — ESQUERDA',
        scenes: [{ title: 'La confessió', synopsis: 'El moment de màxima vulnerabilitat.' }],
      },
    ],
  },
  {
    id: 'en-blanc',
    name: 'Manuscrit en blanc',
    subtitle: 'Llibertat absoluta',
    description: 'Comença des de zero amb un sol acte i una escena buida.',
    acts: [{ title: 'ACTE PRIMER', scenes: [{ title: 'Escena 1', synopsis: '' }] }],
  },
];

export function createPlayFromTemplate(
  title: string,
  author: string,
  templateId: string,
  language: 'ca' | 'es' | 'en' = 'ca'
): Play {
  const tpl = PLAY_TEMPLATES.find((t) => t.id === templateId) || PLAY_TEMPLATES[0];
  const now = new Date().toISOString();
  const playId = crypto.randomUUID();

  return {
    id: playId,
    title: title.trim() || 'Nova obra sense títol',
    language,
    currentPhaseLabel: '1r Esborrany',
    typography: { ...DEFAULT_TYPOGRAPHY },
    acts: tpl.acts.map((a, aIdx) => ({
      id: crypto.randomUUID(),
      title: a.title,
      order: aIdx,
      scenes: a.scenes.map((s, sIdx) => ({
        id: crypto.randomUUID(),
        title: s.title,
        synopsis: s.synopsis,
        order: sIdx,
        rehearsalHistory: [],
        blocks: [
          ...(sIdx === 0
            ? [
                {
                  id: crypto.randomUUID(),
                  type: 'act-heading' as const,
                  text: a.title.toUpperCase(),
                },
              ]
            : []),
          {
            id: crypto.randomUUID(),
            type: 'scene-heading' as const,
            text: s.title.toUpperCase(),
          },
          {
            id: crypto.randomUUID(),
            type: 'stage-direction' as const,
            text: 'Llum tènue. Descriu aquí l’espai inicial i l’atmosfera de l’escena.',
          },
        ],
      })),
    })),
    characters: [],
    notes: [],
    research: [],
    dossier: {
      subtitle: '',
      author: author.trim(),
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

export function createDemoPlay(): Play {
  const now = new Date().toISOString();
  const playId = 'demo-teatre-ombres';
  const cClara = 'char-clara';
  const cMarc = 'char-marc';
  const cRegina = 'char-regina';
  const s1Id = 'scene-1-camerino';
  const s2Id = 'scene-2-escenari';
  const s3Id = 'scene-3-estrena';
  const b1 = 'blk-1';
  const b2 = 'blk-2';
  const b3 = 'blk-3';
  const b4 = 'blk-4';
  const b5 = 'blk-5';
  const b6 = 'blk-6';
  const b7 = 'blk-7';

  return {
    id: playId,
    title: 'La llum darrere el teló',
    language: 'ca',
    currentPhaseLabel: '1r Esborrany — Treball de taula',
    typography: { ...DEFAULT_TYPOGRAPHY },
    characters: [
      {
        id: cClara,
        name: 'CLARA',
        monogram: 'CL',
        color: '#7c5cff',
        order: 1,
        roleSubtitle: 'PROTAGONISTA. DIRECTORA D’ESCENA',
        description: 'Directora exigent que prepara la reobertura d’un teatre històric a punt de ser enderrocat.',
        arc: 'Passa del control obsessiu a acceptar el risc real de l’escena viva.',
        conflicts: 'Enfrontament amb en Marc pel pressupost i amb la Regina pel sentit artístic de l’obra.',
        voiceConfig: { voiceURI: 'ca-joana' },
        relationships: [
          { id: 'rel-1', targetCharacterId: cMarc, label: 'Antiga parella i productor', type: 'conflicte' },
          { id: 'rel-2', targetCharacterId: cRegina, label: 'Actriu fetiche', type: 'aliat' },
        ],
      },
      {
        id: cMarc,
        name: 'MARC',
        monogram: 'MA',
        color: '#c93838',
        order: 2,
        roleSubtitle: 'ANTAGONISTA. GESTOR DEL TEATRE',
        description: 'Pragmàtic i pressionat pels inversors. Creu que l’única salvació és un espectacle comercial.',
        arc: 'Descobreix que renunciar a l’ànima del teatre no salvarà l’edifici.',
        conflicts: 'Lleialtat envers la Clara vs. supervivència econòmica de la sala.',
        voiceConfig: { voiceURI: 'ca-enric' },
        relationships: [
          { id: 'rel-3', targetCharacterId: cClara, label: 'Tensió creativa i afectiva', type: 'conflicte' },
        ],
      },
      {
        id: cRegina,
        name: 'REGINA',
        monogram: 'RE',
        color: '#0f7a8a',
        order: 3,
        roleSubtitle: 'ACTRIU VETERANA. LA MEMÒRIA DE LA SALA',
        description: 'Porta quaranta anys trepitjant aquella fusta. Coneix cada racó i cada secret del camerino.',
        arc: 'Passa de voler retirar-se en silenci a liderar la darrera funció.',
        conflicts: 'La por d’oblidar el text davant d’un públic que ja no reconeix.',
        voiceConfig: { voiceURI: 'ca-alba' },
        relationships: [
          { id: 'rel-4', targetCharacterId: cClara, label: 'Mentora escèptica', type: 'aliat' },
        ],
      },
    ],
    acts: [
      {
        id: 'act-1',
        title: 'ACTE PRIMER',
        order: 0,
        scenes: [
          {
            id: s1Id,
            title: 'Camerino número u',
            synopsis: 'Mitja hora abans de l’assaig general. La Clara rep la notícia del tancament imminent.',
            order: 0,
            rehearsalHistory: [
              { id: 'reh-1', actualSeconds: 185, recordedAt: now, note: 'Ritme àgil al començament.' },
            ],
            blocks: [
              { id: b1, type: 'act-heading', text: 'ACTE PRIMER' },
              { id: b2, type: 'scene-heading', text: 'CAMERINO NÚMERO U' },
              {
                id: b3,
                type: 'stage-direction',
                text: 'Un camerino estret amb un mirall envoltat de bombetes càlides #llum. Sobre la taula, un llibret anotat a llapis #attrezzo i una tassa de cafè fred. Se sent el brunzit llunyà de la sala buida #so.',
              },
              {
                id: b4,
                type: 'dialogue',
                characterId: cClara,
                characterName: 'CLARA',
                text: 'No apaguis el llum de treball. Mentre la bombeta central cremi, aquest teatre continua obert.',
              },
              {
                id: b5,
                type: 'dialogue',
                characterId: cMarc,
                characterName: 'MARC',
                text: '(Deixa una carpeta vermella sobre el mirall #attrezzo.) Clara, l’ordre de tancament té data de divendres. No és una metàfora.',
              },
              {
                id: b6,
                type: 'dialogue',
                characterId: cClara,
                characterName: 'CLARA',
                text: 'Doncs estrenarem dijous. (El mira pel reflex.) Si tanquen la porta amb el públic a dins, que ho facin amb els focus encesos #llum.',
              },
              {
                id: b7,
                type: 'aside',
                characterId: cMarc,
                characterName: 'MARC',
                text: '(Al públic, en veu baixa.) Sempre converteix una factura impagada en una tragèdia grega.',
              },
            ],
          },
          {
            id: s2Id,
            title: 'Sobre les fustes de l’escenari',
            synopsis: 'La Regina prova el vestuari i qüestiona el final de l’obra.',
            order: 1,
            rehearsalHistory: [],
            blocks: [
              { id: crypto.randomUUID(), type: 'scene-heading', text: 'SOBRE LES FUSTES DE L’ESCENARI' },
              {
                id: crypto.randomUUID(),
                type: 'stage-direction',
                text: 'Escenari nu. Un sol focus zenital #llum cau sobre la Regina, que porta un abric de vellut fosc #vestuari.',
              },
              {
                id: crypto.randomUUID(),
                type: 'dialogue',
                characterId: cRegina,
                characterName: 'REGINA',
                text: 'Aquesta rèplica final sona massa polida, Clara. Ningú parla així quan perd casa seva.',
              },
              {
                id: crypto.randomUUID(),
                type: 'dialogue',
                characterId: cClara,
                characterName: 'CLARA',
                text: 'Com parlarien, Regina? Digues-m’ho i ho canvio ara mateix.',
              },
              {
                id: crypto.randomUUID(),
                type: 'dialogue',
                characterId: cRegina,
                characterName: 'REGINA',
                text: '(Pausa llarga. Pica el terra amb el taló #so.) En silenci. O dient una bajanada tan petita que trenqui el cor a la quarta fila.',
              },
            ],
          },
        ],
      },
      {
        id: 'act-2',
        title: 'ACTE SEGON',
        order: 1,
        scenes: [
          {
            id: s3Id,
            title: 'Nit d’estrena',
            synopsis: 'Tots tres esperen el tercer avís darrere el teló.',
            order: 0,
            rehearsalHistory: [],
            blocks: [
              { id: crypto.randomUUID(), type: 'act-heading', text: 'ACTE SEGON' },
              { id: crypto.randomUUID(), type: 'scene-heading', text: 'NIT D’ESTRENA' },
              {
                id: crypto.randomUUID(),
                type: 'stage-direction',
                text: 'Sona el tercer timbre d’avís #so. Rumor de butaques plenes darrere el teló.',
              },
              {
                id: crypto.randomUUID(),
                type: 'dialogue',
                characterId: cMarc,
                characterName: 'MARC',
                text: 'Han vingut tots. Fins i tot els de la tercera planta.',
              },
              {
                id: crypto.randomUUID(),
                type: 'dialogue',
                characterId: cRegina,
                characterName: 'REGINA',
                text: 'Aleshores, pugeu el teló. Que comenci la veritat.',
              },
            ],
          },
        ],
      },
    ],
    notes: [
      {
        id: 'note-1',
        sceneId: s1Id,
        blockId: b4,
        category: 'ritme',
        title: 'Arrencada directa sense exposició',
        body: 'Entrar in medias res amb la bombeta de treball estableix la metàfora visual de tota l’obra.',
        createdAt: now,
      },
      {
        id: 'note-2',
        sceneId: s1Id,
        blockId: b6,
        category: 'direccio',
        title: 'Joc del mirall',
        body: 'La Clara no mira en Marc directament fins a l’escena següent; tot el primer diàleg passa pel reflex.',
        createdAt: now,
      },
    ],
    research: [
      {
        id: 'res-1',
        type: 'text',
        title: 'Tradició del llum fantasma (Ghost Light)',
        content: 'Als teatres, sempre queda un llum encès al centre de l’escenari quan la sala és fosca, per seguretat i per superstició escènica.',
        tags: ['escenografia', 'simbolisme'],
        createdAt: now,
      },
    ],
    dossier: {
      subtitle: 'Comèdia dramàtica en dos actes',
      author: 'Autoria pròpia',
      contactEmail: '',
      year: String(new Date().getFullYear()),
      themesAndTreatment: 'La memòria col·lectiva dels espais culturals, la resistència artística i la veritat escènica.',
      characterPresentations: 'Tres veus generacionals que representen l’art (Clara), la gestió (Marc) i la memòria viva (Regina).',
      shortSynopsis: 'Mitja hora abans de l’ordre de tancament d’un teatre centenari, una directora decideix avançar l’estrena a aquella mateixa nit.',
      plotSynopsis: 'En un camerino a punt de quedar a les fosques, la Clara, en Marc i la Regina s’enfronten als seus propis límits per fer una última funció inoblidable.',
      settingNotes: 'Espai únic transformable: del camerino claustrofòbic a la caixa negra oberta de l’escenari.',
      stagingProposal: 'Il·luminació basada en llums pràctics (mirall, llum de treball) que s’obre progressivament cap al pati de butaques.',
      storyChecks: defaultStoryChecks().map((c, idx) =>
        idx === 0
          ? { ...c, answer: 'Pot sobreviure la veritat teatral quan tot es mesura en rendibilitat?', checked: true }
          : c
      ),
    },
    discarded: [],
    translations: {
      es: {
        [b1]: 'ACTO PRIMERO',
        [b2]: 'CAMERINO NÚMERO UNO',
        [b4]: 'No apagues la luz de trabajo. Mientras la bombilla central arda, este teatro sigue abierto.',
      },
      en: {
        [b1]: 'TABLEAU ONE',
        [b2]: 'DRESSING ROOM NUMBER ONE',
        [b4]: 'Do not switch off the ghost light. As long as the center bulb burns, this theater remains open.',
      },
    },
    writingGoalWordsPerDay: 500,
    dailyWordLog: {
      [new Date().toISOString().slice(0, 10)]: 165,
    },
    createdAt: now,
    updatedAt: now,
  };
}
