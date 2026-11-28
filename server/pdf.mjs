import { Worker } from 'node:worker_threads';

export const MAX_PDF_BYTES = 10 * 1024 * 1024;
export function safePdfName(name) {
  return typeof name === 'string' ? name.normalize('NFC').split(/[\\/]/).at(-1)
    .replace(/[^\p{L}\p{M}\p{N} ._()+&,'-]/gu, '_').trim() : '';
}

let activeExtractions = 0;

export async function extractPdf(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
    return { error: 'Choose a valid PDF file.' };
  }
  if (activeExtractions >= 2) return { error: 'PDF extraction is busy. Try again shortly.', status: 429 };

  activeExtractions += 1;
  try {
    const worker = new Worker(new URL('./pdf-worker.mjs', import.meta.url), {
      workerData: Uint8Array.from(buffer),
      resourceLimits: { maxOldGenerationSizeMb: 128 },
      stdout: true,
      stderr: true,
    });
    try {
      return await new Promise((resolve) => {
        const timer = setTimeout(() => resolve({ error: 'PDF extraction timed out.' }), 15_000);
        const finish = (result) => {
          clearTimeout(timer);
          resolve(result);
        };
        worker.once('message', finish);
        worker.once('error', () => finish({ error: 'The PDF could not be read safely.' }));
        worker.once('exit', () => finish({ error: 'The PDF could not be read safely.' }));
      });
    } finally {
      await worker.terminate();
    }
  } finally {
    activeExtractions -= 1;
  }
}

export function matchesSavedExtraction(material, buffer, pages) {
  return buffer.length === material.bytes && pages.length === material.pages.length &&
    pages.every(({ number, text }, index) => number === material.pages[index].number && text === material.pages[index].text);
}
