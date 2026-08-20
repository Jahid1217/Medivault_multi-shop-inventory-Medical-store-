export function normalizeOptionalText(value: unknown) {
  const text = String(value ?? '').trim();
  return text || null;
}

export function isDigitsOnly(value: string) {
  return /^\d+$/.test(value);
}

export function isValidPersonName(value: string) {
  return /^[\p{L}\s'.-]+$/u.test(value.trim());
}
