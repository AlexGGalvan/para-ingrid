(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const endpoint = 'https://ewmvgauuvppjosthllrr.supabase.co/functions/v1/entre-dos';
  const headers = { apikey:'sb_publishable_-oCMCeTdP9uJNw9uuZWnUg_gHtS6nJN' };
  const names = { panda:'Panda', perezoso:'Perezoso' };
  // Solo las visitas con perfil explícito usan la clave de esta pestaña.
  const special = new URLSearchParams(location.search).get('perfil') === 'perezoso';
  const roomKey = 'para-ingrid.celular.perezoso';
  function roomToken() {
    try { return sessionStorage.getItem(roomKey); } catch { return null; }
  }
  const leave = $('leave');
  if (window !== window.parent) {
    leave.querySelector('span').textContent = 'Cerrar';
    leave.setAttribute('aria-label','Guardar celular');
    leave.onclick = event => {
      event.preventDefault();
      window.parent.postMessage('guardar-celular',location.origin);
    };
  }
  const token = special && (location.hash ? new URLSearchParams(location.hash.slice(1)).get('perezoso')
    : history.state?.perezoso || roomToken());
  if (special && (!token || !/^[a-f0-9]{64}$/.test(token))) {
    $('notice').textContent = 'Abre el enlace completo de Perezoso para entrar.';
    document.querySelectorAll('button').forEach(b => b.disabled = true);
    window.addEventListener('hashchange',() => location.reload());
    return;
  }
  if (token) {
    headers['x-perezoso'] = token;
    history.replaceState({perezoso:token},'',location.pathname+location.search);
    window.addEventListener('hashchange',() => location.reload());
    if (window === window.parent) {
      leave.addEventListener('click', () => {
        try {
          sessionStorage.setItem(roomKey,token);
          leave.href = 'index.html?perfil=perezoso';
        } catch { /* Sin almacenamiento, el enlace especial sigue abriendo el celular. */ }
      });
    }
  }
  const me = token ? 'perezoso' : 'panda';
  const other = me === 'panda' ? 'perezoso' : 'panda';
  const day = 86400000;
  let posts = [], stories = [], more = false, view = 'timeline', filter = '', opened = '', commenting = '';
  let busy = false, sequence = 0, ready = false, offset = 0, refreshAt = 0, lastFeed = '';
  let timer, toastTimer, confirmAction;
  const find = id => stories.find(p => p.id === id) || posts.find(p => p.id === id);
  const now = () => Date.now() + offset;
  const storyOf = author => stories.filter(p => p.autor === author);
  const dialog = () => [...document.querySelectorAll('dialog[open]')].pop();
  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  };
  function icon(name) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns,'svg'), use = document.createElementNS(ns,'use');
    use.setAttribute('href','#'+name);
    svg.setAttribute('aria-hidden','true');
    svg.append(use);
    return svg;
  }
  function button(label, symbol, handle, cls = 'icon') {
    const b = el('button',cls);
    b.setAttribute('aria-label',label);
    if (symbol) b.append(icon(symbol));
    b.onclick = handle;
    return b;
  }
  function avatar(author) {
    const img = el('img','avatar' + (author === 'perezoso' ? ' sloth' : ''));
    img.alt = '';
    img.src = 'assets/'+author+'.webp';
    return img;
  }
  function time(date) {
    const stamp = new Date(date);
    const n = Math.floor((now()-stamp)/60000);
    const short = n < 1 ? 'Ahora' : n < 60 ? 'Hace '+n+' min' : n < 1440 ? 'Hace '+Math.floor(n/60)+' h'
      : stamp.toLocaleDateString('es-MX',{day:'numeric',month:'short',year:'numeric'});
    const node = el('time','',short);
    node.dateTime = date;
    node.title = stamp.toLocaleString('es-MX');
    return node;
  }
  function who(post, link = false) {
    const node = link ? button('Ver publicaciones de '+names[post.autor],null,() => go('album',post.autor),'who') : el('div','who');
    const ownStory = post.tipo === 'historia' && post.autor === me;
    const info = el('span','',ownStory ? 'Tu historia' : names[post.autor]);
    info.append(time(post.creado));
    node.append(avatar(post.autor),info);
    return node;
  }
  function notify(text) {
    clearTimeout(toastTimer);
    (dialog() || document.body).append($('toast'));
    $('toast').textContent = text;
    $('toast').hidden = false;
    toastTimer = setTimeout(() => $('toast').hidden = true,4000);
  }
  async function api(body) {
    const upload = body instanceof FormData;
    const response = await fetch(endpoint,{
      method:'POST',cache:'no-store',referrerPolicy:'no-referrer',
      headers:upload ? headers : {...headers,'Content-Type':'application/json'},
      body:upload ? body : JSON.stringify(body),signal:AbortSignal.timeout(upload ? 60000 : 22000)
    });
    if (!response.ok) throw Object.assign(Error('api'),{status:response.status});
    return response.json();
  }
  function message(err) {
    return ({401:'El enlace de Perezoso está incompleto o ya no es válido.',403:'Solo puedes borrar lo que publicaste tú.',
      404:'Este momento ya no está disponible.',413:'La foto es demasiado grande.',415:'Prueba con otra foto.',
      429:'Han compartido mucho en una hora. Intenta más tarde.'})[err.status] ||
      'No se pudo conectar. Inténtalo de nuevo.';
  }

  function render() {
    const mine = storyOf(me).length > 0;
    const theirs = storyOf(other).length > 0;
    $('mine').classList.toggle('live',mine);
    $('mine').setAttribute('aria-label',mine ? 'Tu historia, ver historias' : 'Tu historia, crear historia');
    $('other').classList.toggle('live',theirs);
    $('other').setAttribute('aria-label',names[other]+(theirs ? ', ver historias' : ', ver publicaciones'));
    const visible = posts.filter(p => !filter || p.autor === filter);
    $('filter').hidden = !filter;
    if (filter) $('filter').querySelector('h2').textContent = 'Álbum de '+names[filter];
    $('welcome').hidden = !!visible.length || !ready;
    $('welcome').querySelector('h2').textContent = filter ? 'Aún no hay fotos de '+names[filter] : '¿Qué te gustaría compartir?';
    $('welcome').querySelector(':scope > p').hidden = !!filter;
    $('welcome').querySelector('button').hidden = !!filter && filter !== me;
    $('more').hidden = !more;
    for (const id of ['album','timeline']) $(id).setAttribute('aria-pressed',String(view === id));
    $('feed').classList.toggle('grid',view === 'album');
    // Evita reponer imágenes y perder el foco si no cambió la lista.
    const signature = view+JSON.stringify(visible);
    if (lastFeed !== signature) {
      $('feed').replaceChildren(...visible.map(card));
      lastFeed = signature;
    } else {
      $('feed').querySelectorAll('time').forEach(t => t.textContent = time(t.dateTime).textContent);
    }
    if ($('viewer').open) {
      if (find(opened)) show(opened);
      else $('viewer').close();
    }
    if ($('comments').open) {
      if (find(commenting)) renderThread();
      else $('comments').close();
    }
    clearTimeout(timer);
    if (stories.length) {
      const earliest = Math.min(...stories.map(p => Date.parse(p.creado)+day));
      timer = setTimeout(() => {
        stories = stories.filter(p => Date.parse(p.creado)+day > now());
        render();
      },Math.max(10,earliest-now()+5));
    }
  }
  async function refresh({append=false,force=false} = {}) {
    if (busy && !force) return;
    const current = ++sequence;
    try {
      const total = append ? posts.length+16 : Math.max(16,posts.length);
      let updated = append ? [...posts] : [], recent = stories, hasMore;
      let before = append ? posts.at(-1)?.creado : undefined;
      do {
        const result = await api({action:'list',before});
        if (current !== sequence) return;
        if (result.autor !== me) throw {status:401};
        offset = result.now-Date.now();
        if (!before) recent = result.items.filter(p => p.tipo === 'historia');
        updated.push(...result.items.filter(p => p.tipo === 'foto'));
        hasMore = result.more;
        before = updated.at(-1)?.creado;
      } while (hasMore && updated.length < total);
      const rollover = Date.now() >= refreshAt;
      for (const post of [...updated,...recent]) {
        const old = find(post.id);
        if (old?.photo && !rollover) post.photo = old.photo;
        post.comentarios.sort((a,b) => a.creado.localeCompare(b.creado));
      }
      if (rollover) refreshAt = Date.now()+220000;
      posts = updated;
      stories = recent;
      more = hasMore;
      ready = true;
      $('notice').replaceChildren();
      render();
    } catch (err) {
      if (current !== sequence) return;
      $('notice').textContent = message(err);
      const retry = button('Reintentar',null,() => refresh(),'');
      retry.textContent = 'Reintentar';
      $('notice').append(retry);
    }
  }
  async function save(body,done) {
    if (busy) return;
    busy = true;
    sequence++;
    try {
      await api(body);
      done?.();
      await refresh({force:true});
    } catch (err) {
      notify(message(err));
      if (err.status === 404) await refresh({force:true});
    } finally { busy = false; }
  }
  function go(mode, author='') {
    view = mode;
    filter = author;
    render();
    window.scrollTo(0,0);
  }
  $('timeline').onclick = $('clear').onclick = () => go('timeline');
  $('album').onclick = () => go('album');
  $('more').onclick = async () => {
    $('more').disabled = true;
    await refresh({append:true});
    $('more').disabled = false;
  };
  $('identity').onclick = () => go('album',me);
  $('mine').querySelector('.ring').append(avatar(me));
  $('other').querySelector('.ring').append(avatar(other));
  $('other').append(names[other]);
  $('mine').onclick = () => {
    const first = storyOf(me)[0];
    if (first) show(first.id);
    else compose('historia');
  };
  $('other').onclick = () => {
    const first = storyOf(other)[0];
    if (first) show(first.id);
    else go('album',other);
  };
  function reactions(post) {
    const liked = post.corazones.some(h => h.autor === me);
    const actions = el('div','actions');
    const like = button(liked ? 'Quitar corazón' : 'Me gusta','heart',() =>
      save({action:'heart',id:post.id,on:!liked}),liked ? 'liked' : '');
    like.setAttribute('aria-pressed',String(liked));
    const chat = button('Comentar','bubble',() => comments(post.id),'');
    if (post.corazones.length) like.append(String(post.corazones.length));
    if (post.comentarios.length) chat.append(String(post.comentarios.length));
    if (post.tipo !== 'historia' || post.autor !== me) actions.append(like);
    actions.append(chat);
    const result = document.createDocumentFragment();
    result.append(actions);
    if (post.corazones.length) result.append(el('p','hearts','Le gusta a '+post.corazones.map(h => names[h.autor]).join(' y a ')));
    return result;
  }
  function card(post,index) {
    const tile = view === 'album';
    const media = button('Abrir publicación de '+names[post.autor],null,() => show(post.id),tile ? 'tile' : post.photo ? 'media' : 'note');
    if (post.photo) {
      const img = el('img');
      img.alt = 'Foto de '+names[post.autor];
      if (!tile) media.classList.add('pending');
      img.onload = img.onerror = () => media.classList.remove('pending');
      img.loading = index < (tile ? 9 : 2) ? 'eager' : 'lazy';
      img.src = post.photo;
      media.append(img);
    } else media.textContent = tile ? post.texto.slice(0,48) : post.texto;
    if (tile) return media;
    const article = el('article'), header = el('header');
    header.append(who(post,true));
    if (post.autor === me) {
      const trash = button('Eliminar publicación','bin',() => ask(post));
      trash.dataset.delete = '';
      header.append(trash);
    }
    article.append(header,media,reactions(post));
    if (post.photo && post.texto) article.append(el('p','copy',post.texto));
    if (post.comentarios.length) {
      const all = button('Ver comentarios',null,() => comments(post.id),'all');
      all.textContent = 'Ver comentarios';
      article.append(all);
    }
    return article;
  }
  function show(id) {
    const post = find(id);
    if (!post) return;
    opened = id;
    const isStory = post.tipo === 'historia';
    const items = isStory ? storyOf(post.autor) : posts.filter(p => !filter || p.autor === filter);
    const i = items.indexOf(post);
    $('progress').replaceChildren(...(isStory ? items.map((_,n) => el('i',n <= i ? 'seen' : '')) : []));
    $('author').replaceChildren(who(post));
    $('discard').hidden = post.autor !== me;
    $('discard').onclick = () => ask(post);
    $('full').hidden = !post.photo;
    if (!post.photo) $('full').removeAttribute('src');
    else if ($('full').src !== post.photo) $('full').src = post.photo;
    $('full').alt = 'Foto de '+names[post.autor];
    $('words').textContent = post.texto;
    $('words').hidden = !post.texto;
    $('prev').hidden = !i;
    $('next').hidden = i === items.length-1;
    $('prev').onclick = () => show(items[i-1]?.id);
    $('next').onclick = () => show(items[i+1]?.id);
    $('reactions').replaceChildren(reactions(post));
    if (!$('viewer').open) $('viewer').showModal();
  }
  $('viewer').onkeydown = e => {
    if (e.key === 'ArrowRight') $('next').click();
    if (e.key === 'ArrowLeft') $('prev').click();
  };
  $('viewer').onclose = () => {
    $('full').removeAttribute('src');
    $('words').textContent = '';
  };
  function ask(post,comment) {
    const label = comment ? 'este comentario' : post.tipo === 'historia' ? 'esta historia' : 'esta publicación';
    $('question').textContent = '¿Eliminar '+label+'?';
    confirmAction = {action:comment ? 'uncomment' : 'delete',id:post.id,commentId:comment?.id};
    $('confirm').showModal();
  }
  $('erase').onclick = async () => {
    $('erase').disabled = true;
    await save(confirmAction,() => {
      $('confirm').close();
      if (confirmAction.action === 'delete') {
        $('viewer').close();
        posts = posts.filter(p => p.id !== confirmAction.id);
        stories = stories.filter(p => p.id !== confirmAction.id);
        render();
      }
    });
    $('erase').disabled = false;
  };
  function renderThread() {
    const post = find(commenting);
    const thread = $('thread');
    thread.replaceChildren();
    if (!post.comentarios.length) thread.append(el('p','','Escribe el primer comentario.'));
    post.comentarios.forEach(c => {
      const entry = el('div','comment'), info = el('div');
      info.append(el('strong','',names[c.autor]),el('p','',c.texto),time(c.creado));
      entry.append(avatar(c.autor),info);
      if (c.autor === me) entry.append(button('Eliminar comentario','bin',() => ask(post,c)));
      thread.append(entry);
    });
  }
  function comments(id) {
    commenting = id;
    $('comment').value = '';
    $('comment').placeholder = 'Comentar como '+names[me]+'…';
    renderThread();
    $('comments').showModal();
    $('thread').scrollTop = $('thread').scrollHeight;
  }
  $('answer').onsubmit = async e => {
    e.preventDefault();
    const input = $('comment');
    if (busy || !input.value.trim()) return;
    input.disabled = true;
    await save({action:'comment',id:commenting,texto:input.value,commentId:crypto.randomUUID()},() => input.value = '');
    input.disabled = false;
    $('thread').scrollTop = $('thread').scrollHeight;
  };
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());

  let type, file, draft, converting = false;
  function setType(kind) {
    type = kind;
    const story = kind === 'historia';
    $('compose-title').textContent = story ? 'Nueva historia' : 'Nueva publicación';
    $('duration').textContent = story ? 'Desaparece después de 24 horas.' : 'Se guarda en el álbum hasta que la borres.';
    document.querySelectorAll('[data-type]').forEach(b => b.setAttribute('aria-pressed',String(b.dataset.type === type)));
    updateShare();
  }
  function updateShare() {
    $('share').disabled = converting || busy || (!file && !$('caption').value.trim());
    $('share').textContent = converting ? 'Preparando foto…' : busy ? 'Compartiendo…' :
      type === 'historia' ? 'Compartir historia' : 'Publicar';
  }
  function preview(blob) {
    const img = $('preview');
    if (img.src) URL.revokeObjectURL(img.src);
    file = blob;
    img.hidden = $('remove').hidden = !file;
    if (file) img.src = URL.createObjectURL(file);
    else img.removeAttribute('src');
    $('pick-label').textContent = file ? 'Cambiar foto' : 'Elegir foto';
    updateShare();
  }
  // Vuelve a codificar en el teléfono para reducir tamaño y no enviar los metadatos de la cámara.
  async function jpeg(source) {
    const url = URL.createObjectURL(source);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const factor = Math.min(1,1800/Math.max(img.naturalWidth,img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1,Math.round(img.naturalWidth*factor));
      canvas.height = Math.max(1,Math.round(img.naturalHeight*factor));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(img,0,0,canvas.width,canvas.height);
      for (const quality of [.88,.75,.6]) {
        const blob = await new Promise(resolve => canvas.toBlob(resolve,'image/jpeg',quality));
        if (blob?.size && blob.size <= 3145728) return blob;
      }
      throw Error('large');
    } finally { URL.revokeObjectURL(url); }
  }
  function compose(kind) {
    if (!ready || busy) return notify(ready ? 'Guardando…' : 'Espera a que abra el álbum.');
    draft = crypto.randomUUID();
    $('editor').reset();
    preview(null);
    setType(kind);
    $('compose').showModal();
  }
  document.querySelectorAll('[data-new]').forEach(b => b.onclick = () => compose(b.dataset.new));
  document.querySelectorAll('[data-type]').forEach(b => b.onclick = () => setType(b.dataset.type));
  $('choose').onclick = () => $('file').click();
  $('remove').onclick = () => preview(null);
  $('caption').oninput = updateShare;
  $('file').onchange = async () => {
    const source = $('file').files[0], current = draft;
    if (!source) return;
    $('file').value = '';
    converting = $('choose').disabled = true;
    updateShare();
    try {
      const image = await jpeg(source);
      if (draft === current) preview(image);
    } catch {
      if (draft === current) notify('No se pudo abrir la foto. Prueba con JPG o PNG.');
    } finally {
      converting = $('choose').disabled = false;
      updateShare();
    }
  };
  $('compose').onclose = () => { draft = null; preview(null); };
  $('compose').oncancel = e => { if (busy) e.preventDefault(); };
  $('editor').onsubmit = async e => {
    e.preventDefault();
    if (busy || converting || $('share').disabled) return;
    const data = new FormData();
    data.set('action','create');
    data.set('id',draft);
    data.set('tipo',type);
    data.set('texto',$('caption').value);
    if (file) data.set('photo',file,'foto.jpg');
    const controls = $('compose').querySelectorAll('button,textarea');
    controls.forEach(b => b.disabled = true);
    $('share').textContent = 'Compartiendo…';
    await save(data,() => {
      $('compose').close();
      go('timeline');
      notify(type === 'historia' ? 'Historia compartida por 24 horas.' : 'Publicación compartida.');
    });
    controls.forEach(b => b.disabled = false);
    updateShare();
  };
  for (const id of ['identity','by']) $(id).append(avatar(me),names[me]);
  refresh();
  setInterval(() => { if (!document.hidden && !busy && !$('compose').open) refresh(); },20000);
  document.addEventListener('visibilitychange',() => { if (!document.hidden) refresh(); });
  window.addEventListener('pageshow',e => { if (e.persisted) refresh(); });
})();
