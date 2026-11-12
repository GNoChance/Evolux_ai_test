/**
 * Session locale v1 : les vrais comptes arriveront avec Supabase.
 * En attendant, un seul accès est accepté. On ne garde dans le code qu'une empreinte
 * PBKDF2-SHA256 salée (210 000 itérations) de « email + mot de passe », jamais le mot de passe en clair.
 */
const CLE = 'evolux.session';
const SEL = '00234b7d9646aa9c1465400e389898e9';
const ITERATIONS = 210_000;
const EMPREINTE_ACCES = '891f595b36f687897008eac517024389a13b76c19679c100974d37886ea70312';

const hexEnOctets = (hex: string) => new Uint8Array(hex.match(/../g)!.map((o) => parseInt(o, 16)));
const octetsEnHex = (o: ArrayBuffer) => Array.from(new Uint8Array(o), (x) => x.toString(16).padStart(2, '0')).join('');

async function empreinte(texte: string): Promise<string> {
  const cle = await crypto.subtle.importKey('raw', new TextEncoder().encode(texte), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: hexEnOctets(SEL), iterations: ITERATIONS }, cle, 256);
  return octetsEnHex(bits);
}

export async function identifiantsValides(email: string, motDePasse: string): Promise<boolean> {
  return (await empreinte(`${email.trim().toLowerCase()}\n${motDePasse}`)) === EMPREINTE_ACCES;
}

export function estConnecte(): boolean {
  try {
    return !!localStorage.getItem(CLE);
  } catch {
    return true; // stockage indisponible (navigation privée) : on ne bloque pas l'app
  }
}

export function connecter(email: string): void {
  try {
    localStorage.setItem(CLE, JSON.stringify({ email: email.trim().toLowerCase(), depuis: new Date().toISOString() }));
  } catch {
    /* rien à faire */
  }
}

export function deconnecter(): void {
  try {
    localStorage.removeItem(CLE);
  } catch {
    /* rien à faire */
  }
}
