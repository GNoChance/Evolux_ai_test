/**
 * Adresses servies telles quelles, jamais remplacées par l'app (repli de navigation du service worker) :
 * le faux site du restaurant (avec ou sans barre finale) et le script d'intégration.
 */
export const HORS_APP: RegExp[] = [/^\/demo-resto(?:\/|$)/, /^\/widget\.js$/];
