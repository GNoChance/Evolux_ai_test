// Génère les icônes PWA à partir du monogramme provisoire « E· » (crème sur prune, point orange).
// Usage : npm run icons
import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';

const PRUNE = '#830034';
const CREME = '#F6F3DE';
const ORANGE = '#F48902';

/** Monogramme dessiné en formes (aucune police requise). `echelle` < 1 pour la zone sûre maskable. */
function monogramme({ arrondi = 112, echelle = 1 } = {}) {
  const t = `translate(256 256) scale(${echelle}) translate(-256 -256)`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="${arrondi}" fill="${PRUNE}"/>
  <g transform="${t}" fill="${CREME}">
    <rect x="140" y="136" width="60" height="240" rx="6"/>
    <rect x="140" y="136" width="196" height="56" rx="6"/>
    <rect x="140" y="228" width="168" height="56" rx="6"/>
    <rect x="140" y="320" width="196" height="56" rx="6"/>
    <circle cx="384" cy="348" r="30" fill="${ORANGE}"/>
  </g>
</svg>`;
}

await mkdir('public/icons', { recursive: true });
const plein = Buffer.from(monogramme({ arrondi: 0 }));
const arrondi = Buffer.from(monogramme());
const masquable = Buffer.from(monogramme({ arrondi: 0, echelle: 0.72 }));

await sharp(arrondi).resize(192).png().toFile('public/icons/icon-192.png');
await sharp(arrondi).resize(512).png().toFile('public/icons/icon-512.png');
await sharp(masquable).resize(512).png().toFile('public/icons/icon-512-maskable.png');
// iOS : opaque, sans transparence, iOS arrondit lui-même.
await sharp(plein).resize(180).flatten({ background: PRUNE }).png().toFile('public/icons/apple-touch-icon-180.png');
await writeFile('public/favicon.svg', monogramme({ arrondi: 112 }));
console.log('Icônes générées dans public/icons/');
