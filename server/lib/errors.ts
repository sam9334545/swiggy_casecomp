export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly nextStep?: string;
  public readonly details?: unknown;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    options?: { nextStep?: string; details?: unknown }
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.nextStep = options?.nextStep;
    this.details = options?.details;
  }
}

export function isAppError(err: unknown): err is AppError {
  return err instanceof AppError;
}
