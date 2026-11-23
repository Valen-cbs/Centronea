/** Contrato compartido por el servidor, el build y el navegador. */
export function parsePhotoBase(value: string): URL {
  const url = new URL(value.trim());
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw new Error('La base de fotos debe ser HTTPS sin credenciales, parámetros ni fragmento.');
  }
  url.pathname = url.pathname.replace(/\/+$/, '') + '/';
  return url;
}

export function findPhotoBase(url: URL, bases: readonly URL[]): URL | undefined {
  return bases.filter(base => url.origin === base.origin && url.pathname.startsWith(base.pathname))
    .sort((left, right) => right.pathname.length - left.pathname.length)[0];
}
