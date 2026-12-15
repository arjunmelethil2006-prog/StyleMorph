const views = [
  "Front", "Left front", "Left rear", "Back", "Right rear", "Right front"
];

export function wrapAngle(index) {
  return ((index % views.length) + views.length) % views.length;
}

export function connectSpin(dialog, root) {
  const title = dialog.querySelector("h2");
  const photo = dialog.querySelector(".spin-photo");
  const slider = dialog.querySelector("input");
  const status = dialog.querySelector("output");
  const notice = dialog.querySelector(".spin-notice");
  const keys = [...dialog.querySelectorAll("[data-angle]")];
  let frame = 0, drag, version = 0, ready = false, name = "";
  function render(angle) {
    frame = wrapAngle(angle);
    slider.value = frame;
    slider.setAttribute("aria-valuetext", views[frame]);
    status.textContent = views[frame] + " · " + (frame * 60) + "°";
    photo.style.backgroundPosition = (frame % 3) * 50 + "% " + (frame < 3 ? "0%" : "100%");
    photo.setAttribute("aria-label", views[frame] + " reference angle of " + name);
    keys.forEach((key, i) => key.setAttribute("aria-pressed", String(i === frame)));
  }
  slider.addEventListener("input", () => render(Number(slider.value)));
  keys.forEach(key => key.addEventListener("click", () => render(Number(key.dataset.angle))));
  dialog.querySelector("[data-spin-prev]").addEventListener("click", () => render(frame - 1));
  dialog.querySelector("[data-spin-next]").addEventListener("click", () => render(frame + 1));
  photo.addEventListener("pointerdown", e => {
    if (!ready || !e.isPrimary || e.button !== 0) return;
    drag = {id:e.pointerId, x:e.clientX, frame};
    photo.setPointerCapture(e.pointerId);
    photo.classList.add("is-dragging");
  });
  photo.addEventListener("pointermove", e => {
    if (!drag || drag.id !== e.pointerId) return;
    const delta = drag.x - e.clientX;
    render(drag.frame + Math.trunc(delta / Math.max(22, photo.clientWidth / 8)));
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    photo.addEventListener(type, () => {
      drag = null;
      photo.classList.remove("is-dragging");
    });
  }
  dialog.addEventListener("close", () => { ++version; });
  return async (style) => {
    if (!style.spin) return;
    const run = ++version;
    name = style.name;
    title.textContent = name;
    const url = root + style.slug + ".webp";
    ready = false;
    photo.style.backgroundImage = "none";
    notice.textContent = "Loading reference views…";
    notice.hidden = false;
    dialog.querySelector("fieldset").disabled = true;
    render(0);
    if (!dialog.open) dialog.showModal();
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      if (version !== run) return;
      photo.style.backgroundImage = 'url("' + url + '")';
      notice.hidden = true;
      ready = true;
      dialog.querySelector("fieldset").disabled = false;
    } catch {
      if (version !== run) return;
      notice.textContent = "Could not load the reference photos. Check your connection, then close and reopen the preview.";
    }
  };
}
