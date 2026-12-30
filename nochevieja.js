(() => {
  'use strict';
  const url = 'https://ewmvgauuvppjosthllrr.supabase.co';
  const endpoint = url + '/functions/v1/nochevieja';
  const publishableKey = 'sb_publishable_-oCMCeTdP9uJNw9uuZWnUg_gHtS6nJN';
  const beds = url + '/rest/v1/cuarto_peluches?select=peluche,actividad,pijama,mensaje,version';
  const keyName = 'vestidor.v1.pedidos';
  const prefix = 'nochevieja.v1.';
  const targets = ['ingrid','alejandro','ethan','ringo','cena'];
  const pending = new Map();
  const active = new Map();
  const revisions = new Map();
  const shared = new Map();
  const rendered = new Map();
  let apply, channel, refreshTimer, connected = false, loading = false, catchUp = false;
  let sessionKey, renderBed;

  // Dormir y cambiarse de pijama nunca escriben sobre el conjunto del armario.
  async function bedroom(id, change, version) {
    const filter = id ? '&peluche=eq.' + encodeURIComponent(id) : '';
    const response = await fetch(beds + filter + (version ? '&version=eq.' + version : ''), {
      headers: {apikey:publishableKey, ...(id && {'Content-Type':'application/json', Prefer:'return=representation'})},
      method:id ? 'PATCH' : 'GET', body:JSON.stringify(change),
      cache:'no-store', keepalive:!!id, signal:AbortSignal.timeout(10000)
    });
    if (!response.ok) throw new Error('No se pudo actualizar el cuarto.');
    const rows = await response.json();
    if (version && !rows.length) throw new Error('El peluche cambió.', { cause:'conflict' });
    if (rows.length !== (id ? 1 : 3)) throw new Error('Faltan peluches.');
    rows.forEach(renderBed);
  }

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

  // Las versiones las asigna Postgres. No se comparan los relojes de dos teléfonos.
  function receive(row) {
    if (!row) return;
    const {destino,version} = row;
    if (version > (shared.get(destino)?.version || 0)) shared.set(destino,row);
    const latest = shared.get(destino);
    if (!latest || pending.has(destino) || rendered.get(destino) === latest.version) return;
    rendered.set(destino,latest.version);
    if (targets.includes(destino)) apply(destino,latest.seleccion);
    else state(destino,'changed');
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
        receive(result.current || shared.get(target));
        state(target,'saved');
      } catch {
        if (change !== pending.get(target)) continue;
        state(target,'pending');
        clearTimeout(refreshTimer);
        refreshTimer = setTimeout(refresh,4000);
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

  async function refresh() {
    if (document.hidden || !navigator.onLine) return;
    if (loading) { catchUp = true; return; }
    loading = true;
    clearTimeout(refreshTimer);
    const requests = [send({action:'load'}).then(rows => {
      rows.forEach(receive);
      retry();
    })];
    if (renderBed) requests.push(bedroom());
    const results = await Promise.allSettled(requests);
    const failed = results.some(result => result.status === 'rejected');
    loading = false;
    refreshTimer = setTimeout(refresh, catchUp ? 0 : failed || pending.size || !connected ? 4000 : 60000);
    catchUp = false;
    if (renderBed) state('cuarto',failed ? 'offline' : 'ready');
  }
  function subscribe() {
    if (!window.supabase?.createClient || channel) return;
    const client = window.supabase.createClient(url,publishableKey,{
      auth:{persistSession:false, autoRefreshToken:false, detectSessionInUrl:false}
    });
    channel = client.channel('casa-nochevieja')
      .on('postgres_changes',{event:'*',schema:'public',table:'casa_compartida'}, event => receive(event.new));
    if (renderBed) {
      channel.on('postgres_changes',{event:'UPDATE',schema:'public',table:'cuarto_peluches'}, event => renderBed(event.new));
    }
    channel.subscribe(status => {
      connected = status === 'SUBSCRIBED';
      refresh();
    });
  }
  function restore(render, onBed) {
    apply = render;
    renderBed = onBed;
    for (const target of targets) {
      const saved = cached(target);
      if (saved?.value && !pending.has(target)) {
        pending.set(target,{action:'save', target, revision:saved.revision, value:saved.value});
        apply(target,saved.value);
      }
    }
    refresh();
    subscribe();
    document.getElementById('realtime')?.addEventListener('load',subscribe);
    window.addEventListener('online',refresh);
    window.addEventListener('pageshow',refresh);
    document.addEventListener('visibilitychange',refresh);
  }
  function retry() { for (const target of pending.keys()) flush(target); }
  // Al cambiar de habitación no esperar la respuesta de una selección anterior.
  window.addEventListener('pagehide', () => {
    for (const [target,change] of pending) {
      if (active.get(target) !== change) send(change).catch(() => {});
    }
  });
  window.Nochevieja = {
    save, restore, browserKey, changeBed:bedroom, refresh,
    requests: () => send({action:'requests'}),
    async request(id,text) {
      const result = await send({action:'request',id,text,shared:true});
      if (result.id !== id) throw new Error('No se recibió confirmación.');
    }
  };
})();
