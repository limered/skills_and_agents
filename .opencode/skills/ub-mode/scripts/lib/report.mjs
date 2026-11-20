export const EXIT = { clean: 0, error: 1, findings: 2 };

export function table(head, rows) {
  const widths = head.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)));
  const line = (cells) =>
    cells
      .map((c, i) => (i === cells.length - 1 ? c : c.padEnd(widths[i])))
      .join('  ')
      .trimEnd();
  return [line(head), ...rows.map(line)].join('\n') + '\n';
}

const percent = (coverage) => (coverage === null ? 'none' : `${Math.round(coverage * 100)}%`);

export function crapTable(entries) {
  const rows = [...entries]
    .sort((a, b) => b.crap - a.crap)
    .map((e) => [e.crap.toFixed(1), String(e.complexity), percent(e.coverage), e.name, `${e.file}:${e.startLine}`]);
  return table(['CRAP', 'CC', 'COV', 'FUNCTION', 'LOCATION'], rows);
}

const where = ({ file, name, startLine, endLine }) => `${file}:${startLine}-${endLine} ${name}`;

export function dryTable(pairs) {
  return table(['SCORE', 'LEFT', 'RIGHT'], pairs.map((p) => [p.score.toFixed(2), where(p.left), where(p.right)]));
}
