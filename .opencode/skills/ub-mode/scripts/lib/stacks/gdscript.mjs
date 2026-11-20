const OPS = ['**=', '<<=', '>>=', '->', ':=', '==', '!=', '<=', '>=', '&&', '||', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '**', '<<', '>>'];
const DECISIONS = new Set(['if', 'elif', 'for', 'while', 'and', 'or']);
const LOGICAL = new Set(['&&', '||']);

const lineIndent = (src, pos) => {
  let k = pos;
  while (src[k] === ' ' || src[k] === '\t') k++;
  return k - pos;
};

function readString(src, i) {
  let j = src[i] === 'r' ? i + 1 : i;
  const quote = src[j];
  if (quote !== '"' && quote !== "'") return -1;
  if (src.startsWith(quote.repeat(3), j)) {
    const end = src.indexOf(quote.repeat(3), j + 3);
    return end < 0 ? src.length : end + 3;
  }
  for (j++; j < src.length; j++) {
    if (src[j] === '\\') j++;
    else if (src[j] === quote) return j + 1;
    else if (src[j] === '\n') return j;
  }
  return j;
}

// Tokens of GDScript: { t, v, line, first, indent, depth, cont }. `first` marks the first token of a physical line,
// `indent` that line's leading whitespace, `depth` the bracket depth before the token, `cont` a line after a backslash.
export function tokenizeGd(src) {
  const tokens = [];
  let i = 0;
  let line = 1;
  let depth = 0;
  let first = true;
  let cont = false;
  let pendingCont = false;
  let indent = lineIndent(src, 0);
  const push = (t, v, at) => {
    tokens.push({ t, v, line: at, first, indent, depth, cont });
    first = false;
  };
  while (i < src.length) {
    const c = src[i];
    if (c === '\n') {
      line++;
      i++;
      first = true;
      cont = pendingCont;
      pendingCont = false;
      indent = lineIndent(src, i);
      continue;
    }
    if (c === ' ' || c === '\t' || c === '\r' || c === '\uFEFF') {
      i++;
      continue;
    }
    if (c === '\\' && /^\r?\n/.test(src.slice(i + 1, i + 3))) {
      pendingCont = true;
      i++;
      continue;
    }
    if (c === '#') {
      while (i < src.length && src[i] !== '\n') i++;
      continue;
    }
    const strEnd = readString(src, i);
    if (strEnd > i) {
      push('str', '"', line);
      for (let k = i; k < strEnd; k++) if (src[k] === '\n') line++;
      i = strEnd;
      continue;
    }
    if (/\d/.test(c)) {
      let j = i + 1;
      while (j < src.length && /[\w.]/.test(src[j])) j++;
      push('num', src.slice(i, j), line);
      i = j;
      continue;
    }
    if (/[A-Za-z_@\u0080-\uffff]/.test(c)) {
      let j = i + 1;
      while (j < src.length && /[\w\u0080-\uffff]/.test(src[j])) j++;
      push('id', src.slice(i, j), line);
      i = j;
      continue;
    }
    const op = OPS.find((o) => src.startsWith(o, i)) ?? c;
    push('op', op, line);
    if ('([{'.includes(op)) depth++;
    else if (')]}'.includes(op)) depth = Math.max(0, depth - 1);
    i += op.length;
  }
  return tokens;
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

// Functions declared with `func` (static and in inner classes); lambdas count toward the function they are in.
export function gdFunctions(source) {
  const tokens = tokenizeGd(source);
  const out = [];
  const classes = [];
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (!startsStatement(tok, 0)) continue;
    while (classes.length && tok.indent <= classes.at(-1).indent) classes.pop();
    if (tok.v === 'class' && tokens[i + 1]?.t === 'id') {
      classes.push({ name: tokens[i + 1].v, indent: tok.indent });
      continue;
    }
    const f = tok.v === 'static' ? i + 1 : i;
    if (tokens[f]?.v !== 'func' || tokens[f + 1]?.t !== 'id') continue;
    const end = functionEnd(tokens, i);
    const body = tokens.slice(i, end + 1);
    out.push({
      name: [...classes.map((c) => c.name), tokens[f + 1].v].join('.'),
      startLine: tok.line,
      endLine: tokens[end].line,
      complexity: complexity(body),
      tokens: body,
    });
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
