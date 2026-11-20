export function crapScore(complexity, coverage) {
  const uncovered = 1 - (coverage ?? 0);
  return complexity ** 2 * uncovered ** 3 + complexity;
}

export function functionCoverage(fn, lineHits) {
  if (!lineHits) return null;
  let coverable = 0;
  let covered = 0;
  for (let line = fn.startLine; line <= fn.endLine; line++) {
    const hits = lineHits.get(line);
    if (hits === undefined) continue;
    coverable++;
    if (hits > 0) covered++;
  }
  return coverable === 0 ? null : covered / coverable;
}

export function scoreFunctions(functions, coverage) {
  return functions.map((fn) => {
    const cov = coverage ? functionCoverage(fn, coverage.get(fn.file)) : null;
    return { ...fn, coverage: cov, crap: crapScore(fn.complexity, cov) };
  });
}
