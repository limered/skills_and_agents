import { countLines } from '../lexer.mjs';

const OPS = ['**=', '<<=', '>>=', '->', ':=', '==', '!=', '<=', '>=', '&&', '||', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '**', '<<', '>>'];
const DECISIONS = new Set(['if', 'elif', 'for', 'while', 'and', 'or']);
const LOGICAL = new Set(['&&', '||']);

const lineIndent = (src, pos) => {
  let k = pos;
  while (src[k] === ' ' || src[k] === '\t') k++;
  return k - pos;
};

function tripleQuotedEnd(src, j, quote) {
  const end = src.indexOf(quote.repeat(3), j + 3);
  return end < 0 ? src.length : end + 3;
}

function quotedEnd(src, j, quote) {
  for (j++; j < src.length; j++) {
    if (src[j] === '\\') j++;
    else if (src[j] === quote) return j + 1;
    else if (src[j] === '\n') return j;
  }
  return j;
}

function readString(src, i) {
  const j = src[i] === 'r' ? i + 1 : i;
  const quote = src[j];
  if (quote !== '"' && quote !== "'") return -1;
  return src.startsWith(quote.repeat(3), j) ? tripleQuotedEnd(src, j, quote) : quotedEnd(src, j, quote);
}

function push(s, t, v) {
  s.tokens.push({ t, v, line: s.line, first: s.first, indent: s.indent, depth: s.depth, cont: s.cont });
  s.first = false;
}

function newline(s) {
  if (s.src[s.i] !== '\n') return false;
  s.line++;
  s.i++;
  s.first = true;
  s.cont = s.pendingCont;
  s.pendingCont = false;
  s.indent = lineIndent(s.src, s.i);
  return true;
}

function space(s) {
  if (!' \t\r\uFEFF'.includes(s.src[s.i])) return false;
  s.i++;
  return true;
}

function continuation(s) {
  if (s.src[s.i] !== '\\' || !/^\r?\n/.test(s.src.slice(s.i + 1, s.i + 3))) return false;
  s.pendingCont = true;
  s.i++;
  return true;
}

function comment(s) {
  if (s.src[s.i] !== '#') return false;
  while (s.i < s.src.length && s.src[s.i] !== '\n') s.i++;
  return true;
}

function string(s) {
  const end = readString(s.src, s.i);
  if (end <= s.i) return false;
  push(s, 'str', '"');
  s.line += countLines(s.src, s.i, end);
  s.i = end;
  return true;
}

function word(s, t, start, part) {
  if (!start.test(s.src[s.i])) return false;
  let j = s.i + 1;
  while (j < s.src.length && part.test(s.src[j])) j++;
  push(s, t, s.src.slice(s.i, j));
  s.i = j;
  return true;
}

const number = (s) => word(s, 'num', /\d/, /[\w.]/);

const identifier = (s) => word(s, 'id', /[A-Za-z_@\u0080-\uffff]/, /[\w\u0080-\uffff]/);

const bracketDelta = (op) => ('([{'.includes(op) ? 1 : ')]}'.includes(op) ? -1 : 0);

function operator(s) {
  const op = OPS.find((o) => s.src.startsWith(o, s.i)) ?? s.src[s.i];
  push(s, 'op', op);
  s.depth = Math.max(0, s.depth + bracketDelta(op));
  s.i += op.length;
  return true;
}

const READERS = [newline, space, continuation, comment, string, number, identifier, operator];

// Tokens of GDScript: { t, v, line, first, indent, depth, cont }. `first` marks the first token of a physical line,
// `indent` that line's leading whitespace, `depth` the bracket depth before the token, `cont` a line after a backslash.
export function tokenizeGd(src) {
  const s = { src, i: 0, line: 1, depth: 0, first: true, cont: false, pendingCont: false, indent: lineIndent(src, 0), tokens: [] };
  while (s.i < src.length) READERS.some((read) => read(s));
  return s.tokens;
}

const startsStatement = (tok, depth) => tok.first && tok.depth === depth && !tok.cont;

function matchPatterns(tokens, at) {
  const match = tokens[at];
  let level = null;
  let patterns = 0;
  for (let j = at + 1; j < tokens.length; j++) {
    const tok = tokens[j];
    if (!startsStatement(tok, match.depth)) continue;
    if (tok.indent <= match.indent) break;
    level ??= tok.indent;
    if (tok.indent === level && !(tok.v === '_' && tokens[j + 1]?.v === ':')) patterns++;
  }
  return patterns;
}

function complexity(tokens) {
  let cc = 1;
  for (let i = 0; i < tokens.length; i++) {
    const { t, v } = tokens[i];
    if (t === 'id' && DECISIONS.has(v)) cc++;
    else if (t === 'op' && LOGICAL.has(v)) cc++;
    else if (t === 'id' && v === 'match') cc += matchPatterns(tokens, i);
  }
  return cc;
}

function functionEnd(tokens, head) {
  let end = head;
  for (let j = head + 1; j < tokens.length; j++) {
    if (startsStatement(tokens[j], 0) && tokens[j].indent <= tokens[head].indent) break;
    end = j;
  }
  return end;
}

// Updates the inner-class stack for the statement at i; true when it declares a class.
function enterClass(tokens, i, classes) {
  while (classes.length && tokens[i].indent <= classes.at(-1).indent) classes.pop();
  if (tokens[i].v !== 'class' || tokens[i + 1]?.t !== 'id') return false;
  classes.push({ name: tokens[i + 1].v, indent: tokens[i].indent });
  return true;
}

function functionName(tokens, i) {
  const f = tokens[i].v === 'static' ? i + 1 : i;
  return tokens[f]?.v === 'func' && tokens[f + 1]?.t === 'id' ? tokens[f + 1].v : null;
}

function entry(tokens, start, end, name) {
  const body = tokens.slice(start, end + 1);
  return { name, startLine: tokens[start].line, endLine: tokens[end].line, complexity: complexity(body), tokens: body };
}

// Functions declared with `func` (static and in inner classes); lambdas count toward the function they are in.
export function gdFunctions(source) {
  const tokens = tokenizeGd(source);
  const out = [];
  const classes = [];
  for (let i = 0; i < tokens.length; i++) {
    if (!startsStatement(tokens[i], 0) || enterClass(tokens, i, classes)) continue;
    const name = functionName(tokens, i);
    if (!name) continue;
    const end = functionEnd(tokens, i);
    out.push(entry(tokens, i, end, [...classes.map((c) => c.name), name].join('.')));
    i = end;
  }
  return out;
}

export const gdscript = {
  name: 'gdscript',
  extensions: ['.gd'],
  excludes: ['**/addons/**', '**/*_test.gd', '**/test_*.gd'],
  coverage: null,
  functions: gdFunctions,
};
