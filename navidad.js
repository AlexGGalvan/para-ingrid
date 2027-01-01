(() => {
  "use strict";

  const scene = document.querySelector(".christmas");
  if (!scene) return;

  const star = scene.querySelector(".christmas__star");
  const dove = scene.querySelector(".christmas__dove");
  const prayer = scene.querySelector(".christmas__prayer");
  const envelope = scene.querySelector(".christmas__envelope");
  const letter = scene.querySelector("#christmas-letter");
  const farewell = scene.querySelector(".christmas-farewell");
  const hint = scene.querySelector(".christmas__hint");
  const lights = scene.querySelector(".christmas__lights");
  const snow = scene.querySelector(".christmas__snow");
  const snowSwitch = scene.querySelector(".christmas__snow-switch");
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");

  // Centros de las bombillas en abeto.webp, agrupados por guirnalda.
  const strands = [
    [[540,204],[518,233],[497,252],[472,261],[515,272],[539,292],[567,305],[603,306],[636,295]],
    [[411,426],[437,443],[469,467],[509,485],[548,490],[581,485]],
    [[329,586],[356,613],[396,625],[431,617],[468,637],[513,649],[556,644],[592,628],[631,599],[667,577],[695,562]],
    [[314,774],[358,784],[389,796],[421,823],[464,848],[498,861],[531,867],[567,865],[595,856],[620,846],[657,837],[695,825],[734,814],[776,792],[803,766],[821,750]],
    [[213,917],[227,928],[253,942],[282,954],[312,955],[365,931],[400,959],[430,989],[468,1018],[508,1037],[555,1054],[602,1069],[665,1066],[708,1054],[747,1034],[775,1006],[805,970]]
  ];
  const picture = scene.querySelector(".christmas__fir > img");
  const width = Number(picture.getAttribute("width"));
  const height = Number(picture.getAttribute("height"));
  strands.forEach((strand, row) => {
    strand.forEach(([x, y], index) => {
      const bulb = document.createElement("i");
      bulb.style.left = (100 * x / width) + "%";
      bulb.style.top = (100 * y / height) + "%";
      bulb.style.animationDelay = -(row + index * 0.4) + "s";
      bulb.style.setProperty("--delay", (row * 220 + index * 30) + "ms");
      lights.append(bulb);
    });
  });

  star.addEventListener("click", () => {
    const on = scene.classList.toggle("is-lit");
    star.setAttribute("aria-pressed", String(on));
    star.dataset.hint = on ? "Toca la estrella para atenuar la luz" : "Ilumina el árbol con la estrella";
    if (on) {
      showInSky("Que Dios ilumine tu camino, incluso en aquellos días en los que resulte difícil ver hacia dónde vas.", 8000);
    } else {
      clearSky();
    }
  });

  const viewer = scene.querySelector(".gift-view");
  const art = viewer.querySelector(".gift-view__art");
  const title = viewer.querySelector("#gift-title");
  const subtitle = viewer.querySelector(".gift-view__subtitle");
  const detail = viewer.querySelector("#gift-detail");

  function showGift(image) {
    title.textContent = image.alt;
    subtitle.textContent = image.dataset.detail || "";
    detail.textContent = image.dataset.note;
    const copy = image.cloneNode();
    copy.alt = "";
    art.replaceChildren(copy);
    viewer.showModal();
    viewer.scrollTop = 0;
  }

  const gifts = scene.querySelectorAll(".gift");
  gifts.forEach(gift => {
    gift.addEventListener("click", () => showGift(gift.querySelector("img")));
  });

  const frames = scene.querySelectorAll(".wall-photos button");
  const photoView = scene.querySelector(".photo-view");
  const print = photoView.querySelector(".photo-view__print");
  const counter = photoView.querySelector('[role="status"]');
  const [previous, next] = photoView.querySelectorAll(".photo-view__controls button");
  let photoIndex = 0;

  function showPhoto(index) {
    photoIndex = (index + frames.length) % frames.length;
    print.replaceChildren(frames[photoIndex].querySelector(".wall-photo").cloneNode());
    counter.textContent = `${photoIndex + 1} de ${frames.length}`;
  }

  frames.forEach((frame, index) => {
    frame.addEventListener("click", () => {
      showPhoto(index);
      photoView.showModal();
    });
  });
  previous.addEventListener("click", () => showPhoto(photoIndex - 1));
  next.addEventListener("click", () => showPhoto(photoIndex + 1));
  photoView.addEventListener("keydown", event => {
    if (event.key === "ArrowLeft") previous.click();
    if (event.key === "ArrowRight") next.click();
  });

  envelope.addEventListener("click", () => {
    letter.showModal();
    letter.querySelector("article").scrollTop = 0;
  });

  // La carta se sugiere al final, pero se puede explorar en cualquier orden.
  const suggestions = [dove, star, ...gifts, envelope];
  const seen = new Set();
  let suggested;
  let finished = false;

  function suggestNext() {
    suggested?.classList.remove("is-suggested");
    suggested = suggestions.find(item => !seen.has(item));
    suggested?.classList.add("is-suggested");
    hint.querySelector("span").textContent = suggested ? suggested.dataset.hint : "Ver la estrella fugaz";
    hint.hidden = false;
  }

  function showFarewell() {
    finished = true;
    farewell.showModal();
  }

  // Espera a que termine el último mensaje o se cierre la última nota.
  function finishIfReady() {
    if (finished || suggested || document.querySelector("dialog[open]") || verse.hasChildNodes()) return;
    if (scene.getClientRects().length && !document.hidden) showFarewell();
  }

  viewer.addEventListener("close", finishIfReady);
  photoView.addEventListener("close", finishIfReady);
  letter.addEventListener("close", finishIfReady);
  document.getElementById("welcome-letter").addEventListener("close", finishIfReady);
  scene.querySelector("#room-order").addEventListener("close", finishIfReady);

  // Reina-Valera 1909, con acentuación actual.
  const verses = [
    ["Números 6:26", "Jehová alce a ti su rostro, y ponga en ti paz."],
    ["Salmos 56:3", "En el día que temo, yo en ti confío."],
    ["Salmos 147:3", "Él sana a los quebrantados de corazón, y liga sus heridas."],
    ["Salmos 23:1", "Jehová es mi pastor; nada me faltará."],
    ["1 Tesalonicenses 5:17", "Orad sin cesar."],
    ["Salmos 121:2", "Mi socorro viene de Jehová, que hizo los cielos y la tierra."]
  ];
  const verse = scene.querySelector(".christmas__verse");
  let nextVerse = 0;
  let skyTimer;

  function clearSky() {
    clearTimeout(skyTimer);
    prayer.hidden = true;
    verse.replaceChildren();
    finishIfReady();
  }

  function showInSky(message, duration, reference) {
    clearTimeout(skyTimer);
    prayer.hidden = !reference || seen.has(dove);
    verse.textContent = message;
    if (reference) {
      const citation = document.createElement("cite");
      citation.textContent = reference;
      verse.prepend(citation);
    }
    skyTimer = setTimeout(clearSky, duration);
  }

  function showVerse() {
    const [reference, text] = verses[nextVerse];
    nextVerse = (nextVerse + 1) % verses.length;
    showInSky("«" + text + "»", 12000, reference);
  }

  function resetFlight() {
    dove.classList.remove("is-flying");
  }

  function updateDove() {
    resetFlight();
    dove.dataset.hint = motion.matches ? "Toca la paloma y lee un versículo" : "Toca la paloma para verla volar";
    dove.setAttribute("aria-label", motion.matches ? "Leer un versículo" : "Hacer volar a la paloma y leer un versículo");
    suggestNext();
  }

  dove.addEventListener("click", () => {
    if (dove.classList.contains("is-flying")) return;
    showVerse();
    if (!motion.matches) dove.classList.add("is-flying");
  });
  dove.addEventListener("animationend", event => {
    if (event.animationName === "dove-flight") resetFlight();
  });
  dove.addEventListener("animationcancel", event => {
    if (event.animationName === "dove-flight") resetFlight();
  });
  motion.addEventListener("change", updateDove);
  updateDove();
  hint.addEventListener("click", () => {
    if (suggested) suggested.click();
    else showFarewell();
  });
  suggestions.forEach(item => item.addEventListener("click", () => {
    seen.add(item);
    suggestNext();
    if (item !== dove && item !== star) clearSky();
  }));

  scene.querySelectorAll("dialog").forEach(dialog => {
    dialog.addEventListener("click", event => {
      if (event.target !== dialog || dialog.getAttribute("aria-busy") === "true") return;
      const box = dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right ||
          event.clientY < box.top || event.clientY > box.bottom) dialog.close();
    });
  });

  function setSnow(enabled) {
    snowSwitch.setAttribute("aria-pressed", String(enabled));
    if (!enabled || snow.childElementCount) return;
    const count = Math.min(40, Math.max(14, Math.round(snow.clientWidth / 5)));
    for (let i = 0; i < count; i++) {
      const flake = document.createElement("i");
      const duration = 9 + Math.random() * 18;
      flake.style.animationDuration = duration + "s";
      flake.style.animationDelay = -Math.random() * duration + "s";
      flake.style.left = Math.random() * 100 + "%";
      flake.style.width = 1 + 2 * (27 - duration) / 18 + "px";
      flake.style.opacity = 0.28 + Math.random() * 0.6;
      snow.append(flake);
    }
  }

  snowSwitch.addEventListener("click", () => {
    setSnow(snowSwitch.getAttribute("aria-pressed") !== "true");
  });
  setSnow(!motion.matches);
  motion.addEventListener("change", () => setSnow(!motion.matches));
})();
