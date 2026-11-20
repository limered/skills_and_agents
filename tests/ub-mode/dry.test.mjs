import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runDry } from '../../.opencode/skills/ub-mode/scripts/lib/run-dry.mjs';
import { capture, fixture, gitRepo } from './helpers.mjs';

const ORDER = `class Order
{
    public decimal Total(List<Line> lines, decimal discount)
    {
        var sum = 0m;
        foreach (var line in lines)
        {
            if (line.Quantity > 0 && line.Price > 0) sum += line.Quantity * line.Price;
        }
        return Math.Round(sum - sum * discount, 2);
    }
}
`;

const INVOICE = `class Invoice
{
    public decimal Amount(List<Item> items, decimal rebate)
    {
        var total = 0m;
        foreach (var item in items)
        {
            if (item.Count > 0 && item.Cost > 0) total += item.Count * item.Cost;
        }
        return Math.Round(total - total * rebate, 4);
    }

    public string Describe(Customer customer)
    {
        if (customer == null) throw new ArgumentNullException(nameof(customer));
        var name = customer.FirstName + " " + customer.LastName;
        return string.IsNullOrWhiteSpace(name) ? "unknown" : name.Trim();
    }

    public int Tiny(int a) => a + 1;
}
`;

const project = () => fixture({ 'Order.cs': ORDER, 'Invoice.cs': INVOICE });

test('reports functions that differ only in names and literals', async () => {
  const io = capture();
  const code = await runDry(['--stack', 'csharp', '--root', project(), '--all'], io);
  assert.equal(code, 2);
  assert.match(io.out, /^SCORE\s+LEFT\s+RIGHT$/m);
  assert.match(io.out, /^1\.00\s+Invoice\.cs:3-11 Invoice\.Amount\s+Order\.cs:3-11 Order\.Total$/m);
  assert.doesNotMatch(io.out, /Describe|Tiny/);
  assert.match(io.out, /dry: 1 pairs at or above 0\.8 \(3 functions in 2 files, stack csharp\)/);
});

test('exits clean when nothing is similar enough', async () => {
  const io = capture();
  const root = fixture({ 'Order.cs': ORDER, 'Other.cs': INVOICE.replace(/foreach[\s\S]*?\n        \}\n/, '') });
  const code = await runDry(['--stack', 'csharp', '--root', root, '--all'], io);
  assert.equal(code, 0);
  assert.match(io.out, /dry: 0 pairs at or above 0\.8/);
});

test('reports only pairs that touch a changed file, compared against the whole project', async () => {
  const root = project();
  gitRepo(root);
  writeFileSync(join(root, 'Report.cs'), ORDER.replace('class Order', 'class Report'));
  const io = capture();
  await runDry(['--stack', 'csharp', '--root', root], io);
  assert.match(io.out, /Report\.cs:3-11 Report\.Total\s+Invoice\.cs|Invoice\.cs:3-11 Invoice\.Amount\s+Report\.cs/);
  assert.match(io.out, /Order\.cs:3-11 Order\.Total\s+Report\.cs|Report\.cs:3-11 Report\.Total\s+Order\.cs/);
  assert.doesNotMatch(io.out, /Invoice\.Amount\s+Order\.cs/);
});

test('does not compare a function with the functions nested inside it', async () => {
  const body = [
    'export function useCart(items) {',
    '  function add(item) {',
    '    if (item && item.price > 0) {',
    '      items.value.push({ id: item.id, price: item.price, count: 1 })',
    '    } else if (item && item.count > 1) {',
    '      items.value.push({ id: item.id, price: 0, count: item.count })',
    '    }',
    '    return items.value.length',
    '  }',
    '  return { add }',
    '}',
  ].join('\n');
  const io = capture();
  const code = await runDry(['--stack', 'vue', '--root', fixture({ 'useCart.ts': body }), '--all'], io);
  assert.equal(code, 0);
});

test('repeated lines count by how often they repeat', async () => {
  const mapper = (name, arms) =>
    `class ${name}\n{\n    public static string Map(Kind kind) =>\n        kind switch\n        {\n` +
    arms.map((a) => `            Kind.${a} => "${a.toLowerCase()}",\n`).join('') +
    `            _ => throw new ArgumentOutOfRangeException(nameof(kind), kind, null),\n        };\n}\n`;
  const root = fixture({
    'Long.cs': mapper('Long', ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta', 'Eta', 'Theta']),
    'Short.cs': mapper('Short', ['Alpha', 'Beta']),
  });
  const io = capture();
  assert.equal(await runDry(['--stack', 'csharp', '--root', root, '--all'], io), 0);
});

test('json output lists each pair with its score', async () => {
  const io = capture();
  await runDry(['--stack', 'csharp', '--root', project(), '--all', '--json'], io);
  const result = JSON.parse(io.out);
  assert.equal(result.pairs.length, 1);
  assert.deepEqual(
    [result.pairs[0].score, result.pairs[0].left.name, result.pairs[0].right.name],
    [1, 'Invoice.Amount', 'Order.Total'],
  );
});

test('finds duplicated gdscript functions', async () => {
  const fn = (name, a, b) =>
    `func ${name}(${a}: float) -> float:\n\tvar ${b} := 0.0\n\tfor i in range(4):\n\t\tif ${a} > i and ${b} < 10.0:\n\t\t\t${b} += ${a} * 0.5\n\treturn ${b}\n`;
  const root = fixture({ 'car.gd': fn('drive', 'speed', 'force'), 'boat.gd': fn('sail', 'wind', 'push') });
  const io = capture();
  assert.equal(await runDry(['--stack', 'gdscript', '--root', root, '--all'], io), 2);
  assert.match(io.out, /boat\.gd:1-6 sail\s+car\.gd:1-6 drive/);
});

test('a missing stack is an error', async () => {
  const io = capture();
  assert.equal(await runDry([], io), 1);
  assert.match(io.err, /^dry: --stack is required/);
});
