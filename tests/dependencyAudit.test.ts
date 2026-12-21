import { describe, expect, it } from 'vitest';
import { assessAudit } from '../scripts/check-dependencies.mts';

describe('dependency audit policy', () => {
  it('blocks all high and critical findings, including development dependencies', () => {
    expect(assessAudit({ auditReportVersion: 2, vulnerabilities: {
      picomatch: { severity: 'high' },
      vite: { severity: 'critical' },
      esbuild: { severity: 'moderate' },
    } })).toEqual(['picomatch', 'vite']);
  });

  it('accepts a valid report with no findings', () => {
    expect(assessAudit({ auditReportVersion: 2, vulnerabilities: {} })).toEqual([]);
  });

  it('fails closed for missing reports and unrecognized severities', () => {
    expect(() => assessAudit({ error: {} })).toThrow();
    expect(() => assessAudit({ auditReportVersion: 2, vulnerabilities: { vite: { severity: 'unknown' } } })).toThrow();
  });
});
