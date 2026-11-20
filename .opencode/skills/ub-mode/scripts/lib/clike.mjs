const OPEN = new Set(['(', '[', '{', '?[']);
const CLOSE = new Set([')', ']', '}']);
const DECISIONS = {
  csharp: new Set(['if', 'while', 'for', 'foreach', 'case', 'catch', 'and', 'or']),
  ts: new Set(['if', 'while', 'for', 'case', 'catch']),
};
const LOGICAL = new Set(['&&', '||', '??', '&&=', '||=', '??=']);
const NOT_TERNARY_NEXT = new Set([':', ')', ',', '=', ';', '>', ']', '?', '.']);

const op = (token) => (token?.t === 'op' ? token.v : null);

export const isOp = (tok, ...values) => tok?.t === 'op' && values.includes(tok.v);

export const isId = (tok, value) => tok?.t === 'id' && (value === undefined || tok.v === value);

const bracketDelta = (v) => (OPEN.has(v) ? 1 : CLOSE.has(v) ? -1 : 0);

// Block tracking for naming: ctx = { classes, pendingClass, depth }; a pending class opens with the next '{'.
export function openBlock(ctx) {
  ctx.depth++;
  if (ctx.pendingClass) ctx.classes.push({ name: ctx.pendingClass, depth: ctx.depth });
  ctx.pendingClass = null;
}

export function closeBlock(ctx) {
  if (ctx.classes.at(-1)?.depth === ctx.depth) ctx.classes.pop();
  ctx.depth--;
}

export function matchClose(tokens, open) {
  let depth = 0;
  for (let j = open; j < tokens.length; j++) {
    const v = op(tokens[j]);
    if (OPEN.has(v)) depth++;
    else if (CLOSE.has(v) && --depth === 0) return j;
  }
  return tokens.length - 1;
}

export function matchOpen(tokens, close) {
  let depth = 0;
  for (let j = close; j >= 0; j--) {
    const v = op(tokens[j]);
    if (CLOSE.has(v)) depth++;
    else if (OPEN.has(v) && --depth === 0) return j;
  }
  return 0;
}

// Index of the last token of the expression statement starting at i: its ';', or the token before an unmatched closer.
export function statementEnd(tokens, i) {
  let depth = 0;
  for (let j = i; j < tokens.length; j++) {
    const v = op(tokens[j]);
    if (OPEN.has(v)) depth++;
    else if (CLOSE.has(v) && --depth < 0) return j - 1;
    else if (v === ';' && depth === 0) return j;
  }
  return tokens.length - 1;
}

// At bracket depth 0: true at the ':' of a ternary, false at a token that ends the expression first, else null.
function ternaryVerdict(v, lang) {
  if (v === ':') return true;
  if ([';', ',', '=', '=>'].includes(v)) return false;
  return lang === 'csharp' && v === '{' ? false : null;
}

function isTernary(tokens, i, lang) {
  if (!tokens[i + 1] || NOT_TERNARY_NEXT.has(op(tokens[i + 1]))) return false;
  let depth = 0;
  for (let j = i + 1; j < Math.min(tokens.length, i + 400); j++) {
    const v = op(tokens[j]);
    const verdict = depth === 0 ? ternaryVerdict(v, lang) : null;
    if (verdict !== null) return verdict;
    depth += bracketDelta(v);
    if (depth < 0) return false;
  }
  return false;
}

function switchArms(tokens, brace) {
  const end = matchClose(tokens, brace);
  let depth = 0;
  let arms = 0;
  for (let j = brace; j <= end; j++) {
    const v = op(tokens[j]);
    if (OPEN.has(v)) depth++;
    else if (CLOSE.has(v)) depth--;
    else if (v === '=>' && depth === 1 && tokens[j - 1].v !== '_') arms++;
  }
  return arms;
}

const switchExpressionArms = (tokens, i, lang) =>
  lang === 'csharp' && tokens[i].v === 'switch' && op(tokens[i + 1]) === '{' ? switchArms(tokens, i + 1) : 0;

const wordBranches = (tokens, i, lang) => (DECISIONS[lang].has(tokens[i].v) ? 1 : switchExpressionArms(tokens, i, lang));

function operatorBranches(tokens, i, lang) {
  if (LOGICAL.has(tokens[i].v)) return 1;
  return tokens[i].v === '?' && isTernary(tokens, i, lang) ? 1 : 0;
}

function branchesAt(tokens, i, lang) {
  if (tokens[i].t === 'id') return wordBranches(tokens, i, lang);
  return tokens[i].t === 'op' ? operatorBranches(tokens, i, lang) : 0;
}

// Cyclomatic complexity of one function's tokens: 1 + every branch point.
export function complexity(tokens, lang) {
  let cc = 1;
  for (let i = 0; i < tokens.length; i++) cc += branchesAt(tokens, i, lang);
  return cc;
}
