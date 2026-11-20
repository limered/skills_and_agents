import { complexity, matchClose, matchOpen } from '../clike.mjs';
import { parseLcov } from '../coverage.mjs';
import { tokenize } from '../lexer.mjs';

const NOT_METHOD_NAMES = new Set([
  'if', 'for', 'while', 'switch', 'catch', 'with', 'function', 'return', 'typeof', 'new', 'await', 'super',
  'import', 'delete', 'void', 'in', 'of', 'instanceof', 'yield',
]);
const DECLARATIONS = new Set(['const', 'let', 'var']);
const OPENERS = ['(', '[', '{'];
const CLOSERS = [')', ']', '}'];

const isOp = (tok, ...values) => tok?.t === 'op' && values.includes(tok.v);
const isId = (tok, value) => tok?.t === 'id' && (value === undefined || tok.v === value);

function skipGeneric(tokens, open) {
  let depth = 0;
  for (let j = open; j < tokens.length; j++) {
    if (isOp(tokens[j], '<')) depth++;
    else if (isOp(tokens[j], '>') && --depth === 0) return j + 1;
  }
  return tokens.length;
}

// First token after a type annotation that starts at i.
function skipType(tokens, i) {
  let depth = 0;
  for (let j = i; j < tokens.length; j++) {
    if (isOp(tokens[j], '<', '(', '[')) depth++;
    else if (isOp(tokens[j], '>', ')', ']')) depth--;
    else if (depth === 0 && isOp(tokens[j], '{', '=>', ';', '=')) return j;
  }
  return tokens.length;
}

const endsStatement = (tok) => tok.t !== 'op' || isOp(tok, ')', ']', '}', '++', '--');

// Last token of an expression starting at i; also ends at a line break that starts a new statement (no semicolons).
function expressionEnd(tokens, i) {
  let depth = 0;
  for (let j = i; j < tokens.length; j++) {
    const tok = tokens[j];
    const newLine = j > i && tok.line > tokens[j - 1].line;
    if (depth === 0 && newLine && tok.t !== 'op' && endsStatement(tokens[j - 1])) return j - 1;
    if (isOp(tok, ...OPENERS)) depth++;
    else if (isOp(tok, ...CLOSERS) && --depth < 0) return j - 1;
    else if (depth === 0 && isOp(tok, ';')) return j;
    else if (depth === 0 && isOp(tok, ',')) return j - 1;
  }
  return tokens.length - 1;
}

function enclosingOpen(tokens, i) {
  let depth = 0;
  for (let k = i; k >= 0; k--) {
    if (isOp(tokens[k], ...CLOSERS)) depth++;
    else if (isOp(tokens[k], ...OPENERS) && depth-- === 0) return k;
  }
  return 0;
}

function declaredName(tokens, start) {
  const prev = tokens[start - 1];
  for (let k = start - 2; k >= 0 && tokens[k].line === prev.line; k--) {
    if (isId(tokens[k]) && DECLARATIONS.has(tokens[k].v)) return isId(tokens[k + 1]) ? tokens[k + 1].v : null;
  }
  return isId(tokens[start - 2]) ? tokens[start - 2].v : null;
}

function inferName(tokens, start) {
  const prev = tokens[start - 1];
  if (isOp(prev, '=')) return declaredName(tokens, start) ?? '<anonymous>';
  if (isOp(prev, ':') && isId(tokens[start - 2])) return tokens[start - 2].v;
  if (isOp(prev, '(', ',')) {
    const open = isOp(prev, '(') ? start - 1 : enclosingOpen(tokens, start - 2);
    if (isId(tokens[open - 1])) {
      let s = open - 1;
      while (isOp(tokens[s - 1], '.') && isId(tokens[s - 2])) s -= 2;
      return (isOp(tokens[s - 1], '=') && declaredName(tokens, s)) || tokens[open - 1].v;
    }
  }
  return '<anonymous>';
}

function functionKeywordAt(tokens, i) {
  let j = i + 1;
  if (isOp(tokens[j], '*')) j++;
  const own = isId(tokens[j]) ? tokens[j++].v : null;
  if (isOp(tokens[j], '<')) j = skipGeneric(tokens, j);
  if (!isOp(tokens[j], '(')) return null;
  let r = matchClose(tokens, j) + 1;
  if (isOp(tokens[r], ':')) r = skipType(tokens, r + 1);
  if (!isOp(tokens[r], '{')) return null;
  const start = isId(tokens[i - 1], 'async') ? i - 1 : i;
  return { start, name: own ?? inferName(tokens, start), bodyStart: r + 1, end: matchClose(tokens, r) };
}

function methodAt(tokens, paren) {
  let n = paren - 1;
  if (isOp(tokens[n], '>')) n = matchGenericBack(tokens, n);
  if (!isId(tokens[n]) || NOT_METHOD_NAMES.has(tokens[n].v) || isOp(tokens[n - 1], '.')) return null;
  let r = matchClose(tokens, paren) + 1;
  if (isOp(tokens[r], ':')) r = skipType(tokens, r + 1);
  if (!isOp(tokens[r], '{')) return null;
  return { start: n, name: tokens[n].v, bodyStart: r + 1, end: matchClose(tokens, r) };
}

function matchGenericBack(tokens, close) {
  let depth = 0;
  for (let j = close; j >= 0; j--) {
    if (isOp(tokens[j], '>')) depth++;
    else if (isOp(tokens[j], '<') && --depth === 0) return j - 1;
  }
  return -1;
}

function arrowStart(tokens, arrow) {
  let j = arrow - 1;
  if (!isOp(tokens[j], ')')) {
    let depth = 0;
    for (let k = j; k >= Math.max(0, arrow - 40); k--) {
      if (isOp(tokens[k], ')', ']', '}', '>')) depth++;
      else if (isOp(tokens[k], '(', '[', '{', '<') && --depth < 0) break;
      else if (depth === 0 && isOp(tokens[k], ':') && isOp(tokens[k - 1], ')')) {
        j = k - 1;
        break;
      } else if (depth === 0 && isOp(tokens[k], '=', ',', ';', '=>')) break;
    }
  }
  const p = isOp(tokens[j], ')') ? matchOpen(tokens, j) : j;
  return isId(tokens[p - 1], 'async') ? p - 1 : p;
}

function arrowAt(tokens, arrow) {
  const start = arrowStart(tokens, arrow);
  const end = isOp(tokens[arrow + 1], '{') ? matchClose(tokens, arrow + 1) : expressionEnd(tokens, arrow + 1);
  return { start, name: inferName(tokens, start), bodyStart: arrow + 1, end };
}

const isInterface = (tokens, i) => isId(tokens[i], 'interface') && isId(tokens[i + 1]);

const isTypeAlias = (tokens, i) =>
  isId(tokens[i], 'type') &&
  isId(tokens[i + 1]) &&
  isOp(tokens[i + 2], '=', '<') &&
  !isOp(tokens[i - 1], '.') &&
  !(isId(tokens[i - 1]) && DECLARATIONS.has(tokens[i - 1].v));

function typeDeclarationEnd(tokens, i) {
  if (isInterface(tokens, i)) {
    let brace = i;
    while (brace < tokens.length && !isOp(tokens[brace], '{')) brace++;
    return matchClose(tokens, brace);
  }
  let k = i + 2;
  if (isOp(tokens[k], '<')) k = skipGeneric(tokens, k);
  return expressionEnd(tokens, k + 1);
}

const withoutRanges = (tokens, from, to, ranges) =>
  tokens.slice(from, to + 1).filter((_, k) => !ranges.some(([s, e]) => from + k >= s && from + k <= e));

function addFunction(tokens, fn, prefix, out) {
  const path = [...prefix, fn.name];
  const entry = {
    name: path.join('.'),
    startLine: tokens[fn.start].line,
    endLine: tokens[fn.end].line,
    tokens: tokens.slice(fn.start, fn.end + 1),
  };
  out.push(entry);
  const nested = scan(tokens, fn.bodyStart, fn.end, path, out);
  entry.complexity = complexity(withoutRanges(tokens, fn.start, fn.end, nested), 'ts');
  return fn.end;
}

// Functions between token indexes from..to, in source order. Returns the ranges of the functions found at this level.
function scan(tokens, from, to, prefix, out) {
  const ranges = [];
  const classes = [];
  let pendingClass = null;
  let depth = 0;
  const found = (fn) => {
    ranges.push([fn.start, fn.end]);
    return addFunction(tokens, fn, [...prefix, ...classes.map((c) => c.name)], out);
  };
  for (let i = from; i <= to; i++) {
    const tok = tokens[i];
    if (isId(tok, 'class') && isId(tokens[i + 1]) && tokens[i + 1].v !== 'extends') pendingClass = tokens[i + 1].v;
    else if (isInterface(tokens, i) || isTypeAlias(tokens, i)) i = typeDeclarationEnd(tokens, i);
    else if (isId(tok, 'function')) {
      const fn = functionKeywordAt(tokens, i);
      if (fn) i = found(fn);
    } else if (isOp(tok, '{')) {
      depth++;
      if (pendingClass) classes.push({ name: pendingClass, depth });
      pendingClass = null;
    } else if (isOp(tok, '}')) {
      if (classes.at(-1)?.depth === depth) classes.pop();
      depth--;
    } else if (isOp(tok, '(')) {
      const fn = methodAt(tokens, i);
      if (fn) i = found(fn);
    } else if (isOp(tok, '=>')) i = found(arrowAt(tokens, i));
  }
  return ranges;
}

// Every function of TS/JS tokens, nested ones included; a function's complexity leaves out its nested functions.
export function tsFunctions(tokens) {
  const out = [];
  scan(tokens, 0, tokens.length - 1, [], out);
  return out;
}

const SCRIPT = /<script\b[^>]*>([\s\S]*?)<\/script>/g;

function scriptBlocks(source) {
  const blocks = [];
  for (const m of source.matchAll(SCRIPT)) {
    const start = m.index + m[0].indexOf('>') + 1;
    const offset = source.slice(0, start).split('\n').length - 1;
    blocks.push(tokenize(m[1], 'ts').map((t) => ({ ...t, line: t.line + offset })));
  }
  return blocks;
}

export function vueFunctions(source, file = '') {
  const blocks = file.endsWith('.vue') ? scriptBlocks(source) : [tokenize(source, 'ts')];
  return blocks.flatMap(tsFunctions);
}

export const vue = {
  name: 'vue',
  extensions: ['.vue', '.ts', '.js', '.mts', '.mjs', '.cts', '.cjs'],
  excludes: ['**/*.test.*', '**/*.spec.*', '**/*.stories.*', '**/*.d.ts', '**/*.config.*', '**/coverage/**', '**/public/**'],
  coverage: {
    testCommand: 'npx vitest run --coverage --coverage.reporter=lcovonly --coverage.reportsDirectory="{out}"',
    file: 'lcov.info',
    parse: parseLcov,
  },
  functions: vueFunctions,
};
