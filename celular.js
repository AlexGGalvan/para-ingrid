(() => {
  'use strict';
  const link = document.querySelector('.phone-link');
  const rooms = ['index.html','cuarto.html','guardarropa.html','cocina.html'];
  const special = new URLSearchParams(location.search).get('perfil') === 'perezoso';
  if (special) {
    // Solo se propaga el nombre de perfil. La clave nunca se agrega a los enlaces de la casa.
    link.href = 'entre-dos.html?perfil=perezoso';
    document.addEventListener('click', event => {
      const a = event.target.closest('a[href]');
      if (!a || a.origin !== location.origin || !rooms.includes(a.pathname.split('/').pop())) return;
      const url = new URL(a.href);
      url.searchParams.set('perfil','perezoso');
      a.href = url;
    },true);
  }

  if (!window.HTMLDialogElement?.prototype.showModal) return;
  const phone = document.createElement('dialog');
  phone.className = 'phone-shell';
  phone.setAttribute('aria-label','Celular');
  phone.innerHTML = '<button class="phone-home" type="button" aria-label="Guardar celular"></button>';
  document.body.append(phone);
  link.setAttribute('aria-haspopup','dialog');

  function open() {
    if (phone.open) return;
    const screen = document.createElement('iframe');
    screen.title = 'Ver celular';
    screen.referrerPolicy = 'no-referrer';
    screen.src = link.href;
    phone.prepend(screen);
    phone.showModal();
  }
  function close() {
    phone.close();
    phone.querySelector('iframe')?.remove();
    if (history.state?.celular) history.back();
  }

  link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    history.pushState({...history.state,celular:true},'');
    open();
  });
  phone.querySelector('button').onclick = close;
  phone.oncancel = event => { event.preventDefault(); close(); };
  phone.onclick = event => { if (event.target === phone) close(); };
  window.addEventListener('message', event => {
    if (event.origin === location.origin && event.source === phone.querySelector('iframe')?.contentWindow &&
        event.data === 'guardar-celular') close();
  });
  window.addEventListener('popstate', () => {
    if (history.state?.celular) open();
    else if (phone.open) close();
  });
  if (history.state?.celular) open();
})();
