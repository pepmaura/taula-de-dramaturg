import type { Character, LanguageCode } from '../types/play';

export type TtsEngineMode = 'piper' | 'edge' | 'gemini' | 'browser';

export interface NeuralVoiceOption {
  id: string;
  name: string;
  label: string;
  gender: 'female' | 'male';
  lang: LanguageCode;
  sampleText: string;
}

export const NEURAL_VOICES: NeuralVoiceOption[] = [
  // Català — Femenines
  {
    id: 'ca-joana',
    name: 'Joana / Ona',
    label: 'Joana / Ona · Femenina (Estàndard)',
    gender: 'female',
    lang: 'ca',
    sampleText: 'Hola, mentre el llum de treball cremi, aquest teatre continua obert.',
  },
  {
    id: 'ca-alba',
    name: 'Alba',
    label: 'Alba · Femenina (Pausada / madura)',
    gender: 'female',
    lang: 'ca',
    sampleText: 'Aquesta rèplica necessita una pausa llarga abans del silenci.',
  },
  {
    id: 'ca-laia',
    name: 'Laia',
    label: 'Laia · Femenina (Àgil / jove)',
    gender: 'female',
    lang: 'ca',
    sampleText: 'Pugeu el teló, que ja ha sonat el tercer avís!',
  },
  // Català — Masculines
  {
    id: 'ca-enric',
    name: 'Enric / Pau',
    label: 'Enric / Pau · Masculina (Estàndard)',
    gender: 'male',
    lang: 'ca',
    sampleText: 'L’ordre de tancament té data de divendres, no és una metàfora.',
  },
  {
    id: 'ca-oriol',
    name: 'Oriol',
    label: 'Oriol · Masculina (Pausada / greu)',
    gender: 'male',
    lang: 'ca',
    sampleText: 'Fa quaranta anys que trepitgem aquesta fusta i encara ressona.',
  },
  {
    id: 'ca-pau',
    name: 'Pau',
    label: 'Pau · Masculina (Àgil / viu)',
    gender: 'male',
    lang: 'ca',
    sampleText: 'Han vingut tots, fins i tot els de la tercera planta.',
  },
  // Castellà
  {
    id: 'es-elvira',
    name: 'Elvira',
    label: 'Elvira · Femenina (Castellà)',
    gender: 'female',
    lang: 'es',
    sampleText: 'Hola, soy Elvira. Que comience la lectura de la escena.',
  },
  {
    id: 'es-ximena',
    name: 'Ximena',
    label: 'Ximena · Femenina (Castellà)',
    gender: 'female',
    lang: 'es',
    sampleText: 'Hola, soy Ximena. Escuchemos el ritmo de este diálogo.',
  },
  {
    id: 'es-alvaro',
    name: 'Álvaro',
    label: 'Álvaro · Masculina (Castellà)',
    gender: 'male',
    lang: 'es',
    sampleText: 'Hola, soy Álvaro. Esta réplica marca el giro dramático.',
  },
  // Anglès
  {
    id: 'en-sonia',
    name: 'Sonia',
    label: 'Sonia · Female (English)',
    gender: 'female',
    lang: 'en',
    sampleText: 'Hello, I am Sonia. Let us read this scene together.',
  },
  {
    id: 'en-ryan',
    name: 'Ryan',
    label: 'Ryan · Male (English)',
    gender: 'male',
    lang: 'en',
    sampleText: 'Hello, I am Ryan. Raise the curtain and begin the play.',
  },
  {
    id: 'en-thomas',
    name: 'Thomas',
    label: 'Thomas · Male (English)',
    gender: 'male',
    lang: 'en',
    sampleText: 'Hello, I am Thomas. Mind the pause before the final line.',
  },
];

const LOCAL_TTS_ORIGIN = 'http://localhost:41735';

const GEMINI_VOICE_MAP: Record<string, { voice: string; styleHint: string }> = {
  'ca-joana': { voice: 'Kore', styleHint: 'natural, expressive Catalan theatrical female voice' },
  'ca-alba': { voice: 'Gacrux', styleHint: 'mature, calm, resonant Catalan theatrical female voice' },
  'ca-laia': { voice: 'Leda', styleHint: 'youthful, lively Catalan theatrical female voice' },
  'ca-enric': { voice: 'Orus', styleHint: 'firm, natural Catalan theatrical male voice' },
  'ca-oriol': { voice: 'Charon', styleHint: 'deep, thoughtful Catalan theatrical male voice' },
  'ca-pau': { voice: 'Puck', styleHint: 'energetic, agile Catalan theatrical male voice' },
  'es-elvira': { voice: 'Kore', styleHint: 'natural Spanish theatrical female voice' },
  'es-ximena': { voice: 'Aoede', styleHint: 'warm Spanish theatrical female voice' },
  'es-alvaro': { voice: 'Orus', styleHint: 'firm Spanish theatrical male voice' },
  'en-sonia': { voice: 'Kore', styleHint: 'clear English theatrical female voice' },
  'en-ryan': { voice: 'Orus', styleHint: 'natural English theatrical male voice' },
  'en-thomas': { voice: 'Charon', styleHint: 'deep English theatrical male voice' },
};

const BROWSER_PITCH_OFFSETS: Record<string, number> = {
  'ca-joana': 1.05,
  'ca-alba': 0.92,
  'ca-laia': 1.18,
  'ca-enric': 0.9,
  'ca-oriol': 0.78,
  'ca-pau': 1.0,
  'es-elvira': 1.05,
  'es-ximena': 1.14,
  'es-alvaro': 0.88,
  'en-sonia': 1.05,
  'en-ryan': 0.9,
  'en-thomas': 0.8,
};

export function canProbeLocalTtsServer(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    window.location.protocol === 'chrome-extension:'
  );
}

export function hasBrowserSpeechSynthesis(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

function resolveTtsBaseUrl(): string {
  if (
    typeof window !== 'undefined' &&
    (window.location.origin === 'http://localhost:41735' ||
      window.location.origin === 'http://127.0.0.1:41735')
  ) {
    return '';
  }
  return LOCAL_TTS_ORIGIN;
}

export interface TtsHealthInfo {
  ok: boolean;
  piperReady: boolean;
  edgeReady: boolean;
  browserReady: boolean;
}

export async function checkCatalanTtsServer(): Promise<TtsHealthInfo> {
  const browserReady = hasBrowserSpeechSynthesis();
  if (!canProbeLocalTtsServer()) {
    return { ok: false, piperReady: false, edgeReady: false, browserReady };
  }
  try {
    const res = await fetch(`${resolveTtsBaseUrl()}/api/tts/health`, {
      signal: AbortSignal.timeout(1500),
    });
    if (!res.ok) return { ok: false, piperReady: false, edgeReady: false, browserReady };
    const data = await res.json();
    return {
      ok: Boolean(data?.ok),
      piperReady: Boolean(data?.piperReady),
      edgeReady: Boolean(data?.edgeReady),
      browserReady,
    };
  } catch {
    return { ok: false, piperReady: false, edgeReady: false, browserReady };
  }
}

function estimateWavDurationSeconds(bytes: Uint8Array, fallbackText: string): number {
  if (bytes.length > 44) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const riff = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
    if (riff === 'RIFF') {
      const byteRate = view.getUint32(28, true);
      if (byteRate > 0) {
        return Math.max(0.4, (bytes.length - 44) / byteRate);
      }
    }
  }
  const words = fallbackText.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1.0, words / 2.4);
}

const geminiAudioCache = new Map<string, { url: string; duration: number }>();

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRetryAfterMs(errMsg: string): number {
  const m = errMsg.match(/retry in\s+([\d.]+)\s*s/i);
  if (m) {
    const secs = Number(m[1]);
    if (Number.isFinite(secs) && secs > 0) {
      return Math.min(65000, Math.ceil((secs + 1.5) * 1000));
    }
  }
  return 15000;
}

export async function fetchGeminiTtsAudio(
  text: string,
  voiceId: string,
  apiKey: string,
  speedPct = 0
): Promise<{ url: string; duration: number }> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    throw new Error('Cal configurar la teva clau API de Gemini a Configuració (⚙) per usar les veus Gemini TTS.');
  }

  const cacheKey = `${voiceId}|${speedPct}|${text.trim()}`;
  const cached = geminiAudioCache.get(cacheKey);
  if (cached) return cached;

  const mapped = GEMINI_VOICE_MAP[voiceId] || { voice: 'Kore', styleHint: 'natural theatrical delivery' };
  const paceHint =
    speedPct <= -10
      ? ', paced slowly and deliberately'
      : speedPct >= 15
        ? ', paced briskly and energetically'
        : '';

  const requestBody = JSON.stringify({
    model: 'gemini-3.8-flash-lite-tts',
    input: [
      {
        type: 'user_input',
        content: [
          {
            type: 'text',
            text,
            annotations: [
              {
                type: 'speech_metadata',
                style: `${mapped.styleHint}${paceHint}`,
              },
            ],
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [{ voice: mapped.voice }],
    },
  });

  const maxAttempts = 3;
  let res: Response | null = null;
  let lastErrorMsg = '';

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': cleanKey,
      },
      body: requestBody,
    });

    if (res.ok) break;

    const rawErr = await res.text();
    let msg = rawErr.slice(0, 200);
    try {
      const parsed = JSON.parse(rawErr);
      if (parsed?.error?.message) msg = parsed.error.message;
    } catch {
      // keep raw snippet
    }
    lastErrorMsg = `Error Gemini TTS (${res.status}): ${msg}`;

    if (res.status === 429 && attempt < maxAttempts) {
      await sleepMs(parseRetryAfterMs(msg));
      continue;
    }
    throw new Error(lastErrorMsg);
  }

  if (!res || !res.ok) {
    throw new Error(lastErrorMsg || 'Error Gemini TTS desconegut.');
  }

  const json = await res.json();
  let audioBase64 = '';
  let mimeType = 'audio/wav';

  if (Array.isArray(json?.steps)) {
    for (const step of json.steps) {
      if (step?.type === 'model_output' && Array.isArray(step.content)) {
        for (const part of step.content) {
          if (part?.type === 'audio' && typeof part.data === 'string') {
            audioBase64 = part.data;
            if (typeof part.mime_type === 'string') mimeType = part.mime_type;
          }
        }
      }
    }
  } else if (Array.isArray(json?.outputs)) {
    for (const out of json.outputs) {
      if (out?.type === 'audio' && typeof out.data === 'string') {
        audioBase64 = out.data;
        if (typeof out.mime_type === 'string') mimeType = out.mime_type;
      }
    }
  }

  if (!audioBase64) {
    throw new Error('Gemini TTS no ha retornat àudio per a aquesta rèplica.');
  }

  const bin = atob(audioBase64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const duration = estimateWavDurationSeconds(bytes, text);
  const url = URL.createObjectURL(new Blob([bytes], { type: mimeType }));
  const out = { url, duration };
  geminiAudioCache.set(cacheKey, out);
  return out;
}

export async function fetchNeuralAudioUrl(
  text: string,
  voiceId: string,
  speedPct = 0,
  engine: TtsEngineMode = 'piper',
  geminiApiKey = ''
): Promise<string> {
  if (engine === 'gemini') {
    const out = await fetchGeminiTtsAudio(text, voiceId, geminiApiKey, speedPct);
    return out.url;
  }

  const res = await fetch(`${resolveTtsBaseUrl()}/api/tts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, voiceId, speedPct, engine }),
  });

  if (!res.ok) {
    throw new Error(`Error del motor de veu (HTTP ${res.status})`);
  }

  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export function stopBrowserSpeech(): void {
  if (hasBrowserSpeechSynthesis()) {
    window.speechSynthesis.cancel();
  }
}

export function speakWithBrowserTTS(
  text: string,
  voiceId: string,
  lang: LanguageCode,
  speedPct = 0
): Promise<void> {
  return new Promise((resolve) => {
    if (!hasBrowserSpeechSynthesis()) {
      resolve();
      return;
    }

    const synth = window.speechSynthesis;
    const utter = new SpeechSynthesisUtterance(text);
    const targetLangPrefix = lang === 'ca' ? 'ca' : lang === 'es' ? 'es' : 'en';
    utter.lang = lang === 'ca' ? 'ca-ES' : lang === 'es' ? 'es-ES' : 'en-US';
    utter.rate = Math.max(0.65, Math.min(1.6, 1 + speedPct / 100));
    utter.pitch = BROWSER_PITCH_OFFSETS[voiceId] ?? 1.0;

    const voices = synth.getVoices();
    const matching = voices.filter((v) => v.lang.toLowerCase().startsWith(targetLangPrefix));
    if (matching.length > 0) {
      const opt = NEURAL_VOICES.find((v) => v.id === voiceId);
      const wantFemale = opt?.gender === 'female';
      const genderHint = matching.find((v) =>
        wantFemale
          ? /(female|monica|mónica|joana|alba|laia|paulina|helena|laura|elena|samantha|victoria|google español)/i.test(
              v.name
            )
          : /(male|jorge|enric|pau|diego|carlos|daniel|alex|thomas)/i.test(v.name)
      );
      utter.voice = genderHint || matching[0];
    }

    utter.onend = () => resolve();
    utter.onerror = () => resolve();
    synth.speak(utter);
  });
}

export interface PreloadedSceneLine {
  blockId: string;
  url: string;
  duration: number;
}

export interface PreloadedSceneResult {
  lines: Map<string, PreloadedSceneLine>;
  totalDurationSeconds: number;
  engineUsed: string;
}

function base64ToBlobUrl(b64: string, mime: string): string {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return URL.createObjectURL(new Blob([bytes], { type: mime }));
}

/**
 * Pre-generates ALL lines of a scene in parallel on the local server
 * so playback flows with ZERO loading gaps between lines and reports exact total duration.
 */
export async function preloadSceneAudio(
  items: Array<{ blockId: string; text: string; voiceId: string }>,
  engine: TtsEngineMode,
  speedPct = 0,
  geminiApiKey = ''
): Promise<PreloadedSceneResult> {
  if (engine === 'gemini') {
    const map = new Map<string, PreloadedSceneLine>();
    let totalDuration = 0;
    const concurrency = 1;
    let cursor = 0;

    const worker = async () => {
      while (cursor < items.length) {
        const idx = cursor++;
        const item = items[idx];
        const out = await fetchGeminiTtsAudio(item.text, item.voiceId, geminiApiKey, speedPct);
        map.set(item.blockId, {
          blockId: item.blockId,
          url: out.url,
          duration: out.duration,
        });
        totalDuration += out.duration;
      }
    };

    await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => worker()));
    return {
      lines: map,
      totalDurationSeconds: totalDuration,
      engineUsed: 'Gemini 3.8 TTS',
    };
  }

  const res = await fetch(`${resolveTtsBaseUrl()}/api/tts/scene`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items, engine, speedPct }),
  });

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const err = await res.json();
      if (err?.error) detail = err.error;
    } catch {
      // ignore
    }
    throw new Error(`Error pre-carregant l’escena: ${detail}`);
  }

  const data = (await res.json()) as {
    items: Array<{ blockId: string; mime: string; duration: number; audioBase64: string }>;
    totalDuration: number;
    engineUsed: string;
  };

  const map = new Map<string, PreloadedSceneLine>();
  for (const row of data.items) {
    if (!row.audioBase64) continue;
    map.set(row.blockId, {
      blockId: row.blockId,
      url: base64ToBlobUrl(row.audioBase64, row.mime),
      duration: row.duration,
    });
  }

  return {
    lines: map,
    totalDurationSeconds: data.totalDuration,
    engineUsed: data.engineUsed,
  };
}

export function getVoicesForLanguage(lang: LanguageCode): NeuralVoiceOption[] {
  return NEURAL_VOICES.filter((v) => v.lang === lang);
}

export function resolveCharacterVoiceId(
  character: Character | undefined,
  charIndex: number,
  lang: LanguageCode
): string {
  const configured = character?.voiceConfig?.voiceURI;
  if (configured && NEURAL_VOICES.some((v) => v.id === configured)) {
    const opt = NEURAL_VOICES.find((v) => v.id === configured)!;
    if (opt.lang === lang) return configured;
  }

  const pool = getVoicesForLanguage(lang);
  if (pool.length === 0) return 'ca-joana';

  if (lang === 'ca' && character) {
    const n = character.name.trim().toLowerCase();
    const role = (character.roleSubtitle || '').toLowerCase();
    const looksFemale =
      /(a|ina|ona|ia|elena|carmen|meritxell|laia|clara|regina|anna|maria|marta|nuria|núria|gemma|montse)$/.test(n) ||
      /(actriu|directora|mare|filla|germana|dona|reina)/.test(role);
    const looksMale =
      /(marc|joan|pere|pau|enric|oriol|jordi|david|albert|carles|director|actor|pare|fill|home|rei|criat|pastor)/.test(
        `${n} ${role}`
      );
    const looksOlder = /(veteran|gran|avi|àvia|pare|mare|rei|reina)/.test(role);

    if (looksFemale && !looksMale) {
      if (looksOlder) return 'ca-alba';
      return charIndex % 2 === 0 ? 'ca-joana' : 'ca-laia';
    }
    if (looksMale && !looksFemale) {
      if (looksOlder) return 'ca-oriol';
      return charIndex % 2 === 0 ? 'ca-enric' : 'ca-pau';
    }
  }

  return pool[Math.max(0, charIndex) % pool.length].id;
}
