import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../../data/db';
import { createDemoPlay } from '../../data/templates';
import {
  detectLocalModels,
  generateAI,
  getActiveAILabel,
  isAIProviderConfigured,
  normalizeLocalApiBaseUrl,
  parseAIJsonResponse,
} from '../../services/aiProvider';
import { askGeminiNotebook, generateDossierDraftWithGemini } from '../../services/geminiNotebook';
import type { AppSettings, ScriptBlock } from '../../types/play';
import { translateSceneBlocks } from '../translation';

function makeLocalSettings(overrides: Partial<AppSettings> = {}): AppSettings {
  return {
    ...DEFAULT_SETTINGS,
    aiProvider: 'local-api',
    localAiBaseUrl: 'http://localhost:11434/v1',
    localAiModel: 'gemma3:12b',
    ...overrides,
  };
}

describe('Proveïdor unificat d’IA (Gemini · Ollama/LM Studio · WebGPU)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('normalitza adreces locals d’Ollama, LM Studio i endpoints OpenAI', () => {
    expect(normalizeLocalApiBaseUrl('http://localhost:11434')).toEqual({
      v1Base: 'http://localhost:11434/v1',
      originBase: 'http://localhost:11434',
    });
    expect(normalizeLocalApiBaseUrl('http://localhost:1234/v1/')).toEqual({
      v1Base: 'http://localhost:1234/v1',
      originBase: 'http://localhost:1234',
    });
    expect(normalizeLocalApiBaseUrl('127.0.0.1:8080/v1/chat/completions')).toEqual({
      v1Base: 'http://127.0.0.1:8080/v1',
      originBase: 'http://127.0.0.1:8080',
    });
  });

  it('extreu JSON net eliminant blocs <think> i marcs Markdown', () => {
    const raw = `<think>Penso en la traducció...</think>\n\`\`\`json\n{"subtitle": "Drama íntim"}\n\`\`\``;
    expect(parseAIJsonResponse<{ subtitle: string }>(raw)).toEqual({ subtitle: 'Drama íntim' });

    const wrapped = `Aquí tens el resultat:\n{"a": "Hola"}\nEspero que serveixi.`;
    expect(parseAIJsonResponse<{ a: string }>(wrapped)).toEqual({ a: 'Hola' });

    expect(() => parseAIJsonResponse('Sense cap objecte aquí')).toThrow();
  });

  it('detecta models locals via /v1/models i fa fallback a /api/tags d’Ollama', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: [{ id: 'gemma3:12b' }, { id: 'qwen2.5:14b' }] }), { status: 200 })
      );

    const res1 = await detectLocalModels('http://localhost:11434');
    expect(res1.models).toEqual(['gemma3:12b', 'qwen2.5:14b']);
    expect(res1.serverKind).toBe('ollama');
    expect(fetchMock).toHaveBeenCalledWith('http://localhost:11434/v1/models', expect.any(Object));

    fetchMock
      .mockResolvedValueOnce(new Response('Not Found', { status: 404 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ models: [{ name: 'salamandra:7b' }] }), { status: 200 })
      );

    const res2 = await detectLocalModels('http://localhost:11434');
    expect(res2.models).toEqual(['salamandra:7b']);
    expect(res2.endpointUsed).toBe('http://localhost:11434/api/tags');
  });

  it('identifica configuració i etiqueta activa per cada proveïdor', () => {
    const unconfiguredGemini: AppSettings = { ...DEFAULT_SETTINGS, aiProvider: 'gemini', geminiApiKey: '' };
    expect(isAIProviderConfigured(unconfiguredGemini)).toBe(false);

    const localSettings = makeLocalSettings();
    expect(isAIProviderConfigured(localSettings)).toBe(true);
    expect(getActiveAILabel(localSettings)).toBe('IA local (gemma3:12b)');

    const localMissingModel = makeLocalSettings({ localAiModel: '' });
    expect(isAIProviderConfigured(localMissingModel)).toBe(false);
  });

  it('fa fallback a només text si el model local rebutja imatges (HTTP 400)', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: 'vision not supported' } }), { status: 400 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: '<think>ok</think>Resposta en català basada en text.' } }],
          }),
          { status: 200 }
        )
      );

    const result = await generateAI({
      settings: makeLocalSettings(),
      messages: [
        {
          role: 'user',
          parts: [
            { type: 'text', text: 'Analitza aquesta escena' },
            { type: 'image', dataUrl: 'data:image/png;base64,AAAA', label: 'escenografia.png' },
          ],
        },
      ],
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.text).toBe('Resposta en català basada en text.');
    expect(result.engineUsed).toBe('IA local (gemma3:12b)');
  });

  it('permet consultar el Quadern d’investigació i generar esborrany de fitxa amb IA local', async () => {
    const play = createDemoPlay();
    const settings = makeLocalSettings();

    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: 'El conflicte gira entorn de la memòria familiar [Manuscrit].' } }],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    subtitle: 'Drama de cambra',
                    shortSynopsis: 'Tres personatges es retroben.',
                  }),
                },
              },
            ],
          }),
          { status: 200 }
        )
      );

    const nbRes = await askGeminiNotebook({
      play,
      selectedResearch: [],
      includeManuscript: true,
      includeDossierAndChars: true,
      history: [],
      question: 'Quin és el conflicte principal?',
      settings,
    });
    expect(nbRes.answer).toContain('memòria familiar');
    expect(nbRes.usedSourcesCount).toBe(2);
    expect(nbRes.engineUsed).toBe('IA local (gemma3:12b)');

    const draft = await generateDossierDraftWithGemini(play, settings);
    expect(draft.subtitle).toBe('Drama de cambra');
    expect(draft._engineUsed).toBe('IA local (gemma3:12b)');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('tradueix blocs en lots amb IA local quan translationProvider és auto o local-api', async () => {
    const blocks: ScriptBlock[] = Array.from({ length: 30 }, (_, idx) => ({
      id: `b-${idx + 1}`,
      type: 'dialogue',
      characterName: 'CLARA',
      text: `Rèplica número ${idx + 1}`,
    }));

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
      const parsedBody = JSON.parse(String(init?.body || '{}'));
      const promptText = String(parsedBody.messages?.[0]?.content || '');
      const jsonStart = promptText.indexOf('[');
      const chunk = JSON.parse(promptText.slice(jsonStart)) as Array<{ id: string; text: string }>;
      const translated: Record<string, string> = {};
      for (const item of chunk) {
        translated[item.id] = `[ES] ${item.text}`;
      }
      return new Response(
        JSON.stringify({ choices: [{ message: { content: JSON.stringify(translated) } }] }),
        { status: 200 }
      );
    });

    const result = await translateSceneBlocks(blocks, 'ca', 'es', makeLocalSettings({ translationProvider: 'auto' }));
    // 30 blocks with local-api batchSize 25 => 2 requests
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.engineUsed).toBe('IA local (gemma3:12b)');
    expect(result.translations['b-1']).toBe('[ES] Rèplica número 1');
    expect(result.translations['b-30']).toBe('[ES] Rèplica número 30');
  });
});
