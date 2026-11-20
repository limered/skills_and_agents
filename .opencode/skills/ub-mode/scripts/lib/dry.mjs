const KEYWORDS = new Set([
  // shared
  'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'default', 'break', 'continue', 'return', 'try', 'catch',
  'finally', 'throw', 'new', 'this', 'null', 'true', 'false', 'in', 'is', 'as', 'await', 'async', 'class', 'static',
  'const', 'var', 'void', 'typeof', 'super', 'yield',
  // C#
  'foreach', 'using', 'lock', 'base', 'out', 'ref', 'params', 'readonly', 'public', 'private', 'protected',
  'internal', 'override', 'virtual', 'abstract', 'sealed', 'int', 'long', 'bool', 'string', 'decimal', 'double',
  'float', 'object', 'char', 'byte', 'when', 'and', 'or', 'not', 'nameof', 'checked', 'record', 'struct',
  // TS
  'function', 'let', 'of', 'instanceof', 'delete', 'undefined', 'export', 'import', 'extends',
  // GDScript
  'func', 'elif', 'match', 'pass', 'self', 'signal', 'preload',
]);

export const SHINGLE = 5;
export const MIN_LINES = 4;
export const MIN_TOKENS = 25;

const hash = (text) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
};

// Token text with names and literals replaced; keywords, operators and called names stay. The function's own name goes too.
export function normalize(fn) {
  const own = fn.name.split('.').at(-1);
  let ownSeen = false;
  return fn.tokens.map((tok, i) => {
    if (tok.t === 'str' || tok.t === 'num') return '$lit';
    if (tok.t !== 'id' || KEYWORDS.has(tok.v)) return tok.v;
    const next = fn.tokens[i + 1];
    const isCall = next?.t === 'op' && next.v === '(';
    if (!isCall) return '$id';
    if (tok.v === own && !ownSeen) {
      ownSeen = true;
      return '$id';
    }
    return tok.v;
  });
}

// Shingle counts of the normalized tokens.
export function fingerprint(fn) {
  const norm = normalize(fn);
  const counts = new Map();
  for (let i = 0; i + SHINGLE <= norm.length; i++) {
    const h = hash(norm.slice(i, i + SHINGLE).join(' '));
    counts.set(h, (counts.get(h) ?? 0) + 1);
  }
  return { counts, total: Math.max(0, norm.length - SHINGLE + 1) };
}

// Multiset Jaccard: shared shingles over all shingles, each counted as often as it occurs.
export function jaccard(a, b) {
  let shared = 0;
  for (const [h, n] of a.counts) shared += Math.min(n, b.counts.get(h) ?? 0);
  return shared / (a.total + b.total - shared);
}

const contains = (a, b) => a.startLine <= b.startLine && b.endLine <= a.endLine;
const nested = (a, b) => a.file === b.file && (contains(a, b) || contains(b, a));
const before = (a, b) => a.file < b.file || (a.file === b.file && a.startLine < b.startLine);
const location = ({ file, name, startLine, endLine }) => ({ file, name, startLine, endLine });

export const isLargeEnough = (fn) => fn.endLine - fn.startLine + 1 >= MIN_LINES && fn.tokens.length >= MIN_TOKENS;

// Pairs of functions at or above the threshold where at least one side is a target.
export function duplicatePairs(functions, isTarget, threshold) {
  const items = functions
    .filter(isLargeEnough)
    .map((fn) => ({ fn, fp: fingerprint(fn), target: isTarget(fn) }))
    .sort((a, b) => a.fp.total - b.fp.total);
  const pairs = [];
  for (let i = 0; i < items.length; i++) {
    const a = items[i];
    for (let j = i + 1; j < items.length; j++) {
      const b = items[j];
      if (a.fp.total < threshold * b.fp.total) break;
      if ((!a.target && !b.target) || nested(a.fn, b.fn)) continue;
      const score = jaccard(a.fp, b.fp);
      if (score < threshold) continue;
      const [left, right] = before(a.fn, b.fn) ? [a.fn, b.fn] : [b.fn, a.fn];
      pairs.push({ score: Math.round(score * 100) / 100, left: location(left), right: location(right) });
    }
  }
  pairs.sort((p, q) => q.score - p.score || (before(p.left, q.left) ? -1 : 1));
  return { compared: items.length, pairs };
}
