// A note next to each original that a copy took the place of, so that every JellyMaker that uses the library knows it, also one
// that is installed again. Paths are kept as they are seen from the library, as it can be reached in different ways.
import { posix } from 'node:path';

export const folderOf = (root) => posix.join(root, '.jellymaker', 'originals');
export const notePath = (o) => posix.join(folderOf(o.root), `${o.id}.json`);
export const isNote = (name) => /^[\w-]{1,64}\.json$/.test(name);

export function toNote({ name, path, size, copy, files, at, root }) {
  const from = (p) => posix.relative(root, p);
  return `${JSON.stringify({ name, path: from(path), size, copy, files: files.map(from), at })}\n`;
}
// Null when it is not a note, or tells about something outside the library: the files in it can be moved and deleted.
export function fromNote(root, id, text) {
  let note;
  try { note = JSON.parse(text); } catch { return null; }
  const inside = (p) => typeof p === 'string' && p !== '' && !posix.isAbsolute(p) && posix.normalize(p) === p && !p.split('/').some((x) => x.startsWith('..') || x === '.jellymaker' || x === '.');
  const { name, path, size, copy, files, at } = note ?? {};
  if (!inside(path) || !Array.isArray(files) || !files.length || !files.every((f) => inside(f) && posix.dirname(f) === posix.dirname(path)) || ![size, copy].every((n) => Number.isSafeInteger(n) && n >= 0)) return null;
  return { id, name: String(name ?? posix.basename(path)), path: posix.join(root, path), kept: posix.join(folderOf(root), path), size, copy, root, files: files.map((f) => posix.join(root, f)), at: Number(at) || 0 };
}
