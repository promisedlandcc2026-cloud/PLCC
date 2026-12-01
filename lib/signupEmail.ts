export function isSignupEmail(email: string): boolean {
  const [local, domain, extra] = email.trim().split('@');
  return Boolean(
    extra === undefined && email.length <= 254 && local && local.length <= 64 &&
    /^[^\s@]+$/.test(local) && domain &&
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(domain)
  );
}
