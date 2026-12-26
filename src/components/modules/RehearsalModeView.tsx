import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  Gauge,
  Globe,
  MessageSquarePlus,
  Pause,
  Play,
  RotateCcw,
  Save,
} from 'lucide-react';
import { getLangDisplayName, useT } from '../../i18n/translations';
import { usePlayStore } from '../../store/usePlayStore';
import type { LanguageCode } from '../../types/play';
import {
  computeDetailedSceneDuration,
  formatDuration,
  PACE_WPM,
  type TheatricalPace,
} from '../../utils/analytics';

export function RehearsalModeView() {
  const { t } = useT();
  const play = usePlayStore((s) => s.plays.find((p) => p.id === s.activePlayId));
  const activeSceneId = usePlayStore((s) => s.activeSceneId);
  const setActiveScene = usePlayStore((s) => s.setActiveScene);
  const recordRehearsalTime = usePlayStore((s) => s.recordRehearsalTime);
  const addNote = usePlayStore((s) => s.addNote);

  // Theatrical duration estimator pace (word count + diction style, or synced to teleprompter speed)
  const [pace, setPace] = useState<TheatricalPace | 'teleprompter'>('natural');
  const [readLang, setReadLang] = useState<LanguageCode>('ca');

  // Stopwatch state
  const [running, setRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [totalSessionSec, setTotalSessionSec] = useState(0);

  // Actor line hiding (memorization)
  const [hiddenCharIds, setHiddenCharIds] = useState<string[]>([]);
  const [revealedBlockIds, setRevealedBlockIds] = useState<Set<string>>(new Set());

  // Auto-scroll teleprompter
  const [autoScroll, setAutoScroll] = useState(false);
  const [scrollSpeed, setScrollSpeed] = useState(1.2);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [scrollablePx, setScrollablePx] = useState(0);

  // Quick director note
  const [quickNoteText, setQuickNoteText] = useState('');
  const [quickNoteBlockId, setQuickNoteBlockId] = useState<string | undefined>(undefined);

  const flatScenes = useMemo(
    () => (play ? play.acts.flatMap((a) => a.scenes.map((sc) => ({ act: a, scene: sc }))) : []),
    [play]
  );

  const currentIdx = Math.max(
    0,
    flatScenes.findIndex((item) => item.scene.id === activeSceneId)
  );
  const currentItem = flatScenes[currentIdx];

  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => {
      setElapsedSec((e) => e + 1);
      setTotalSessionSec((tot) => tot + 1);
    }, 1000);
    return () => window.clearInterval(t);
  }, [running]);

  useEffect(() => {
    if (!autoScroll) return;
    let rafId = 0;
    let accum = 0;
    const step = () => {
      if (scrollContainerRef.current) {
        accum += scrollSpeed * 0.55;
        if (accum >= 1) {
          const px = Math.floor(accum);
          scrollContainerRef.current.scrollTop += px;
          accum -= px;
        }
      }
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [autoScroll, scrollSpeed]);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const measure = () => setScrollablePx(Math.max(0, el.scrollHeight - el.clientHeight));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [activeSceneId, readLang, play?.typography.fontSize, hiddenCharIds.length]);

  if (!play || !currentItem) return null;
  const { act, scene } = currentItem;

  const isTeleprompterSynced = pace === 'teleprompter';
  const basePace: TheatricalPace = isTeleprompterSynced ? 'natural' : pace;
  const rawSceneEstimate = computeDetailedSceneDuration(scene, basePace);
  // Teleprompter scrolls ~scrollSpeed * 0.55 px/frame at 60fps (~scrollSpeed * 33 px/s)
  const pxPerSecond = Math.max(1, scrollSpeed * 0.55 * 60);
  const teleprompterSceneSeconds =
    scrollablePx > 0
      ? Math.max(1, Math.round(scrollablePx / pxPerSecond))
      : Math.max(1, Math.round(rawSceneEstimate.totalSeconds * (1.2 / Math.max(0.2, scrollSpeed))));
  const scaleFactor =
    isTeleprompterSynced && rawSceneEstimate.totalSeconds > 0
      ? teleprompterSceneSeconds / rawSceneEstimate.totalSeconds
      : 1;
  const sceneEstimate = isTeleprompterSynced
    ? {
        ...rawSceneEstimate,
        dialogueSeconds: Math.round(rawSceneEstimate.dialogueSeconds * scaleFactor),
        turnsSeconds: Math.round(rawSceneEstimate.turnsSeconds * scaleFactor),
        stageSeconds: Math.round(rawSceneEstimate.stageSeconds * scaleFactor),
        totalSeconds: teleprompterSceneSeconds,
      }
    : rawSceneEstimate;
  const fullPlayEstimateSeconds = flatScenes.reduce((sum, item) => {
    const base = computeDetailedSceneDuration(item.scene, basePace).totalSeconds;
    return sum + (isTeleprompterSynced ? Math.round(base * scaleFactor) : base);
  }, 0);

  const toggleHideChar = (charId: string) => {
    setHiddenCharIds((prev) =>
      prev.includes(charId) ? prev.filter((id) => id !== charId) : [...prev, charId]
    );
    setRevealedBlockIds(new Set());
  };

  const toggleRevealBlock = (blockId: string) => {
    setRevealedBlockIds((prev) => {
      const next = new Set(prev);
      if (next.has(blockId)) next.delete(blockId);
      else next.add(blockId);
      return next;
    });
  };

  const handleSaveTimer = () => {
    if (elapsedSec > 0) {
      recordRehearsalTime(scene.id, elapsedSec);
      setElapsedSec(0);
      setRunning(false);
    }
  };

  const handleQuickNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickNoteText.trim()) return;
    addNote({
      sceneId: scene.id,
      blockId: quickNoteBlockId,
      category: 'direccio',
      title: 'Nota d’assaig',
      body: quickNoteText.trim(),
    });
    setQuickNoteText('');
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--bg-app)] lg:flex-row">
      {/* Left Control Column */}
      <aside className="flex max-h-[45vh] w-full shrink-0 flex-col gap-3 overflow-y-auto border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-3 lg:max-h-none lg:w-80 lg:border-r lg:border-b-0 lg:p-4">
        <div>
          <span className="text-[10px] font-bold tracking-widest text-[var(--accent)] uppercase">{t.rehearsalBadge}</span>
          <h2 className="mt-0.5 text-base font-bold text-[var(--text-primary)]">{scene.title}</h2>
          <p className="text-xs text-[var(--text-muted)]">{act.title}</p>
        </div>

        {/* Scene Navigator */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={currentIdx <= 0}
            onClick={() => {
              setElapsedSec(0);
              setActiveScene(flatScenes[currentIdx - 1].scene.id);
            }}
            className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2.5 py-1.5 text-xs disabled:opacity-35"
          >
            <ChevronLeft className="h-3.5 w-3.5" /> {t.rehearsalPrev}
          </button>
          <span className="text-xs text-[var(--text-muted)]">
            {t.rehearsalSceneOf} {currentIdx + 1} / {flatScenes.length}
          </span>
          <button
            type="button"
            disabled={currentIdx >= flatScenes.length - 1}
            onClick={() => {
              setElapsedSec(0);
              setActiveScene(flatScenes[currentIdx + 1].scene.id);
            }}
            className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2.5 py-1.5 text-xs disabled:opacity-35"
          >
            {t.rehearsalNext} <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* 1. Theatrical Duration Calculator + Real Stopwatch */}
        <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
              <Gauge className="h-3.5 w-3.5 text-[var(--accent)]" />
              {t.rehearsalEstimator}
            </span>
            <span className="font-mono text-sm font-bold text-[var(--accent)]">
              ~{formatDuration(sceneEstimate.totalSeconds)}
            </span>
          </div>

          <select
            value={pace}
            onChange={(e) => setPace(e.target.value as TheatricalPace | 'teleprompter')}
            aria-label="Ritme i tipus de dicció teatral"
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 py-1 text-[11px] text-[var(--text-primary)]"
          >
            {(Object.keys(PACE_WPM) as TheatricalPace[]).map((k) => (
              <option key={k} value={k}>
                {PACE_WPM[k].label}
              </option>
            ))}
            <option value="teleprompter">
              {t.rehearsalSyncTeleprompter} ({scrollSpeed.toFixed(1)}×)
            </option>
          </select>

          <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-[var(--bg-app)] p-2 text-center text-[10px]">
            <div>
              <div className="text-[var(--text-muted)]">{t.rehearsalDialogue}</div>
              <div className="font-bold text-[var(--text-primary)]">{formatDuration(sceneEstimate.dialogueSeconds)}</div>
              <div className="text-[var(--text-muted)]">{sceneEstimate.spokenWords} par.</div>
            </div>
            <div>
              <div className="text-[var(--text-muted)]">{t.rehearsalTurns}</div>
              <div className="font-bold text-[var(--text-primary)]">+{sceneEstimate.turnsSeconds}s</div>
              <div className="text-[var(--text-muted)]">{sceneEstimate.interventionCount} rèpl.</div>
            </div>
            <div>
              <div className="text-[var(--text-muted)]">{t.rehearsalStage}</div>
              <div className="font-bold text-[var(--text-primary)]">+{sceneEstimate.stageSeconds}s</div>
              <div className="text-[var(--text-muted)]">{sceneEstimate.pauseBeats} silencis</div>
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
            <span>{t.rehearsalFullPlay}</span>
            <strong className="text-[var(--text-primary)]">~{formatDuration(fullPlayEstimateSeconds)}</strong>
          </div>

          {/* Real Stopwatch */}
          <div className="border-t border-[var(--border-subtle)] pt-2.5">
            <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
              <span className="flex items-center gap-1 font-semibold uppercase">
                <Clock className="h-3.5 w-3.5 text-[var(--accent)]" /> {t.rehearsalStopwatch}
              </span>
              <span>{t.rehearsalSession} {formatDuration(totalSessionSec)}</span>
            </div>
            <div className="my-1.5 text-center font-mono text-2xl font-bold text-[var(--text-primary)]">
              {formatDuration(elapsedSec)}
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setRunning((r) => !r)}
                className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-[var(--accent)] py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
              >
                {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {running ? t.rehearsalPause : t.rehearsalStart}
              </button>
              <button
                type="button"
                onClick={() => {
                  setRunning(false);
                  setElapsedSec(0);
                }}
                title="Reiniciar"
                className="rounded-lg border border-[var(--border-subtle)] p-1.5 text-[var(--text-secondary)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleSaveTimer}
                title="Desar temps real d’aquesta escena"
                className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 text-xs font-semibold text-emerald-300"
              >
                <Save className="h-3.5 w-3.5" />
              </button>
            </div>
            {scene.rehearsalHistory.length > 0 && (
              <div className="mt-2 text-center text-[11px] text-[var(--text-muted)]">
                {t.rehearsalLastSaved}{' '}
                <strong className="text-emerald-400">
                  {formatDuration(scene.rehearsalHistory[0].actualSeconds)}
                </strong>
              </div>
            )}
          </div>
        </div>

        {/* 2. Teleprompter + Language + Actor Line Hiding */}
        <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3.5 text-xs">
          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className="font-semibold text-[var(--text-primary)]">{t.rehearsalTeleprompter}</span>
              <button
                type="button"
                onClick={() => setAutoScroll((a) => !a)}
                className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                  autoScroll ? 'bg-[var(--accent)] text-white' : 'bg-[var(--bg-app)] text-[var(--text-secondary)]'
                }`}
              >
                {autoScroll ? t.rehearsalActive : t.rehearsalStopped}
              </button>
            </div>
            <input
              type="range"
              min={0.4}
              max={3.5}
              step={0.2}
              value={scrollSpeed}
              onChange={(e) => setScrollSpeed(Number(e.target.value))}
              className="w-full accent-[var(--accent)]"
            />
            <div className="mt-0.5 flex justify-between text-[10px] text-[var(--text-muted)]">
              <span>{t.rehearsalSlow}</span>
              <span>{t.rehearsalSpeed} {scrollSpeed.toFixed(1)}×</span>
              <span>{t.rehearsalFast}</span>
            </div>
          </div>

          <div className="border-t border-[var(--border-subtle)] pt-2">
            <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-[var(--text-secondary)]">
              <Globe className="h-3.5 w-3.5 text-[var(--accent)]" />
              {t.rehearsalReadingLang}
            </label>
            <select
              value={readLang}
              onChange={(e) => setReadLang(e.target.value as LanguageCode)}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 py-1 text-[11px] text-[var(--text-primary)]"
            >
              <option value="ca">
                {t.langNameCa} ({play.language === 'ca' ? t.langOriginalSuffix : t.langTranslationSuffix})
              </option>
              <option value="es">
                {t.langNameEs} ({play.language === 'es' ? t.langOriginalSuffix : t.langTranslationSuffix})
              </option>
              <option value="en">
                {t.langNameEn} ({play.language === 'en' ? t.langOriginalSuffix : t.langTranslationSuffix})
              </option>
            </select>
          </div>

          <div className="border-t border-[var(--border-subtle)] pt-2">
            <div className="mb-1.5 font-semibold text-[var(--text-primary)]">{t.rehearsalHideLines}</div>
            <div className="flex flex-wrap gap-1.5">
              {play.characters.map((ch) => {
                const isHidden = hiddenCharIds.includes(ch.id);
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => toggleHideChar(ch.id)}
                    className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] ${
                      isHidden
                        ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {isHidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                    {ch.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 3. Quick Director Note */}
        <form
          onSubmit={handleQuickNote}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3.5 text-xs"
        >
          <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
            <MessageSquarePlus className="h-3.5 w-3.5 text-[var(--accent)]" />
            {t.rehearsalQuickNote}
          </div>
          <textarea
            rows={2}
            value={quickNoteText}
            onChange={(e) => setQuickNoteText(e.target.value)}
            placeholder={t.rehearsalQuickNotePlaceholder}
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] p-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
          />
          <button
            type="submit"
            className="mt-2 w-full rounded-lg bg-[var(--accent)] py-1.5 font-semibold text-white hover:bg-[var(--accent-hover)]"
          >
            {t.rehearsalAnchorNote}
          </button>
        </form>
      </aside>

      {/* Main Clean Reading Script Surface */}
      <div ref={scrollContainerRef} className="flex-1 overflow-y-auto px-3 py-4 sm:px-8 sm:py-10">
        <div className="script-paper mx-auto max-w-3xl rounded-2xl px-4 py-6 sm:px-12 sm:py-12">
          <div className="mb-6 flex items-center justify-between border-b border-[var(--paper-border)] pb-2 text-xs font-bold tracking-widest uppercase opacity-60">
            <span>
              {play.title} · {act.title} · {scene.title}
            </span>
            <span>{getLangDisplayName(readLang, t)}</span>
          </div>

          <div
            className="space-y-4"
            style={{
              fontFamily: play.typography.fontFamily,
              fontSize: `${play.typography.fontSize + 2}px`,
              lineHeight: 1.65,
            }}
          >
            {scene.blocks.map((b) => {
              const isHidden = Boolean(
                b.characterId && hiddenCharIds.includes(b.characterId) && !revealedBlockIds.has(b.id)
              );
              const displayedText =
                readLang === 'ca' ? b.text : play.translations?.[readLang]?.[b.id] || b.text;

              if (b.type === 'act-heading' || b.type === 'scene-heading') {
                return (
                  <h3 key={b.id} className="pt-2 text-lg font-bold uppercase">
                    {displayedText}
                  </h3>
                );
              }
              if (b.type === 'stage-direction' || b.type === 'didascalia') {
                return (
                  <p key={b.id} className="pl-4 italic opacity-80">
                    {displayedText}
                  </p>
                );
              }
              return (
                <div
                  key={b.id}
                  onClick={() => {
                    if (b.characterId && hiddenCharIds.includes(b.characterId)) {
                      toggleRevealBlock(b.id);
                    } else {
                      setQuickNoteBlockId(b.id);
                    }
                  }}
                  title="Clic per seleccionar o revelar la rèplica"
                  className={`grid cursor-pointer grid-cols-[max-content_1fr] gap-2.5 rounded-lg px-2 py-1.5 transition-colors ${
                    quickNoteBlockId === b.id ? 'bg-amber-400/15' : 'hover:bg-black/5'
                  }`}
                >
                  <div className="font-bold uppercase">
                    {b.characterName}
                    {play.typography.characterSeparator}
                  </div>
                  <div>
                    {isHidden ? (
                      <span className="inline-block rounded bg-black/15 px-3 py-0.5 text-sm italic select-none">
                        {t.rehearsalHiddenLine}
                      </span>
                    ) : (
                      <span>
                        {displayedText.split(/(\([^)]+\)|\[[^\]]+\])/g).map((part, idx) =>
                          (part.startsWith('(') && part.endsWith(')')) ||
                          (part.startsWith('[') && part.endsWith(']')) ? (
                            <em key={idx} className="italic opacity-80">
                              {part}
                            </em>
                          ) : (
                            <span key={idx}>{part}</span>
                          )
                        )}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
