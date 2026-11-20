import { closeBlock, complexity, isId, isOp, matchClose, openBlock, statementEnd } from '../clike.mjs';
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

// Index of the first identifier of a qualified name `A.B<T>.Name` that ends at name, or -1.
function qualifierStart(tokens, name) {
  let k = name;
  while (isOp(tokens[k - 1], '.')) {
    const m = isOp(tokens[k - 2], '>') ? skipGenericBack(tokens, k - 2) : k - 2;
    if (!isId(tokens[m])) return -1;
    k = m;
  }
  return k;
}

function allowedBeforeName(before) {
  if (!before) return false;
  if (before.t === 'id') return !NOT_BEFORE_NAME.has(before.v);
  return ['>', ']', '?', '*'].includes(before.v);
}

function nameIndex(tokens, paren) {
  const j = isOp(tokens[paren - 1], '>') ? skipGenericBack(tokens, paren - 1) : paren - 1;
  if (!isId(tokens[j]) || NOT_NAMES.has(tokens[j].v)) return -1;
  return allowedBeforeName(tokens[qualifierStart(tokens, j) - 1]) ? j : -1;
}

function skipConstraints(tokens, r) {
  while (r < tokens.length && !isOp(tokens[r], '{', '=>', ';')) r++;
  return r;
}

const hasConstructorInitializer = (tokens, r) =>
  isOp(tokens[r], ':') && ['base', 'this'].includes(tokens[r + 1]?.v) && isOp(tokens[r + 2], '(');

// First token of the body after the parameters, past generic constraints and a constructor initializer.
function bodyStart(tokens, r) {
  const afterWhere = isId(tokens[r], 'where') ? skipConstraints(tokens, r) : r;
  return hasConstructorInitializer(tokens, afterWhere) ? matchClose(tokens, afterWhere + 2) + 1 : afterWhere;
}

function functionAt(tokens, paren) {
  const name = nameIndex(tokens, paren);
  if (name < 0) return null;
  const r = bodyStart(tokens, matchClose(tokens, paren) + 1);
  if (isOp(tokens[r], '{')) return { name, end: matchClose(tokens, r) };
  return isOp(tokens[r], '=>') ? { name, end: statementEnd(tokens, r) } : null;
}

function trackTypes(tokens, i, ctx) {
  const tok = tokens[i];
  if (isId(tok) && TYPE_KEYWORDS.has(tok.v) && isId(tokens[i + 1])) ctx.pendingClass = tokens[i + 1].v;
  else if (isOp(tok, '{')) openBlock(ctx);
  else if (isOp(tok, '}')) closeBlock(ctx);
  else if (isOp(tok, ';')) ctx.pendingClass = null;
}

function entry(tokens, fn, classes) {
  const body = tokens.slice(fn.name, fn.end + 1);
  return {
    name: [...classes.map((c) => c.name), tokens[fn.name].v].join('.'),
    startLine: tokens[fn.name].line,
    endLine: tokens[fn.end].line,
    complexity: complexity(body, 'csharp'),
    tokens: body,
  };
}

// Methods and constructors; lambdas and local functions inside them count toward their parent.
export function csharpFunctions(source) {
  const tokens = tokenize(source, 'csharp');
  const out = [];
  const ctx = { classes: [], pendingClass: null, depth: 0 };
  for (let i = 0; i < tokens.length; i++) {
    trackTypes(tokens, i, ctx);
    const fn = isOp(tokens[i], '(') ? functionAt(tokens, i) : null;
    if (!fn) continue;
    out.push(entry(tokens, fn, ctx.classes));
    i = fn.end;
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
