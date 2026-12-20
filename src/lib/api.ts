import type { ApiErrorPayload } from '../shared/types.ts';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly fieldErrors?: Record<string, string>;
  public readonly requestId?: string;
  public readonly retryAfter?: number;

  constructor(status: number, payload: ApiErrorPayload) {
    super(payload.message);
    this.status = status;
    this.code = payload.code;
    this.fieldErrors = payload.fieldErrors;
    this.requestId = payload.requestId;
    this.retryAfter = payload.retryAfter;
  }
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('X-Requested-With', 'mitro-web');
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      headers,
      credentials: 'include',
    });
  } catch {
    throw new ApiClientError(0, {
      code: 'NETWORK_ERROR',
      message: "You appear to be offline or the connection dropped. Check your internet and try again.",
    });
  }

  const contentType = response.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const data = isJson ? await response.json().catch(() => null) : null;

  if (!response.ok) {
    const retryAfterHeader = response.headers.get('Retry-After');
    const retryAfter =
      (data && typeof data.retryAfter === 'number' ? data.retryAfter : undefined) ??
      (retryAfterHeader ? Number.parseInt(retryAfterHeader, 10) : undefined);

    const payload: ApiErrorPayload = {
      code: data?.code ?? `HTTP_${response.status}`,
      message:
        data?.message ??
        (response.status === 401
          ? 'Please sign in to continue.'
          : response.status === 403
            ? 'You do not have permission to perform this action.'
            : response.status === 404
              ? 'We could not find what you were looking for.'
              : response.status === 429
                ? `Too many requests. Please try again in ${retryAfter ?? 30} seconds.`
                : 'We hit a temporary snag. Please try again.'),
      fieldErrors: data?.fieldErrors,
      requestId: data?.requestId,
      retryAfter: Number.isFinite(retryAfter) ? retryAfter : undefined,
    };
    throw new ApiClientError(response.status, payload);
  }

  return data as T;
}
