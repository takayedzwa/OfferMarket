/** Mask the local part of an email address for logs. */
export function maskEmailAddress(email: string | null | undefined): string {
  const [local, domain] = (email ?? '').split('@');
  if (!local || !domain) return '***';
  return `${local.slice(0, 1)}***@${domain}`;
}
