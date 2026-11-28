import { isIP } from 'node:net';
import { getCanvasFileResponse, UnsafeDownloadAddress } from './canvas-download.mjs';
import { MAX_PDF_BYTES } from './pdf.mjs';

const sjtuOrigin = 'https://oc.sjtu.edu.cn';
// SJTU publishes this exact S3-compatible endpoint in its JCloud documentation.
const jcloudOrigin = 'https://s3.jcloud.sjtu.edu.cn';
const maxJsonBytes = 1024 * 1024;
const maxPages = 50;
const redirects = new Set([301, 302, 303, 307, 308]);

export class CanvasError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function httpsUrl(value, base) {
  try {
    const url = new URL(value, base);
    if (url.protocol === 'https:' && !url.port && !url.username && !url.password) return url;
  } catch {
    // An invalid URL is treated as an untrusted destination.
  }
}

export function canvasConfig() {
  const origin = httpsUrl(process.env.CANVAS_BASE_URL?.trim());
  const token = process.env.CANVAS_API_TOKEN?.trim();
  if (!origin || origin.href !== `${sjtuOrigin}/` || !token) return null;
  const storageOrigins = new Set();
  for (const value of (process.env.CANVAS_FILE_ORIGINS ?? '').split(',').map((item) => item.trim()).filter(Boolean)) {
    const url = httpsUrl(value);
    if (url && url.href === `${url.origin}/` && !isIP(url.hostname.replace(/^\[|\]$/g, '')) &&
        url.hostname.includes('.') && !/\.(?:localhost|local|internal)$/.test(url.hostname)) storageOrigins.add(url.origin);
  }
  return { origin: origin.origin, token, storageOrigins };
}

export function canvasId(value) {
  const id = typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : value;
  return typeof id === 'string' && /^[1-9]\d{0,18}$/.test(id) ? id : undefined;
}

function label(value, max = 240) {
  return typeof value === 'string' ? value.replace(/[\p{Cc}\p{Cf}]/gu, '').trim().slice(0, max) : '';
}

function responseError(status) {
  if (status === 401) return new CanvasError(401, 'SJTU Canvas rejected the configured credential (HTTP 401).');
  if (status === 403) return new CanvasError(403, 'Your Canvas account cannot access this resource (HTTP 403).');
  if (status === 404) return new CanvasError(404, 'Canvas could not find this resource (HTTP 404).');
  if (status === 429) return new CanvasError(429, 'Canvas is rate limiting requests (HTTP 429). Try again shortly.');
  return new CanvasError(502, `Canvas returned HTTP ${status}.`);
}

async function get(url, { accept, token, signal }) {
  const headers = { Accept: accept };
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    return await fetch(url, { method: 'GET', redirect: 'manual', headers, signal });
  } catch (error) {
    if (signal.aborted || error.name === 'TimeoutError') throw new CanvasError(504, 'The Canvas request timed out.');
    throw new CanvasError(502, 'Could not connect to SJTU Canvas.');
  }
}

async function boundedBody(response, limit, errorMessage, signal) {
  const length = Number(response.headers.get('content-length'));
  if (length > limit) {
    await response.body?.cancel();
    throw new CanvasError(413, errorMessage);
  }
  const chunks = [];
  let bytes = 0;
  try {
    for await (const chunk of response.body ?? []) {
      bytes += chunk.byteLength;
      if (bytes > limit) throw new CanvasError(413, errorMessage);
      chunks.push(chunk);
    }
  } catch (error) {
    if (error instanceof CanvasError) throw error;
    if (signal?.aborted) throw new CanvasError(504, 'The Canvas download timed out.');
    throw new CanvasError(502, 'The Canvas response ended before it could be read.');
  }
  return Buffer.concat(chunks, bytes);
}

async function jsonPage(config, url, signal) {
  const response = await get(url, { token: config.token, accept: 'application/json+canvas-string-ids', signal });
  if (!response.ok) {
    await response.body?.cancel();
    throw responseError(response.status);
  }
  const bytes = await boundedBody(response, maxJsonBytes, 'A Canvas metadata response exceeded its size limit.');
  try {
    return { data: JSON.parse(bytes.toString('utf8')), links: response.headers.get('link') };
  } catch {
    throw new CanvasError(502, 'SJTU Canvas returned unreadable metadata.');
  }
}

async function list(config, path, params, signal) {
  const records = [];
  const visited = new Set();
  let url = new URL(path, config.origin);
  url.search = new URLSearchParams(params);
  url.searchParams.set('per_page', '50');
  while (url) {
    // Canvas pagination links are opaque, but may only continue the current endpoint.
    if (url.origin !== config.origin || ![path, `${path}.json`].includes(url.pathname) ||
        url.searchParams.has('access_token') || visited.has(url.href) || visited.size >= maxPages) {
      throw new CanvasError(502, 'Canvas returned an unsafe or oversized pagination sequence.');
    }
    visited.add(url.href);
    const { data, links } = await jsonPage(config, url, signal);
    if (!Array.isArray(data)) throw new CanvasError(502, 'Canvas returned an unexpected list response.');
    records.push(...data);

    const next = links && [...links.matchAll(/<([^>]+)>((?:\s*;[^,<>]*)*)/g)]
      .find(([, , attributes]) => /;\s*rel\s*=\s*(?:"[^"]*\bnext\b[^"]*"|next)(?:\s*;|\s*$)/i.test(attributes));
    if (!next) break;
    url = httpsUrl(next[1], url);
    if (!url) throw new CanvasError(502, 'Canvas returned an unsafe pagination link.');
  }
  return records;
}

export async function listCanvasCourses(config) {
  const rows = await list(config, '/api/v1/courses', { enrollment_type: 'student' }, AbortSignal.timeout(30_000));
  const courses = new Map();
  for (const row of rows) {
    const id = canvasId(row?.id);
    const title = typeof row?.name === 'string' ? row.name : '';
    const code = typeof row?.course_code === 'string' && row.course_code.trim() ? row.course_code : '';
    if (id && title.trim()) courses.set(id, { id, title, code });
  }
  return [...courses.values()].sort((a, b) => a.title.localeCompare(b.title));
}

function accessible(item) {
  return item && !item.locked_for_user && !item.content_details?.locked_for_user && item.published !== false;
}

function pdfFile(file) {
  const id = canvasId(file?.id);
  const mime = file?.['content-type'] ?? file?.content_type;
  if (!id || !accessible(file) || mime !== 'application/pdf') return null;
  const title = label(file.display_name) || label(file.filename);
  if (!title) return null;
  return { id, title, bytes: Number.isSafeInteger(file.size) && file.size >= 0 ? file.size : null };
}

async function optionalList(config, path, params, signal) {
  try {
    return await list(config, path, params, signal);
  } catch (error) {
    if (error instanceof CanvasError && [403, 404].includes(error.status)) return null;
    throw error;
  }
}

export async function listCanvasMaterials(config, courseId) {
  const prefix = `/api/v1/courses/${courseId}`;
  const signal = AbortSignal.timeout(45_000);
  const [moduleRows, fileRows, pageRows] = await Promise.all([
    optionalList(config, `${prefix}/modules`, [['include[]', 'items'], ['include[]', 'content_details']], signal),
    optionalList(config, `${prefix}/files`, { 'content_types[]': 'application/pdf' }, signal),
    optionalList(config, `${prefix}/pages`, { published: 'true' }, signal),
  ]);
  const files = new Map((fileRows ?? []).map(pdfFile).filter(Boolean).map((file) => [file.id, file]));
  const pages = new Map();
  for (const page of pageRows ?? []) {
    if (accessible(page) && typeof page.url === 'string' && label(page.title)) pages.set(page.url, label(page.title));
  }

  const foundFiles = new Set();
  const foundPages = new Set();
  const groups = [];
  let itemsRestricted = false;
  // Canvas may omit inline items even when requested. Use its paginated endpoint
  // whenever an inline list is missing or known to be incomplete.
  for (const module of (moduleRows ?? []).filter(accessible)) {
    const id = canvasId(module.id);
    if (!id) continue;
    const inline = Array.isArray(module.items) && module.items_count === module.items.length;
    const items = inline ? module.items : await optionalList(config, `${prefix}/modules/${id}/items`, { 'include[]': 'content_details' }, signal);
    const group = { id, title: label(module.name) || 'Canvas module', files: [], pages: [] };
    if (!items) itemsRestricted = true;
    for (const item of (items ?? []).filter(accessible)) {
      if (item.type === 'File') {
        const fileId = canvasId(item.content_id);
        if (!fileId) continue;
        let file = files.get(fileId);
        if (!file && /\.pdf$/i.test(label(item.title))) {
          try {
            file = pdfFile((await jsonPage(config, new URL(`${prefix}/files/${fileId}`, config.origin), signal)).data);
          } catch (error) {
            if (!(error instanceof CanvasError) || ![403, 404].includes(error.status)) throw error;
          }
          if (file?.id === fileId) files.set(fileId, file);
        }
        if (file?.id !== fileId) continue;
        if (!group.files.some((entry) => entry.id === fileId)) group.files.push(file);
        foundFiles.add(fileId);
      } else if (item.type === 'Page' && typeof item.page_url === 'string') {
        const title = pages.get(item.page_url) ?? (pageRows === null ? label(item.title) : '');
        if (!title) continue;
        if (!group.pages.some((entry) => entry.id === item.page_url)) group.pages.push({ id: item.page_url, title });
        foundPages.add(item.page_url);
      }
    }
    groups.push(group);
  }
  const loose = {
    id: 'other',
    title: 'Other course materials',
    files: [...files.values()].filter(({ id }) => !foundFiles.has(id)),
    pages: [...pages].filter(([id]) => !foundPages.has(id)).map(([id, title]) => ({ id, title })),
  };
  if (loose.files.length || loose.pages.length) groups.push(loose);
  const restricted = [];
  if (moduleRows === null || itemsRestricted) restricted.push('modules');
  if (fileRows === null) restricted.push('the course files list');
  if (pageRows === null) restricted.push('the course pages list');
  return { groups, restricted };
}

function signedJcloudDownload(url) {
  const params = url.searchParams;
  const fields = ['X-Amz-Algorithm', 'X-Amz-Credential', 'X-Amz-Date', 'X-Amz-Expires',
    'X-Amz-SignedHeaders', 'X-Amz-Signature'];
  if (url.pathname === '/' || fields.some((key) => params.getAll(key).length !== 1)) return false;

  const scope = params.get('X-Amz-Credential');
  const stamp = params.get('X-Amz-Date');
  const lifetime = params.get('X-Amz-Expires');
  const parts = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(stamp);
  if (params.get('X-Amz-Algorithm') !== 'AWS4-HMAC-SHA256' ||
      !/^[^/]+\/\d{8}\/[^/]+\/s3\/aws4_request$/.test(scope) ||
      !params.get('X-Amz-SignedHeaders').split(';').includes('host') ||
      !/^[a-f0-9]{64}$/i.test(params.get('X-Amz-Signature')) ||
      !/^[1-9]\d{0,5}$/.test(lifetime) || Number(lifetime) > 604800 || !parts) return false;

  const [, year, month, day, hour, minute, second] = parts;
  const signedAt = Date.parse(`${year}-${month}-${day}T${hour}:${minute}:${second}Z`);
  const now = Date.now();
  return signedAt <= now + 5 * 60_000 && now < signedAt + Number(lifetime) * 1000;
}

export async function downloadCanvasPdf(config, courseId, fileId) {
  const signal = AbortSignal.timeout(35_000);
  const metadataUrl = new URL(`/api/v1/courses/${courseId}/files/${fileId}`, config.origin);
  const { data } = await jsonPage(config, metadataUrl, signal);
  const file = pdfFile(data);
  if (file?.id !== fileId) throw new CanvasError(415, 'The selected file is no longer available as a PDF.');
  if (file.bytes > MAX_PDF_BYTES) throw new CanvasError(413, 'This Canvas PDF exceeds the 10 MB limit.');

  if (typeof data.url !== 'string' || !data.url) throw new CanvasError(502, 'Canvas did not provide a PDF download link.');
  let url = httpsUrl(data.url, config.origin);
  const filePath = new RegExp(`^(?:/api/v1)?(?:/courses/${courseId})?/files/${fileId}(?:/download)?/?$`);
  let previousWasCanvas = false;
  let externalHop = false;
  for (let hop = 0; hop <= 4; hop += 1) {
    const onCanvas = !externalHop && url?.origin === config.origin && filePath.test(url.pathname);
    const trustedStorage = url && url.origin !== config.origin && (url.origin === jcloudOrigin
      ? previousWasCanvas && signedJcloudDownload(url)
      : config.storageOrigins.has(url.origin));
    if (!onCanvas && !trustedStorage) {
      throw new CanvasError(502, 'Canvas directed this download to an untrusted file destination.');
    }
    externalHop ||= !onCanvas;
    let response;
    try {
      response = await getCanvasFileResponse(url, { canvasOrigin: config.origin, token: onCanvas ? config.token : undefined, signal });
    } catch (error) {
      if (error instanceof UnsafeDownloadAddress) {
        throw new CanvasError(502, 'The Canvas file destination or its response headers failed download validation.');
      }
      if (signal.aborted) throw new CanvasError(504, 'The Canvas download timed out.');
      throw new CanvasError(502, 'Could not connect to the Canvas file destination.');
    }
    if (redirects.has(response.status)) {
      const location = response.headers.get('location');
      await response.body.cancel();
      if (url.origin === jcloudOrigin) throw new CanvasError(502, 'SJTU JCloud returned an unexpected file redirect.');
      previousWasCanvas = onCanvas;
      url = location ? httpsUrl(location, url) : undefined;
      continue;
    }
    if (response.status !== 200) {
      await response.body.cancel();
      throw responseError(response.status);
    }
    const encoding = response.headers.get('content-encoding')?.toLowerCase();
    const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
    if ((encoding && encoding !== 'identity') || !['application/pdf', 'application/octet-stream'].includes(type)) {
      await response.body.cancel();
      throw new CanvasError(415, 'The Canvas download did not return usable PDF bytes.');
    }
    const buffer = await boundedBody(response, MAX_PDF_BYTES, 'This Canvas PDF exceeds the 10 MB limit.', signal);
    if (file.bytes !== null && buffer.length !== file.bytes) {
      throw new CanvasError(502, 'The Canvas download size did not match the file metadata.');
    }
    return { file, buffer };
  }
  throw new CanvasError(502, 'Canvas returned too many download redirects.');
}
