/** Erro com mensagem que pode ser mostrada ao usuário. */
export class UserError extends Error {
  constructor(
    message: string,
    public readonly fieldErrors: Record<string, string> = {},
  ) {
    super(message);
    this.name = 'UserError';
  }
}

export class NotFoundError extends UserError {
  constructor(what = 'Registro') {
    super(`${what} não encontrado.`);
    this.name = 'NotFoundError';
  }
}

export class RateLimitError extends UserError {
  constructor(public readonly retryAfterSeconds: number) {
    const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
    super(`Muitas tentativas. Tente de novo em ${minutes} minuto${minutes > 1 ? 's' : ''}.`);
    this.name = 'RateLimitError';
  }
}
