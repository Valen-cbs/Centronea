import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  readCatalogSnapshot,
  saveCatalogSnapshot,
  getCachedDetail,
  saveCachedDetail,
  clearAutoDetailCache,
} from '../src/lib/catalogCache.js';

describe('Architectural Invariants & Project Directives (Guardrails)', () => {
  const rootDir = process.cwd();
  const sourceExtension = /\.(js|jsx|ts|tsx)$/;
  const routeExtension = /\.(js|ts|mjs|mts|cjs|cts)$/;

  describe('REGLA ESTRICTA 3: Prohibición Absoluta de scrollIntoView() en src/', () => {
    function getSourceFiles(dir) {
      let results = [];
      const list = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of list) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          results = results.concat(getSourceFiles(fullPath));
        } else if (sourceExtension.test(entry.name)) {
          results.push(fullPath);
        }
      }
      return results;
    }

    it('ningún archivo de src/ debe invocar element.scrollIntoView()', () => {
      const srcDir = path.join(rootDir, 'src');
      const files = getSourceFiles(srcDir);
      expect(files.length).toBeGreaterThan(0);

      const violations = [];
      for (const file of files) {
        const content = fs.readFileSync(file, 'utf-8');
        // Buscar llamadas reales a scrollIntoView( ignorando menciones en comentarios
        const lines = content.split('\n');
        lines.forEach((line, index) => {
          const trimmed = line.trim();
          if (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*')) {
            return;
          }
          if (/\.scrollIntoView\s*\(/.test(line)) {
            const relPath = path.relative(rootDir, file);
            violations.push(`${relPath}:${index + 1} -> ${trimmed}`);
          }
        });
      }

      expect(
        violations,
        `Se detectaron llamadas prohibidas a scrollIntoView():\n${violations.join('\n')}`
      ).toEqual([]);
    });
  });

  describe('Infraestructura: Límite Estricto de 12 Serverless Functions en Vercel Hobby', () => {
    it('el directorio api/ no debe exceder las 12 funciones serverless activas', () => {
      const apiDir = path.join(rootDir, 'api');
      const entries = fs.readdirSync(apiDir, { withFileTypes: true });

      let serverlessCount = 0;
      const functionFiles = [];

      for (const entry of entries) {
        if (entry.name.startsWith('_')) continue; // Directorios privados (_lib, _services, etc.) no son endpoints

        const fullPath = path.join(apiDir, entry.name);
        if (entry.isFile() && routeExtension.test(entry.name)) {
          serverlessCount++;
          functionFiles.push(entry.name);
        } else if (entry.isDirectory()) {
          const subEntries = fs.readdirSync(fullPath, { withFileTypes: true });
          for (const sub of subEntries) {
            if (sub.isFile() && routeExtension.test(sub.name)) {
              serverlessCount++;
              functionFiles.push(`${entry.name}/${sub.name}`);
            }
          }
        }
      }

      expect(
        serverlessCount,
        `Se superó el límite de 12 funciones serverless de Vercel Hobby. Total actual: ${serverlessCount} (${functionFiles.join(', ')})`
      ).toBeLessThanOrEqual(12);
    });
  });

  describe('REGLA ESTRICTA 1: Form Invariants en Componentes Admin', () => {
    it('ningún componente en src/components/admin/ debe tener placeholders con ejemplos aclaratorios', () => {
      const adminDir = path.join(rootDir, 'src/components/admin');
      const files = fs.readdirSync(adminDir).filter((f) => sourceExtension.test(f));

      const exampleRegex = /placeholder\s*=\s*["'`][^"'`]*(?:ej:|ejemplo|toyota|corolla|2022|21000|0\s+si\s+es\s+nuevo)/i;
      const violations = [];

      for (const file of files) {
        const fullPath = path.join(adminDir, file);
        const content = fs.readFileSync(fullPath, 'utf-8');
        if (exampleRegex.test(content)) {
          violations.push(file);
        }
      }

      expect(
        violations,
        `Se encontraron componentes de admin con placeholders con ejemplos:\n${violations.join('\n')}`
      ).toEqual([]);
    });
  });

  describe('Resiliencia de Storage: Manejo defensivo de QuotaExceededError y SecurityError', () => {
    let originalWindow;

    beforeEach(() => {
      originalWindow = global.window;
    });

    afterEach(() => {
      global.window = originalWindow;
      vi.restoreAllMocks();
    });

    it('saveCatalogSnapshot no crashea si localStorage.setItem arroja QuotaExceededError', () => {
      const quotaError = new DOMException('Quota exceeded', 'QuotaExceededError');
      const mockStorage = {
        getItem: vi.fn().mockReturnValue(null),
        setItem: vi.fn().mockImplementation(() => {
          throw quotaError;
        }),
        removeItem: vi.fn(),
      };

      global.window = {
        localStorage: mockStorage,
        sessionStorage: mockStorage,
      };

      expect(() => {
        saveCatalogSnapshot([{ id: '1' }], 1);
      }).not.toThrow();
    });

    it('readCatalogSnapshot degrada graciosamente si acceder a localStorage arroja SecurityError', () => {
      global.window = {
        get localStorage() {
          throw new DOMException('Storage is disabled', 'SecurityError');
        },
        get sessionStorage() {
          throw new DOMException('Storage is disabled', 'SecurityError');
        },
      };

      expect(() => {
        const snapshot = readCatalogSnapshot();
        expect(snapshot).toBeNull();
      }).not.toThrow();
    });

    it('getCachedDetail y saveCachedDetail gestionan errores de sessionStorage y mantienen memoria local', () => {
      const mockSession = {
        getItem: vi.fn().mockReturnValue(null),
        setItem: vi.fn().mockImplementation(() => {
          throw new Error('Quota exceeded in session');
        }),
        removeItem: vi.fn(),
      };

      global.window = {
        sessionStorage: mockSession,
      };

      clearAutoDetailCache();
      const car = { id: 'car-test-123', marca: 'Toyota', modelo: 'Yaris' };

      expect(() => {
        saveCachedDetail('car-test-123', car);
      }).not.toThrow();

      // Debe recuperarse desde la caché en memoria interna a pesar de que sessionStorage haya fallado
      const retrieved = getCachedDetail('car-test-123');
      expect(retrieved).toEqual(car);

      clearAutoDetailCache();
      expect(getCachedDetail('car-test-123')).toBeNull();
    });
  });

  describe('Configuración e Invariantes de Entorno (.env.example)', () => {
    it('.env.example debe incluir todas las variables críticas y no contener claves obsoletas de Redis', () => {
      const envExamplePath = path.join(rootDir, '.env.example');
      const content = fs.readFileSync(envExamplePath, 'utf-8');

      const requiredVars = [
        'DATABASE_URL',
        'ADMIN_USERNAME',
        'ADMIN_PASSWORD',
        'ADMIN_JWT_SECRET',
        'R2_ACCOUNT_ID',
        'R2_ACCESS_KEY_ID',
        'R2_SECRET_ACCESS_KEY',
        'R2_PUBLIC_URL',
        'GOOGLE_GENERATIVE_AI_API_KEY',
        'GEMINI_CHAT_MODEL',
        'GEMINI_FALLBACK_MODEL',
        'GROQ_API_KEY',
      ];

      for (const varName of requiredVars) {
        expect(content, `Falta la variable ${varName} en .env.example`).toContain(varName);
      }

      // No debe contener configuración muerta de Redis
      expect(content).not.toContain('UPSTASH_REDIS_REST_URL');
      expect(content).not.toContain('RATE_LIMIT_REQUIRE_REDIS');
    });
  });
});

