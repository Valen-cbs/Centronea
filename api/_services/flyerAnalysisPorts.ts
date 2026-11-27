export interface FlyerReservation {
  id: string | number;
  auto_id: string;
  attempts: number;
  candidate_urls?: string[] | null;
  checked_urls?: string[] | null;
  fotos?: string[] | null;
  financiacion_detalle?: string | null;
  financiacion_foto_url?: string | null;
}

export type FlyerReservationKey = Pick<FlyerReservation, 'id' | 'attempts'>;
export type FlyerAnalysis =
  | { isFlyer: true; summary: string; raw: object }
  | { isFlyer: false; error?: string };

export interface FlyerProcessingDependencies {
  claim(limit: number, filters?: { autoId: string; fotos: string[] }): Promise<FlyerReservation[]>;
  finish(autoId: string, fotos: string[], summary: string | null, job: FlyerReservationKey, photoUrl: string | null): Promise<boolean>;
  fail(job: FlyerReservationKey, message: string, options: { continueScan: boolean }): Promise<void>;
  recordNegative(job: FlyerReservationKey, photoUrl: string): Promise<boolean>;
  readImage(url: string, signal: AbortSignal): Promise<{ buffer: Buffer; mimeType: string }>;
  analyze(buffer: Buffer, mimeType: string, options: { signal: AbortSignal }): Promise<FlyerAnalysis>;
  financingChanged(autoId: string): void | Promise<void>;
}
