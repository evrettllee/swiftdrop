import { z } from 'zod';
import { API_ERROR_MESSAGES } from './request-config';

const fieldErrorSchema = z.object({ field: z.string(), message: z.string() });

export type FieldError = z.infer<typeof fieldErrorSchema>;

export class ApiError extends Error {
  readonly status: number;
  readonly fieldErrors: FieldError[];
  readonly body: unknown;

  constructor(
    status: number,
    message: string,
    fieldErrors: FieldError[] = [],
    body: unknown = null,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fieldErrors = fieldErrors;
    this.body = body;
  }
}

export function getApiErrorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

const errorBodySchema = z.object({
  message: z.string().optional(),
  code: z.string().optional(),
  errors: z.array(fieldErrorSchema).optional(),
});

export function getApiErrorCode(error: unknown): string | null {
  if (!(error instanceof ApiError)) {
    return null;
  }
  const parsed = errorBodySchema.safeParse(error.body);
  return parsed.success && parsed.data.code ? parsed.data.code : null;
}

export async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export async function toApiError(response: Response): Promise<ApiError> {
  const raw = await readJson(response);
  const parsed = errorBodySchema.safeParse(raw);
  const body = parsed.success ? parsed.data : undefined;

  return new ApiError(
    response.status,
    body?.message ?? API_ERROR_MESSAGES.GENERIC,
    body?.errors,
    raw,
  );
}
