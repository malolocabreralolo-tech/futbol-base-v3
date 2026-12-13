'use strict';
// Mantener el enlace familiar intacto al cambiar de pantalla. No guardar su fragmento
// en cookies, almacenamiento del navegador ni direcciones de recursos.
function abrir(){
  document.querySelector('iframe')?.remove();
  const valido=self===top && /^#f-[a-f0-9]{64}$/.test(location.hash);
  document.getElementById('cerrado').hidden=valido;
  document.getElementById('entrada').hidden=valido;
  if(!valido)return;
  const marco=document.createElement('iframe');marco.title='Fútbol Base Las Palmas';
  marco.referrerPolicy='no-referrer';marco.src='./visor.html?v=f1';document.body.append(marco);
}
window.addEventListener('hashchange',abrir);abrir();
