const OPS = [
  '...', '===', '!==', '**=', '<<=', '&&=', '||=', '??=', '?.', '=>', '==', '!=', '<=', '>=', '&&', '||',
  '??', '++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '**', '::', '->', '<<',
];
const REGEX_AFTER_WORD = new Set([
  'return', 'typeof', 'case', 'do', 'else', 'in', 'of', 'new', 'delete', 'void', 'throw', 'instanceof', 'yield', 'await',
]);
const ID_START = /[A-Za-z_$@#\u0080-\uffff]/;
const ID_PART = /[\w$\u0080-\uffff]/;

const countLines = (src, from, to) => {
  let n = 0;
  for (let i = from; i < to; i++) if (src[i] === '\n') n++;
  return n;
};

function skipHole(src, i, lang) {
  let depth = 1;
  while (i < src.length) {
    const end = readString(src, i, lang);
    if (end > i) {
      i = end;
      continue;
    }
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) return i + 1;
    i++;
  }
  return i;
}

function readQuoted(src, i, quote, { verbatim = false, interpolated = false, lang }) {
  let j = i + 1;
  while (j < src.length) {
    const c = src[j];
    if (verbatim && c === quote && src[j + 1] === quote) j += 2;
    else if (!verbatim && c === '\\') j += 2;
    else if (c === quote) return j + 1;
    else if (!verbatim && c === '\n') return j;
    else if (interpolated && c === '{' && src[j + 1] === '{') j += 2;
    else if (interpolated && c === '{') j = skipHole(src, j + 1, lang);
    else j++;
  }
  return j;
}

function readCsharpString(src, i) {
  let j = i;
  while (src[j] === '$' || src[j] === '@') j++;
  const prefix = src.slice(i, j);
  if (src[j] === "'" && !prefix) return readQuoted(src, j, "'", { lang: 'csharp' });
  if (src[j] !== '"') return -1;
  if (src.startsWith('"""', j)) {
    let q = 0;
    while (src[j + q] === '"') q++;
    const end = src.indexOf('"'.repeat(q), j + q);
    return end < 0 ? src.length : end + q;
  }
  return readQuoted(src, j, '"', { verbatim: prefix.includes('@'), interpolated: prefix.includes('$'), lang: 'csharp' });
}

function readTsString(src, i) {
  const c = src[i];
  if (c === '"' || c === "'") return readQuoted(src, i, c, { lang: 'ts' });
  if (c !== '`') return -1;
  let j = i + 1;
  while (j < src.length) {
    if (src[j] === '\\') j += 2;
    else if (src[j] === '`') return j + 1;
    else if (src[j] === '$' && src[j + 1] === '{') j = skipHole(src, j + 2, 'ts');
    else j++;
  }
  return j;
}

const readString = (src, i, lang) => (lang === 'csharp' ? readCsharpString(src, i) : readTsString(src, i));

function regexAllowed(tokens) {
  const last = tokens.at(-1);
  if (!last) return true;
  if (last.t === 'num' || last.t === 'str') return false;
  if (last.t === 'id') return REGEX_AFTER_WORD.has(last.v);
  return ![')', ']', '}', '++', '--'].includes(last.v);
}

function readRegex(src, i) {
  let inClass = false;
  for (let j = i + 1; j < src.length; j++) {
    const c = src[j];
    if (c === '\\') j++;
    else if (c === '\n') return -1;
    else if (c === '[') inClass = true;
    else if (c === ']') inClass = false;
    else if (c === '/' && !inClass) {
      j++;
      while (/[a-z]/i.test(src[j] ?? '')) j++;
      return j;
    }
  }
  return -1;
}

// Tokens of C-like source (lang 'csharp' or 'ts'): { t: 'id' | 'num' | 'str' | 'op', v, line }.
// Comments, whitespace and C# preprocessor lines are dropped; every string or regex literal is one 'str' token.
export function tokenize(src, lang) {
  const tokens = [];
  let i = 0;
  let line = 1;
  let lineStart = true;
  const push = (t, v, at) => tokens.push({ t, v, line: at });
  while (i < src.length) {
    const c = src[i];
    if (c === '\n') {
      line++;
      i++;
      lineStart = true;
      continue;
    }
    if (/\s|\uFEFF/.test(c)) {
      i++;
      continue;
    }
    if (lang === 'csharp' && c === '#' && lineStart) {
      while (i < src.length && src[i] !== '\n') i++;
      continue;
    }
    lineStart = false;
    if (c === '/' && src[i + 1] === '/') {
      while (i < src.length && src[i] !== '\n') i++;
      continue;
    }
    if (c === '/' && src[i + 1] === '*') {
      const end = src.indexOf('*/', i + 2);
      const stop = end < 0 ? src.length : end + 2;
      line += countLines(src, i, stop);
      i = stop;
      continue;
    }
    const strEnd = readString(src, i, lang);
    if (strEnd > i) {
      push('str', '"', line);
      line += countLines(src, i, strEnd);
      i = strEnd;
      continue;
    }
    if (/\d/.test(c) || (c === '.' && /\d/.test(src[i + 1] ?? ''))) {
      let j = i + 1;
      while (j < src.length && /[\w.]/.test(src[j])) j++;
      push('num', src.slice(i, j), line);
      i = j;
      continue;
    }
    if (ID_START.test(c)) {
      let j = i + 1;
      while (j < src.length && ID_PART.test(src[j])) j++;
      push('id', src.slice(i, j), line);
      i = j;
      continue;
    }
    if (lang === 'ts' && c === '/' && regexAllowed(tokens)) {
      const end = readRegex(src, i);
      if (end > 0) {
        push('str', '/', line);
        i = end;
        continue;
      }
    }
    const op = lang === 'csharp' && src.startsWith('?[', i) ? '?[' : (OPS.find((o) => src.startsWith(o, i)) ?? c);
    push('op', op, line);
    i += op.length;
  }
  return tokens;
}
