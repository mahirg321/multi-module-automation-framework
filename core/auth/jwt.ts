/** Expiry time in ms, or undefined when the token is not a JWT or has no `exp`. */
export function tokenExpiry(token: string): number | undefined {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    return typeof payload.exp === 'number' ? payload.exp * 1000 : undefined;
  } catch {
    return undefined;
  }
}

/** Tokens without a readable expiry count as valid: the API decides, and a 401 triggers a refresh. */
export function isExpired(token: string, marginMs = 60_000): boolean {
  const expiry = tokenExpiry(token);
  return expiry !== undefined && expiry - marginMs <= Date.now();
}
