(() => {
  'use strict';
  const endpoint = 'https://ewmvgauuvppjosthllrr.supabase.co/functions/v1/nochevieja';
  const keyName = 'vestidor.v1.pedidos';
  const prefix = 'nochevieja.v1.';
  const targets = ['ingrid','alejandro','ethan','ringo','cena'];
  const pending = new Map();
  const active = new Map();
  const revisions = new Map();
  let sessionKey;

  function browserKey(create) {
    if (sessionKey) return sessionKey;
    try { sessionKey = localStorage.getItem(keyName); } catch { /* Uso temporal. */ }
    if (!sessionKey && create) {
      sessionKey = crypto.randomUUID();
      try { localStorage.setItem(keyName, sessionKey); } catch { /* Solo esta visita. */ }
    }
    return sessionKey;
  }

  async function send(body) {
    const response = await fetch(endpoint, {
      method:'POST', keepalive:true, signal:AbortSignal.timeout(15000),
      headers:{'Content-Type':'application/json','x-wardrobe-key':browserKey(true)},
      body:JSON.stringify(body)
    });
    if (!response.ok) throw Object.assign(new Error('Sin confirmar'), {status:response.status});
    return response.json();
  }

  // Una cola por peluche y otra para el menú. Solo cuenta la última elección.
  function cached(target) {
    try { return JSON.parse(localStorage.getItem(prefix + target)); }
    catch { return null; }
  }
  function persist(target, revision, value) {
    revisions.set(target, revision);
    try { localStorage.setItem(prefix + target, JSON.stringify({revision,value})); }
    catch { /* Si no hay espacio, se mantiene la cola en memoria. */ }
  }
  function state(target, phase) {
    window.dispatchEvent(new CustomEvent('nochevieja', {detail:{target,phase}}));
  }
  async function flush(target) {
    if (active.has(target)) return;
    while (pending.has(target)) {
      const change = pending.get(target);
      active.set(target,change);
      try {
        const result = await send(change);
        if (result.revision !== change.revision || result.target !== target) throw new Error();
        if (change !== pending.get(target)) continue;
        pending.delete(target);
        if (!(cached(target)?.revision > change.revision)) persist(target, change.revision);
        state(target,'saved');
      } catch {
        if (change !== pending.get(target)) continue;
        state(target,'pending');
        break;
      }
    }
    active.delete(target);
  }
  function save(target, value) {
    browserKey(true);
    const revision = Math.max(Date.now(), (cached(target)?.revision || 0) + 1, (revisions.get(target) || 0) + 1);
    persist(target, revision, value);
    pending.set(target, {action:'save', target, revision, value});
    state(target,'saving');
    flush(target);
  }

  async function restore(apply) {
    if (!browserKey(false)) return;
    for (const target of targets) {
      const saved = cached(target);
      if (saved?.value && !pending.has(target)) {
        pending.set(target,{action:'save', target, revision:saved.revision, value:saved.value});
        apply(target,saved.value);
        flush(target);
      }
    }
    try {
      const rows = await send({action:'load'});
      for (const {destino, seleccion, revision} of rows) {
        if (!targets.includes(destino) || pending.has(destino) ||
            revision < Math.max(revisions.get(destino) || 0, cached(destino)?.revision || 0)) continue;
        persist(destino,revision);
        apply(destino,seleccion);
      }
    } catch { /* Conservar la copia local para leer sin conexión. */ }
  }
  function retry() { for (const target of pending.keys()) flush(target); }
  window.addEventListener('online', retry);
  window.addEventListener('pageshow', retry);
  // Al cambiar de habitación no esperar la respuesta de una selección anterior.
  window.addEventListener('pagehide', () => {
    for (const [target,change] of pending) {
      if (active.get(target) !== change) send(change).catch(() => {});
    }
  });
  window.Nochevieja = {
    save, restore, browserKey,
    async request(id,text) {
      const result = await send({action:'request',id,text});
      if (result.id !== id) throw new Error('No se recibió confirmación.');
    }
  };
})();
