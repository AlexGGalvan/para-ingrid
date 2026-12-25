(() => {
  "use strict";

  const scene = document.querySelector(".christmas");
  if (!scene) return;

  const star = scene.querySelector(".christmas__star");
  const hint = scene.querySelector(".christmas__hint");
  const initialHint = hint.textContent;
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
  const picture = scene.querySelector(".christmas__fir img");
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
    hint.textContent = on ? "Atenuar las luces" : initialHint;
  });

  const viewer = scene.querySelector(".gift-view");
  const art = viewer.querySelector(".gift-view__art");
  const title = viewer.querySelector("#gift-title");
  const detail = viewer.querySelector("#gift-detail");

  scene.querySelectorAll(".gift").forEach(gift => {
    gift.addEventListener("click", () => {
      const image = gift.querySelector("img");
      title.textContent = image.alt;
      detail.textContent = image.dataset.detail || "";
      const copy = image.cloneNode();
      copy.alt = "";
      art.replaceChildren(copy);
      viewer.showModal();
    });
  });

  const letter = scene.querySelector("#christmas-letter");
  scene.querySelector(".christmas__envelope").addEventListener("click", () => {
    letter.showModal();
    letter.querySelector("article").scrollTop = 0;
  });

  scene.querySelectorAll("dialog").forEach(dialog => {
    dialog.addEventListener("click", event => {
      if (event.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right ||
          event.clientY < box.top || event.clientY > box.bottom) dialog.close();
    });
  });

  function setSnow(enabled) {
    snowSwitch.setAttribute("aria-pressed", String(enabled));
    if (!enabled || snow.childElementCount) return;
    const count = Math.min(110, Math.max(45, Math.round(window.innerWidth / 10)));
    for (let i = 0; i < count; i++) {
      const flake = document.createElement("i");
      const duration = 9 + Math.random() * 18;
      flake.style.animationDuration = duration + "s";
      flake.style.animationDelay = -Math.random() * duration + "s";
      flake.style.left = Math.random() * 100 + "%";
      flake.style.width = 1 + 5 * (27 - duration) / 18 + "px";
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
