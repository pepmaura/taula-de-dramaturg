/**
 * In-browser local LLM runtime powered by WebGPU + @mlc-ai/web-llm.
 * Dynamically imported on demand so users who do not enable Browser AI pay zero bundle cost.
 */

import type { MLCEngineInterface } from '@mlc-ai/web-llm';
import { DEFAULT_BROWSER_AI_MODEL } from '../data/db';

export interface BrowserModelOption {
  id: string;
  label: string;
  sizeLabel: string;
  vramLabel: string;
  note: string;
}

export const BROWSER_AI_MODELS: BrowserModelOption[] = [
  {
    id: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC',
    label: 'Qwen 2.5 1.5B Instruct (Recomanat)',
    sizeLabel: '~1,0 GB',
    vramLabel: '~1,6 GB GPU',
    note: 'Bon equilibri entre velocitat, català/castellà/anglès i consum de memòria.',
  },
  {
    id: 'Qwen2.5-3B-Instruct-q4f16_1-MLC',
    label: 'Qwen 2.5 3B Instruct',
    sizeLabel: '~1,9 GB',
    vramLabel: '~2,5 GB GPU',
    note: 'Millor qualitat literària i comprensió en català; requereix més GPU.',
  },
  {
    id: 'Qwen3-1.7B-q4f16_1-MLC',
    label: 'Qwen 3 1.7B',
    sizeLabel: '~1,2 GB',
    vramLabel: '~2,0 GB GPU',
    note: 'Model modern multilingüe amb bona capacitat d’anàlisi.',
  },
  {
    id: 'Qwen3-4B-q4f16_1-MLC',
    label: 'Qwen 3 4B (Màxima qualitat navegador)',
    sizeLabel: '~2,5 GB',
    vramLabel: '~3,4 GB GPU',
    note: 'El més capaç dins el navegador per a equips amb bona GPU.',
  },
  {
    id: 'gemma-2-2b-it-q4f16_1-MLC',
    label: 'Gemma 2 2B Instruct',
    sizeLabel: '~1,4 GB',
    vramLabel: '~1,9 GB GPU',
    note: 'Model obert de Google molt fluid en redacció.',
  },
  {
    id: 'Llama-3.2-3B-Instruct-q4f16_1-MLC',
    label: 'Llama 3.2 3B Instruct',
    sizeLabel: '~1,9 GB',
    vramLabel: '~2,3 GB GPU',
    note: 'Bona fluïdesa general i resums estructurats.',
  },
  {
    id: 'Llama-3.2-1B-Instruct-q4f16_1-MLC',
    label: 'Llama 3.2 1B Instruct (Ultra lleuger)',
    sizeLabel: '~0,7 GB',
    vramLabel: '~0,9 GB GPU',
    note: 'El més ràpid de descarregar per a equips modestos.',
  },
];

export type BrowserAiStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface BrowserAiRuntimeState {
  status: BrowserAiStatus;
  loadedModelId: string | null;
  loadingModelId: string | null;
  progress: number; // 0..1
  progressText: string;
  error: string | null;
}

let engineInstance: MLCEngineInterface | null = null;
let loadPromise: Promise<MLCEngineInterface> | null = null;

let runtimeState: BrowserAiRuntimeState = {
  status: 'idle',
  loadedModelId: null,
  loadingModelId: null,
  progress: 0,
  progressText: '',
  error: null,
};

const listeners = new Set<(state: BrowserAiRuntimeState) => void>();

function emitState(patch: Partial<BrowserAiRuntimeState>) {
  runtimeState = { ...runtimeState, ...patch };
  for (const listener of listeners) {
    listener(runtimeState);
  }
}

export function getBrowserAiState(): BrowserAiRuntimeState {
  return runtimeState;
}

export function subscribeBrowserAiState(listener: (state: BrowserAiRuntimeState) => void): () => void {
  listeners.add(listener);
  listener(runtimeState);
  return () => {
    listeners.delete(listener);
  };
}

export function isWebGpuSupported(): boolean {
  return typeof navigator !== 'undefined' && 'gpu' in navigator;
}

export function resolveBrowserModelId(modelId?: string): string {
  const clean = (modelId || '').trim();
  return clean || DEFAULT_BROWSER_AI_MODEL;
}

export function getBrowserModelLabel(modelId?: string): string {
  const id = resolveBrowserModelId(modelId);
  const found = BROWSER_AI_MODELS.find((m) => m.id === id);
  return found ? found.label : id;
}

export async function isBrowserModelCached(modelId: string): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  try {
    const webllm = await import('@mlc-ai/web-llm');
    return await webllm.hasModelInCache(resolveBrowserModelId(modelId));
  } catch {
    return false;
  }
}

export async function deleteBrowserModelCache(modelId: string): Promise<void> {
  const targetId = resolveBrowserModelId(modelId);
  if (runtimeState.loadedModelId === targetId) {
    await unloadBrowserModel();
  }
  const webllm = await import('@mlc-ai/web-llm');
  await webllm.deleteModelAllInfoInCache(targetId);
}

export async function unloadBrowserModel(): Promise<void> {
  if (engineInstance) {
    try {
      await engineInstance.unload();
    } catch {
      // ignore unload errors
    }
    engineInstance = null;
  }
  loadPromise = null;
  emitState({
    status: 'idle',
    loadedModelId: null,
    loadingModelId: null,
    progress: 0,
    progressText: '',
    error: null,
  });
}

export async function ensureBrowserModelLoaded(
  modelId: string,
  onProgress?: (progress: number, text: string) => void
): Promise<MLCEngineInterface> {
  if (!isWebGpuSupported()) {
    const msg =
      'Aquest navegador o dispositiu no té suport WebGPU actiu. Prova amb Chrome/Edge actualitzat en escriptori o fes servir Ollama / LM Studio.';
    emitState({ status: 'error', error: msg });
    throw new Error(msg);
  }

  const targetId = resolveBrowserModelId(modelId);

  if (engineInstance && runtimeState.loadedModelId === targetId && runtimeState.status === 'ready') {
    return engineInstance;
  }

  if (loadPromise && runtimeState.loadingModelId === targetId) {
    return loadPromise;
  }

  // If a different model is currently loaded, unload it first to free GPU VRAM
  if (engineInstance && runtimeState.loadedModelId && runtimeState.loadedModelId !== targetId) {
    await unloadBrowserModel();
  }

  emitState({
    status: 'loading',
    loadingModelId: targetId,
    progress: 0,
    progressText: 'Inicialitzant motor WebGPU...',
    error: null,
  });

  loadPromise = (async () => {
    try {
      const webllm = await import('@mlc-ai/web-llm');
      const engine = await webllm.CreateMLCEngine(targetId, {
        initProgressCallback: (report) => {
          const pct = Number.isFinite(report.progress) ? Math.max(0, Math.min(1, report.progress)) : 0;
          emitState({
            status: 'loading',
            loadingModelId: targetId,
            progress: pct,
            progressText: report.text || 'Carregant model al navegador...',
          });
          onProgress?.(pct, report.text || '');
        },
      });

      engineInstance = engine;
      emitState({
        status: 'ready',
        loadedModelId: targetId,
        loadingModelId: null,
        progress: 1,
        progressText: 'Model preparat en local (WebGPU)',
        error: null,
      });
      return engine;
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : String(err);
      const friendly =
        rawMsg.includes('GPU') || rawMsg.includes('adapter')
          ? `No s’ha pogut iniciar WebGPU: ${rawMsg}. Comprova l’acceleració per maquinari del navegador o prova un model més lleuger.`
          : `Error carregant el model al navegador: ${rawMsg}`;
      engineInstance = null;
      emitState({
        status: 'error',
        loadedModelId: null,
        loadingModelId: null,
        progress: 0,
        progressText: '',
        error: friendly,
      });
      throw new Error(friendly);
    } finally {
      loadPromise = null;
    }
  })();

  return loadPromise;
}

export interface BrowserChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export async function chatWithBrowserModel(options: {
  modelId: string;
  messages: BrowserChatMessage[];
  temperature?: number;
  jsonMode?: boolean;
}): Promise<string> {
  const engine = await ensureBrowserModelLoaded(options.modelId);
  const completion = await engine.chat.completions.create({
    messages: options.messages,
    temperature: options.temperature ?? 0.35,
    ...(options.jsonMode ? { response_format: { type: 'json_object' as const } } : {}),
  });

  const content = completion.choices?.[0]?.message?.content;
  return (typeof content === 'string' ? content : '').trim();
}
