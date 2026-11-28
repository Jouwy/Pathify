import { fileURLToPath } from 'node:url';
import { parentPort, workerData } from 'node:worker_threads';
import { getDocument, VerbosityLevel } from 'pdfjs-dist/legacy/build/pdf.mjs';

const assets = (directory) => fileURLToPath(new URL(`../node_modules/pdfjs-dist/${directory}/`, import.meta.url));

async function extract() {
  const document = await getDocument({
    data: workerData,
    verbosity: VerbosityLevel.ERRORS,
    isEvalSupported: false,
    stopAtErrors: true,
    useWorkerFetch: false,
    useSystemFonts: false,
    useWasm: false,
    disableFontFace: true,
    cMapUrl: assets('cmaps'),
    cMapPacked: true,
    standardFontDataUrl: assets('standard_fonts'),
  }).promise;

  if (document.numPages > 100) return { error: 'PDFs can have up to 100 pages.', status: 413 };
  const pages = [];
  let characters = 0;
  for (let number = 1; number <= document.numPages; number += 1) {
    const page = await document.getPage(number);
    const { items } = await page.getTextContent();
    const text = items.map((item) => 'str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : '')
      .join('').replace(/[ \t]+\n/g, '\n').replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '').trim();
    characters += text.length;
    if (characters > 60_000) return { error: 'The PDF exceeds 60,000 extracted characters. Split it into shorter PDFs.', status: 413 };
    pages.push({ number, text });
    page.cleanup();
  }
  if (!pages.some(({ text }) => /\S/u.test(text))) {
    return { error: 'This PDF has no extractable text. Use a PDF with selectable text.' };
  }
  return { pages };
}

try {
  parentPort.postMessage(await extract());
} catch (error) {
  parentPort.postMessage({
    error: error.name === 'PasswordException' ? 'Use a PDF without password protection.' : 'The PDF is invalid or could not be read.',
  });
}
