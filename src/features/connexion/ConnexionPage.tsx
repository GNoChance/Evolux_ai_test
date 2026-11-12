import { useId, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { ETABLISSEMENT } from '@/data/seed';
import { Bouton, Logo } from '@/design/ui';
import { connecter, identifiantsValides } from '@/app/session';

/**
 * Écran de connexion, repris du logiciel Evolux-AI.
 * v1 sans serveur : un accès de démonstration vérifié par empreinte (voir app/session.ts), session locale.
 */
export function ConnexionPage() {
  const navigate = useNavigate();
  const id = useId();
  const [email, setEmail] = useState('');
  const [mdp, setMdp] = useState('');
  const [voir, setVoir] = useState(false);
  const [erreur, setErreur] = useState('');
  const [oubli, setOubli] = useState(false);

  const [envoi, setEnvoi] = useState(false);

  const envoyer = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.includes('@')) return setErreur('Entre une adresse email valide.');
    if (!mdp) return setErreur('Entre ton mot de passe.');
    setEnvoi(true);
    const ok = await identifiantsValides(email, mdp);
    setEnvoi(false);
    if (!ok) return setErreur('Email ou mot de passe incorrect.');
    connecter(email);
    navigate('/', { replace: true });
  };

  const champ = 'h-12 w-full rounded-[12px] bg-surface px-4 font-medium text-craie ring-1 ring-inset ring-line-strong outline-none transition-shadow focus:ring-2 focus:ring-prune';

  return (
    <main className="flex min-h-dvh items-center justify-center bg-creme px-4 pb-[max(24px,env(safe-area-inset-bottom))] pt-[max(24px,env(safe-area-inset-top))]">
      <form onSubmit={(e) => void envoyer(e)} noValidate className="flex w-full max-w-[400px] animate-rise flex-col gap-3.5 rounded-sheet bg-surface px-6 py-8 shadow-panel ring-1 ring-inset ring-line">
        <span aria-hidden className="mx-auto inline-flex size-14 items-center justify-center rounded-[12px] bg-prune text-lg font-semibold text-white">
          {ETABLISSEMENT.initiales}
        </span>
        <h1 className="text-center text-xl font-semibold text-craie">{ETABLISSEMENT.nom}</h1>
        <p className="-mt-1 text-center text-[0.9375rem] text-muted">
          {oubli ? 'Entre ton adresse : tu recevras un lien pour choisir un nouveau mot de passe.' : 'Connecte-toi avec ton adresse email.'}
        </p>

        <div className="space-y-1.5">
          <label htmlFor={`${id}-email`} className="block text-[0.8125rem] font-semibold text-muted">Email</label>
          <input id={`${id}-email`} type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => { setEmail(e.target.value); setErreur(''); }} className={champ} />
        </div>

        {!oubli && (
          <>
            <div className="space-y-1.5">
              <label htmlFor={`${id}-mdp`} className="block text-[0.8125rem] font-semibold text-muted">Mot de passe</label>
              <input id={`${id}-mdp`} type={voir ? 'text' : 'password'} autoComplete="current-password" value={mdp} onChange={(e) => { setMdp(e.target.value); setErreur(''); }} className={champ} />
            </div>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[0.9375rem] text-muted">
              <input type="checkbox" checked={voir} onChange={(e) => setVoir(e.target.checked)} className="size-5 accent-prune" />
              Afficher le mot de passe
            </label>
          </>
        )}

        <p role="alert" className="min-h-5 text-sm font-medium text-brique">{erreur}</p>

        {oubli ? (
          <Bouton type="button" taille="l" plein onClick={() => (email.includes('@') ? (setOubli(false), setErreur('')) : setErreur('Entre une adresse email valide.'))}>
            Envoyer le lien
          </Bouton>
        ) : (
          <Bouton type="submit" taille="l" plein disabled={envoi}>{envoi ? 'Connexion…' : 'Se connecter'}</Bouton>
        )}
        <button type="button" onClick={() => { setOubli(!oubli); setErreur(''); }} className="mx-auto min-h-11 text-[0.9375rem] font-semibold text-craie underline underline-offset-[3px]">
          {oubli ? 'Retour à la connexion' : 'Mot de passe oublié ?'}
        </button>
        <p className="text-center text-xs text-muted">
          Propulsé par <Logo className="text-xs text-muted" />
        </p>
      </form>
    </main>
  );
}
