/**
 * Resolve the access-token signing secret.
 *
 * Fails closed outside Jest: a staging/preview deploy with NODE_ENV unset must
 * never accept tokens signed with the public development value. Local dev and
 * production both set JWT_SECRET in .env / Fly secrets.
 */
export function resolveJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (secret) return secret;
  if (process.env.NODE_ENV === 'test') return 'dev-secret-key-not-for-production';
  throw new Error('JWT_SECRET is required (generate one with: openssl rand -hex 32)');
}
