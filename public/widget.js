/*
 * Evolux — module de réservation à intégrer sur le site d'un restaurant.
 * Usage : <script src="https://evolux-ai-test.vercel.app/widget.js" async></script>
 * Ajoute un bouton « Réserver une table » qui ouvre le formulaire Evolux dans une fenêtre intégrée.
 */
(function () {
  'use strict';
  if (window.__evoluxReservation) return;
  window.__evoluxReservation = true;

  var script = document.currentScript;
  var origine = script && script.src ? new URL(script.src).origin : window.location.origin;
  var PRUNE = '#830034';

  var style = document.createElement('style');
  style.textContent = [
    '.evx-bouton{position:fixed;right:20px;bottom:20px;z-index:2147483000;display:inline-flex;align-items:center;gap:8px;height:48px;padding:0 20px;border:0;border-radius:999px;background:' + PRUNE + ';color:#fff;font:600 15px/1 system-ui,-apple-system,"Segoe UI",sans-serif;box-shadow:0 8px 24px rgb(0 0 0/.18);cursor:pointer}',
    '.evx-bouton:hover{background:#5e0025}',
    '.evx-bouton:focus-visible{outline:3px solid #fff;outline-offset:-6px}',
    '.evx-fond{position:fixed;inset:0;z-index:2147483001;display:flex;align-items:center;justify-content:center;background:rgb(28 27 29/.45);animation:evx-in .2s ease-out}',
    '.evx-cadre{width:min(420px,calc(100vw - 32px));height:min(680px,calc(100vh - 32px));border:0;border-radius:16px;background:#fff;box-shadow:0 16px 48px rgb(0 0 0/.25)}',
    '@media (max-width:600px){.evx-cadre{width:100vw;height:100%;border-radius:0}}',
    '@keyframes evx-in{from{opacity:0}to{opacity:1}}',
  ].join('\n');
  document.head.appendChild(style);

  var bouton = document.createElement('button');
  bouton.type = 'button';
  bouton.className = 'evx-bouton';
  bouton.setAttribute('aria-haspopup', 'dialog');
  bouton.innerHTML =
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M9 16l2 2 4-4"/></svg>Réserver une table';

  var fond = null;
  var iframe = null;
  var overflowAvant = '';

  function ouvrir() {
    if (fond) return;
    fond = document.createElement('div');
    fond.className = 'evx-fond';
    fond.setAttribute('role', 'dialog');
    fond.setAttribute('aria-modal', 'true');
    fond.setAttribute('aria-label', 'Réserver une table');
    iframe = document.createElement('iframe');
    iframe.className = 'evx-cadre';
    iframe.src = origine + '/reserver';
    iframe.title = 'Réservation';
    fond.appendChild(iframe);
    fond.addEventListener('click', function (e) {
      if (e.target === fond) fermer();
    });
    document.body.appendChild(fond);
    overflowAvant = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    iframe.focus();
  }

  function fermer() {
    if (!fond) return;
    fond.remove();
    fond = null;
    iframe = null;
    document.body.style.overflow = overflowAvant;
    bouton.focus();
  }

  bouton.addEventListener('click', ouvrir);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') fermer();
  });
  window.addEventListener('message', function (e) {
    if (!iframe || e.origin !== origine || e.source !== iframe.contentWindow) return;
    if (e.data && e.data.type === 'evolux:fermer') fermer();
  });

  function poser() {
    document.body.appendChild(bouton);
  }
  if (document.body) poser();
  else document.addEventListener('DOMContentLoaded', poser);
})();
