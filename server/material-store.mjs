import { randomUUID } from 'node:crypto';
import { link, lstat, mkdir, readFile, readdir, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const directory = fileURLToPath(new URL('../.coursepath-data/', import.meta.url));
const documentId = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/;

export async function listMaterials() {
  const entries = await readdir(directory).catch((error) => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  const materials = await Promise.all(entries.filter((entry) => entry.endsWith('.json'))
    .map((entry) => readMaterial(entry.slice(0, -5))));
  return materials.filter(Boolean).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
}

export async function readMaterial(id) {
  if (!documentId.test(id)) return null;
  return readRecord(`${id}.json`);
}

export function readCanvasCourse() {
  return readRecord('canvas-course.json');
}

async function readRecord(name) {
  try {
    return JSON.parse(await readFile(join(directory, name), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

export function saveMaterial(material) {
  return writeRecord(`${material.id}.json`, material);
}

export async function originalPdfPath(id, bytes) {
  if (!documentId.test(id)) return null;
  const path = join(directory, `${id}.pdf`);
  const info = await lstat(path).catch((error) => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  return info?.isFile() && info.size === bytes ? path : null;
}

export function saveOriginalPdf(id, buffer) {
  if (!documentId.test(id)) throw new Error('Invalid material ID.');
  return writeRecord(`${id}.pdf`, buffer, true);
}

export async function insertMaterialWithOriginal(material, buffer) {
  if (await readMaterial(material.id)) return false;
  if (!await saveOriginalPdf(material.id, buffer)) {
    const path = await originalPdfPath(material.id, buffer.length);
    if (!path || !(await readFile(path)).equals(buffer)) throw new Error('Stored original does not match the new PDF.');
  }
  return writeRecord(`${material.id}.json`, material, true);
}

export function selectCanvasCourse(course) {
  return writeRecord('canvas-course.json', course, true);
}

async function writeRecord(name, record, onlyNew = false) {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const temporary = join(directory, `${randomUUID()}.tmp`);
  const target = join(directory, name);
  await writeFile(temporary, Buffer.isBuffer(record) ? record : JSON.stringify(record), { flag: 'wx', mode: 0o600 });
  try {
    if (onlyNew) await link(temporary, target);
    else await rename(temporary, target);
    return true;
  } catch (error) {
    if (onlyNew && error.code === 'EEXIST') return false;
    throw error;
  } finally {
    await unlink(temporary).catch((error) => {
      if (error.code !== 'ENOENT') throw error;
    });
  }
}
