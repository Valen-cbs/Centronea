import { expect, it } from 'vitest';
import { catalogReturnFromLocation, safeCatalogReturn } from '../../src/lib/catalogNavigation.js';

it.each(['https://external.example', '//external.example', '/admin', '/auto/one', '/\\external.example', null])('rechaza un retorno fuera del catálogo: %s', value => {
  expect(safeCatalogReturn(value)).toBe('/');
});

it('conserva filtros y página al volver a un catálogo conocido', () => {
  const location = { pathname: '/', search: '?q=Toyota&page=2', hash: '#catalogo' };
  expect(safeCatalogReturn(catalogReturnFromLocation(location))).toBe('/?q=Toyota&page=2#catalogo');
});
