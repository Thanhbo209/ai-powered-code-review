import "server-only";

const status = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
} as const;

export class AccessError extends Error {
  readonly status: number;

  constructor(readonly code: keyof typeof status) {
    super(code);
    this.status = status[code];
  }
}
