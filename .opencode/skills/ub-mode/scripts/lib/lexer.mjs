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

const closesQuote = (src, j, quote, verbatim) => src[j] === quote && !(verbatim && src[j + 1] === quote);

function skipQuotedChar(src, j, quote, { verbatim = false, interpolated = false, lang }) {
  if (verbatim && src[j] === quote) return j + 2;
  if (!verbatim && src[j] === '\\') return j + 2;
  if (!interpolated || src[j] !== '{') return j + 1;
  return src[j + 1] === '{' ? j + 2 : skipHole(src, j + 1, lang);
}

function readQuoted(src, i, quote, opts) {
  let j = i + 1;
  while (j < src.length) {
    if (closesQuote(src, j, quote, opts.verbatim)) return j + 1;
    if (src[j] === '\n' && !opts.verbatim) return j;
    j = skipQuotedChar(src, j, quote, opts);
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

const regexFlagsEnd = (src, j) => {
  while (/[a-z]/i.test(src[j] ?? '')) j++;
  return j;
};

function readRegex(src, i) {
  let inClass = false;
  for (let j = i + 1; j < src.length; j++) {
    const c = src[j];
    if (c === '\\') j++;
    else if (c === '\n') return -1;
    else if (c === '/' && !inClass) return regexFlagsEnd(src, j + 1);
    else inClass = c === '[' || (inClass && c !== ']');
  }
  return -1;
}

const push = (s, t, v) => s.tokens.push({ t, v, line: s.line });

function skipLine(s) {
  while (s.i < s.src.length && s.src[s.i] !== '\n') s.i++;
  return true;
}

function newline(s) {
  if (s.src[s.i] !== '\n') return false;
  s.line++;
  s.i++;
  s.lineStart = true;
  return true;
}

function space(s) {
  if (!/\s|\uFEFF/.test(s.src[s.i])) return false;
  s.i++;
  return true;
}

const preprocessor = (s) => s.lang === 'csharp' && s.lineStart && s.src[s.i] === '#' && skipLine(s);

const lineComment = (s) => s.src.startsWith('//', s.i) && skipLine(s);

function blockComment(s) {
  if (!s.src.startsWith('/*', s.i)) return false;
  const end = s.src.indexOf('*/', s.i + 2);
  const stop = end < 0 ? s.src.length : end + 2;
  s.line += countLines(s.src, s.i, stop);
  s.i = stop;
  return true;
}

// Consumes a string literal that ends at `end` as one 'str' token; false when none starts at s.i.
export function takeString(s, end, push) {
  if (end <= s.i) return false;
  push(s, 'str', '"');
  s.line += countLines(s.src, s.i, end);
  s.i = end;
  return true;
}

const string = (s) => takeString(s, readString(s.src, s.i, s.lang), push);

function word(s, t, part) {
  let j = s.i + 1;
  while (j < s.src.length && part.test(s.src[j])) j++;
  push(s, t, s.src.slice(s.i, j));
  s.i = j;
  return true;
}

const startsNumber = (src, i) => /\d/.test(src[i]) || (src[i] === '.' && /\d/.test(src[i + 1] ?? ''));

const number = (s) => startsNumber(s.src, s.i) && word(s, 'num', /[\w.]/);

const identifier = (s) => ID_START.test(s.src[s.i]) && word(s, 'id', ID_PART);

function regex(s) {
  if (s.lang !== 'ts' || s.src[s.i] !== '/' || !regexAllowed(s.tokens)) return false;
  const end = readRegex(s.src, s.i);
  if (end < 0) return false;
  push(s, 'str', '/');
  s.i = end;
  return true;
}

function operator(s) {
  const { src, i } = s;
  const op = s.lang === 'csharp' && src.startsWith('?[', i) ? '?[' : (OPS.find((o) => src.startsWith(o, i)) ?? src[i]);
  push(s, 'op', op);
  s.i += op.length;
  return true;
}

const LEADING = [newline, space, preprocessor];
const READERS = [lineComment, blockComment, string, number, identifier, regex, operator];

// Tokens of C-like source (lang 'csharp' or 'ts'): { t: 'id' | 'num' | 'str' | 'op', v, line }.
// Comments, whitespace and C# preprocessor lines are dropped; every string or regex literal is one 'str' token.
export function tokenize(src, lang) {
  const s = { src, lang, i: 0, line: 1, lineStart: true, tokens: [] };
  while (s.i < src.length) {
    if (LEADING.some((read) => read(s))) continue;
    s.lineStart = false;
    READERS.some((read) => read(s));
  }
  return s.tokens;
}
