import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { auditAll } from './src/core/ternary-audit.js';

export function printAudit(results) {
  const checks = ['ties', 'amounts', 'section', 'areas', 'adjacency', 'cooling'];
  for (const result of results) {
    console.log(`\n${result.model}`);
    for (const check of checks) {
      const issues = result.issues.filter(issue => issue.check === check);
      console.log(`  ${check}: ${issues.length}`);
      for (const issue of issues.slice(0, 3)) console.log(`    ${JSON.stringify(issue)}`);
    }
    console.log(`  统计: ${JSON.stringify(result.stats)}`);
  }
  console.log(`总数: ${results.reduce((sum, result) => sum + result.issues.length, 0)}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 2 || args[0] !== '--json' || !args[1])) {
    process.stderr.write('用法: node run-audit.mjs [--json out.json]\n');
    process.exitCode = 2;
  } else {
    const results = auditAll();
    if (args.length) writeFileSync(args[1], JSON.stringify(results, null, 2) + '\n');
    printAudit(results);
  }
}
