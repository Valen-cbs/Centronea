import { randomBytes } from 'node:crypto';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { checkInitialBundle } from '../scripts/check-initial-bundle.mjs';

it('el comando de rendimiento rechaza un bundle que excede el presupuesto, aunque sus chunks estén permitidos', () => {
  const cwd = mkdtempSync(resolve(tmpdir(), 'centronea-bundle-'));
  try {
    mkdirSync(resolve(cwd, 'dist/.vite'), { recursive: true });
    writeFileSync(resolve(cwd, 'dist/.vite/manifest.json'), JSON.stringify({
      'index.html': { name: 'index', file: 'main.js' },
      home: { name: 'Home', file: 'home.js' },
      chat: { name: 'ChatAgent', file: 'chat.js' },
    }));
    writeFileSync(resolve(cwd, 'dist/main.js'), 'export {};');
    writeFileSync(resolve(cwd, 'dist/home.js'), 'export {};');
    writeFileSync(resolve(cwd, 'dist/chat.js'), 'export {};');
    expect(checkInitialBundle(cwd).maxGzipBytes).toBe(150 * 1024);
    writeFileSync(resolve(cwd, 'dist/main.js'), randomBytes(180000));
    expect(() => checkInitialBundle(cwd)).toThrow();
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
