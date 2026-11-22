import { describe, expect, it } from 'vitest';
import { assessAudit } from '../scripts/check-dependencies.mts';

const now = Date.parse('2026-11-18T12:00:00Z');
function fixture() {
  const via: (string | { name: string; severity: string; url: string })[] = [{
    name: 'picomatch', severity: 'high', url: 'https://github.com/advisories/GHSA-fc5q-39xc-vjpf',
  }];
  const packages: Record<string, { dev?: boolean }> = { 'node_modules/picomatch': { dev: true }, 'node_modules/vite': { dev: true } };
  return {
    report: { auditReportVersion: 2, vulnerabilities: {
      picomatch: { severity: 'high', nodes: ['node_modules/picomatch'], via },
      vite: { severity: 'high', nodes: ['node_modules/vite'], via: ['picomatch'] },
    } },
    lock: { packages },
  };
}
describe('dependency audit policy', () => {
  it('allows only the temporary development advisory and its propagated findings', () => {
    const { report, lock } = fixture();
    expect(assessAudit(report, lock, now)).toEqual({ blocked: [], exceptions: ['picomatch', 'vite'] });
  });
  it('blocks production exposure and missing lock entries', () => {
    const { report, lock } = fixture();
    delete lock.packages['node_modules/picomatch'].dev;
    expect(assessAudit(report, lock, now).blocked).toEqual(['picomatch', 'vite']);
    delete lock.packages['node_modules/picomatch'];
    expect(assessAudit(report, lock, now).blocked).toEqual(['picomatch', 'vite']);
  });
  it('blocks new advisories even on an excepted package', () => {
    const { report, lock } = fixture();
    report.vulnerabilities.picomatch.via.push({ name: 'picomatch', severity: 'critical', url: 'https://example.org/other' });
    expect(assessAudit(report, lock, now).blocked).toEqual(['picomatch', 'vite']);
  });
  it('expires automatically', () => {
    const { report, lock } = fixture();
    expect(assessAudit(report, lock, Date.parse('2026-12-18')).blocked).toEqual(['picomatch', 'vite']);
  });
  it('fails closed for malformed reports and unresolved dependency chains', () => {
    expect(() => assessAudit({ error: {} }, {}, now)).toThrow();
    const { report, lock } = fixture();
    report.vulnerabilities.picomatch.via = ['vite'];
    expect(assessAudit(report, lock, now).blocked).toEqual(['picomatch', 'vite']);
  });
});
