import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  CheckCircle2,
  Eye,
  FileDown,
  Focus,
  GripVertical,
  Italic,
  Languages,
  Mic,
  MicOff,
  Moon,
  PanelLeft,
  PanelRight,
  Plus,
  Redo2,
  Search,
  Sparkles,
  Timer,
  Underline,
  Undo2,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { getLangDisplayName, useT } from '../../i18n/translations';
import { usePlayStore } from '../../store/usePlayStore';
import type { BlockType } from '../../types/play';
import { estimateSceneSeconds, formatDuration, getPlayWordCount, getSceneWordCount } from '../../utils/analytics';
import { exportPlayAsTemplate } from '../../utils/exporters';
import { detectDialoguesInPlay } from '../../utils/importers';
import { lintPlayOrthotypography } from '../../utils/orthotypography';
import { translateSceneBlocks, type TargetTranslationLang } from '../../utils/translation';
import { StructureSidebar } from '../sidebar/StructureSidebar';
import { SceneNotesSidebar } from './SceneNotesSidebar';
import { ScriptBlockRow } from './ScriptBlockRow';

interface SpeechRecognitionEventLike {
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function ScriptEditorView() {
  const { t, lang } = useT();
  const play = usePlayStore((s) => s.plays.find((p) => p.id === s.activePlayId));
  const activeSceneId = usePlayStore((s) => s.activeSceneId);
  const highlightedBlockId = usePlayStore((s) => s.highlightedBlockId);
  const settings = usePlayStore((s) => s.settings);
  const updateSettings = usePlayStore((s) => s.updateSettings);
  const updateActivePlay = usePlayStore((s) => s.updateActivePlay);
  const addBlockAfter = usePlayStore((s) => s.addBlockAfter);
  const updateBlock = usePlayStore((s) => s.updateBlock);
  const deleteBlock = usePlayStore((s) => s.deleteBlock);
  const discardBlock = usePlayStore((s) => s.discardBlock);
  const reorderBlocksInScene = usePlayStore((s) => s.reorderBlocksInScene);
  const addCharacter = usePlayStore((s) => s.addCharacter);
  const setTranslationForBlock = usePlayStore((s) => s.setTranslationForBlock);
  const setTranslationsBulk = usePlayStore((s) => s.setTranslationsBulk);
  const undo = usePlayStore((s) => s.undo);
  const redo = usePlayStore((s) => s.redo);
  const undoStackLen = usePlayStore((s) => s.undoStack.length);
  const redoStackLen = usePlayStore((s) => s.redoStack.length);
  const showToast = usePlayStore((s) => s.showToast);

  const [activeBlockId, setActiveBlockId] = useState<string | null>(null);
  const [draggingBlockId, setDraggingBlockId] = useState<string | null>(null);
  const [draftNoteBlockId, setDraftNoteBlockId] = useState<string | null>(null);
  const blockSensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));
  const [viewMode, setViewMode] = useState<'write' | 'preview'>('write');
  const [zoom, setZoom] = useState(100);
  const [typewriterMode, setTypewriterMode] = useState(false);
  const [mobilePanel, setMobilePanel] = useState<'structure' | 'notes' | null>(null);

  // Panels
  const [showFind, setShowFind] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [showOrtho, setShowOrtho] = useState(false);

  // Bilingual translation
  const [bilingualLang, setBilingualLang] = useState<TargetTranslationLang | null>(null);
  const [translating, setTranslating] = useState(false);

  // Voice dictation (Speech-to-Text)
  const [isDictating, setIsDictating] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  // Pomodoro writing timer
  const [pomodoroRunning, setPomodoroRunning] = useState(false);
  const [pomodoroLeft, setPomodoroLeft] = useState(settings.pomodoroMinutes * 60);

  useEffect(() => {
    if (!pomodoroRunning) return;
    const id = setInterval(() => {
      setPomodoroLeft((prev) => {
        if (prev <= 1) {
          setPomodoroRunning(false);
          showToast('Sessió Pomodoro d’escriptura completada! Fes una pausa breu.');
          return settings.pomodoroMinutes * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [pomodoroRunning, settings.pomodoroMinutes, showToast]);

  // Global keyboard shortcuts Undo/Redo & Find
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setShowFind((v) => !v);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        if (document.activeElement?.tagName !== 'TEXTAREA' && document.activeElement?.tagName !== 'INPUT') {
          e.preventDefault();
          undo();
        }
      } else if (
        (e.ctrlKey || e.metaKey) &&
        (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))
      ) {
        if (document.activeElement?.tagName !== 'TEXTAREA' && document.activeElement?.tagName !== 'INPUT') {
          e.preventDefault();
          redo();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);

  const located = useMemo(() => {
    if (!play) return null;
    for (const act of play.acts) {
      for (const scene of act.scenes) {
        if (scene.id === activeSceneId) return { act, scene };
      }
    }
    const firstAct = play.acts[0];
    const firstScene = firstAct?.scenes[0];
    return firstAct && firstScene ? { act: firstAct, scene: firstScene } : null;
  }, [play, activeSceneId]);

  const orthoIssues = useMemo(() => {
    if (!play || !showOrtho) return [];
    return lintPlayOrthotypography(play);
  }, [play, showOrtho]);

  if (!play || !located) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-[var(--text-secondary)]">
        Crea o selecciona una obra per començar a escriure.
      </div>
    );
  }

  const { act, scene } = located;
  const activeBlock = scene.blocks.find((b) => b.id === activeBlockId) || scene.blocks[0];
  const totalWords = getPlayWordCount(play);
  const sceneWords = getSceneWordCount(scene);
  const todayKey = new Date().toISOString().slice(0, 10);
  const todayWords = play.dailyWordLog?.[todayKey] || 0;
  const goalPct = Math.min(100, Math.round((todayWords / Math.max(1, play.writingGoalWordsPerDay || 500)) * 100));

  const toggleDictation = () => {
    if (isDictating) {
      recognitionRef.current?.stop();
      setIsDictating(false);
      return;
    }
    const Ctor =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike }).webkitSpeechRecognition;
    if (!Ctor) {
      showToast('El dictat per veu requereix Google Chrome amb suport de Web Speech Recognition.');
      return;
    }
    const rec = new Ctor();
    rec.lang = play.language === 'ca' ? 'ca-ES' : play.language === 'es' ? 'es-ES' : 'en-US';
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (ev) => {
      const last = ev.results[ev.results.length - 1];
      const transcript = last?.[0]?.transcript?.trim();
      if (!transcript) return;
      const targetBlock = scene.blocks.find((b) => b.id === activeBlockId) || scene.blocks[scene.blocks.length - 1];
      if (targetBlock) {
        updateBlock(scene.id, targetBlock.id, {
          text: targetBlock.text ? `${targetBlock.text} ${transcript}` : transcript,
        });
      }
    };
    rec.onerror = () => setIsDictating(false);
    rec.onend = () => setIsDictating(false);
    rec.start();
    recognitionRef.current = rec;
    setIsDictating(true);
    showToast('Dictat oral actiu: parla al micròfon...');
  };

  const handleTranslateScene = async (lang: TargetTranslationLang) => {
    setBilingualLang(lang);
    setTranslating(true);
    try {
      const res = await translateSceneBlocks(scene.blocks, play.language, lang, settings);
      setTranslationsBulk(lang, res.translations);
      showToast(`Escena traduïda a ${lang === 'es' ? 'castellà' : 'anglès'} (${res.engineUsed})`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error durant la traducció');
    } finally {
      setTranslating(false);
    }
  };

  const handleReplaceAllInScene = () => {
    if (!findQuery) return;
    const escaped = findQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'gi');
    let replaced = 0;
    updateActivePlay((p) => {
      for (const a of p.acts) {
        const sc = a.scenes.find((s) => s.id === scene.id);
        if (!sc) continue;
        for (const b of sc.blocks) {
          if (regex.test(b.text)) {
            b.text = b.text.replace(regex, replaceQuery);
            replaced += 1;
          }
        }
      }
      return p;
    });
    showToast(`Reemplaçat en ${replaced} blocs d’aquesta escena.`);
  };

  const updateTypography = (patch: Partial<typeof play.typography>) => {
    updateActivePlay((p) => {
      p.typography = { ...p.typography, ...patch };
      return p;
    }, false);
  };

  return (
    <div className="relative flex min-h-0 flex-1 overflow-hidden">
      {/* Desktop Left Sidebar */}
      <div className="hidden lg:flex">
        <StructureSidebar />
      </div>

      {/* Mobile Left Drawer (Estructura) */}
      {mobilePanel === 'structure' && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="flex h-full max-w-[85vw] flex-col bg-[var(--bg-sidebar)] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3 py-2">
              <span className="text-xs font-bold text-[var(--text-primary)]">Estructura</span>
              <button
                type="button"
                onClick={() => setMobilePanel(null)}
                className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-panel-hover)]"
                aria-label="Tancar estructura"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex min-h-0 flex-1 overflow-hidden">
              <StructureSidebar />
            </div>
          </div>
          <button
            type="button"
            aria-label="Tancar panell"
            onClick={() => setMobilePanel(null)}
            className="flex-1 bg-black/50"
          />
        </div>
      )}

      {/* Center Manuscript Area */}
      <div className="flex min-w-0 flex-1 flex-col bg-[var(--bg-app)]">
        {/* Breadcrumb + Toolbar Row 1 */}
        <div className="no-print border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-2.5 py-2 sm:px-4">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
            <div className="flex min-w-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMobilePanel('structure')}
                className="flex shrink-0 items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-primary)] lg:hidden"
              >
                <PanelLeft className="h-3.5 w-3.5 text-[var(--accent)]" />
                <span>{t.tabStructure}</span>
              </button>
              <div className="truncate">
                <span className="hidden sm:inline">{play.title} · </span>
                <span className="hidden md:inline">{act.title} · </span>
                <span className="font-semibold text-[var(--accent)]">{scene.title}</span>
              </div>
            </div>
            <div className="flex items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => setMobilePanel('notes')}
                className="flex shrink-0 items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-primary)] lg:hidden"
              >
                <PanelRight className="h-3.5 w-3.5 text-[var(--accent)]" />
                <span>{t.tabNotes}</span>
              </button>
              <button
                type="button"
                onClick={() => setPomodoroRunning((r) => !r)}
                className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] ${
                  pomodoroRunning ? 'bg-[var(--accent)] text-white' : 'bg-[var(--bg-panel)] text-[var(--text-secondary)]'
                }`}
                title="Temporitzador Pomodoro d’escriptura"
              >
                <Timer className="h-3 w-3" />
                {formatDuration(pomodoroLeft)}
              </button>
              <span className="hidden sm:inline" title={`Objectiu diari: ${todayWords}/${play.writingGoalWordsPerDay} paraules`}>
                Avui: <strong className="text-[var(--text-primary)]">{todayWords}</strong>/{play.writingGoalWordsPerDay} par. ({goalPct}%)
              </span>
            </div>
          </div>

          {/* Formatting Row */}
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={activeBlock?.type || 'dialogue'}
              onChange={(e) => activeBlock && updateBlock(scene.id, activeBlock.id, { type: e.target.value as BlockType })}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)]"
              title="Estil del bloc actiu (dreceres Ctrl+1 a Ctrl+6)"
            >
              <option value="act-heading">{t.blockAct}</option>
              <option value="scene-heading">{t.blockScene}</option>
              <option value="stage-direction">{t.blockStageDir}</option>
              <option value="dialogue">{t.blockDialogue}</option>
              <option value="aside">{t.blockAside}</option>
              <option value="didascalia">{t.blockDidascalia}</option>
            </select>

            <select
              value={play.typography.fontFamily}
              onChange={(e) => updateTypography({ fontFamily: e.target.value })}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2 py-1 text-xs text-[var(--text-primary)]"
            >
              <option value='Georgia, "Times New Roman", serif'>Georgia (Editorial)</option>
              <option value='"Times New Roman", Times, Georgia, serif'>Times New Roman (Clàssic)</option>
              <option value='Garamond, "EB Garamond", Georgia, serif'>Garamond (Literari)</option>
              <option value='Calibri, "Carlito", Arial, sans-serif'>Calibri (Net)</option>
              <option value='Arial, Helvetica, sans-serif'>Arial (Clàssic)</option>
              <option value='"Courier New", Courier, monospace'>Courier (Guió)</option>
              <option value='Inter, system-ui, sans-serif'>Inter (Modern)</option>
            </select>

            <select
              value={play.typography.fontSize}
              onChange={(e) => updateTypography({ fontSize: Number(e.target.value) })}
              className="w-16 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2 py-1 text-xs text-[var(--text-primary)]"
              title="Mida de lletra"
            >
              {[12, 13, 14, 15, 16, 18].map((s) => (
                <option key={s} value={s}>{s} px</option>
              ))}
            </select>

            <select
              value={play.typography.lineHeight}
              onChange={(e) => updateTypography({ lineHeight: Number(e.target.value) })}
              className="w-16 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2 py-1 text-xs text-[var(--text-primary)]"
              title="Interlineat"
            >
              {[1.25, 1.35, 1.45, 1.6, 1.8].map((lh) => (
                <option key={lh} value={lh}>{lh}</option>
              ))}
            </select>

            <select
              value={play.typography.formatPreset}
              onChange={(e) => updateTypography({ formatPreset: e.target.value as 'european' | 'anglo' })}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2 py-1 text-xs text-[var(--text-primary)]"
              title="Convenció teatral"
            >
              <option value="european">Format Europeu (NOM:)</option>
              <option value="anglo">Format Anglosaxó</option>
            </select>

            <div className="mx-1 h-4 w-px bg-[var(--border-subtle)]" />

            <button
              type="button"
              onClick={() => activeBlock && updateBlock(scene.id, activeBlock.id, { bold: !activeBlock.bold })}
              className={`rounded p-1.5 ${activeBlock?.bold ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-panel-hover)]'}`}
              title="Negreta"
            >
              <Bold className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => activeBlock && updateBlock(scene.id, activeBlock.id, { italic: !activeBlock.italic })}
              className={`rounded p-1.5 ${activeBlock?.italic ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-panel-hover)]'}`}
              title="Cursiva"
            >
              <Italic className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => activeBlock && updateBlock(scene.id, activeBlock.id, { underline: !activeBlock.underline })}
              className={`rounded p-1.5 ${activeBlock?.underline ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-panel-hover)]'}`}
              title="Subratllat"
            >
              <Underline className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => activeBlock && updateBlock(scene.id, activeBlock.id, { uppercase: !activeBlock.uppercase })}
              className={`rounded px-1.5 py-1 text-[11px] font-bold ${activeBlock?.uppercase ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-panel-hover)]'}`}
              title="Majúscules (AA)"
            >
              AA
            </button>

            <button
              type="button"
              onClick={() => {
                if (!activeBlock) return;
                if (activeBlock.type === 'dialogue' || activeBlock.type === 'aside') {
                  const nextText = activeBlock.text ? `${activeBlock.text.trimEnd()} ()` : '()';
                  updateBlock(scene.id, activeBlock.id, { text: nextText });
                } else {
                  updateBlock(scene.id, activeBlock.id, { type: 'didascalia' });
                }
              }}
              className="rounded border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2 py-1 text-[11px] italic text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)]"
              title="Inserir didascàlia en cursiva dins del diàleg (o convertir bloc a didascàlia)"
            >
              +(Didascàlia)
            </button>

            <div className="mx-1 h-4 w-px bg-[var(--border-subtle)]" />

            {(['left', 'center', 'right'] as const).map((al) => {
              const Icon = al === 'left' ? AlignLeft : al === 'center' ? AlignCenter : AlignRight;
              return (
                <button
                  key={al}
                  type="button"
                  onClick={() => activeBlock && updateBlock(scene.id, activeBlock.id, { align: al })}
                  className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-panel-hover)]"
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              );
            })}
          </div>

          {/* Editorial Tools Row 2 */}
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {/* Prominent Undo / Redo Buttons */}
            <div className="flex items-center overflow-hidden rounded-lg border border-[var(--border-strong)] bg-[var(--bg-panel)]">
              <button
                type="button"
                onClick={undo}
                disabled={undoStackLen === 0}
                title="Desfer l’última acció (Ctrl+Z)"
                className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)] disabled:opacity-35"
              >
                <Undo2 className="h-3.5 w-3.5 text-[var(--accent)]" />
                <span>{t.editorUndo}</span>
                {undoStackLen > 0 && (
                  <span className="rounded bg-[var(--accent-soft)] px-1 text-[10px] text-[var(--accent)]">
                    {undoStackLen}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={redo}
                disabled={redoStackLen === 0}
                title="Refer l’acció desfeta (Ctrl+Y / Ctrl+Shift+Z)"
                className="flex items-center gap-1 border-l border-[var(--border-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)] disabled:opacity-35"
              >
                <Redo2 className="h-3.5 w-3.5 text-[var(--accent)]" />
                <span>{t.editorRedo}</span>
                {redoStackLen > 0 && (
                  <span className="rounded bg-[var(--accent-soft)] px-1 text-[10px] text-[var(--accent)]">
                    {redoStackLen}
                  </span>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowFind((v) => !v)}
              className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs ${
                showFind
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Search className="h-3.5 w-3.5" />
              Cercar
            </button>

            <button
              type="button"
              onClick={() => setShowOrtho((v) => !v)}
              className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs ${
                showOrtho
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Revisió ortotipogràfica
            </button>

            <div className="flex items-center overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)]">
              {(['ca', 'es', 'en'] as const)
                .filter((code) => code !== lang)
                .map((targetCode, idx) => (
                  <button
                    key={targetCode}
                    type="button"
                    onClick={() => setBilingualLang(bilingualLang === targetCode ? null : targetCode)}
                    className={`flex items-center gap-1 px-2.5 py-1 text-xs ${
                      idx > 0 ? 'border-l border-[var(--border-subtle)]' : ''
                    } ${
                      bilingualLang === targetCode
                        ? 'bg-[var(--accent)] text-white'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                    title={`${t.bilingualTitle} ${getLangDisplayName(lang, t)} ↔ ${getLangDisplayName(targetCode, t)}`}
                  >
                    {idx === 0 && <Languages className="h-3.5 w-3.5" />}
                    {lang.toUpperCase()} ↔ {targetCode.toUpperCase()}
                  </button>
                ))}
            </div>

            <button
              type="button"
              onClick={toggleDictation}
              className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs ${
                isDictating
                  ? 'border-rose-500 bg-rose-500/20 text-rose-300'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
              title="Dictar diàlegs per veu"
            >
              {isDictating ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
              {isDictating ? t.editorStopDictate : t.editorDictate}
            </button>

            <button
              type="button"
              onClick={() => setTypewriterMode((v) => !v)}
              className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs ${
                typewriterMode
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
              title="Mode màquina d’escriure (atenua els blocs inactius)"
            >
              <Focus className="h-3.5 w-3.5" />
              {t.editorFocus}
            </button>

            <button
              type="button"
              onClick={() => {
                const res = detectDialoguesInPlay(play);
                if (res.convertedCount === 0) {
                  showToast('No s’han trobat nous diàlegs per convertir (ex. B: Text o NOM: Text).');
                  return;
                }
                const newChars = res.play.characters.length - play.characters.length;
                updateActivePlay(() => res.play);
                showToast(
                  `S’han convertit ${res.convertedCount} rèpliques${newChars > 0 ? ` i s’han creat ${newChars} personatges` : ''}.`
                );
              }}
              title="Detecta rèpliques (ex. NOM: Text, B: Text) i expandeix abreviatures com Bernat (B)"
              className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2.5 py-1 text-xs text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)]"
            >
              <Wand2 className="h-3.5 w-3.5 text-[var(--accent)]" />
              {t.editorDetectDialogues}
            </button>

            <button
              type="button"
              onClick={() => exportPlayAsTemplate(play)}
              className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2.5 py-1 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <FileDown className="h-3.5 w-3.5" />
              {t.editorTemplate}
            </button>

            <button
              type="button"
              onClick={() => updateSettings({ paperDark: !settings.paperDark })}
              title="Paper clar / paper fosc"
              className={`rounded-lg border p-1 ${
                settings.paperDark
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--text-secondary)]'
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
            </button>

            <div className="ml-auto flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-1.5 py-0.5 text-xs text-[var(--text-secondary)]">
              <button type="button" onClick={() => setZoom((z) => Math.max(75, z - 10))} className="p-0.5 hover:text-[var(--text-primary)]">
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="w-10 text-center text-[11px]">{zoom}%</span>
              <button type="button" onClick={() => setZoom((z) => Math.min(140, z + 10))} className="p-0.5 hover:text-[var(--text-primary)]">
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Find & Replace Drawer */}
          {showFind && (
            <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-panel)] p-2 text-xs">
              <input
                type="search"
                value={findQuery}
                onChange={(e) => setFindQuery(e.target.value)}
                placeholder="Cercar en aquesta escena..."
                className="rounded border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 py-1 text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              />
              <input
                type="text"
                value={replaceQuery}
                onChange={(e) => setReplaceQuery(e.target.value)}
                placeholder="Reemplaçar per..."
                className="rounded border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 py-1 text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              />
              <button
                type="button"
                onClick={handleReplaceAllInScene}
                className="rounded bg-[var(--accent)] px-2.5 py-1 font-medium text-white hover:bg-[var(--accent-hover)]"
              >
                Reemplaçar tot
              </button>
              <button type="button" onClick={() => setShowFind(false)} className="ml-auto p-1 text-[var(--text-muted)]">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Bilingual Action Banner */}
          {bilingualLang && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-3 py-1.5 text-xs">
              <span className="font-medium text-[var(--text-primary)]">
                {t.bilingualTitle} <strong>{getLangDisplayName(play.language, t)}</strong> ↔{' '}
                <strong>{getLangDisplayName(bilingualLang, t)}</strong>
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={translating}
                  onClick={() => handleTranslateScene(bilingualLang)}
                  className="flex items-center gap-1 rounded-md bg-[var(--accent)] px-2.5 py-1 font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {translating ? t.bilingualTranslating : t.bilingualTranslateAll}
                </button>
                <button
                  type="button"
                  onClick={() => setBilingualLang(null)}
                  className="rounded p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Orthotypography Drawer */}
          {showOrtho && (
            <div className="mt-2 max-h-44 overflow-y-auto rounded-lg border border-[var(--border-strong)] bg-[var(--bg-panel)] p-2.5 text-xs">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="font-semibold text-[var(--text-primary)]">
                  Revisió ortotipogràfica ({orthoIssues.length} avisos a tota l’obra)
                </span>
                <button type="button" onClick={() => setShowOrtho(false)} className="text-[var(--text-muted)]">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              {orthoIssues.length === 0 ? (
                <p className="text-emerald-400">Cap incidència ortotipogràfica detectada! El manuscrit està impecable.</p>
              ) : (
                <div className="space-y-1.5">
                  {orthoIssues.map((iss) => (
                    <div
                      key={iss.id}
                      className="flex items-center justify-between gap-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 py-1.5"
                    >
                      <div className="min-w-0">
                        <span className="font-semibold text-amber-400">{iss.rule}</span>{' '}
                        <span className="text-[var(--text-muted)]">({iss.sceneTitle})</span> —{' '}
                        <span className="text-[var(--text-secondary)]">{iss.message}</span>
                      </div>
                      {iss.fix && (
                        <button
                          type="button"
                          onClick={() => updateBlock(iss.sceneId, iss.blockId, { text: iss.fix!.replacementText })}
                          className="shrink-0 rounded bg-[var(--accent)] px-2 py-0.5 text-[11px] font-medium text-white hover:bg-[var(--accent-hover)]"
                        >
                          {iss.fix.label}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Scrollable Paper Canvas */}
        <div className="flex-1 overflow-y-auto px-2.5 py-4 sm:px-6 sm:py-8">
          <div
            className={`script-paper mx-auto rounded-xl px-4 py-6 transition-all sm:px-14 sm:pt-11 sm:pb-16 ${
              settings.paperDark ? 'paper-dark' : ''
            } ${bilingualLang ? 'max-w-5xl' : 'max-w-[780px]'}`}
            style={{
              transform: zoom !== 100 ? `scale(${zoom / 100})` : undefined,
              transformOrigin: 'top center',
            }}
          >
            {/* Running Header like Appia Script */}
            <div className="mb-8 flex items-center justify-between border-b border-[var(--paper-border)] pb-2 text-[11px] tracking-widest uppercase opacity-55">
              <span>{play.title}</span>
              <span>
                {act.title} · {scene.title}
              </span>
            </div>

            {viewMode === 'preview' ? (
              /* Paginated Clean Read Preview */
              <div
                style={{
                  fontFamily: play.typography.fontFamily,
                  fontSize: `${play.typography.fontSize}px`,
                  lineHeight: play.typography.lineHeight,
                }}
                className="space-y-3"
              >
                {scene.blocks.map((b) => {
                  const cleanText = b.text.replace(/#(attrezzo|llum|so|vestuari|efectes)\b/gi, '').trim();
                  if (b.type === 'act-heading') {
                    return (
                      <h2 key={b.id} className="pt-2 text-lg font-bold tracking-wide uppercase">
                        {cleanText}
                      </h2>
                    );
                  }
                  if (b.type === 'scene-heading') {
                    return (
                      <h3 key={b.id} className="pt-1 text-base font-bold uppercase">
                        {cleanText}
                      </h3>
                    );
                  }
                  if (b.type === 'stage-direction' || b.type === 'didascalia') {
                    return (
                      <p key={b.id} className="pl-5 italic opacity-85">
                        {cleanText}
                      </p>
                    );
                  }
                  const parts = cleanText.split(/(\([^)]+\)|\[[^\]]+\])/g);
                  return (
                    <div
                      key={b.id}
                      className={
                        play.typography.formatPreset === 'european'
                          ? 'grid grid-cols-[max-content_1fr] gap-2'
                          : 'mx-auto max-w-md'
                      }
                    >
                      <div
                        className={`font-bold uppercase ${
                          play.typography.formatPreset === 'anglo' ? 'text-center' : ''
                        }`}
                      >
                        {b.characterName}
                        {play.typography.formatPreset === 'european' ? play.typography.characterSeparator : ''}
                      </div>
                      <div>
                        {b.type === 'aside' && <em className="mr-1 opacity-75">(Apart)</em>}
                        {parts.map((part, idx) =>
                          (part.startsWith('(') && part.endsWith(')')) ||
                          (part.startsWith('[') && part.endsWith(']')) ? (
                            <em key={idx} className="italic opacity-85">
                              {part}
                            </em>
                          ) : (
                            <span key={idx}>{part}</span>
                          )
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* Interactive Structured Theatrical Editor with Drag-and-Drop Block Reordering */
              <DndContext
                sensors={blockSensors}
                collisionDetection={closestCenter}
                onDragStart={(ev: DragStartEvent) => setDraggingBlockId(String(ev.active.id))}
                onDragEnd={(ev: DragEndEvent) => {
                  setDraggingBlockId(null);
                  const { active, over } = ev;
                  if (!over || active.id === over.id) return;
                  const fromIdx = scene.blocks.findIndex((b) => b.id === String(active.id));
                  const toIdx = scene.blocks.findIndex((b) => b.id === String(over.id));
                  if (fromIdx !== -1 && toIdx !== -1) {
                    reorderBlocksInScene(scene.id, fromIdx, toIdx);
                  }
                }}
                onDragCancel={() => setDraggingBlockId(null)}
              >
                <SortableContext items={scene.blocks.map((b) => b.id)} strategy={verticalListSortingStrategy}>
                  <div className="space-y-1.5">
                    {scene.blocks.map((block, bIdx) => {
                      const noteCount = play.notes.filter((n) => n.blockId === block.id).length;
                      const matchFind = Boolean(
                        findQuery.trim() && block.text.toLowerCase().includes(findQuery.trim().toLowerCase())
                      );
                      return (
                        <ScriptBlockRow
                          key={block.id}
                          block={block}
                          blockIndex={bIdx}
                          totalBlocks={scene.blocks.length}
                          sceneId={scene.id}
                          typography={play.typography}
                          characters={play.characters}
                          noteCount={noteCount}
                          isHighlighted={highlightedBlockId === block.id || matchFind}
                          isActive={activeBlock?.id === block.id}
                          typewriterMode={typewriterMode}
                          showTranslationCol={Boolean(bilingualLang)}
                          translationText={bilingualLang ? play.translations?.[bilingualLang]?.[block.id] || '' : ''}
                          onTranslationChange={(txt) => bilingualLang && setTranslationForBlock(bilingualLang, block.id, txt)}
                          onFocusBlock={() => setActiveBlockId(block.id)}
                          onUpdate={(patch) => updateBlock(scene.id, block.id, patch)}
                          onMoveStep={(dir) => reorderBlocksInScene(scene.id, bIdx, bIdx + dir)}
                          onAddAfter={(nextType, ch) => {
                            const createdId = addBlockAfter(scene.id, block.id, nextType, ch);
                            setActiveBlockId(createdId);
                            setTimeout(() => {
                              const el = document.querySelector(`[data-block-id="${createdId}"] textarea, [data-block-id="${createdId}"] input`) as HTMLElement | null;
                              el?.focus();
                            }, 30);
                          }}
                          onDelete={() => deleteBlock(scene.id, block.id)}
                          onDiscard={() => discardBlock(scene.id, block.id)}
                          onAddNoteForBlock={() => setDraftNoteBlockId(block.id)}
                          onAutoCreateCharacter={(name) => addCharacter(name)}
                        />
                      );
                    })}

                    {/* Quick Add Block Footer (all block categories including Acte & Escena) */}
                    <div className="no-print mt-8 flex flex-wrap items-center gap-2 border-t border-dashed border-[var(--paper-border)] pt-4 opacity-75 hover:opacity-100">
                      <button
                        type="button"
                        onClick={() => {
                          const id = addBlockAfter(scene.id, scene.blocks[scene.blocks.length - 1]?.id || null, 'act-heading');
                          updateBlock(scene.id, id, { text: act.title.toUpperCase() });
                          setActiveBlockId(id);
                          setTimeout(() => {
                            const el = document.querySelector(`[data-block-id="${id}"] textarea`) as HTMLElement | null;
                            el?.focus();
                          }, 30);
                        }}
                        className="flex items-center gap-1 rounded-md border border-current/25 px-2.5 py-1 text-xs font-bold uppercase hover:bg-black/5"
                      >
                        <Plus className="h-3 w-3" /> Acte
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const id = addBlockAfter(scene.id, scene.blocks[scene.blocks.length - 1]?.id || null, 'scene-heading');
                          updateBlock(scene.id, id, { text: scene.title.toUpperCase() });
                          setActiveBlockId(id);
                          setTimeout(() => {
                            const el = document.querySelector(`[data-block-id="${id}"] textarea`) as HTMLElement | null;
                            el?.focus();
                          }, 30);
                        }}
                        className="flex items-center gap-1 rounded-md border border-current/25 px-2.5 py-1 text-xs font-bold uppercase hover:bg-black/5"
                      >
                        <Plus className="h-3 w-3" /> Escena
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const id = addBlockAfter(scene.id, scene.blocks[scene.blocks.length - 1]?.id || null, 'dialogue');
                          setActiveBlockId(id);
                        }}
                        className="flex items-center gap-1 rounded-md border border-current/25 px-2.5 py-1 text-xs font-medium hover:bg-black/5"
                      >
                        <Plus className="h-3 w-3" /> Rèplica
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const id = addBlockAfter(scene.id, scene.blocks[scene.blocks.length - 1]?.id || null, 'stage-direction');
                          setActiveBlockId(id);
                        }}
                        className="flex items-center gap-1 rounded-md border border-current/25 px-2.5 py-1 text-xs italic hover:bg-black/5"
                      >
                        <Plus className="h-3 w-3" /> Acotació
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const id = addBlockAfter(scene.id, scene.blocks[scene.blocks.length - 1]?.id || null, 'didascalia');
                          setActiveBlockId(id);
                        }}
                        className="flex items-center gap-1 rounded-md border border-current/25 px-2.5 py-1 text-xs italic hover:bg-black/5"
                      >
                        <Plus className="h-3 w-3" /> Didascàlia
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const id = addBlockAfter(scene.id, scene.blocks[scene.blocks.length - 1]?.id || null, 'aside');
                          setActiveBlockId(id);
                        }}
                        className="flex items-center gap-1 rounded-md border border-current/25 px-2.5 py-1 text-xs hover:bg-black/5"
                      >
                        <Plus className="h-3 w-3" /> Apart
                      </button>
                    </div>
                  </div>
                </SortableContext>

                <DragOverlay>
                  {(() => {
                    const dragged = draggingBlockId ? scene.blocks.find((b) => b.id === draggingBlockId) : null;
                    if (!dragged) return null;
                    return (
                      <div className="flex items-center gap-2 rounded-lg border-2 border-[var(--accent)] bg-[var(--paper-bg)] px-3 py-2 text-xs text-[var(--paper-text)] shadow-2xl">
                        <GripVertical className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                        <span className="truncate font-semibold">
                          {dragged.characterName ? `${dragged.characterName}: ` : ''}
                          {dragged.text || `[${dragged.type}]`}
                        </span>
                      </div>
                    );
                  })()}
                </DragOverlay>
              </DndContext>
            )}
          </div>
        </div>

        {/* Bottom Status Bar (Appia style) */}
        <div className="no-print flex min-h-9 shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-3 py-1.5 text-[11px] text-[var(--text-muted)] sm:px-4 sm:text-xs">
          <div className="flex items-center gap-3 sm:gap-4">
            <span>
              <strong className="text-[var(--text-primary)]">{totalWords}</strong> {t.editorWordsShort} ({sceneWords} {t.editorSceneWords})
            </span>
            <span className="hidden sm:inline">{t.editorEstDuration} ~{formatDuration(estimateSceneSeconds(scene))}</span>
          </div>

          <div className="flex shrink-0 items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('write')}
              className={`whitespace-nowrap rounded-md px-2.5 py-0.5 text-[11px] font-medium ${
                viewMode === 'write' ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              {t.editorWriteMode}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('preview')}
              className={`flex items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-0.5 text-[11px] font-medium ${
                viewMode === 'preview' ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              <Eye className="h-3 w-3 shrink-0" />
              {t.editorPreviewMode}
            </button>
          </div>
        </div>
      </div>

      {/* Desktop Right Contextual Scene Notes Panel */}
      <div className="hidden lg:flex">
        <SceneNotesSidebar
          sceneId={scene.id}
          activeBlockId={activeBlock?.id || null}
          draftNoteForBlockId={draftNoteBlockId}
          onClearDraftBlock={() => setDraftNoteBlockId(null)}
        />
      </div>

      {/* Mobile Right Drawer (Notes d'escena) */}
      {mobilePanel === 'notes' && (
        <div className="fixed inset-0 z-40 flex justify-end lg:hidden">
          <button
            type="button"
            aria-label="Tancar panell"
            onClick={() => setMobilePanel(null)}
            className="flex-1 bg-black/50"
          />
          <div className="flex h-full max-w-[85vw] flex-col bg-[var(--bg-sidebar)] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3 py-2">
              <span className="text-xs font-bold text-[var(--text-primary)]">Notes d’escena</span>
              <button
                type="button"
                onClick={() => setMobilePanel(null)}
                className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-panel-hover)]"
                aria-label="Tancar notes"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex min-h-0 flex-1 overflow-hidden">
              <SceneNotesSidebar
                sceneId={scene.id}
                activeBlockId={activeBlock?.id || null}
                draftNoteForBlockId={draftNoteBlockId}
                onClearDraftBlock={() => setDraftNoteBlockId(null)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
