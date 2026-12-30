export type LanguageCode = 'ca' | 'es' | 'en';

export type FormatPreset = 'european' | 'anglo';

export type BlockType =
  | 'act-heading'
  | 'scene-heading'
  | 'stage-direction'
  | 'dialogue'
  | 'aside'
  | 'didascalia';

export type NoteCategory = 'ritme' | 'direccio' | 'escenografia' | 'casting' | 'dramaturgia';

export type ProductionCueTag = 'attrezzo' | 'llum' | 'so' | 'vestuari' | 'efectes';

export type ActiveModule =
  | 'escriptura'
  | 'estructura'
  | 'personatges'
  | 'notes'
  | 'investigacio'
  | 'fitxa'
  | 'esborranys'
  | 'assaig';

export interface ScriptBlock {
  id: string;
  type: BlockType;
  characterId?: string;
  characterName?: string;
  text: string;
  align?: 'left' | 'center' | 'right';
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  uppercase?: boolean;
  highlightColor?: string;
}

export interface Scene {
  id: string;
  title: string;
  synopsis: string;
  order: number;
  blocks: ScriptBlock[];
  estimatedSeconds?: number;
  rehearsalHistory: RehearsalLog[];
}

export interface Act {
  id: string;
  title: string;
  order: number;
  scenes: Scene[];
}

export interface CharacterRelationship {
  id: string;
  targetCharacterId: string;
  label: string;
  type: 'aliat' | 'conflicte' | 'familia' | 'amor' | 'poder' | 'altre';
}

export interface Character {
  id: string;
  name: string;
  monogram: string;
  color: string;
  order: number;
  roleSubtitle: string;
  description: string;
  arc: string;
  conflicts: string;
  voiceConfig?: {
    voiceURI?: string;
    rate?: number;
    pitch?: number;
  };
  relationships: CharacterRelationship[];
}

export interface NoteItem {
  id: string;
  sceneId: string;
  blockId?: string;
  category: NoteCategory;
  title: string;
  body: string;
  createdAt: string;
  resolved?: boolean;
}

export interface ResearchItem {
  id: string;
  type: 'text' | 'link' | 'image' | 'pdf';
  title: string;
  content: string; // text body, URL, or dataURL/blob ref
  sourceUrl?: string;
  tags: string[];
  createdAt: string;
}

export interface StoryCheckItem {
  id: string;
  question: string;
  answer: string;
  checked: boolean;
}

export type CoverStyle = 'classic' | 'modern' | 'framed' | 'theatrical' | 'minimal';

export interface CoverConfig {
  style: CoverStyle;
  accentColor: string;
  epigraph: string;
  companyOrProduction: string;
  anonymousMode: boolean;
  pseudonym: string;
  showPhase: boolean;
  showYear: boolean;
  showContact: boolean;
  coverImageDataUrl?: string;
}

export interface PlayDossier {
  subtitle: string;
  author: string;
  contactEmail: string;
  year: string;
  cover?: CoverConfig;
  themesAndTreatment: string;
  characterPresentations: string;
  shortSynopsis: string;
  plotSynopsis: string;
  settingNotes: string;
  stagingProposal: string;
  storyChecks: StoryCheckItem[];
}

export interface DiscardedSnippet {
  id: string;
  kind: 'scene' | 'blocks';
  title: string;
  sourceActTitle?: string;
  sourceSceneTitle?: string;
  blocks: ScriptBlock[];
  discardedAt: string;
  reason?: string;
}

export interface RehearsalLog {
  id: string;
  actualSeconds: number;
  recordedAt: string;
  note?: string;
}

export interface TypographyConfig {
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  pageMarginMm: number;
  formatPreset: FormatPreset;
  characterSeparator: string; // '.-' or ':'
}

export interface TranslationStore {
  ca?: Record<string, string>; // blockId -> translated text
  es: Record<string, string>;
  en: Record<string, string>;
}

export interface NotebookMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  usedSourcesCount?: number;
  engineUsed?: string;
}

export interface ExternalNotebookLink {
  id: string;
  title: string;
  url: string;
}

export interface PlayNotebookState {
  externalNotebookUrl: string;
  externalNotebooks?: ExternalNotebookLink[];
  includeManuscript: boolean;
  includeDossierAndChars: boolean;
  selectedResearchIds: string[];
  messages: NotebookMessage[];
}

export interface Play {
  id: string;
  title: string;
  language: LanguageCode;
  currentPhaseLabel: string;
  typography: TypographyConfig;
  acts: Act[];
  characters: Character[];
  notes: NoteItem[];
  research: ResearchItem[];
  notebook?: PlayNotebookState;
  dossier: PlayDossier;
  discarded: DiscardedSnippet[];
  translations: TranslationStore;
  writingGoalWordsPerDay: number;
  dailyWordLog: Record<string, number>; // YYYY-MM-DD -> words written
  createdAt: string;
  updatedAt: string;
  driveFileId?: string;
  driveModifiedTime?: string;
}

export interface DraftPhase {
  id: string;
  playId: string;
  phaseName: string; // e.g. "1r Esborrany", "Versió lectura de taula"
  phaseTag: 'escaleta' | 'esborrany' | 'revisio' | 'lectura' | 'assaig' | 'definitiva' | 'auto';
  pinned: boolean; // frozen milestone
  notes: string;
  createdAt: string;
  wordCount: number;
  sceneCount: number;
  characterCount: number;
  snapshot: Play;
  driveFileId?: string;
}

export type ThemeId = 'system' | 'dark' | 'light' | 'fog' | 'espresso' | 'sepia' | 'nord' | 'glaciar';

export type AIProviderId = 'gemini' | 'local-api' | 'browser-webgpu';

export interface AppSettings {
  id: 'global';
  uiLanguage: LanguageCode;
  theme: ThemeId;
  paperDark: boolean;
  googleClientId: string;
  googleFolderName: string; // Visible folder in Drive: "Taula de dramaturg"
  autoSyncDrive: boolean;
  aiProvider: AIProviderId;
  translationProvider: 'auto' | 'chrome-ai' | 'gemini' | 'local-api' | 'browser-webgpu' | 'mymemory';
  geminiApiKey: string;
  geminiModel: string;
  localAiBaseUrl: string;
  localAiModel: string;
  localAiApiKey: string;
  browserAiModel: string;
  activePlayId?: string;
  pomodoroMinutes: number;
}

export interface GoogleUserProfile {
  email: string;
  name: string;
  picture?: string;
}

export type SyncStatus = 'idle' | 'saving-local' | 'syncing' | 'synced' | 'offline' | 'error' | 'conflict';
