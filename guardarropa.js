(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const asset = path => window.wardrobeAssets?.[path] || path;
  const item = id => asset('assets/guardarropa/' + id + '.webp');
  const toys = {
    ethan: { name:'Ethan', base:'elefante', gala:'Tirantes de bosque', invierno:'Copos de cielo', cuadros:'Cuadritos de invierno', x:73, y:17 },
    ingrid: { name:'Ingrid', base:'panda', gala:'Medianoche de terciopelo', invierno:'Invierno de fresa', zafiro:'Flores de zafiro', x:72, y:16 },
    alejandro: { name:'Alejandro', base:'perezoso', gala:'Un minuto antes de las doce', invierno:'Canela y miel', celeste:'Royal Blue', x:32, y:18 },
    ringo: { name:'Ringo', base:'ringo', gala:'Brindis de invierno', invierno:'Copo de arándano', x:32, y:16 }
  };
  const sets = { base:'Original', gala:'De gala', invierno:'Invierno', zafiro:'Zafiro', cuadros:'Cuadros', celeste:'Celeste' };
  function hasSet(id, key) {
    return key === 'base' || (Object.hasOwn(sets, key) && Object.hasOwn(toys[id], key));
  }
  const pins = { none:'Ninguno', lazo:'Moño', estrella:'Estrella', flor:'Flor' };
  const personal = {
    ingrid: { asset:'pulsera', name:'Pulsera', description:'Pulsera de corazones de plata' },
    alejandro: { asset:'sombrero', name:'Sombrero', description:'Sombrero vaquero de palma' }
  };
  const slots = { conjunto:'Conjunto completo', superior:'Parte de arriba', inferior:'Parte de abajo', calzado:'Calzado', accesorio:'Accesorio' };
  const stages = { recibido:'Recibido', preparando:'En preparación', en_camino:'En camino', entregado:'Entregado' };
  const modal = $('modal');
  const looks = {};
  const storageKey = 'vestidor.v1.';
  let selected, editing, order, noticeTimer, previewURL, reading = 0;
  let back, busy = false, historyVersion = 0;
  const photoURLs = [];
  function initial(id) {
    const {x, y} = toys[id];
    return { set:'gala', pin:'none', x, y, size:26, personal:!!personal[id] };
  }
  function readLook(id) {
    try {
      const value = JSON.parse(localStorage.getItem(storageKey + id));
      if (!value) return initial(id);
      if (hasSet(id, value.set) && Object.hasOwn(pins, value.pin) &&
          [value.x, value.y, value.size].every(Number.isFinite)) return { ...initial(id), ...value };
    } catch { /* Storage is optional for trying on outfits. */ }
    return initial(id);
  }
  function notice(text) {
    clearTimeout(noticeTimer);
    $('notice').textContent = text;
    noticeTimer = setTimeout(() => $('notice').textContent = '', 3100);
  }
  function warn(message = '') {
    $('error').textContent = message;
    $('error').hidden = !message;
    if (message) $('error').scrollIntoView({ block:'nearest' });
  }
  function freeHistory() {
    historyVersion++;
    photoURLs.splice(0).forEach(url => URL.revokeObjectURL(url));
    $('drafts').replaceChildren();
    $('sent').replaceChildren();
  }
  function page(id, intro, title, previous) {
    freeHistory();
    warn();
    for (const child of document.querySelectorAll('.sheet > section, .sheet > form')) child.hidden = child.id !== id;
    $('title').textContent = title;
    $('intro').textContent = intro;
    modal.dataset.page = id;
    back = previous;
    $('return').hidden = !back;
    if (!modal.open) modal.showModal();
    $('close').focus({ preventScroll:true });
    modal.scrollTop = 0;
  }
  $('return').onclick = () => back?.();
  $('close').onclick = () => modal.close();
  modal.oncancel = e => {
    if (busy || back) e.preventDefault();
    if (!busy) back?.();
  };
  modal.onclose = () => {
    freeHistory();
    clearPreview();
    order = null;
    $('request').reset();
  };
  function src(id, set) {
    return set === 'base' ? asset('assets/' + toys[id].base + '.webp') : item(id + '-' + set);
  }
  function position(pin, look) {
    pin.style.width = look.size + '%';
    pin.style.left = look.x + '%';
    pin.style.top = look.y + '%';
    pin.style.setProperty('--angle', look.x > 50 ? '15deg' : '-15deg');
  }
  function figure(id, look) {
    const wrap = document.createElement('span');
    wrap.className = 'toy';
    const outfit = document.createElement('span');
    outfit.className = 'outfit';
    outfit.dataset.set = look.set;
    wrap.append(outfit);
    const plush = new Image();
    plush.alt = '';
    plush.className = 'plush';
    plush.src = src(id, look.set);
    outfit.append(plush);
    const accessory = personal[id];
    if (accessory && look.personal) {
      const layer = document.createElement('span');
      layer.className = accessory.asset;
      const image = new Image();
      image.src = item(accessory.asset);
      image.alt = accessory.description;
      layer.append(image);
      outfit.dataset.accessory = accessory.asset;
      outfit.append(layer);
    }
    if (look.pin !== 'none') {
      const pin = new Image();
      pin.src = item(look.pin);
      pin.alt = pins[look.pin];
      pin.className = 'pin';
      pin.draggable = false;
      position(pin, look);
      outfit.append(pin);
    }
    return wrap;
  }
  function renderFriend(id) {
    const button = $(id);
    button.replaceChildren(figure(id, looks[id]));
    const label = document.createElement('span');
    label.className = 'name';
    label.innerHTML = '<svg aria-hidden="true"><use href="#hanger"/></svg>';
    label.append(toys[id].name);
    button.append(label);
  }
  for (const id of Object.keys(toys)) {
    looks[id] = readLook(id);
    const button = document.createElement('button');
    button.id = id;
    button.className = 'friend';
    button.setAttribute('aria-label', 'Abrir el armario de ' + toys[id].name);
    button.onclick = () => {
      selected = id;
      editing = { ...looks[id] };
      showCloset();
    };
    $('friends').append(button);
    renderFriend(id);
  }
  function choices(parent, options, image, action) {
    $(parent).replaceChildren();
    for (const [key, label] of Object.entries(options)) {
      const button = document.createElement('button');
      button.value = key;
      if (key === 'none') button.innerHTML = '<svg aria-hidden="true"><use href="#cross"/></svg>';
      else {
        const thumb = new Image();
        thumb.alt = '';
        thumb.src = image(key);
        button.append(thumb);
      }
      button.append(label);
      button.onclick = () => { action(key); renderModel(); shareLook(); };
      $(parent).append(button);
    }
  }
  function showCloset() {
    editing = { ...looks[selected] };
    page('closet', 'El armario de', toys[selected].name);
    $('sync').textContent = 'Los cambios se comparten al instante con quien tenga el enlace.';
    const accessory = personal[selected];
    $('personal').hidden = !accessory;
    if (accessory) {
      $('personal').querySelector('img').src = item(accessory.asset);
      $('personal').querySelector('span').textContent = accessory.name;
      $('personal').setAttribute('aria-label', accessory.description);
    }
    const available = Object.fromEntries(Object.entries(sets).filter(([key]) => hasSet(selected, key)));
    choices('sets', available, key => src(selected, key), key => editing.set = key);
    choices('pins', pins, item, key => {
      if (editing.pin === 'none') Object.assign(editing, { x:toys[selected].x, y:toys[selected].y });
      editing.pin = key;
    });
    renderModel();
  }
  function renderModel() {
    const current = figure(selected, editing);
    $('model').replaceChildren(current);
    $('personal').setAttribute('aria-checked', String(editing.personal));
    $('lookName').textContent = editing.set === 'base' ? 'Al natural' : toys[selected][editing.set];
    for (const button of document.querySelectorAll('.choices button')) {
      const choice = button.parentElement.id === 'sets' ? editing.set : editing.pin;
      button.setAttribute('aria-pressed', String(button.value === choice));
    }
    const pin = current.querySelector('.pin');
    $('adjust').hidden = !pin;
    $('size').value = editing.size;
    $('tip').textContent = pin ? 'Arrastra el adorno para colocarlo donde quieras.' : 'Elige un adorno para combinarlo con la ropa.';
    if (!pin) return;
    pin.tabIndex = 0;
    pin.setAttribute('aria-label', pins[editing.pin] + '. Usa las flechas para mover el adorno.');
    function place(x, y) {
      editing.x = Math.max(10, Math.min(90, x));
      editing.y = Math.max(8, Math.min(92, y));
      position(pin, editing);
    }
    pin.onpointerdown = event => {
      const area = pin.parentElement.getBoundingClientRect();
      const {x, y} = editing;
      pin.setPointerCapture(event.pointerId);
      pin.onpointermove = point => {
        if (point.pointerId === event.pointerId) {
          place(x + (point.clientX - event.clientX) * 100 / area.width, y + (point.clientY - event.clientY) * 100 / area.height);
        }
      };
      pin.onlostpointercapture = () => {
        pin.onpointermove = null;
        shareLook();
      };
    };
    pin.onkeydown = event => {
      const step = { ArrowUp:[0,-2], ArrowDown:[0,2], ArrowLeft:[-2,0], ArrowRight:[2,0] }[event.key];
      if (step) { event.preventDefault(); place(editing.x + step[0], editing.y + step[1]); shareLook(); }
    };
  }
  $('move').onclick = () => { editing.x = 100 - editing.x; renderModel(); shareLook(); };
  $('size').oninput = () => {
    editing.size = Number($('size').value);
    position($('model').querySelector('.pin'), editing);
  };
  $('size').onchange = shareLook;
  $('personal').onclick = () => { editing.personal = !editing.personal; renderModel(); shareLook(); };
  $('reset').onclick = () => { editing = { ...initial(selected), set:'base', personal:false }; renderModel(); shareLook(); };
  function setLook(id,look) {
    looks[id] = { ...look };
    renderFriend(id);
    try { localStorage.setItem(storageKey + id, JSON.stringify(look)); } catch { /* Solo esta visita. */ }
  }
  function shareLook() {
    if (!selected || !editing) return;
    const {set,pin,x,y,size,personal} = editing;
    const look = {set,pin,x,y,size,personal};
    if (Object.keys(look).every(key => looks[selected][key] === look[key])) return;
    setLook(selected,look);
    Nochevieja.save(selected,look);
  }
  function inCloset(id) {
    return modal.open && modal.dataset.page === 'closet' && selected === id;
  }
  window.addEventListener('nochevieja', ({detail:{target,phase}}) => {
    if (target === 'pedidos' && modal.open && modal.dataset.page === 'history') loadOrders();
    if (!Object.hasOwn(toys,target)) return;
    if (inCloset(target)) {
      $('sync').textContent = {
        saving:'Sincronizando…',saved:'Conjunto compartido con quien tenga el enlace.',
        pending:'Sin conexión. Falta sincronizar este conjunto.'
      }[phase];
    } else if (phase === 'pending') notice('Falta sincronizar el conjunto de ' + toys[target].name + '.');
  });
  Nochevieja.restore((id, look) => {
    if (!Object.hasOwn(toys,id) || !hasSet(id, look?.set)) return;
    if (Object.keys(look).every(key => looks[id][key] === look[key])) return;
    setLook(id,look);
    if (inCloset(id)) {
      editing = { ...look };
      renderModel();
      $('sync').textContent = 'Conjunto actualizado desde otro dispositivo.';
    }
  });
  $('wear').onclick = () => { shareLook(); modal.close(); };

  // Photos stay on this device until the visitor chooses to send one.
  let db;
  function draftStore(mode, operation) {
    if (!db) db = new Promise((resolve, reject) => {
      const request = indexedDB.open('vestidor-ingrid', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('drafts', { keyPath:'id' });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return db.then(database => new Promise((resolve, reject) => {
      const tx = database.transaction('drafts', mode);
      const request = operation(tx.objectStore('drafts'));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    }));
  }
  // WebKit cannot persist Blob objects in some local and private contexts.
  async function saveDraft(draft) {
    const { photo, ...metadata } = draft;
    const data = await photo.arrayBuffer();
    await draftStore('readwrite', store => store.put({ ...metadata, data, type:photo.type }));
  }
  const removeDraft = id => draftStore('readwrite', store => store.delete(id));
  const types = { 'image/jpeg':'jpg', 'image/png':'png', 'image/webp':'webp' };
  for (const [key, name] of Object.entries(slots)) $('slot').add(new Option(name, key));
  function clearPreview() {
    reading++;
    if (!busy) $('draft').disabled = $('submit').disabled = false;
    if (previewURL) URL.revokeObjectURL(previewURL);
    previewURL = null;
    $('preview').removeAttribute('src');
    $('file').value = '';
  }
  function displayPhoto() {
    clearPreview();
    const file = order.photo;
    if (file) {
      previewURL = URL.createObjectURL(file);
      $('preview').src = previewURL;
    }
    $('preview').hidden = $('remove').hidden = !file;
    $('photoIcon').toggleAttribute('hidden', !!file);
    $('pick').textContent = file ? 'Cambiar foto' : 'Elegir foto';
  }
  function changePhoto(file) {
    order.photo = file;
    order.requestId = crypto.randomUUID();
    warn();
    displayPhoto();
  }
  $('remove').onclick = () => changePhoto(null);
  $('file').onchange = async () => {
    const file = $('file').files[0];
    if (!file) return;
    $('file').value = '';
    const version = ++reading;
    $('draft').disabled = $('submit').disabled = false;
    if (!file.size || file.size > 8 * 1024 * 1024) {
      return warn('Elige una imagen JPG, PNG o WebP de hasta 8 MB.');
    }
    const test = new Image();
    $('draft').disabled = $('submit').disabled = true;
    try {
      // Some mobile file pickers report an empty MIME type for WebP.
      const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
      const magic = String.fromCharCode(...header);
      let type;
      if (magic.startsWith('\xff\xd8\xff')) type = 'image/jpeg';
      if (magic.startsWith('\x89PNG\r\n\x1a\n')) type = 'image/png';
      if (magic.startsWith('RIFF') && magic.slice(8) === 'WEBP') type = 'image/webp';
      if (!type) throw new Error('Formato no admitido');
      const photo = file.slice(0, file.size, type);
      test.src = URL.createObjectURL(photo);
      await test.decode();
      if (version === reading) changePhoto(photo);
    } catch { if (version === reading) warn('No se pudo abrir la imagen. Prueba con otra foto.'); }
    finally {
      if (test.src) URL.revokeObjectURL(test.src);
      if (version === reading) $('draft').disabled = $('submit').disabled = false;
    }
  };
  function showRequest() {
    page('request', 'Una prenda para', toys[order.plush_id].name, order.fromList ? history : showCloset);
    $('slot').value = order.slot;
    $('notes').value = order.instructions;
    displayPhoto();
  }
  $('custom').onclick = () => {
    order = { id:crypto.randomUUID(), plush_id:selected, slot:'conjunto', instructions:'', photo:null };
    showRequest();
  };
  function collect() {
    order.slot = $('slot').value;
    order.instructions = $('notes').value.trim();
    if (!order.photo) warn('Elige primero una foto de la prenda.');
    return !!order.photo;
  }
  async function pending(button, label, task) {
    if (busy) return;
    warn();
    busy = true;
    const controls = modal.querySelectorAll('button, input, textarea, select');
    controls.forEach(control => control.disabled = true);
    const old = button.textContent;
    button.textContent = label;
    try { await task(); }
    finally {
      controls.forEach(control => control.disabled = false);
      if (button.textContent === label) button.textContent = old;
      busy = false;
    }
  }
  $('draft').onclick = () => {
    if (!collect()) return;
    pending($('draft'), 'Guardando…', async () => {
      try {
        await saveDraft(order);
        history();
      } catch { warn('No se pudo guardar el borrador. Revisa el espacio y los permisos de almacenamiento.'); }
    });
  };

  // Los envíos comparten foto y detalles. Los borradores se quedan en IndexedDB.
  const endpoint = 'https://ewmvgauuvppjosthllrr.supabase.co/functions/v1/tianguis';
  const browserKey = Nochevieja.browserKey;
  async function send(key, form) {
    const response = await fetch(endpoint + (form ? '' : '?action=shared'), {
      method:'POST', headers:{ 'x-wardrobe-key':key },
      body:form, signal:AbortSignal.timeout(45000)
    });
    if (!response.ok) {
      const error = new Error('No se pudo confirmar el pedido.');
      error.status = response.status;
      throw error;
    }
    return response.json();
  }
  async function submitOrder() {
    const key = browserKey(true);
    // Keep the same request ID if the upload goes through but the response gets lost.
    await saveDraft(order);
    const form = new FormData();
    form.append('id', order.requestId);
    form.append('shared', 'true');
    form.append('plush_id', order.plush_id);
    form.append('slot', order.slot);
    form.append('instructions', order.instructions);
    form.append('photo', order.photo, 'prenda.' + types[order.photo.type]);
    const result = await send(key, form);
    if (result.id !== order.requestId) throw new Error('Pedido sin confirmar');
    const cleared = await removeDraft(order.id).then(() => true, () => false);
    clearPreview();
    order = null;
    $('courier').src = item('alejandro-invierno');
    page('receipt', 'Pedido recibido', '¡Al tianguis!');
    if (!cleared) warn('Se envió el pedido, pero debes eliminar el borrador local en Pedidos.');
  }
  $('request').onsubmit = event => {
    event.preventDefault();
    if (!collect()) return;
    pending($('submit'), 'Enviando…', async () => {
      try { await submitOrder(); }
      catch (error) {
        if (error.status === 429) warn('¡Alejandro lleva las manos llenas! Vuelve a intentarlo en una hora. Guardamos tu borrador.');
        else if ([413, 415].includes(error.status)) warn('Prueba con otra foto en JPG, PNG o WebP de hasta 8 MB.');
        else warn('No pudimos confirmar el pedido. Revisa tu conexión y el almacenamiento del navegador antes de reintentar.');
      }
    });
  };

  function entry(row, local) {
    const el = document.createElement('div');
    el.className = 'entry';
    const title = document.createElement('div');
    title.textContent = toys[row.plush_id].name;
    const line = document.createElement('small');
    line.textContent = slots[row.slot];
    title.append(line);
    if (!local) {
      const status = document.createElement('b');
      status.textContent = stages[row.status];
      if (row.photo) {
        const link = document.createElement('a');
        link.href = row.photo;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        const photo = new Image();
        photo.alt = 'Ver prenda de ' + toys[row.plush_id].name;
        photo.loading = 'lazy';
        photo.src = row.photo;
        link.append(photo);
        el.append(link);
      }
      if (row.instructions) {
        const details = document.createElement('p');
        details.textContent = row.instructions;
        title.append(details);
      }
      el.append(title, status);
      return el;
    }
    const img = new Image();
    img.src = URL.createObjectURL(row.photo);
    img.alt = '';
    photoURLs.push(img.src);
    const edit = document.createElement('button');
    const remove = document.createElement('button');
    edit.className = remove.className = 'link';
    edit.textContent = 'Abrir';
    edit.onclick = () => { order = { ...row, fromList:true }; showRequest(); };
    remove.textContent = 'Eliminar';
    remove.onclick = async () => {
      if (!confirm('¿Eliminar este borrador del dispositivo?')) return;
      try { await removeDraft(row.id); history(); }
      catch { warn('No se pudo eliminar el borrador.'); }
    };
    el.append(img, title, edit, remove);
    return el;
  }
  async function history() {
    clearPreview();
    page('history', 'El vestidor', 'Pedidos');
    const version = historyVersion;
    $('drafts').textContent = 'Buscando borradores…';
    $('sent').textContent = 'Buscando pedidos…';
    try {
      const drafts = await draftStore('readonly', store => store.getAll());
      if (version !== historyVersion) return;
      $('drafts').replaceChildren(...drafts.map(({ data, type, ...row }) =>
        entry({ ...row, photo:new Blob([data], { type }) }, true)));
      if (!drafts.length) $('drafts').textContent = 'Todavía no hay borradores.';
    } catch { if (version === historyVersion) $('drafts').textContent = 'El navegador no permite acceder a los borradores.'; }
    if (version === historyVersion) loadOrders();
  }
  let ordersVersion = 0;
  async function loadOrders() {
    const version = ++ordersVersion;
    const visible = () => version === ordersVersion && modal.open && modal.dataset.page === 'history';
    try {
      const rows = await send(browserKey(true));
      if (!visible()) return;
      $('sent').replaceChildren(...rows.map(row => entry(row, false)));
      if (!rows.length) $('sent').textContent = 'Aún no hay pedidos compartidos.';
    } catch {
      if (visible()) $('sent').textContent = 'No se pudieron consultar los pedidos. Vuelve a intentarlo en un momento.';
    }
  }
  $('orders').onclick = $('seeOrders').onclick = history;
})();
