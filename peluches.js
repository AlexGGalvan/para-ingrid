// El armario y el cuarto usan el mismo catálogo y las mismas capas de accesorios.
window.Peluches = (() => {
  'use strict';
  const storageKey = 'vestidor.v1.';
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

  function remember(id, look) {
    try { localStorage.setItem(storageKey + id, JSON.stringify(look)); } catch { /* Solo esta visita. */ }
  }

  return { item, toys, sets, hasSet, pins, personal, initial, readLook, remember, src, position, figure };
})();
