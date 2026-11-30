export function readCssToken(tokenName, fallback = '') {
  if (typeof window === 'undefined' || !document.documentElement) return fallback;
  const val = getComputedStyle(document.documentElement).getPropertyValue(tokenName).trim();
  return val || fallback;
}

export function getMapPalette() {
  return {
    low: readCssToken('--color-map-low'),
    mid: readCssToken('--color-map-mid'),
    high: readCssToken('--color-map-high'),
    peak: readCssToken('--color-map-peak'),
    accent: readCssToken('--color-accent'),
    ink: readCssToken('--color-ink'),
    rule: readCssToken('--color-rule-strong'),
    paper: readCssToken('--color-paper-2'),
    success: readCssToken('--color-success'),
    warning: readCssToken('--color-warning'),
    error: readCssToken('--color-error'),
  };
}
