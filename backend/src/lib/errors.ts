/**
 * Erro de aplicação com status HTTP. Lançado em qualquer camada e
 * convertido em resposta pelo middleware de erro.
 */
export class AppError extends Error {
  constructor(
    message: string,
    public readonly statusCode = 400,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}
