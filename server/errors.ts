import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly fieldErrors?: Record<string, string>;
  public readonly retryAfter?: number;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    options?: { fieldErrors?: Record<string, string>; retryAfter?: number; cause?: unknown },
  ) {
    super(message, { cause: options?.cause });
    this.statusCode = statusCode;
    this.code = code;
    this.fieldErrors = options?.fieldErrors;
    this.retryAfter = options?.retryAfter;
  }
}

export function attachRequestId(req: Request, res: Response, next: NextFunction) {
  const incoming = req.headers['x-request-id'];
  const requestId =
    typeof incoming === 'string' && incoming.length > 0 && incoming.length <= 64
      ? incoming
      : `mtr_${crypto.randomBytes(6).toString('hex')}`;
  (req as Request & { requestId?: string }).requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
}

export function getRequestId(req: Request): string {
  return (req as Request & { requestId?: string }).requestId ?? 'mtr_unknown';
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  const requestId = getRequestId(req);

  if (err instanceof AppError) {
    if (err.retryAfter) {
      res.setHeader('Retry-After', String(err.retryAfter));
    }
    res.status(err.statusCode).json({
      code: err.code,
      message: err.message,
      ...(err.fieldErrors ? { fieldErrors: err.fieldErrors } : {}),
      ...(err.retryAfter ? { retryAfter: err.retryAfter } : {}),
      requestId,
    });
    return;
  }

  // Body parser JSON syntax error
  if (err && typeof err === 'object' && 'type' in err && err.type === 'entity.parse.failed') {
    res.status(400).json({
      code: 'INVALID_JSON',
      message: 'We could not read that request. Please refresh and try again.',
      requestId,
    });
    return;
  }

  if (err && typeof err === 'object' && 'type' in err && err.type === 'entity.too.large') {
    res.status(413).json({
      code: 'PAYLOAD_TOO_LARGE',
      message: 'That upload is too large. Please keep files under 1 MB.',
      requestId,
    });
    return;
  }

  // Log full details only server-side, scrubbing sensitive keys
  console.error(`[${requestId}] Unhandled server error on ${req.method} ${req.path}:`, err);

  res.status(500).json({
    code: 'INTERNAL_ERROR',
    message: `We hit a temporary issue processing your request. Please try again, or share reference ${requestId} with support.`,
    requestId,
  });
}

export function mapZodFieldErrors(issues: { path: PropertyKey[]; message: string }[]) {
  const fieldErrors: Record<string, string> = {};
  for (const issue of issues) {
    const key = issue.path.join('.') || 'form';
    if (!fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  return fieldErrors;
}
