/**
 * Couleur d'accent du restaurant pour le module de réservation (attribut data-couleur de widget.js).
 * Refusée si elle n'est pas un #rgb / #rrggbb ou si un texte blanc dessus serait illisible :
 * le module garde alors le prune Evolux. Même règle dans public/widget.js.
 */
const CONTRASTE_MIN = 4.5; // WCAG AA, texte normal

type Rgb = [number, number, number];

function lire(couleur: string): Rgb | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(couleur.trim());
  if (!m) return null;
  const h = m[1]!.length === 3 ? [...m[1]!].map((c) => c + c).join('') : m[1]!;
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
}

const hex = (c: Rgb) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const melanger = (c: Rgb, vers: number, part: number) => c.map((v) => v + (vers - v) * part) as Rgb;

function luminance(c: Rgb) {
  const [r, g, b] = c.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contraste d'un texte blanc sur cette couleur. */
export const contrasteAvecBlanc = (c: Rgb) => 1.05 / (luminance(c) + 0.05);

/** { prune, dark, soft } prêts à remplacer les jetons --color-prune*, ou null si la couleur est refusée. */
export function paletteAccent(couleur: string | null | undefined): { prune: string; dark: string; soft: string } | null {
  const c = couleur ? lire(couleur) : null;
  if (!c || contrasteAvecBlanc(c) < CONTRASTE_MIN) return null;
  return { prune: hex(c), dark: hex(melanger(c, 0, 0.28)), soft: hex(melanger(c, 255, 0.9)) };
}
