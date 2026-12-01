/**
 * Cache em memória com expiração, usado para deduplicar eventos.
 * A Evolution API pode reenviar o mesmo webhook (retries); sem isso,
 * a IA poderia responder duas vezes à mesma mensagem.
 *
 * Obs.: em múltiplas réplicas do backend, troque por Redis (SET NX EX).
 */
export class TtlCache {
  private readonly store = new Map<string, number>();

  constructor(
    private readonly ttlMs: number,
    private readonly maxEntries = 10_000,
  ) {}

  /** Retorna `true` se a chave já existia (duplicada); caso contrário registra e retorna `false`. */
  seen(key: string): boolean {
    const now = Date.now();
    const expiresAt = this.store.get(key);
    if (expiresAt !== undefined && expiresAt > now) return true;

    if (this.store.size >= this.maxEntries) this.evict(now);
    this.store.set(key, now + this.ttlMs);
    return false;
  }

  private evict(now: number): void {
    for (const [key, expiresAt] of this.store) {
      if (expiresAt <= now) this.store.delete(key);
    }
    // Se ainda estiver cheio, remove as entradas mais antigas (ordem de inserção).
    while (this.store.size >= this.maxEntries) {
      const oldest = this.store.keys().next().value;
      if (oldest === undefined) break;
      this.store.delete(oldest);
    }
  }
}
