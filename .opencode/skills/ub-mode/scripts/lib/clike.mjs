const OPEN = new Set(['(', '[', '{', '?[']);
const CLOSE = new Set([')', ']', '}']);
const DECISIONS = {
  csharp: new Set(['if', 'while', 'for', 'foreach', 'case', 'catch', 'and', 'or']),
  ts: new Set(['if', 'while', 'for', 'case', 'catch']),
};
const LOGICAL = new Set(['&&', '||', '??', '&&=', '||=', '??=']);
const NOT_TERNARY_NEXT = new Set([':', ')', ',', '=', ';', '>', ']', '?', '.']);

const op = (token) => (token?.t === 'op' ? token.v : null);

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

function isTernary(tokens, i, lang) {
  if (NOT_TERNARY_NEXT.has(op(tokens[i + 1])) || !tokens[i + 1]) return false;
  let depth = 0;
  for (let j = i + 1; j < Math.min(tokens.length, i + 400); j++) {
    const v = op(tokens[j]);
    if (OPEN.has(v)) {
      if (lang === 'csharp' && v === '{' && depth === 0) return false;
      depth++;
    } else if (CLOSE.has(v)) {
      if (--depth < 0) return false;
    } else if (depth === 0 && v === ':') return true;
    else if (depth === 0 && [';', ',', '=', '=>'].includes(v)) return false;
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

// Cyclomatic complexity of one function's tokens: 1 + every branch point.
export function complexity(tokens, lang) {
  let cc = 1;
  for (let i = 0; i < tokens.length; i++) {
    const { t, v } = tokens[i];
    if (t === 'id' && DECISIONS[lang].has(v)) cc++;
    else if (t === 'id' && v === 'switch' && lang === 'csharp' && op(tokens[i + 1]) === '{') cc += switchArms(tokens, i + 1);
    else if (t === 'op' && LOGICAL.has(v)) cc++;
    else if (t === 'op' && v === '?' && isTernary(tokens, i, lang)) cc++;
  }
  return cc;
}
