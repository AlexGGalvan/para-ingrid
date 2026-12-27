(() => {
  'use strict';

  // Posición de cada platillo en la lámina de tres filas por tres columnas.
  const dishes = [
    ['aguachile', 'Aguachile'],
    ['costillas', 'Costillas BBQ'],
    ['pastel', 'Pastel de carne'],
    ['sushi', 'Sushi'],
    ['salmon', 'Salmón'],
    ['crema', 'Crema de champiñones'],
    ['caprese', 'Ensalada caprese'],
    ['bruschettas', 'Bruschettas'],
    ['queso', 'Dedos de queso']
  ];
  const key = 'cocina.v1.cena';
  const fridge = document.getElementById('fridge');
  const inside = document.getElementById('inside');
  const close = document.getElementById('close');
  const toggle = document.getElementById('toggle');
  const shelves = document.getElementById('shelves');
  const counter = document.getElementById('counter');
  const notice = document.getElementById('notice');
  const tip = document.getElementById('tip');
  const shopping = document.getElementById('shopping');
  const form = document.getElementById('shoppingForm');
  const dish = document.getElementById('dish');
  const problem = document.getElementById('problem');
  const send = document.getElementById('send');
  const receipt = document.getElementById('receipt');
  const choices = new Map();
  let opener;

  function setOpen(open, source) {
    inside.hidden = !open;
    for (const button of [fridge, toggle]) button.setAttribute('aria-expanded', String(open));
    fridge.setAttribute('aria-label', open ? 'Cerrar el refri' : 'Abrir el refri');
    toggle.querySelector('span').textContent = open ? 'Cerrar el refri' : 'Abrir el refri';
    if (open) {
      opener = source;
      close.focus({ preventScroll:true });
    } else {
      opener?.focus({ preventScroll:true });
    }
  }

  for (const button of [fridge, toggle, close]) {
    button.addEventListener('click', () => setOpen(inside.hidden, button));
  }
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !shopping.open && !inside.hidden) setOpen(false);
  });

  dishes.forEach(([id, name], index) => {
    const button = document.createElement('button');
    const plate = document.createElement('span');
    plate.className = 'plate';
    plate.style.backgroundPosition = (index % 3 * 50) + '% ' + (Math.floor(index / 3) * 50) + '%';
    button.append(plate, name);
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => choose(id));
    shelves.append(button);
    choices.set(id, button);
  });

  function readDinner() {
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (Array.isArray(saved)) return new Set(saved.filter(id => choices.has(id)));
    } catch { /* Se puede jugar aunque el navegador bloquee el almacenamiento. */ }
    return new Set();
  }

  const dinner = readDinner();
  function putOnCounter(id) {
    const choice = choices.get(id);
    choice.setAttribute('aria-pressed', 'true');
    const plate = document.createElement('button');
    plate.dataset.id = id;
    plate.title = 'Quitar ' + choice.textContent;
    plate.setAttribute('aria-label', plate.title);
    plate.append(choice.firstElementChild.cloneNode());
    plate.addEventListener('click', () => {
      const next = plate.nextElementSibling || plate.previousElementSibling || toggle;
      choose(id);
      next.focus({ preventScroll:true });
    });
    counter.append(plate);
  }

  function updateCount() {
    counter.dataset.count = dinner.size;
    tip.textContent = dinner.size ? 'Barra compartida. Toca un plato para quitarlo.' : 'La barra se comparte con quien tenga el enlace.';
  }

  function choose(id) {
    const choice = choices.get(id);
    if (dinner.delete(id)) {
      choice.setAttribute('aria-pressed', 'false');
      counter.querySelector('[data-id="' + id + '"]').remove();
    } else {
      dinner.add(id);
      putOnCounter(id);
    }
    updateCount();
    let message = choice.textContent + (dinner.has(id) ? ' en la barra.' : ' de vuelta en el refri.');
    try {
      localStorage.setItem(key, JSON.stringify([...dinner]));
    } catch {
      message += ' La selección solo durará mientras la página esté abierta.';
    }
    notice.textContent = message;
    Nochevieja.save('cena',[...dinner]);
  }

  dinner.forEach(putOnCounter);
  updateCount();
  window.addEventListener('nochevieja', ({detail:{target,phase}}) => {
    if (target === 'antojos' && shopping.open) loadRequests();
    if (target !== 'cena') return;
    if (phase === 'saving') tip.textContent = 'Guardando tu selección…';
    if (phase === 'saved') updateCount();
    if (phase === 'pending') tip.textContent = 'Sin confirmar. Se reintentará al recuperar la conexión.';
  });
  Nochevieja.restore((target, value) => {
    if (target !== 'cena' || !Array.isArray(value)) return;
    if (JSON.stringify([...dinner]) === JSON.stringify(value)) return;
    dinner.clear();
    counter.replaceChildren();
    choices.forEach(choice => choice.setAttribute('aria-pressed','false'));
    value.filter(id => choices.has(id)).forEach(id => dinner.add(id));
    dinner.forEach(putOnCounter);
    updateCount();
    try { localStorage.setItem(key,JSON.stringify([...dinner])); } catch { /* Solo esta visita. */ }
  });

  let requestId;
  let listVersion = 0;
  async function loadRequests() {
    const version = ++listVersion;
    const list = document.getElementById('requests');
    try {
      const rows = await Nochevieja.requests();
      if (version !== listVersion) return;
      list.replaceChildren(...rows.map(row => {
        const item = document.createElement('li');
        item.textContent = row.platillo;
        return item;
      }));
      if (!rows.length) list.textContent = 'La lista todavía está vacía.';
    } catch {
      if (version === listVersion) list.textContent = 'No se pudo actualizar la lista.';
    }
  }
  document.getElementById('craving').onclick = () => {
    form.hidden = false;
    receipt.hidden = true;
    shopping.setAttribute('aria-labelledby','requestTitle');
    shopping.showModal();
    loadRequests();
  };
  const dismiss = document.getElementById('dismiss');
  const done = document.getElementById('done');
  dismiss.onclick = done.onclick = () => shopping.close();
  shopping.oncancel = event => { if (send.disabled) event.preventDefault(); };
  dish.oninput = () => {
    requestId = null;
    problem.hidden = true;
  };
  form.onsubmit = async event => {
    event.preventDefault();
    const text = dish.value.trim();
    if (send.disabled) return;
    if (!text) {
      problem.textContent = 'Escribe qué te gustaría preparar.';
      problem.hidden = false;
      dish.focus();
      return;
    }
    problem.hidden = true;
    send.disabled = dismiss.disabled = dish.readOnly = true;
    send.textContent = 'Enviando…';
    try {
      requestId ??= crypto.randomUUID();
      await Nochevieja.request(requestId,text);
      document.getElementById('sentDish').textContent = text;
      requestId = null;
      form.reset();
      form.hidden = true;
      receipt.hidden = false;
      loadRequests();
      shopping.setAttribute('aria-labelledby','receiptTitle');
      done.focus();
    } catch (error) {
      problem.textContent = error.status === 429 ? '¡Alejandro lleva las manos llenas! Inténtalo más tarde.'
        : 'No pudimos confirmar el envío. Revisa tu conexión y vuelve a intentarlo.';
      problem.hidden = false;
    } finally {
      send.disabled = dismiss.disabled = dish.readOnly = false;
      send.textContent = 'Enviar a Alejandro';
    }
  };
})();
