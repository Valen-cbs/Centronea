import type { ApiRequest, ApiResponse, ApiRoute } from '../../api/_lib/apiHandler.ts';

export function createApiResponse<Body = unknown>() {
  let payload: unknown;
  return {
    statusCode: 200,
    headers: {} as Record<string, string | number | readonly string[]>,
    get body() { return payload as Body; },
    setHeader(key: string, value: string | number | readonly string[]) { this.headers[key] = value; },
    status(code: number) { this.statusCode = code; return this; },
    json(body: unknown) { payload = body; return this; },
  };
}

type TestRequest = Omit<ApiRequest, 'socket'> & { socket?: Pick<ApiRequest['socket'], 'remoteAddress'> };

/** La suite ejerce el contrato HTTP con los miembros de Node utilizados por la ruta. */
export async function invokeApiRoute<Body>(handler: ApiRoute, request: TestRequest, res: ReturnType<typeof createApiResponse<Body>>) {
  await handler(request as ApiRequest, res as unknown as ApiResponse);
  return res;
}
