import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

interface AuditFinding {
  severity: string;
}

interface AuditReport {
  auditReportVersion?: number;
  error?: unknown;
  vulnerabilities?: Record<string, AuditFinding>;
}

export function assessAudit(report: AuditReport) {
  if (report.auditReportVersion !== 2 || report.error || !report.vulnerabilities ||
      typeof report.vulnerabilities !== 'object' || Array.isArray(report.vulnerabilities)) {
    throw new Error('Invalid npm audit response');
  }
  return Object.entries(report.vulnerabilities).flatMap(([name, finding]) => {
    const severity = finding?.severity;
    if (!['info', 'low', 'moderate', 'high', 'critical'].includes(severity)) {
      throw new Error(`Invalid severity in npm audit response for ${name}`);
    }
    return severity === 'high' || severity === 'critical' ? [name] : [];
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    // npm_execpath also works on Windows without invoking a command shell.
    if (!process.env.npm_execpath) throw new Error('Run with npm run check:dependencies');
    const result = spawnSync(process.execPath, [process.env.npm_execpath, 'audit', '--json'], {
      encoding: 'utf8', maxBuffer: 10 * 1024 * 1024,
    });
    if (result.error || (result.status !== 0 && result.status !== 1)) {
      throw new Error(result.error?.message || result.stderr || 'npm audit failed');
    }
    const report = JSON.parse(result.stdout) as AuditReport;
    const blocked = assessAudit(report);
    if (blocked.length) {
      console.error(`High/critical vulnerabilities: ${blocked.join(', ')}\nRun npm audit for details.`);
      process.exitCode = 1;
    } else {
      console.log('Dependency check passed: no high/critical vulnerabilities.');
    }
  } catch (error) {
    console.error(`Dependency check failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
