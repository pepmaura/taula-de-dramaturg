import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Cpu,
  Eye,
  EyeOff,
  Gauge,
  Globe,
  Loader2,
  MessageSquarePlus,
  Pause,
  Play,
  RotateCcw,
  Save,
  Sparkles,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  checkCatalanTtsServer,
  fetchNeuralAudioUrl,
  getVoicesForLanguage,
  hasBrowserSpeechSynthesis,
  NEURAL_VOICES,
  preloadSceneAudio,
  resolveCharacterVoiceId,
  speakWithBrowserTTS,
  stopBrowserSpeech,
  type PreloadedSceneResult,
  type TtsEngineMode,
  type TtsHealthInfo,
} from '../../services/ttsService';
import { usePlayStore } from '../../store/usePlayStore';
import type { LanguageCode } from '../../types/play';
import {
  computeDetailedSceneDuration,
  formatDuration,
  PACE_WPM,
  type TheatricalPace,
} from '../../utils/analytics';

export function RehearsalModeView() {
  const play = usePlayStore((s) => s.plays.find((p) => p.id === s.activePlayId));
  const settings = usePlayStore((s) => s.settings);
  const activeSceneId = usePlayStore((s) => s.activeSceneId);
  const setActiveScene = usePlayStore((s) => s.setActiveScene);
  const recordRehearsalTime = usePlayStore((s) => s.recordRehearsalTime);
  const updateCharacter = usePlayStore((s) => s.updateCharacter);
  const addNote = usePlayStore((s) => s.addNote);
  const showToast = usePlayStore((s) => s.showToast);

  // Theatrical duration estimator pace
  const [pace, setPace] = useState<TheatricalPace>('natural');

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

  // Multi-engine TTS state (Local Piper / Edge when local, Gemini 3.8 TTS or Browser Web Speech publicly)
  const [health, setHealth] = useState<TtsHealthInfo | null>(null);
  const [ttsEngine, setTtsEngine] = useState<TtsEngineMode>(() =>
    settings.geminiApiKey.trim() ? 'gemini' : 'browser'
  );
  const [readLang, setReadLang] = useState<LanguageCode>('ca');
  const [speedPct, setSpeedPct] = useState(0);
  const [turnGapMs, setTurnGapMs] = useState(350); // Realistic theatrical pause between lines
  const [readStageDirections, setReadStageDirections] = useState(false);
  const [narratorVoiceId, setNarratorVoiceId] = useState('ca-oriol');

  const [preloading, setPreloading] = useState(false);
  const [preloadedScene, setPreloadedScene] = useState<{
    signature: string;
    result: PreloadedSceneResult;
  } | null>(null);

  const [isSpeaking, setIsSpeaking] = useState(false);
  const [previewingVoiceId, setPreviewingVoiceId] = useState<string | null>(null);
  const [speakingBlockId, setSpeakingBlockId] = useState<string | null>(null);
  const [muteHiddenCharsInTTS, setMuteHiddenCharsInTTS] = useState(true);

  const speakCancelledRef = useRef(false);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const createdUrlsRef = useRef<string[]>([]);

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
    checkCatalanTtsServer().then((info) => {
      setHealth(info);
      if (info.ok && info.piperReady) {
        setTtsEngine('piper');
      } else if (info.ok && info.edgeReady) {
        setTtsEngine('edge');
      } else if (settings.geminiApiKey.trim()) {
        setTtsEngine('gemini');
      } else {
        setTtsEngine('browser');
      }
    });
  }, [settings.geminiApiKey]);

  useEffect(() => {
    const langVoices = getVoicesForLanguage(readLang);
    if (langVoices.length > 0 && !langVoices.some((v) => v.id === narratorVoiceId)) {
      setNarratorVoiceId(langVoices[langVoices.length - 1].id);
    }
    if (readLang !== 'ca' && ttsEngine === 'piper') {
      setTtsEngine(health?.edgeReady ? 'edge' : settings.geminiApiKey.trim() ? 'gemini' : 'browser');
    }
  }, [readLang, narratorVoiceId, ttsEngine, health?.edgeReady, settings.geminiApiKey]);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setElapsedSec((s) => s + 1);
      setTotalSessionSec((s) => s + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [running]);

  useEffect(() => {
    if (!autoScroll) return;
    const id = setInterval(() => {
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop += scrollSpeed;
      }
    }, 45);
    return () => clearInterval(id);
  }, [autoScroll, scrollSpeed]);

  useEffect(() => {
    return () => {
      speakCancelledRef.current = true;
      stopBrowserSpeech();
      if (activeAudioRef.current) {
        activeAudioRef.current.pause();
        activeAudioRef.current = null;
      }
      for (const u of createdUrlsRef.current) URL.revokeObjectURL(u);
      createdUrlsRef.current = [];
    };
  }, []);

  if (!play || !currentItem) return null;
  const { act, scene } = currentItem;
  const voicesForLang = getVoicesForLanguage(readLang);

  // Detailed Theatrical Duration Estimator (Scene + Full Play)
  const sceneEstimate = computeDetailedSceneDuration(scene, pace);
  const fullPlayEstimateSeconds = flatScenes.reduce(
    (sum, item) => sum + computeDetailedSceneDuration(item.scene, pace).totalSeconds,
    0
  );

  const getSpokenTextForBlock = (blockId: string, originalText: string): string => {
    const raw =
      readLang === 'ca'
        ? originalText
        : play.translations?.[readLang]?.[blockId] || originalText;
    return raw
      .replace(/#(attrezzo|llum|so|vestuari|efectes)\b/gi, '')
      .replace(/\([^)]*\)|\[[^\]]*\]/g, '')
      .trim();
  };

  const buildQueue = () => {
    const queue: Array<{
      blockId: string;
      text: string;
      voiceId: string;
      isMutedActor: boolean;
    }> = [];
    for (const b of scene.blocks) {
      if (b.type === 'act-heading' || b.type === 'scene-heading') continue;
      if ((b.type === 'stage-direction' || b.type === 'didascalia') && !readStageDirections) continue;

      const spoken = getSpokenTextForBlock(b.id, b.text);
      if (!spoken) continue;

      let voiceId = narratorVoiceId;
      let isMutedActor = false;
      if (b.type === 'dialogue' || b.type === 'aside') {
        const charIdx = play.characters.findIndex(
          (c) => c.id === b.characterId || c.name.toUpperCase() === b.characterName?.toUpperCase()
        );
        const charObj = charIdx >= 0 ? play.characters[charIdx] : undefined;
        voiceId = resolveCharacterVoiceId(charObj, Math.max(0, charIdx), readLang);
        isMutedActor = Boolean(muteHiddenCharsInTTS && charObj && hiddenCharIds.includes(charObj.id));
      }
      queue.push({ blockId: b.id, text: spoken, voiceId, isMutedActor });
    }
    return queue;
  };

  const currentSignature = JSON.stringify({
    sceneId: scene.id,
    engine: ttsEngine,
    lang: readLang,
    speedPct,
    readStageDirections,
    narratorVoiceId,
    charVoices: play.characters.map((c) => c.voiceConfig?.voiceURI || ''),
    blocksHash: scene.blocks.map((b) => `${b.id}:${b.text.length}`).join('|'),
  });

  const isScenePreloaded = preloadedScene?.signature === currentSignature;

  const stopTTS = () => {
    speakCancelledRef.current = true;
    stopBrowserSpeech();
    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      activeAudioRef.current.currentTime = 0;
      activeAudioRef.current = null;
    }
    setIsSpeaking(false);
    setSpeakingBlockId(null);
    setPreviewingVoiceId(null);
  };

  const playAudioUrl = (url: string): Promise<void> => {
    return new Promise((resolve) => {
      if (speakCancelledRef.current) {
        resolve();
        return;
      }
      const audio = new Audio(url);
      activeAudioRef.current = audio;
      audio.onended = () => resolve();
      audio.onerror = () => resolve();
      audio.play().catch(() => resolve());
    });
  };

  const previewVoice = async (voiceId: string) => {
    stopTTS();
    speakCancelledRef.current = false;
    const opt = NEURAL_VOICES.find((v) => v.id === voiceId) || NEURAL_VOICES[0];
    setPreviewingVoiceId(voiceId);
    try {
      if (ttsEngine === 'browser') {
        if (!hasBrowserSpeechSynthesis()) {
          throw new Error('Aquest navegador no té disponible la síntesi de veu integrada.');
        }
        await speakWithBrowserTTS(opt.sampleText, opt.id, readLang, speedPct);
      } else {
        const url = await fetchNeuralAudioUrl(
          opt.sampleText,
          opt.id,
          speedPct,
          ttsEngine,
          settings.geminiApiKey
        );
        createdUrlsRef.current.push(url);
        await playAudioUrl(url);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error en provar la veu');
    } finally {
      setPreviewingVoiceId(null);
    }
  };

  const ensurePreloadedScene = async (): Promise<PreloadedSceneResult | null> => {
    if (preloadedScene && preloadedScene.signature === currentSignature) {
      return preloadedScene.result;
    }
    const queue = buildQueue();
    const toSynth = queue.filter((q) => !q.isMutedActor);
    if (toSynth.length === 0) return null;

    setPreloading(true);
    try {
      const t0 = performance.now();
      const result = await preloadSceneAudio(
        toSynth.map((q) => ({ blockId: q.blockId, text: q.text, voiceId: q.voiceId })),
        ttsEngine,
        speedPct,
        settings.geminiApiKey
      );
      for (const l of result.lines.values()) createdUrlsRef.current.push(l.url);
      setPreloadedScene({ signature: currentSignature, result });
      const elapsedMs = Math.round(performance.now() - t0);
      showToast(
        `Escena pre-carregada en ${(elapsedMs / 1000).toFixed(1)}s · Durada àudio: ${formatDuration(
          Math.round(result.totalDurationSeconds + (toSynth.length * turnGapMs) / 1000)
        )}`
      );
      return result;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error pre-carregant l’escena');
      return null;
    } finally {
      setPreloading(false);
    }
  };

  const startSeamlessSceneRead = async (startFromBlockId?: string) => {
    stopTTS();
    speakCancelledRef.current = false;

    const queue = buildQueue();
    if (queue.length === 0) {
      showToast('No hi ha rèpliques per llegir en aquesta escena.');
      return;
    }

    let startIndex = 0;
    if (startFromBlockId) {
      const found = queue.findIndex((q) => q.blockId === startFromBlockId);
      if (found >= 0) startIndex = found;
    }

    let loaded: PreloadedSceneResult | null = null;
    if (ttsEngine !== 'browser') {
      loaded = await ensurePreloadedScene();
      if (!loaded || speakCancelledRef.current) return;
    } else if (!hasBrowserSpeechSynthesis()) {
      showToast('Aquest navegador no disposa de síntesi de veu. Activa Gemini TTS a Configuració.');
      return;
    }

    setIsSpeaking(true);
    // Automatically start stopwatch alongside seamless playback to measure real timing!
    if (!startFromBlockId) {
      setElapsedSec(0);
      setRunning(true);
    }

    try {
      for (let i = startIndex; i < queue.length; i++) {
        if (speakCancelledRef.current) break;
        const item = queue[i];
        setSpeakingBlockId(item.blockId);

        const rowEl = document.querySelector(`[data-rehearsal-block="${item.blockId}"]`);
        rowEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });

        if (item.isMutedActor) {
          const waitMs = Math.max(2000, Math.min(7000, item.text.length * 55));
          await new Promise((r) => setTimeout(r, waitMs));
          continue;
        }

        if (ttsEngine === 'browser') {
          await speakWithBrowserTTS(item.text, item.voiceId, readLang, speedPct);
        } else {
          const audioEntry = loaded?.lines.get(item.blockId);
          if (audioEntry?.url) {
            await playAudioUrl(audioEntry.url);
          }
        }

        // Exact theatrical breathing gap between turns
        if (!speakCancelledRef.current && i < queue.length - 1 && turnGapMs > 0) {
          await new Promise((r) => setTimeout(r, turnGapMs));
        }
      }
    } finally {
      setIsSpeaking(false);
      setSpeakingBlockId(null);
      setRunning(false);
    }
  };

  const toggleHideChar = (charId: string) => {
    setHiddenCharIds((prev) => (prev.includes(charId) ? prev.filter((id) => id !== charId) : [...prev, charId]));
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
    if (elapsedSec < 2) return;
    recordRehearsalTime(scene.id, elapsedSec, `Assaig (${act.title})`);
    showToast(`Temps real desat per a «${scene.title}»: ${formatDuration(elapsedSec)}`);
    setElapsedSec(0);
    setRunning(false);
  };

  const handleQuickDirectorNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickNoteText.trim()) return;
    addNote({
      sceneId: scene.id,
      blockId: quickNoteBlockId,
      category: 'direccio',
      title: `Nota d’assaig (${formatDuration(elapsedSec)})`,
      body: quickNoteText.trim(),
    });
    setQuickNoteText('');
    setQuickNoteBlockId(undefined);
    showToast('Nota de direcció ancorada al quadern!');
  };

  const preloadedAudioTotal = isScenePreloaded
    ? Math.round(
        (preloadedScene?.result.totalDurationSeconds || 0) +
          ((preloadedScene?.result.lines.size || 0) * turnGapMs) / 1000
      )
    : null;

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden bg-[var(--bg-app)]">
      {/* Left Rehearsal Control Panel */}
      <aside className="flex w-92 shrink-0 flex-col gap-3.5 overflow-y-auto border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-4">
        <div>
          <span className="text-[10px] font-bold tracking-widest text-[var(--accent)] uppercase">MODE ASSAIG</span>
          <h2 className="mt-0.5 text-base font-bold text-[var(--text-primary)]">{scene.title}</h2>
          <p className="text-xs text-[var(--text-muted)]">{act.title}</p>
        </div>

        {/* Scene Navigator */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={currentIdx <= 0}
            onClick={() => {
              stopTTS();
              setElapsedSec(0);
              setActiveScene(flatScenes[currentIdx - 1].scene.id);
            }}
            className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2.5 py-1.5 text-xs disabled:opacity-35"
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Anterior
          </button>
          <span className="text-xs text-[var(--text-muted)]">
            Escena {currentIdx + 1} / {flatScenes.length}
          </span>
          <button
            type="button"
            disabled={currentIdx >= flatScenes.length - 1}
            onClick={() => {
              stopTTS();
              setElapsedSec(0);
              setActiveScene(flatScenes[currentIdx + 1].scene.id);
            }}
            className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2.5 py-1.5 text-xs disabled:opacity-35"
          >
            Següent <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* 1. Theatrical Duration Calculator + Real Stopwatch */}
        <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
              <Gauge className="h-3.5 w-3.5 text-[var(--accent)]" />
              Estimador de durada teatral
            </span>
            <span className="font-mono text-sm font-bold text-[var(--accent)]">
              ~{formatDuration(sceneEstimate.totalSeconds)}
            </span>
          </div>

          <select
            value={pace}
            onChange={(e) => setPace(e.target.value as TheatricalPace)}
            aria-label="Ritme teatral estimat"
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 py-1 text-[11px] text-[var(--text-primary)]"
          >
            {(Object.keys(PACE_WPM) as TheatricalPace[]).map((k) => (
              <option key={k} value={k}>
                {PACE_WPM[k].label}
              </option>
            ))}
          </select>

          <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-[var(--bg-app)] p-2 text-center text-[10px]">
            <div>
              <div className="text-[var(--text-muted)]">Diàleg</div>
              <div className="font-bold text-[var(--text-primary)]">{formatDuration(sceneEstimate.dialogueSeconds)}</div>
              <div className="text-[var(--text-muted)]">{sceneEstimate.spokenWords} par.</div>
            </div>
            <div>
              <div className="text-[var(--text-muted)]">Intervencions</div>
              <div className="font-bold text-[var(--text-primary)]">+{sceneEstimate.turnsSeconds}s</div>
              <div className="text-[var(--text-muted)]">{sceneEstimate.interventionCount} rèpl.</div>
            </div>
            <div>
              <div className="text-[var(--text-muted)]">Acot./Pauses</div>
              <div className="font-bold text-[var(--text-primary)]">+{sceneEstimate.stageSeconds}s</div>
              <div className="text-[var(--text-muted)]">{sceneEstimate.pauseBeats} silencis</div>
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
            <span>Obra sencera estimada:</span>
            <strong className="text-[var(--text-primary)]">~{formatDuration(fullPlayEstimateSeconds)}</strong>
          </div>

          {/* Real Stopwatch */}
          <div className="border-t border-[var(--border-subtle)] pt-2.5">
            <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
              <span className="flex items-center gap-1 font-semibold uppercase">
                <Clock className="h-3.5 w-3.5 text-[var(--accent)]" /> Cronòmetre real
              </span>
              <span>Sessió: {formatDuration(totalSessionSec)}</span>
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
                {running ? 'Pausar' : 'Iniciar'}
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
                Últim temps real guardat:{' '}
                <strong className="text-emerald-400">
                  {formatDuration(scene.rehearsalHistory[0].actualSeconds)}
                </strong>
              </div>
            )}
          </div>
        </div>

        {/* 2. Multi-Engine Theatrical TTS (Local Piper/Edge + Gemini 3.8 TTS + Browser Web Speech) */}
        <div className="space-y-2.5 rounded-xl border border-[var(--accent)]/40 bg-[var(--bg-panel)] p-3.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-[var(--text-primary)]">Lectura d’escena amb veus</span>
            <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
              {ttsEngine === 'piper'
                ? 'Piper local ✓'
                : ttsEngine === 'edge'
                  ? 'Edge neural ✓'
                  : ttsEngine === 'gemini'
                    ? 'Gemini 3.8 TTS ✓'
                    : 'Navegador ✓'}
            </span>
          </div>

          {/* Engine selector (adapts cleanly to local desktop vs public web PWA) */}
          <div className="grid grid-cols-2 gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] p-0.5 text-[11px]">
            {health?.ok && (
              <>
                <button
                  type="button"
                  disabled={!health.piperReady || readLang !== 'ca'}
                  onClick={() => {
                    stopTTS();
                    setTtsEngine('piper');
                  }}
                  className={`flex items-center justify-center gap-1 rounded-md py-1 font-semibold disabled:opacity-40 ${
                    ttsEngine === 'piper' ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-secondary)]'
                  }`}
                  title="Models catalans locals de la UPC (Ona i Pau) — 100 % offline i molt ràpid"
                >
                  <Cpu className="h-3 w-3" /> Piper local
                </button>
                <button
                  type="button"
                  disabled={!health.edgeReady}
                  onClick={() => {
                    stopTTS();
                    setTtsEngine('edge');
                  }}
                  className={`flex items-center justify-center gap-1 rounded-md py-1 font-semibold disabled:opacity-40 ${
                    ttsEngine === 'edge' ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-secondary)]'
                  }`}
                  title="Veus d’estudi Microsoft Neural pre-carregades en paral·lel"
                >
                  <Zap className="h-3 w-3" /> Edge local
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                stopTTS();
                if (!settings.geminiApiKey.trim()) {
                  showToast('Afegeix la teva clau API gratuïta de Gemini a Configuració (⚙) per activar Gemini TTS.');
                  return;
                }
                setTtsEngine('gemini');
              }}
              className={`flex items-center justify-center gap-1 rounded-md py-1 font-semibold ${
                ttsEngine === 'gemini' ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-secondary)]'
              } ${!settings.geminiApiKey.trim() ? 'opacity-60' : ''}`}
              title="Veus neuronals Gemini 3.8 TTS en català, castellà i anglès (amb la teva clau API)"
            >
              <Sparkles className="h-3 w-3" /> Gemini TTS
            </button>
            <button
              type="button"
              onClick={() => {
                stopTTS();
                setTtsEngine('browser');
              }}
              className={`flex items-center justify-center gap-1 rounded-md py-1 font-semibold ${
                ttsEngine === 'browser' ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-secondary)]'
              }`}
              title="Veus natives del navegador (100 % gratuït i sense configuració)"
            >
              <Globe className="h-3 w-3" /> Navegador
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-0.5 block text-[10px] text-[var(--text-muted)] uppercase">Idioma</label>
              <select
                value={readLang}
                onChange={(e) => {
                  stopTTS();
                  setReadLang(e.target.value as LanguageCode);
                }}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 py-1 text-[11px] text-[var(--text-primary)]"
              >
                <option value="ca">Català</option>
                <option value="es">Castellà</option>
                <option value="en">Anglès</option>
              </select>
            </div>
            <div>
              <label className="mb-0.5 block text-[10px] text-[var(--text-muted)] uppercase">
                Pausa entre torns ({(turnGapMs / 1000).toFixed(2)}s)
              </label>
              <input
                type="range"
                min={0}
                max={1200}
                step={50}
                value={turnGapMs}
                onChange={(e) => setTurnGapMs(Number(e.target.value))}
                className="mt-1.5 w-full accent-[var(--accent)]"
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between text-[10px] text-[var(--text-muted)] uppercase">
              <span>Velocitat de locució</span>
              <span>{speedPct >= 0 ? `+${speedPct}%` : `${speedPct}%`}</span>
            </div>
            <input
              type="range"
              min={-20}
              max={30}
              step={5}
              value={speedPct}
              onChange={(e) => setSpeedPct(Number(e.target.value))}
              className="w-full accent-[var(--accent)]"
            />
          </div>

          {/* Preload + Seamless Play Button */}
          <div className="flex gap-1.5">
            <button
              type="button"
              disabled={preloading}
              onClick={() => (isSpeaking ? stopTTS() : startSeamlessSceneRead())}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 font-semibold disabled:opacity-60 ${
                isSpeaking
                  ? 'border border-rose-500/40 bg-rose-500/20 text-rose-300'
                  : 'bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)]'
              }`}
            >
              {preloading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Pre-carregant escena...
                </>
              ) : isSpeaking ? (
                <>
                  <VolumeX className="h-4 w-4" /> Aturar lectura
                </>
              ) : (
                <>
                  <Volume2 className="h-4 w-4" />{' '}
                  {ttsEngine === 'browser'
                    ? 'Llegir escena ara'
                    : isScenePreloaded
                      ? 'Reproduir del tirón (0 ms)'
                      : 'Pre-carregar i llegir escena'}
                </>
              )}
            </button>
          </div>

          {preloadedAudioTotal !== null && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-center text-[11px] text-emerald-300">
              Àudio llest sense talls · Durada exacta:{' '}
              <strong>{formatDuration(preloadedAudioTotal)}</strong>
            </div>
          )}

          {/* Per-character Voice Casting */}
          <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-2">
            <div className="text-[10px] font-semibold text-[var(--text-muted)] uppercase">
              Veus dels personatges
            </div>
            {play.characters.map((ch, idx) => {
              const currentVoice = resolveCharacterVoiceId(ch, idx, readLang);
              return (
                <div key={ch.id} className="flex items-center gap-1.5">
                  <span
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-[9px] font-bold text-white"
                    style={{ backgroundColor: ch.color }}
                    title={ch.name}
                  >
                    {ch.monogram}
                  </span>
                  <select
                    value={currentVoice}
                    onChange={(e) =>
                      updateCharacter(ch.id, {
                        voiceConfig: { ...ch.voiceConfig, voiceURI: e.target.value },
                      })
                    }
                    className="min-w-0 flex-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-input)] px-1.5 py-1 text-[11px] text-[var(--text-primary)]"
                  >
                    <optgroup label="Veus femenines">
                      {voicesForLang
                        .filter((v) => v.gender === 'female')
                        .map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.label}
                          </option>
                        ))}
                    </optgroup>
                    <optgroup label="Veus masculines">
                      {voicesForLang
                        .filter((v) => v.gender === 'male')
                        .map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.label}
                          </option>
                        ))}
                    </optgroup>
                  </select>
                  <button
                    type="button"
                    onClick={() => previewVoice(currentVoice)}
                    title={`Provar veu de ${ch.name}`}
                    className="rounded border border-[var(--border-subtle)] bg-[var(--bg-app)] p-1 text-[var(--accent)] hover:border-[var(--accent)]"
                  >
                    {previewingVoiceId === currentVoice ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Play className="h-3 w-3 fill-current" />
                    )}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="space-y-1 border-t border-[var(--border-subtle)] pt-2">
            <label className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={readStageDirections}
                onChange={(e) => setReadStageDirections(e.target.checked)}
              />
              Incloure acotacions a la lectura
            </label>
            <label className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={muteHiddenCharsInTTS}
                onChange={(e) => setMuteHiddenCharsInTTS(e.target.checked)}
              />
              Silenciar personatges ocults
            </label>
          </div>
        </div>

        {/* Teleprompter + Actor Line Hiding */}
        <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3.5 text-xs">
          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className="font-semibold text-[var(--text-primary)]">Auto-scroll (Teleprompter)</span>
              <button
                type="button"
                onClick={() => setAutoScroll((a) => !a)}
                className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                  autoScroll ? 'bg-[var(--accent)] text-white' : 'bg-[var(--bg-app)] text-[var(--text-secondary)]'
                }`}
              >
                {autoScroll ? 'Actiu' : 'Aturat'}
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
          </div>

          <div className="border-t border-[var(--border-subtle)] pt-2">
            <div className="mb-1.5 font-semibold text-[var(--text-primary)]">Ocultar rèpliques</div>
            <div className="flex flex-wrap gap-1.5">
              {play.characters.map((ch) => {
                const isHidden = hiddenCharIds.includes(ch.id);
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => toggleHideChar(ch.id)}
                    className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                      isHidden
                        ? 'bg-amber-500/25 text-amber-200 ring-1 ring-amber-400'
                        : 'bg-[var(--bg-app)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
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

        {/* Quick Director Notebook */}
        <form
          onSubmit={handleQuickDirectorNote}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3.5 text-xs"
        >
          <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
            <MessageSquarePlus className="h-3.5 w-3.5 text-[var(--accent)]" />
            Quadern de direcció ràpid
          </div>
          <textarea
            rows={2}
            value={quickNoteText}
            onChange={(e) => setQuickNoteText(e.target.value)}
            placeholder="Anota ritme, posició o correcció..."
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] p-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
          />
          <button
            type="submit"
            className="mt-2 w-full rounded-lg bg-[var(--accent)] py-1.5 font-semibold text-white hover:bg-[var(--accent-hover)]"
          >
            Ancorar nota
          </button>
        </form>
      </aside>

      {/* Main Clean Reading Script Surface */}
      <div ref={scrollContainerRef} className="flex-1 overflow-y-auto px-8 py-10">
        <div className="script-paper mx-auto max-w-3xl rounded-2xl px-12 py-12">
          <div className="mb-6 flex items-center justify-between border-b border-[var(--paper-border)] pb-2 text-xs font-bold tracking-widest uppercase opacity-60">
            <span>
              {play.title} · {act.title} · {scene.title}
            </span>
            <span>{readLang === 'ca' ? 'Català' : readLang === 'es' ? 'Castellà' : 'Anglès'}</span>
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
              const isCurrentlySpoken = speakingBlockId === b.id;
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
                  <p
                    key={b.id}
                    data-rehearsal-block={b.id}
                    onDoubleClick={() => startSeamlessSceneRead(b.id)}
                    className={`cursor-pointer rounded pl-4 italic opacity-80 ${
                      isCurrentlySpoken ? 'bg-violet-500/20 px-2 py-1 ring-1 ring-violet-500' : ''
                    }`}
                  >
                    {displayedText}
                  </p>
                );
              }
              return (
                <div
                  key={b.id}
                  data-rehearsal-block={b.id}
                  onClick={() => {
                    if (b.characterId && hiddenCharIds.includes(b.characterId)) {
                      toggleRevealBlock(b.id);
                    } else {
                      setQuickNoteBlockId(b.id);
                    }
                  }}
                  onDoubleClick={() => startSeamlessSceneRead(b.id)}
                  title="Clic per seleccionar · Doble clic per llegir des d’aquesta rèplica"
                  className={`grid cursor-pointer grid-cols-[max-content_1fr] gap-2.5 rounded-lg px-2 py-1.5 transition-colors ${
                    isCurrentlySpoken
                      ? 'bg-violet-500/20 ring-1 ring-violet-500'
                      : quickNoteBlockId === b.id
                        ? 'bg-amber-400/15'
                        : 'hover:bg-black/5'
                  }`}
                >
                  <div className="font-bold uppercase">
                    {b.characterName}
                    {play.typography.characterSeparator}
                  </div>
                  <div>
                    {isHidden ? (
                      <span className="inline-block rounded bg-black/15 px-3 py-0.5 text-sm italic select-none">
                        [Rèplica oculta — fes clic per revelar]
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
