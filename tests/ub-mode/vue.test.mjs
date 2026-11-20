import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vue } from '../../.opencode/skills/ub-mode/scripts/lib/stacks/vue.mjs';

const SFC = `<template>
  <div v-if="a && b">{{ x ? 1 : 2 }}</div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

interface Props { label?: string; onPick: (id: number) => void }
type Mapper = (value: string) => number

const props = defineProps<Props>()
const count = ref(0)
const pattern = /if\\s*\\(/g

const doubled = computed(() => count.value * 2)

const label = computed(() => {
  if (!props.label) return 'none'
  return props.label.length > 3 ? props.label : \`\${props.label ?? ''}!\`
})

function pick(id: number): void {
  for (const x of [id]) {
    if (x > 0 && x < 10) props.onPick(x)
  }
}

const load = async (url: string): Promise<string[]> => {
  try {
    return await fetch(url).then((r) => r.json())
  } catch {
    return []
  }
}

onMounted(() => {
  count.value = props.label?.length ?? 0
})
</script>

<style scoped>
.a { color: red; }
</style>
`;

const TS = `export class Cart {
  private items: number[] = []

  get total(): number {
    return this.items.reduce((a, b) => a + b, 0)
  }

  add(n: number) {
    if (n < 0) throw new Error('negative')
    this.items.push(n)
  }

  handle = (e: Event) => {
    e.preventDefault()
  }
}

export default {
  methods: {
    save() {
      return this.dirty ? 1 : 0
    },
  },
}
`;

const at = (src) => {
  const lines = src.split('\n');
  return (text) => lines.findIndex((l) => l.includes(text)) + 1;
};
const summary = (src, file) => vue.functions(src, file).map((f) => [f.name, f.startLine, f.endLine, f.complexity]);

test('finds script functions of a single-file component with their lines and complexity', () => {
  const line = at(SFC);
  assert.deepEqual(summary(SFC, 'Comp.vue'), [
    ['doubled', line('const doubled'), line('const doubled'), 1],
    ['label', line('const label'), line('const label') + 3, 3],
    ['pick', line('function pick'), line('function pick') + 4, 4],
    ['load', line('const load'), line('const load') + 6, 2],
    ['load.then', line('.then((r)'), line('.then((r)'), 1],
    ['onMounted', line('onMounted(() =>'), line('onMounted(() =>') + 2, 2],
  ]);
});

test('scores nested functions on their own, without adding them to the outer function', () => {
  const src = [
    'export function useCart(items) {',
    '  const total = computed(() => items.value.length > 0 ? sum(items.value) : 0)',
    '  function add(item) {',
    '    if (item && item.price) items.value.push(item)',
    '  }',
    '  return { total, add }',
    '}',
  ].join('\n');
  assert.deepEqual(summary(src, 'useCart.ts'), [
    ['useCart', 1, 7, 1],
    ['useCart.total', 2, 2, 2],
    ['useCart.add', 3, 5, 3],
  ]);
});

test('names a callback after its callee when the result is destructured', () => {
  const src = "const { param: id } = useRouteWatcher('id', (value) => load(value))\n";
  assert.deepEqual(summary(src, 'a.ts'), [['useRouteWatcher', 1, 1, 1]]);
});

test('handles generic functions, anonymous defaults and comparisons with parentheses', () => {
  const src = [
    'export function first<T>(items: T[]): T | undefined {',
    '  return items.length > (0) ? items[0] : undefined',
    '}',
    'export default () => {',
    '  return first([1]) ?? 0',
    '}',
  ].join('\n');
  assert.deepEqual(summary(src, 'a.ts'), [
    ['first', 1, 3, 2],
    ['<anonymous>', 4, 6, 2],
  ]);
});

test('reads unfinished code up to its end without failing', () => {
  const src = 'function f(a) {\n  const r = /open\n  const t = `x ${a\n  if (a) {\n';
  assert.deepEqual(summary(src, 'a.ts').map(([name, start]) => [name, start]), [['f', 1]]);
  for (const cut of ['x) => y', 'const g = (a) => a ? b', 'const s = "open', 'const r = /open', 'function f<T(', 'a, () => 1']) {
    assert.doesNotThrow(() => summary(cut, 'b.ts'), cut);
  }
});

test('finds class members and object methods in plain typescript', () => {
  const line = at(TS);
  assert.deepEqual(summary(TS, 'cart.ts'), [
    ['Cart.total', line('get total'), line('get total') + 2, 1],
    ['Cart.total.reduce', line('.reduce('), line('.reduce('), 1],
    ['Cart.add', line('add(n'), line('add(n') + 3, 2],
    ['Cart.handle', line('handle ='), line('handle =') + 2, 1],
    ['save', line('save()'), line('save()') + 2, 2],
  ]);
});
