/**
 * Lazy-loaded PDF text extraction for local AI providers (Ollama / LM Studio / WebGPU)
 * that cannot ingest raw binary PDF blobs directly like Gemini does.
 */

let workerConfigured = false;

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function extractTextFromPdfDataUrl(
  dataUrl: string,
  maxChars = 24000
): Promise<{ text: string; pages: number; truncated: boolean }> {
  const match = dataUrl.match(/^data:[^;]+;base64,(.+)$/);
  if (!match) {
    return { text: '', pages: 0, truncated: false };
  }

  const pdfjs = await import('pdfjs-dist');
  if (!workerConfigured) {
    try {
      pdfjs.GlobalWorkerOptions.workerSrc = new URL(
        'pdfjs-dist/build/pdf.worker.min.mjs',
        import.meta.url
      ).toString();
    } catch {
      // Fallback if URL resolution is unavailable in test environments
    }
    workerConfigured = true;
  }

  const data = base64ToUint8Array(match[1]);
  const loadingTask = pdfjs.getDocument({ data });
  const pdf = await loadingTask.promise;

  const chunks: string[] = [];
  let charCount = 0;
  let truncated = false;

  try {
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();
      const pageText = content.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();

      if (pageText) {
        const block = `[Pàgina ${pageNum}]\n${pageText}`;
        if (charCount + block.length > maxChars) {
          const remaining = Math.max(0, maxChars - charCount);
          if (remaining > 80) {
            chunks.push(block.slice(0, remaining) + '…');
          }
          truncated = true;
          break;
        }
        chunks.push(block);
        charCount += block.length + 2;
      }
    }
  } finally {
    await loadingTask.destroy();
  }

  return {
    text: chunks.join('\n\n'),
    pages: pdf.numPages,
    truncated,
  };
}
