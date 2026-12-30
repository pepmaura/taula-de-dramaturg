/**
 * Unified AI provider layer supporting:
 * 1. Gemini API (cloud, BYOK, native multimodal PDF/images)
 * 2. Local AI server (Ollama / LM Studio / llama.cpp / OpenAI-compatible HTTP endpoint)
 * 3. In-browser WebGPU AI (@mlc-ai/web-llm, 100% offline inside the browser)
 */

import { DEFAULT_LOCAL_AI_URL, FALLBACK_GEMINI_MODEL, normalizeGeminiModel } from '../data/db';
import type { AIProviderId, AppSettings } from '../types/play';
import { chatWithBrowserModel, getBrowserModelLabel, isWebGpuSupported, resolveBrowserModelId } from './browserWebLlm';
import { extractTextFromPdfDataUrl } from './pdfTextExtractor';

export interface UnifiedContentPart {
  type: 'text' | 'image' | 'pdf';
  text?: string;
  dataUrl?: string;
  mimeType?: string;
  label?: string;
}

export interface UnifiedMessage {
  role: 'user' | 'assistant';
  parts: UnifiedContentPart[];
}

export interface GenerateAIOptions {
  settings: AppSettings;
  providerOverride?: AIProviderId;
  systemInstruction?: string;
  messages: UnifiedMessage[];
  temperature?: number;
  jsonMode?: boolean;
}

export interface GenerateAIResult {
  text: string;
  engineUsed: string;
  providerUsed: AIProviderId;
}

export interface LocalModelDetectionResult {
  models: string[];
  serverKind: 'ollama' | 'openai-compatible';
  endpointUsed: string;
}

/**
 * Strips `<think>...</think>` reasoning blocks (e.g. DeepSeek-R1, Qwen3) and markdown code fences.
 */
export function stripThinkingAndFences(raw: string): string {
  return raw
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
}

/**
 * Extracts and parses a JSON object from an LLM response, tolerating markdown fences,
 * `<think>` tags, or brief prose wrappers produced by smaller local models.
 */
export function parseAIJsonResponse<T = Record<string, unknown>>(raw: string): T {
  const cleaned = stripThinkingAndFences(raw);
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as T;
    }
    throw new Error('La resposta del model no conté un JSON vàlid.');
  }
}

/**
 * Normalizes a local AI base URL so users can enter any of:
 * - http://localhost:11434
 * - http://localhost:11434/v1
 * - http://localhost:1234/v1/
 * - http://127.0.0.1:8080/v1/chat/completions
 */
export function normalizeLocalApiBaseUrl(rawUrl?: string): { v1Base: string; originBase: string } {
  const trimmed = (rawUrl || DEFAULT_LOCAL_AI_URL).trim().replace(/\/+$/, '');
  const withoutChatSuffix = trimmed.replace(/\/chat\/completions$/i, '');
  const withProtocol = /^https?:\/\//i.test(withoutChatSuffix)
    ? withoutChatSuffix
    : `http://${withoutChatSuffix}`;

  const hasV1 = /\/v1$/i.test(withProtocol);
  const v1Base = hasV1 ? withProtocol : `${withProtocol}/v1`;
  const originBase = withProtocol.replace(/\/v1$/i, '');
  return { v1Base, originBase };
}

function buildLocalConnectionError(baseUrl: string, err: unknown): Error {
  const raw = err instanceof Error ? err.message : String(err);
  const isHttpsPage = typeof window !== 'undefined' && window.location?.protocol === 'https:';
  const isNetworkErr =
    err instanceof TypeError || /failed to fetch|networkerror|load failed|cors/i.test(raw);

  if (isNetworkErr) {
    const corsTip = isHttpsPage
      ? ' Si obres l’app des d’HTTPS (GitHub Pages), activa CORS al motor local (a Ollama: OLLAMA_ORIGINS="*"; a LM Studio: activa «Enable CORS» al servidor local).'
      : ' Comprova que Ollama o LM Studio estigui en marxa i escoltant en aquesta adreça.';
    return new Error(`No s’ha pogut connectar amb la IA local (${baseUrl}).${corsTip}`);
  }
  return new Error(`Error connectant amb la IA local: ${raw}`);
}

export async function detectLocalModels(
  rawBaseUrl: string,
  apiKey?: string
): Promise<LocalModelDetectionResult> {
  const { v1Base, originBase } = normalizeLocalApiBaseUrl(rawBaseUrl);
  const headers: Record<string, string> = {};
  if (apiKey?.trim()) {
    headers.Authorization = `Bearer ${apiKey.trim()}`;
  }

  // 1. Try OpenAI-compatible GET /v1/models (works on Ollama >=0.1.24, LM Studio, llama.cpp, vLLM, Jan)
  let firstError: unknown = null;
  try {
    const res = await fetch(`${v1Base}/models`, { method: 'GET', headers });
    if (res.ok) {
      const json = (await res.json()) as {
        data?: Array<{ id?: string }>;
        models?: Array<{ name?: string; model?: string; id?: string }>;
      };
      const ids = (json.data || [])
        .map((m) => m.id?.trim())
        .filter((id): id is string => Boolean(id));
      if (ids.length > 0) {
        const isOllamaPort = /:11434\b/.test(originBase);
        return {
          models: Array.from(new Set(ids)),
          serverKind: isOllamaPort ? 'ollama' : 'openai-compatible',
          endpointUsed: `${v1Base}/models`,
        };
      }
    } else {
      firstError = new Error(`HTTP ${res.status}`);
    }
  } catch (err) {
    firstError = err;
  }

  // 2. Fallback: Ollama native GET /api/tags
  try {
    const res = await fetch(`${originBase}/api/tags`, { method: 'GET', headers });
    if (res.ok) {
      const json = (await res.json()) as { models?: Array<{ name?: string; model?: string }> };
      const names = (json.models || [])
        .map((m) => (m.name || m.model || '').trim())
        .filter(Boolean);
      return {
        models: Array.from(new Set(names)),
        serverKind: 'ollama',
        endpointUsed: `${originBase}/api/tags`,
      };
    }
    throw new Error(`HTTP ${res.status}`);
  } catch (err) {
    throw buildLocalConnectionError(v1Base, firstError || err);
  }
}

export function isAIProviderConfigured(settings: AppSettings, providerOverride?: AIProviderId): boolean {
  const provider = providerOverride || settings.aiProvider || 'gemini';
  if (provider === 'gemini') {
    return Boolean(settings.geminiApiKey.trim());
  }
  if (provider === 'local-api') {
    return Boolean(settings.localAiBaseUrl.trim() && settings.localAiModel.trim());
  }
  if (provider === 'browser-webgpu') {
    return isWebGpuSupported() && Boolean(resolveBrowserModelId(settings.browserAiModel));
  }
  return false;
}

export function getActiveAILabel(settings: AppSettings, providerOverride?: AIProviderId): string {
  const provider = providerOverride || settings.aiProvider || 'gemini';
  if (provider === 'local-api') {
    const model = settings.localAiModel.trim() || 'sense model';
    return `IA local (${model})`;
  }
  if (provider === 'browser-webgpu') {
    return `WebGPU (${getBrowserModelLabel(settings.browserAiModel).split(' (')[0]})`;
  }
  return `Gemini (${normalizeGeminiModel(settings.geminiModel)})`;
}

function parseDataUrl(dataUrl: string): { mime: string; base64: string } | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  return { mime: match[1], base64: match[2] };
}

type GeminiPart =
  | { text: string }
  | { inline_data: { mime_type: string; data: string } };

async function callGeminiProvider(options: GenerateAIOptions): Promise<GenerateAIResult> {
  const apiKey = options.settings.geminiApiKey.trim();
  if (!apiKey) {
    throw new Error(
      'Cal configurar la teva clau API de Gemini a Configuració (⚙), o bé canviar el motor d’IA a «IA local (Ollama / LM Studio)» o «IA al navegador (WebGPU)».'
    );
  }

  const contents = options.messages.map((msg) => {
    const parts: GeminiPart[] = [];
    for (const p of msg.parts) {
      if (p.type === 'text' && p.text) {
        parts.push({ text: p.text });
      } else if ((p.type === 'image' || p.type === 'pdf') && p.dataUrl) {
        const parsed = parseDataUrl(p.dataUrl);
        if (parsed) {
          parts.push({ inline_data: { mime_type: parsed.mime, data: parsed.base64 } });
        }
      }
    }
    return {
      role: msg.role === 'user' ? 'user' : 'model',
      parts,
    };
  });

  const primaryModel = normalizeGeminiModel(options.settings.geminiModel);
  const bodyObj: Record<string, unknown> = {
    contents,
    generationConfig: {
      temperature: options.temperature ?? 0.35,
      ...(options.jsonMode ? { responseMimeType: 'application/json' } : {}),
    },
  };
  if (options.systemInstruction) {
    bodyObj.system_instruction = { parts: [{ text: options.systemInstruction }] };
  }

  const requestBody = JSON.stringify(bodyObj);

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

  let usedModel = primaryModel;
  let res = await callModel(primaryModel);
  if (res.status === 404 && primaryModel !== FALLBACK_GEMINI_MODEL) {
    usedModel = FALLBACK_GEMINI_MODEL;
    res = await callModel(FALLBACK_GEMINI_MODEL);
  }

  if (!res.ok) {
    const errText = await res.text();
    let detail = errText.slice(0, 260);
    try {
      const parsed = JSON.parse(errText);
      if (parsed?.error?.message) detail = parsed.error.message;
    } catch {
      // keep raw snippet
    }
    throw new Error(`Error Gemini API (${res.status}): ${detail}`);
  }

  const json = await res.json();
  const text: string =
    json?.candidates?.[0]?.content?.parts
      ?.map((p: { text?: string }) => p.text || '')
      .join('\n')
      .trim() || '';

  return {
    text,
    engineUsed: `Gemini (${usedModel})`,
    providerUsed: 'gemini',
  };
}

async function resolvePdfToTextPart(part: UnifiedContentPart, maxChars: number): Promise<string> {
  if (!part.dataUrl) return '';
  try {
    const extracted = await extractTextFromPdfDataUrl(part.dataUrl, maxChars);
    if (extracted.text.trim()) {
      const note = extracted.truncated
        ? `\n[Nota: PDF de ${extracted.pages} pàgines retallat per ajustar-lo al context del model local]`
        : '';
      return `${extracted.text}${note}`;
    }
    return `[El PDF "${part.label || 'document.pdf'}" no conté text seleccionable (possiblement és una imatge escanejada) i no es pot llegir amb un model només de text.]`;
  } catch {
    return `[No s’ha pogut extreure text del PDF "${part.label || 'document.pdf'}".]`;
  }
}

function truncateMiddleOrEnd(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  const keepStart = Math.floor(maxChars * 0.72);
  const keepEnd = Math.max(0, maxChars - keepStart - 120);
  return `${text.slice(0, keepStart)}\n\n[... fragment intermedi omès per ajustar-lo a la finestra de context del model local ...]\n\n${text.slice(text.length - keepEnd)}`;
}

type OpenAIMessageContent =
  | string
  | Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }>;

interface OpenAIChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: OpenAIMessageContent;
}

async function serializeMessagesForOpenAI(
  messages: UnifiedMessage[],
  systemInstruction: string | undefined,
  options: { allowImages: boolean; maxTotalChars: number; maxPdfChars: number }
): Promise<{ messages: OpenAIChatMessage[]; hasImages: boolean }> {
  const result: OpenAIChatMessage[] = [];
  if (systemInstruction) {
    result.push({ role: 'system', content: systemInstruction });
  }

  let hasImages = false;

  for (const msg of messages) {
    const multimodalParts: Array<
      { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }
    > = [];
    const textChunks: string[] = [];

    for (const part of msg.parts) {
      if (part.type === 'text' && part.text) {
        textChunks.push(part.text);
        multimodalParts.push({ type: 'text', text: part.text });
      } else if (part.type === 'pdf' && part.dataUrl) {
        const pdfText = await resolvePdfToTextPart(part, options.maxPdfChars);
        if (pdfText) {
          textChunks.push(pdfText);
          multimodalParts.push({ type: 'text', text: pdfText });
        }
      } else if (part.type === 'image' && part.dataUrl) {
        if (options.allowImages && msg.role === 'user') {
          hasImages = true;
          multimodalParts.push({ type: 'image_url', image_url: { url: part.dataUrl } });
        } else {
          const note = `[Imatge adjunta: "${part.label || 'imatge'}" — aquest model local no processa imatges.]`;
          textChunks.push(note);
          multimodalParts.push({ type: 'text', text: note });
        }
      }
    }

    if (options.allowImages && hasImages && msg.role === 'user') {
      // Budget text parts inside multimodal message
      let used = 0;
      const budgeted = multimodalParts.map((mp) => {
        if (mp.type !== 'text') return mp;
        const remaining = Math.max(400, options.maxTotalChars - used);
        const bounded = truncateMiddleOrEnd(mp.text, remaining);
        used += bounded.length;
        return { type: 'text' as const, text: bounded };
      });
      result.push({ role: msg.role, content: budgeted });
    } else {
      const joined = textChunks.join('\n\n');
      result.push({
        role: msg.role,
        content: truncateMiddleOrEnd(joined, options.maxTotalChars),
      });
    }
  }

  return { messages: result, hasImages };
}

async function callLocalApiProvider(options: GenerateAIOptions): Promise<GenerateAIResult> {
  const model = options.settings.localAiModel.trim();
  const rawBase = options.settings.localAiBaseUrl.trim() || DEFAULT_LOCAL_AI_URL;

  if (!model) {
    throw new Error(
      'Cal indicar o detectar un model local a Configuració (⚙) → IA local (ex. gemma3:12b, qwen2.5:14b o salamandra).'
    );
  }

  const { v1Base } = normalizeLocalApiBaseUrl(rawBase);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (options.settings.localAiApiKey.trim()) {
    headers.Authorization = `Bearer ${options.settings.localAiApiKey.trim()}`;
  }

  const execute = async (allowImages: boolean) => {
    const serialized = await serializeMessagesForOpenAI(
      options.messages,
      options.systemInstruction,
      {
        allowImages,
        maxTotalChars: 48000,
        maxPdfChars: 24000,
      }
    );

    const payload: Record<string, unknown> = {
      model,
      messages: serialized.messages,
      temperature: options.temperature ?? 0.35,
      stream: false,
    };

    if (options.jsonMode) {
      payload.response_format = { type: 'json_object' };
    }

    let res: Response;
    try {
      res = await fetch(`${v1Base}/chat/completions`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
    } catch (err) {
      throw buildLocalConnectionError(v1Base, err);
    }

    // Some OpenAI-compatible local backends reject `response_format` or `image_url` with 400/422.
    if (!res.ok && (res.status === 400 || res.status === 422)) {
      if (allowImages && serialized.hasImages) {
        return execute(false);
      }
      if (options.jsonMode) {
        delete payload.response_format;
        res = await fetch(`${v1Base}/chat/completions`, {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
        });
      }
    }

    if (!res.ok) {
      const errText = await res.text();
      let detail = errText.slice(0, 260);
      try {
        const parsed = JSON.parse(errText);
        if (parsed?.error?.message) detail = parsed.error.message;
        else if (typeof parsed?.error === 'string') detail = parsed.error;
      } catch {
        // keep snippet
      }
      throw new Error(`Error IA local (${res.status}): ${detail}`);
    }

    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string | Array<{ text?: string }> } }>;
      message?: { content?: string };
    };

    const rawContent = json?.choices?.[0]?.message?.content ?? json?.message?.content ?? '';
    const text = Array.isArray(rawContent)
      ? rawContent.map((c) => c.text || '').join('\n').trim()
      : String(rawContent).trim();

    return {
      text: text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim(),
      engineUsed: `IA local (${model})`,
      providerUsed: 'local-api' as const,
    };
  };

  return execute(true);
}

async function callBrowserWebGpuProvider(options: GenerateAIOptions): Promise<GenerateAIResult> {
  const modelId = resolveBrowserModelId(options.settings.browserAiModel);

  // Browser WebGPU models usually have 4K context windows: keep prompts concise and safe
  const serialized = await serializeMessagesForOpenAI(
    options.messages,
    options.systemInstruction,
    {
      allowImages: false,
      maxTotalChars: 9500,
      maxPdfChars: 4500,
    }
  );

  const plainMessages = serialized.messages.map((m) => ({
    role: m.role,
    content: typeof m.content === 'string' ? m.content : m.content.map((p) => (p.type === 'text' ? p.text : '')).join('\n'),
  }));

  const rawText = await chatWithBrowserModel({
    modelId,
    messages: plainMessages,
    temperature: options.temperature ?? 0.35,
    jsonMode: options.jsonMode,
  });

  const cleanText = rawText.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const shortLabel = getBrowserModelLabel(modelId).split(' (')[0];

  return {
    text: cleanText,
    engineUsed: `WebGPU (${shortLabel})`,
    providerUsed: 'browser-webgpu',
  };
}

export async function generateAI(options: GenerateAIOptions): Promise<GenerateAIResult> {
  const provider: AIProviderId = options.providerOverride || options.settings.aiProvider || 'gemini';

  if (provider === 'local-api') {
    return callLocalApiProvider(options);
  }
  if (provider === 'browser-webgpu') {
    return callBrowserWebGpuProvider(options);
  }
  return callGeminiProvider(options);
}
