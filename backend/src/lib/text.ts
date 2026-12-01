/** Remove caracteres de controle e limita o tamanho para evitar payloads abusivos. */
export function sanitizeText(value: unknown, maxLength = 4096): string | null {
  if (typeof value !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  const cleaned = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  return cleaned.length > 0 ? cleaned.slice(0, maxLength) : null;
}

/**
 * Normaliza telefone brasileiro para somente dígitos com DDI 55.
 * Retorna `null` se o número não tiver um tamanho válido.
 */
export function normalizePhone(value: string): string | null {
  const digits = value.replace(/\D/g, '');
  const withCountry = digits.length === 10 || digits.length === 11 ? `55${digits}` : digits;
  return withCountry.length >= 12 && withCountry.length <= 13 ? withCountry : null;
}

/**
 * O WhatsApp pode trazer celulares brasileiros sem o nono dígito (5511988887777 × 551188887777).
 * Devolve as duas formas, para reconhecer o mesmo paciente.
 */
export function phoneVariants(phone: string): string[] {
  if (!phone.startsWith('55')) return [phone];
  if (phone.length === 13 && phone[4] === '9') return [phone, phone.slice(0, 4) + phone.slice(5)];
  if (phone.length === 12 && /[6-9]/.test(phone[4] ?? '')) return [phone, `${phone.slice(0, 4)}9${phone.slice(4)}`];
  return [phone];
}
