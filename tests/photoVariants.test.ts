import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { expect, it } from 'vitest';
import { getThumbnailKey, getThumbnailUrl, isThumbnailPhotoUrl, LEGACY_THUMBNAIL_QUALITY, THUMBNAIL_SIZE } from '../shared/photoVariants.js';

import { config } from '../vercel.ts';

it('admits the variant requested by the browser in the deployment configuration', () => {
  expect(config.images?.sizes).toEqual([THUMBNAIL_SIZE]);
  expect(config.images?.qualities).toEqual([LEGACY_THUMBNAIL_QUALITY]);
});

function configProperty(object: ts.Expression | undefined, name: string): ts.Expression | undefined {
  if (!object || !ts.isObjectLiteralExpression(object)) return undefined;
  for (const property of object.properties) {
    if (ts.isPropertyAssignment(property) && (ts.isIdentifier(property.name) || ts.isStringLiteral(property.name)) &&
        property.name.text === name) return property.initializer;
  }
  return undefined;
}

it('declares static image options for the Vercel validation that precedes TypeScript imports', () => {
  const source = readFileSync(new URL('../vercel.ts', import.meta.url), 'utf8');
  const syntax = ts.createSourceFile('vercel.ts', source, ts.ScriptTarget.Latest, true);
  const configDeclaration = syntax.statements.filter(ts.isVariableStatement)
    .flatMap(statement => statement.declarationList.declarations)
    .find(declaration => ts.isIdentifier(declaration.name) && declaration.name.text === 'config');
  const images = configProperty(configDeclaration?.initializer, 'images');

  for (const field of ['sizes', 'qualities']) {
    const value = configProperty(images, field);
    expect(Boolean(value && ts.isArrayLiteralExpression(value) && value.elements.length &&
      value.elements.every(ts.isNumericLiteral)), `images.${field} debe ser un arreglo literal numérico`).toBe(true);
  }
});

const filename = 'foto-00000000-0000-4000-8000-000000000001-full.webp';
const url = `https://photos.example/base/autos/uploads/${filename}`;
it('derives only explicit new companions, including a configured public path prefix', () => {
  const thumbnail = url.replace('-full.', '-thumb.');
  expect(getThumbnailUrl(url)).toBe(thumbnail);
  expect(getThumbnailKey(`autos/uploads/${filename}`)).toBe(`autos/uploads/${filename.replace('-full.', '-thumb.')}`);
  expect(isThumbnailPhotoUrl(thumbnail)).toBe(true);
});

it.each([
  'https://photos.example/autos/foto-old.webp',
  'https://photos.example/autos/uploads/foto-old-full.webp',
  `${url}?version=1`, `${url}#fragment`, null, 'blob:preview',
])('does not guess variants for legacy or noncanonical URL %s', source => {
  expect(getThumbnailUrl(source)).toBeNull();
});
