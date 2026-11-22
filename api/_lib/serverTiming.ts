import type { ApiResponse } from './apiHandler.ts';

export type MeasureStage = <Result>(name: string, run: () => Promise<Result>) => Promise<Result>;

export async function withServerTiming<Result>(
  res: Pick<ApiResponse, 'setHeader'>, name: string, run: (measure: MeasureStage) => Promise<Result>,
): Promise<Result> {
  const started = performance.now();
  const stages: string[] = [];
  const metric = (stage: string, start: number) => `${stage};dur=${Math.round(performance.now() - start)}`;
  const measure: MeasureStage = async (stage, work) => {
    const start = performance.now();
    try {
      return await work();
    } finally {
      stages.push(metric(stage, start));
    }
  };

  try {
    return await run(measure);
  } finally {
    res.setHeader('Server-Timing', [metric(name, started), ...stages].join(', '));
  }
}
