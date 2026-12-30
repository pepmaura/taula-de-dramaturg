import { generateAI, isAIProviderConfigured, parseAIJsonResponse } from '../services/aiProvider';
import type { AIProviderId, AppSettings, LanguageCode, ScriptBlock } from '../types/play';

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

async function translateBatchWithAI(
  blocks: ScriptBlock[],
  source: LanguageCode,
  target: TargetTranslationLang,
  settings: AppSettings,
  providerOverride: AIProviderId
): Promise<{ map: Record<string, string>; engineUsed: string }> {
  const langNames: Record<LanguageCode, string> = {
    ca: 'Catalan',
    es: 'Spanish',
    en: 'English',
  };

  // Use smaller chunks for local/browser models so they return reliable JSON without dropping lines
  const batchSize =
    providerOverride === 'browser-webgpu' ? 10 : providerOverride === 'local-api' ? 25 : blocks.length;

  const combined: Record<string, string> = {};
  let engineUsed = '';

  for (let offset = 0; offset < blocks.length; offset += batchSize) {
    const chunk = blocks.slice(offset, offset + batchSize);
    const payload = chunk.map((b) => ({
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

    const res = await generateAI({
      settings,
      providerOverride,
      messages: [{ role: 'user', parts: [{ type: 'text', text: prompt }] }],
      temperature: 0.3,
      jsonMode: true,
    });

    engineUsed = res.engineUsed;
    const parsed = parseAIJsonResponse<Record<string, string>>(res.text || '{}');
    for (const b of chunk) {
      const val = parsed[b.id];
      if (typeof val === 'string') {
        combined[b.id] = val;
      }
    }
  }

  return { map: combined, engineUsed };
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

  // 1. Explicit AI engine selection
  if (provider === 'gemini' || provider === 'local-api' || provider === 'browser-webgpu') {
    const { map, engineUsed } = await translateBatchWithAI(nonEmpty, source, target, settings, provider);
    return { translations: map, engineUsed };
  }

  // 2. Auto mode: prioritize active AI provider if configured (Local API, Browser WebGPU, or Gemini)
  if (provider === 'auto') {
    const activeAi: AIProviderId = settings.aiProvider || 'gemini';
    if (isAIProviderConfigured(settings, activeAi)) {
      const { map, engineUsed } = await translateBatchWithAI(nonEmpty, source, target, settings, activeAi);
      return { translations: map, engineUsed };
    }
    // Also fallback to Gemini if configured even when another AI provider isn't ready yet
    if (activeAi !== 'gemini' && settings.geminiApiKey.trim()) {
      const { map, engineUsed } = await translateBatchWithAI(nonEmpty, source, target, settings, 'gemini');
      return { translations: map, engineUsed };
    }
  }

  // 3. Chrome on-device Translator API (offline, private)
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

  // 4. Fallback: MyMemory public REST API (no key required)
  const map: Record<string, string> = {};
  for (const b of nonEmpty) {
    map[b.id] = await translateLineWithMyMemory(b.text, source, target);
  }
  return { translations: map, engineUsed: 'MyMemory (públic)' };
}
