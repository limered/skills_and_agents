import { existsSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { relPath } from './files.mjs';

const decodeXml = (s) =>
  s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

const attr = (attrs, name) => {
  const m = attrs.match(new RegExp(`\\b${name}="([^"]*)"`));
  return m ? decodeXml(m[1]) : undefined;
};

function addHits(files, file, line, hits) {
  let lines = files.get(file);
  if (!lines) files.set(file, (lines = new Map()));
  lines.set(line, Math.max(lines.get(line) ?? 0, hits));
}

export function parseLcov(text, root) {
  const files = new Map();
  let current = null;
  for (const raw of text.split(/\r?\n/)) {
    if (raw.startsWith('SF:')) current = relPath(root, raw.slice(3).trim());
    else if (raw.startsWith('DA:') && current) {
      const [line, hits] = raw.slice(3).split(',');
      addHits(files, current, Number(line), Number(hits));
    } else if (raw === 'end_of_record') current = null;
  }
  return files;
}

function resolveSource(filename, sources) {
  if (isAbsolute(filename)) return filename;
  for (const source of sources) {
    const candidate = join(source, filename);
    if (existsSync(candidate)) return candidate;
  }
  return sources.length ? join(sources[0], filename) : filename;
}

export function parseCobertura(text, root) {
  const sources = [...text.matchAll(/<source>([^<]*)<\/source>/g)].map((m) => decodeXml(m[1]).trim());
  const files = new Map();
  for (const cls of text.matchAll(/<class\b([^>]*)>([\s\S]*?)<\/class>/g)) {
    const filename = attr(cls[1], 'filename');
    if (!filename) continue;
    const file = relPath(root, resolveSource(filename, sources));
    for (const line of cls[2].matchAll(/<line\b([^>]*)>/g)) {
      addHits(files, file, Number(attr(line[1], 'number')), Number(attr(line[1], 'hits')));
    }
  }
  return files;
}

export function mergeCoverage(maps) {
  const files = new Map();
  for (const map of maps) {
    for (const [file, lines] of map) {
      for (const [line, hits] of lines) addHits(files, file, line, hits);
    }
  }
  return files;
}
