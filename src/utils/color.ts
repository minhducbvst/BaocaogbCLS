const NAMED_CSS_COLORS: Record<string, string> = {
  blue: '#2563eb',
  sky: '#0284c7',
  teal: '#0d9488',
  emerald: '#10b981',
  green: '#16a34a',
  indigo: '#4f46e5',
  violet: '#7c3aed',
  purple: '#9333ea',
  amber: '#d97706',
  orange: '#ea580c',
  rose: '#e11d48',
  red: '#dc2626',
  pink: '#db2777',
  cyan: '#0891b2',
  slate: '#1e293b',
  gray: '#475569',
  black: '#0f172a',
};

/**
 * Normalizes a theme color value (named CSS color, 3-digit hex, or 6-digit hex)
 * into a guaranteed 6-digit `#rrggbb` hex string so appending alpha suffixes
 * (e.g., `${hex}dd`, `${hex}14`) always produces valid CSS.
 */
export function normalizeHexColor(color?: string | null, fallback = '#0284c7'): string {
  if (!color || typeof color !== 'string') return fallback;
  const trimmed = color.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(trimmed)) {
    return trimmed;
  }
  if (/^#[0-9a-f]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  if (/^#[0-9a-f]{8}$/.test(trimmed)) {
    return trimmed.slice(0, 7);
  }
  if (NAMED_CSS_COLORS[trimmed]) {
    return NAMED_CSS_COLORS[trimmed];
  }
  return fallback;
}
