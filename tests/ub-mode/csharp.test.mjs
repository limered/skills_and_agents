import { test } from 'node:test';
import assert from 'node:assert/strict';
import { csharp } from '../../.opencode/skills/ub-mode/scripts/lib/stacks/csharp.mjs';

const SOURCE = `using System;

namespace App.Domain;

[Serializable]
public class Order : IOrder
{
    private readonly int _limit = Compute(3);

    public Order(int limit) : this()
    {
        _limit = limit;
    }

    // void Fake() { if (a && b) { } }
    public string Classify(int amount, bool vip)
    {
        /* if (x) */
        var note = @"if ("") {";
        var raw = """
            while (true) { }
            """;
        if (amount > _limit && !vip)
        {
            return "large";
        }
        foreach (var x in Items) { if (x == null) continue; }
        return vip ? "vip" : amount switch
        {
            0 => "zero",
            < 0 => "negative",
            _ => "normal",
        };
    }

    public async Task<IReadOnlyList<T>> LoadAsync<T>(CancellationToken ct = default) where T : class
    {
        try { await Task.Delay(1, ct); }
        catch (OperationCanceledException) { return []; }
        return Items.OfType<T>().Where(i => i != null || ct.IsCancellationRequested).ToList();
    }

    public int Total => Items.Sum(i => i?.Amount ?? 0);

    int IOrder.Count() => _limit;

    private static int Compute(int? seed) => seed ?? 1;

    private static bool IsEdge(int x) => x is 0 or (> 99 and < 200);

    public string Text => $"Order {(_limit > 0 ? "a" : "b")}";

    private List<int?> Pick(int?[] values, Dictionary<string, List<int>> map) => values?[0] is int v ? [v] : [];
}
`;

const lines = SOURCE.split('\n');
const lineOf = (text) => lines.findIndex((l) => l.includes(text)) + 1;
const found = () => csharp.functions(SOURCE).map(({ name, startLine, endLine, complexity }) => ({ name, startLine, endLine, complexity }));

test('finds methods, constructors and expression-bodied members with their lines', () => {
  assert.deepEqual(
    found().map((f) => [f.name, f.startLine, f.endLine]),
    [
      ['Order.Order', lineOf('public Order(int limit)'), lineOf('_limit = limit;') + 1],
      ['Order.Classify', lineOf('public string Classify'), lineOf('_ => "normal"') + 2],
      ['Order.LoadAsync', lineOf('LoadAsync<T>'), lineOf('.ToList();') + 1],
      ['Order.Count', lineOf('int IOrder.Count()'), lineOf('int IOrder.Count()')],
      ['Order.Compute', lineOf('int Compute('), lineOf('int Compute(')],
      ['Order.IsEdge', lineOf('bool IsEdge('), lineOf('bool IsEdge(')],
      ['Order.Pick', lineOf('List<int?> Pick('), lineOf('List<int?> Pick(')],
    ],
  );
});

test('counts decisions in code, not in comments or strings', () => {
  assert.deepEqual(
    found().map((f) => [f.name, f.complexity]),
    [
      ['Order.Order', 1],
      ['Order.Classify', 8],
      ['Order.LoadAsync', 3],
      ['Order.Count', 1],
      ['Order.Compute', 2],
      ['Order.IsEdge', 3],
      ['Order.Pick', 2],
    ],
  );
});

test('names functions after their nested type', () => {
  const src = 'class Outer { class Inner { void Run() { } } void Stop() { } }';
  assert.deepEqual(csharp.functions(src).map((f) => f.name), ['Outer.Inner.Run', 'Outer.Stop']);
});

test('skips members without a body, operators and preprocessor lines', () => {
  const src = [
    'interface IShape { double Area(); }',
    'abstract class Shape : IShape',
    '{',
    '#region Members',
    '    public abstract double Area();',
    '    public static bool operator >(Shape a, Shape b) => a.Area() > b.Area();',
    '    public double Twice() => Area() * 2;',
    '#endregion',
    '}',
  ].join('\n');
  assert.deepEqual(csharp.functions(src).map((f) => [f.name, f.startLine]), [['Shape.Twice', 7]]);
});

test('reads unfinished code up to its end without failing', () => {
  const src = 'class A\n{\n    void Run(int x)\n    {\n        var s = "open;\n        if (x > 0 ? x : -x) {\n';
  assert.deepEqual(csharp.functions(src).map((f) => [f.name, f.startLine, f.endLine, f.complexity]), [['A.Run', 3, 6, 3]]);
  assert.deepEqual(csharp.functions('class A { int X() => 1').map((f) => [f.name, f.startLine, f.endLine]), [['A.X', 1, 1]]);
});
