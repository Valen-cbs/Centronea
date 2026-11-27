export interface CacheReadOptions<Value> {
  ttlMs?: number;
  force?: boolean;
  accept?: (value: Value) => boolean;
}

export interface CachePeekOptions {
  allowStale?: boolean;
}

export type CacheMetadata = string | number | boolean;

export class CacheScopeChangedError extends Error {
  constructor() {
    super('La sesión administrativa cambió.');
    this.name = 'CacheScopeChangedError';
  }
}

/** Puerto de caché de lecturas para los servicios del navegador. */
export interface ReadCache<Value> {
  peek(key: string, accept?: (value: Value) => boolean, options?: CachePeekOptions): Value | null;
  /** Consulta metadatos sin copiar la lectura completa. */
  inspect<Result extends CacheMetadata>(key: string, select: (value: Readonly<Value>) => Result | null,
    accept?: (value: Value) => boolean, options?: CachePeekOptions): Result | null;
  /** Comparte una carga en curso para la sesión actual sin iniciar una nueva. */
  joinPending(key: string): Promise<Value> | null;
  set(key: string, value: Value, ttlMs?: number): void;
  read(key: string, load: () => Promise<Value>, options?: CacheReadOptions<Value>): Promise<Value>;
  delete(key: string): void;
  invalidate(prefix?: string): void;
}
