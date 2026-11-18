import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// No upstream patch exists as of 2026-11-18. Build/test globs are repository
// controlled, not visitor input. Revisit before expiry; never exempt runtime use.
const advisoryUrl = 'https://github.com/advisories/GHSA-fc5q-39xc-vjpf';
const expiresAt = Date.parse('2026-12-18T00:00:00Z');

export function assessAudit(report, lock, now = Date.now()) {
  if (report.auditReportVersion !== 2 || report.error || !report.vulnerabilities) {
    throw new Error('Invalid npm audit response');
  }
  const vulnerabilities = report.vulnerabilities;
  function exempt(name, visiting = new Set()) {
    const item = vulnerabilities[name];
    if (!item || item.severity !== 'high' || visiting.has(name) || now >= expiresAt ||
        !item.nodes?.length || !item.nodes.every(node => lock.packages?.[node]?.dev === true) ||
        !item.via?.length) return false;
    const next = new Set([...visiting, name]);
    return item.via.every(via => typeof via === 'string'
      ? exempt(via, next)
      : name === 'picomatch' && via.name === 'picomatch' && via.url === advisoryUrl && via.severity === 'high');
  }
  const blocked = [];
  const exceptions = [];
  for (const [name, item] of Object.entries(vulnerabilities)) {
    if (!['high', 'critical'].includes(item.severity)) continue;
    (exempt(name) ? exceptions : blocked).push(name);
  }
  return { blocked, exceptions };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    // npm_execpath also works on Windows without invoking a command shell.
    if (!process.env.npm_execpath) throw new Error('Run with npm run check:dependencies');
    const result = spawnSync(process.execPath, [process.env.npm_execpath, 'audit', '--json'], {
      encoding: 'utf8', maxBuffer: 10 * 1024 * 1024,
    });
    if (result.error || ![0, 1].includes(result.status)) {
      throw new Error(result.error?.message || result.stderr || 'npm audit failed');
    }
    const report = JSON.parse(result.stdout);
    const lock = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'));
    const { blocked, exceptions } = assessAudit(report, lock);
    if (exceptions.length) {
      console.warn(`Temporary development-only exception until 2026-12-18: ${advisoryUrl}\nAffected: ${exceptions.join(', ')}`);
    }
    if (blocked.length) {
      console.error(`High/critical vulnerabilities: ${blocked.join(', ')}\nRun npm audit for details.`);
      process.exitCode = 1;
    } else {
      console.log('Dependency check passed: no unexcepted high/critical vulnerabilities.');
    }
  } catch (error) {
    console.error(`Dependency check failed: ${error.message}`);
    process.exitCode = 1;
  }
}
