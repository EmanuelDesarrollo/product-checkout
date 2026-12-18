import { fail, ok, type Result } from '../../shared/result';

// Límite práctico de longitud de un email (RFC 5321).
const MAX_LENGTH = 254;
// Validación pragmática: algo@dominio.tld, sin espacios. No pretende cubrir todo el RFC.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Email normalizado (sin espacios y en minúsculas) para poder buscar clientes por email. */
export class Email {
  private constructor(readonly value: string) {}

  static create(raw: string): Result<Email, 'INVALID_EMAIL'> {
    const normalized = raw.trim().toLowerCase();
    if (normalized.length > MAX_LENGTH || !EMAIL_PATTERN.test(normalized)) {
      return fail('INVALID_EMAIL');
    }
    return ok(new Email(normalized));
  }

  /**
   * Versión enmascarada para respuestas públicas y logs: j***@example.com.
   * Conserva solo la primera letra de la parte local y el dominio completo.
   */
  mask(): string {
    const [local, domain] = this.value.split('@');
    return `${local[0]}***@${domain}`;
  }

  equals(other: Email): boolean {
    return this.value === other.value;
  }
}
