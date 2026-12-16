const SECRET_KEY = /token|password|secret|authorization|cookie|api[-_]?key/i;

/** Copy of `value` that is safe to put in a report. */
export function redact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, SECRET_KEY.test(key) ? '[hidden]' : redact(item)]),
    );
  }
  return value;
}
