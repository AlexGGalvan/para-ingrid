(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const { toys, readLook, remember, hasSet, figure } = Peluches;
  const pajamas = { ingrid:'Pijama de margaritas', ethan:'Pijama de estrellas', alejandro:'Pijama de lunas' };
  const beds = new Map();
  let selected, message = '', offline = !navigator.onLine;
  const dialog = $('letter');
  const draft = $('draft');
  let speaker, original;

  function status(bed) {
    if (!bed.version) return '…';
    if (bed.actividad === 'trabajando') return 'En el Trabajo';
    if (bed.actividad === 'orando') return 'Orando';
    const asleep = bed.actividad === 'dormido';
    return bed.id === 'ingrid' ? (asleep ? 'Dormida' : 'Despierta') : (asleep ? 'Dormido' : 'Despierto');
  }

  function showBed(bed) {
    const { id, node, actividad, pijama } = bed;
    node.dataset.activity = bed.version ? actividad : 'cargando';
    node.classList.toggle('nightwear', pijama);
    node.querySelector('.status span').textContent = status(bed);
    const away = actividad === 'trabajando';
    node.setAttribute('aria-label', toys[id].name + ', ' + status(bed) + (pijama && !away ? ', en pijama' : ''));
    bed.bubble.hidden = away || !bed.mensaje;
    if (bed.bubble.textContent !== (bed.mensaje || '')) {
      bed.bubble.firstElementChild.textContent = bed.mensaje || '';
      bed.bubble.setAttribute('aria-label', toys[id].name + ' dice ' + (bed.mensaje || ''));
      if (dialog.open && speaker === bed && !bed.saving) {
        if ($('editor').hidden) {
          if (bed.mensaje) $('full-message').textContent = bed.mensaje;
          else dialog.close();
        } else if (draft.value === original) {
          if (bed.mensaje) showMessage(bed, true);
          else dialog.close();
        }
      }
    }
    if (bed === selected) controls();
  }

  function showLook(bed, look) {
    bed.look = look;
    bed.node.querySelector('.day').replaceChildren(figure(bed.id, look));
    if (bed === selected) controls();
  }

  function controls() {
    const { id, node, actividad, pijama, look, saving, version } = selected;
    const asleep = actividad === 'dormido';
    const praying = actividad === 'orando';
    const away = actividad === 'trabajando';
    $('selected').textContent = toys[id].name;
    $('clothes').textContent = away ? status(selected) : pijama ? pajamas[id] : look.set === 'base' ? 'Al natural' : toys[id][look.set];
    $('portrait').dataset.id = id;
    const portrait = away ? '.status svg' : pijama ? '.pajamas' : '.day';
    $('portrait').replaceChildren(node.querySelector(portrait).cloneNode(true));
    $('work').querySelector('use').setAttribute('href', away ? '#home' : '#briefcase');
    $('work').querySelector('span').textContent = away ? 'Volver al cuarto' : 'En el Trabajo';
    $('rest').hidden = $('change').hidden = $('write').hidden = $('closet').hidden = away;
    $('rest').querySelector('use').setAttribute('href', asleep ? '#sun' : '#moon');
    $('rest').querySelector('span').textContent = asleep ? 'Despertar' : 'Dormir';
    $('change').querySelector('span').textContent = pijama ? 'Quitar pijama' : 'Poner pijama';
    $('pray').querySelector('span').textContent = praying ? 'Amén' : 'Orar';
    $('pray').hidden = asleep || away;
    $('write').querySelector('span').textContent = selected.mensaje ? 'Editar mensaje' : 'Escribir mensaje';
    for (const button of document.querySelectorAll('.actions button, #write')) {
      button.disabled = !version || saving || !navigator.onLine;
    }
    $('closet').href = 'guardarropa.html?cuarto=' + id;
    $('reflection').textContent = praying
      ? 'Señor, cuida a quienes tengo presentes en mi oración. Dales paz y descanso. Amén.'
      : 'En paz me acostaré, y asimismo dormiré.';
    if (!praying) {
      const verse = document.createElement('cite');
      verse.textContent = 'Salmo 4:8';
      $('reflection').append(verse);
    }
    syncStatus();
  }

  function syncStatus() {
    $('sync').textContent = message || (offline ? 'Sin conexión. Intentando actualizar el cuarto…'
      : !selected.version ? 'Abriendo el cuarto…' : selected.saving ? 'Guardando…' : '');
  }

  function select(bed) {
    selected = bed;
    for (const item of beds.values()) item.node.setAttribute('aria-pressed', String(item === bed));
    controls();
  }

  // No sobrescribir una acción más reciente del otro teléfono.
  async function change(patch, bed = selected) {
    if (bed.saving || !bed.version) return false;
    message = '';
    bed.saving = true;
    controls();
    try {
      await Nochevieja.changeBed(bed.id, patch, bed.version);
      return true;
    } catch (error) {
      message = error.cause === 'conflict'
        ? 'El estado de ' + toys[bed.id].name + ' cambió. Revisa el cuarto antes de intentarlo de nuevo.'
        : 'No se pudo confirmar el cambio de ' + toys[bed.id].name + '. Vuelve a intentarlo.';
      Nochevieja.refresh();
      return false;
    } finally {
      bed.saving = false;
      controls();
    }
  }

  $('rest').onclick = () => change({ actividad:selected.actividad === 'dormido' ? 'despierto' : 'dormido' });
  $('change').onclick = () => change({ pijama:!selected.pijama });
  $('pray').onclick = () => change({ actividad:selected.actividad === 'orando' ? 'despierto' : 'orando' });
  $('work').onclick = () => change({ actividad:selected.actividad === 'trabajando' ? 'despierto' : 'trabajando' });

  function updateDraft() {
    $('count').textContent = draft.value.length + ' / ' + draft.maxLength;
    $('save').disabled = !draft.value.trim() || speaker.saving;
  }

  function showMessage(bed, editing) {
    speaker = bed;
    original = bed.mensaje;
    $('speaker').textContent = editing ? 'Mensaje de ' + toys[bed.id].name : toys[bed.id].name + ' dice…';
    $('send-error').textContent = '';
    $('editor').hidden = $('save').hidden = !editing;
    $('erase').hidden = !editing || !original;
    $('edit').hidden = $('full-message').hidden = editing;
    $('full-message').textContent = original || '';
    draft.value = editing ? original || '' : '';
    $('save').textContent = original ? 'Guardar cambios' : 'Dejar mensaje';
    updateDraft();
    if (!dialog.open) dialog.showModal();
    if (editing) draft.focus();
  }

  async function saveMessage(text) {
    if (speaker.saving) return;
    if (original !== speaker.mensaje) {
      $('send-error').textContent = 'El mensaje cambió. Cierra esta ventana y revisa el nuevo antes de editarlo.';
      return;
    }
    $('send-error').textContent = '';
    $('close').disabled = $('save').disabled = $('erase').disabled = draft.disabled = true;
    const ok = await change({ mensaje:text }, speaker);
    $('close').disabled = $('save').disabled = $('erase').disabled = draft.disabled = false;
    if (ok) dialog.close();
    else $('send-error').textContent = message;
  }

  $('write').onclick = () => showMessage(selected, true);
  $('edit').onclick = () => showMessage(speaker, true);
  $('close').onclick = () => dialog.close();
  dialog.oncancel = event => { if (speaker.saving) event.preventDefault(); };
  dialog.onclose = () => {
    if (dialog.open) return;
    draft.value = $('full-message').textContent = '';
    original = speaker = null;
  };
  draft.oninput = updateDraft;
  $('speech').onsubmit = event => {
    event.preventDefault();
    const text = draft.value.trim();
    if (text && !$('editor').hidden) saveMessage(text);
  };
  $('erase').onclick = () => saveMessage(null);

  for (const node of document.querySelectorAll('.beds button')) {
    const id = node.dataset.id;
    const bubble = document.createElement('button');
    bubble.type = 'button';
    bubble.dataset.id = id;
    bubble.setAttribute('aria-haspopup','dialog');
    bubble.append(document.createElement('span'));
    document.querySelector('.bubbles').append(bubble);
    const bed = { node, id, bubble, mensaje:null, actividad:'despierto', pijama:false, version:0, saving:false };
    bubble.onclick = () => {
      select(bed);
      showMessage(bed, false);
    };
    beds.set(id, bed);
    node.append($('bed').content.cloneNode(true));
    node.querySelector('.name').textContent = toys[id].name;
    node.onclick = () => {
      select(bed);
      if ($('work').getBoundingClientRect().bottom > window.innerHeight) {
        $('work').scrollIntoView({ block:'nearest' });
      }
    };
    showLook(bed, readLook(id));
    showBed(bed);
  }
  select(beds.get(location.hash.slice(1)) || beds.get('ingrid'));

  window.addEventListener('nochevieja', ({detail:{target, phase}}) => {
    if (target !== 'cuarto') return;
    offline = phase === 'offline';
    syncStatus();
  });
  window.addEventListener('offline', () => { offline = true; controls(); });
  window.addEventListener('online', controls);
  Nochevieja.restore((id, look) => {
    const bed = beds.get(id);
    if (!bed || !hasSet(id, look?.set)) return;
    remember(id, look);
    showLook(bed, look);
  }, ({ peluche, actividad, pijama, mensaje = null, version }) => {
    const bed = beds.get(peluche);
    if (!bed || version <= bed.version) return;
    Object.assign(bed, { actividad, pijama, mensaje, version });
    showBed(bed);
  });
})();
