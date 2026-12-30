export function normalizeMobile(value, countryCode = '+91') {
  const input = String(value || '').trim();
  if (!/^\+?[0-9\s()-]+$/.test(input)) return null;

  let digits = input.replace(/\D/g, '');

  if (countryCode === '+91' && digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  }

  if (countryCode === '+91') {
    return /^[6-9]\d{9}$/.test(digits) ? digits : null;
  }

  return /^\d{7,15}$/.test(digits) ? digits : null;
}
