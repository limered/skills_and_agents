import { complexity, matchClose, statementEnd } from '../clike.mjs';
import { parseCobertura } from '../coverage.mjs';
import { tokenize } from '../lexer.mjs';

const NOT_NAMES = new Set([
  'if', 'for', 'foreach', 'while', 'switch', 'catch', 'using', 'lock', 'fixed', 'return', 'nameof', 'typeof',
  'sizeof', 'default', 'new', 'base', 'this', 'checked', 'unchecked', 'await', 'throw', 'when', 'operator',
  'stackalloc', 'is', 'as', 'var', 'get', 'set', 'init', 'add', 'remove', 'yield', 'in', 'out', 'ref', 'params',
]);
const NOT_BEFORE_NAME = new Set([
  'class', 'struct', 'record', 'interface', 'enum', 'new', 'return', 'await', 'throw', 'case', 'is', 'as', 'in',
  'nameof', 'typeof', 'sizeof', 'when', 'using', 'namespace', 'delegate', 'else', 'operator',
]);
const TYPE_KEYWORDS = new Set(['class', 'struct', 'record', 'interface']);

function skipGenericBack(tokens, close) {
  let depth = 0;
  for (let j = close; j >= 0; j--) {
    if (tokens[j].v === '>') depth++;
    else if (tokens[j].v === '<' && --depth === 0) return j - 1;
  }
  return -1;
}

function nameIndex(tokens, paren) {
  let j = paren - 1;
  if (tokens[j]?.v === '>') j = skipGenericBack(tokens, j);
  if (tokens[j]?.t !== 'id' || NOT_NAMES.has(tokens[j].v)) return -1;
  let k = j - 1;
  while (tokens[k]?.v === '.') {
    let m = k - 1;
    if (tokens[m]?.v === '>') m = skipGenericBack(tokens, m);
    if (tokens[m]?.t !== 'id') return -1;
    k = m - 1;
  }
  const before = tokens[k];
  if (!before) return -1;
  if (before.t === 'id') return NOT_BEFORE_NAME.has(before.v) ? -1 : j;
  return ['>', ']', '?', '*'].includes(before.v) ? j : -1;
}

function functionAt(tokens, paren) {
  const name = nameIndex(tokens, paren);
  if (name < 0) return null;
  let r = matchClose(tokens, paren) + 1;
  if (tokens[r]?.v === 'where') {
    while (r < tokens.length && !(tokens[r].t === 'op' && ['{', '=>', ';'].includes(tokens[r].v))) r++;
  }
  if (tokens[r]?.v === ':' && ['base', 'this'].includes(tokens[r + 1]?.v) && tokens[r + 2]?.v === '(') {
    r = matchClose(tokens, r + 2) + 1;
  }
  if (tokens[r]?.t !== 'op') return null;
  if (tokens[r].v === '{') return { name, end: matchClose(tokens, r) };
  if (tokens[r].v === '=>') return { name, end: statementEnd(tokens, r) };
  return null;
}

// Methods and constructors; lambdas and local functions inside them count toward their parent.
export function csharpFunctions(source) {
  const tokens = tokenize(source, 'csharp');
  const out = [];
  const types = [];
  let pendingType = null;
  let depth = 0;
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.t === 'id' && TYPE_KEYWORDS.has(tok.v) && tokens[i + 1]?.t === 'id') pendingType = tokens[i + 1].v;
    if (tok.t !== 'op') continue;
    if (tok.v === '{') {
      depth++;
      if (pendingType) types.push({ name: pendingType, depth });
      pendingType = null;
    } else if (tok.v === '}') {
      if (types.at(-1)?.depth === depth) types.pop();
      depth--;
    } else if (tok.v === ';') pendingType = null;
    else if (tok.v === '(') {
      const fn = functionAt(tokens, i);
      if (!fn) continue;
      const body = tokens.slice(fn.name, fn.end + 1);
      out.push({
        name: [...types.map((t) => t.name), tokens[fn.name].v].join('.'),
        startLine: tokens[fn.name].line,
        endLine: tokens[fn.end].line,
        complexity: complexity(body, 'csharp'),
        tokens: body,
      });
      i = fn.end;
    }
  }
  return out;
}

export const csharp = {
  name: 'csharp',
  extensions: ['.cs'],
  excludes: ['**/*Tests/**', '**/*.Test/**', '**/*.g.cs', '**/*.Designer.cs'],
  coverage: {
    testCommand: 'dotnet test --collect "XPlat Code Coverage" --results-directory "{out}"',
    file: '**/coverage.cobertura.xml',
    parse: parseCobertura,
  },
  functions: csharpFunctions,
};
