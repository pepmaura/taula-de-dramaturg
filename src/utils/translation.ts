import { FALLBACK_GEMINI_MODEL, normalizeGeminiModel } from '../data/db';
import type { AppSettings, LanguageCode, ScriptBlock } from '../types/play';

export type TargetTranslationLang = LanguageCode;

interface ChromeTranslatorGlobal {
  availability?: (opts: { sourceLanguage: string; targetLanguage: string }) => Promise<string>;
  create?: (opts: { sourceLanguage: string; targetLanguage: string }) => Promise<{
    translate: (text: string) => Promise<string>;
    destroy?: () => void;
  }>;
}

export function hasChromeOnDeviceTranslator(): boolean {
  return typeof (globalThis as unknown as { Translator?: ChromeTranslatorGlobal }).Translator?.create === 'function';
}

async function translateWithChromeAI(
  text: string,
  source: LanguageCode,
  target: TargetTranslationLang
): Promise<string> {
  const api = (globalThis as unknown as { Translator?: ChromeTranslatorGlobal }).Translator;
  if (!api?.create) throw new Error('Chrome Translator API no disponible');
  const translator = await api.create({ sourceLanguage: source, targetLanguage: target });
  try {
    return await translator.translate(text);
  } finally {
    translator.destroy?.();
  }
}

async function translateWithGemini(
  blocks: ScriptBlock[],
  source: LanguageCode,
  target: TargetTranslationLang,
  apiKey: string,
  model: string
): Promise<Record<string, string>> {
  const langNames: Record<LanguageCode, string> = {
    ca: 'Catalan',
    es: 'Spanish',
    en: 'English',
  };
  const payload = blocks.map((b) => ({
    id: b.id,
    type: b.type,
    character: b.characterName || null,
    text: b.text,
  }));

  const prompt = `You are an expert literary theatrical translator. Translate the following stage play blocks from ${langNames[source]} to ${langNames[target]}.
Rules:
- Preserve theatrical tone, subtext, oral rhythm, stage direction parentheses (...) and any technical hashtags (#attrezzo, #llum, #so, #vestuari, #efectes).
- Return ONLY a valid JSON object mapping each block "id" to its translated string. No markdown fences, no commentary.
Blocks:
${JSON.stringify(payload)}`;

  const primaryModel = normalizeGeminiModel(model);
  const requestBody = JSON.stringify({
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: { responseMimeType: 'application/json', temperature: 0.3 },
  });

  const callModel = (modelId: string) =>
    fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        modelId
      )}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: requestBody,
      }
    );

  let res = await callModel(primaryModel);
  if (res.status === 404 && primaryModel !== FALLBACK_GEMINI_MODEL) {
    res = await callModel(FALLBACK_GEMINI_MODEL);
  }

  if (!res.ok) {
    const errText = await res.text();
    let detail = errText.slice(0, 240);
    try {
      const parsed = JSON.parse(errText);
      if (parsed?.error?.message) detail = parsed.error.message;
    } catch {
      // keep raw snippet
    }
    throw new Error(`Error Gemini API (${res.status}): ${detail}`);
  }

  const json = await res.json();
  const raw: string = json?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  return JSON.parse(cleaned) as Record<string, string>;
}

async function translateLineWithMyMemory(
  text: string,
  source: LanguageCode,
  target: TargetTranslationLang
): Promise<string> {
  if (!text.trim()) return '';
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${source}|${target}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`MyMemory HTTP ${res.status}`);
  const data = await res.json();
  const translated = data?.responseData?.translatedText;
  if (typeof translated !== 'string') throw new Error('Resposta invàlida de MyMemory');
  return translated;
}

export interface TranslationBatchResult {
  translations: Record<string, string>;
  engineUsed: string;
}

export async function translateSceneBlocks(
  blocks: ScriptBlock[],
  source: LanguageCode,
  target: TargetTranslationLang,
  settings: AppSettings
): Promise<TranslationBatchResult> {
  const nonEmpty = blocks.filter((b) => b.text.trim().length > 0);
  if (nonEmpty.length === 0) {
    return { translations: {}, engineUsed: 'Cap text' };
  }

  const provider = settings.translationProvider;

  // 1. Gemini BYOK (best literary theatrical quality)
  if ((provider === 'gemini' || (provider === 'auto' && settings.geminiApiKey.trim())) && settings.geminiApiKey.trim()) {
    const resolvedModel = normalizeGeminiModel(settings.geminiModel);
    const map = await translateWithGemini(nonEmpty, source, target, settings.geminiApiKey.trim(), resolvedModel);
    return { translations: map, engineUsed: `Gemini (${resolvedModel})` };
  }

  // 2. Chrome on-device Translator API (offline, private)
  if ((provider === 'chrome-ai' || provider === 'auto') && hasChromeOnDeviceTranslator()) {
    try {
      const map: Record<string, string> = {};
      for (const b of nonEmpty) {
        map[b.id] = await translateWithChromeAI(b.text, source, target);
      }
      return { translations: map, engineUsed: 'Chrome Translator (local)' };
    } catch {
      if (provider === 'chrome-ai') {
        throw new Error('El traductor integrat de Chrome no té disponible aquest parell d’idiomes.');
      }
    }
  }

  // 3. Fallback: MyMemory public REST API (no key required)
  const map: Record<string, string> = {};
  for (const b of nonEmpty) {
    map[b.id] = await translateLineWithMyMemory(b.text, source, target);
  }
  return { translations: map, engineUsed: 'MyMemory (públic)' };
}
