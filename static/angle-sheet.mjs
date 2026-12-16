export function cropFor(index, width, height) {
  if (!Number.isInteger(index) || index < 0 || index > 5 || width <= 0 || height <= 0 ||
      width % 3 || height % 2) throw new Error("Invalid reference image");
  const w = width / 3, h = height / 2;
  return [(index % 3) * w, Math.floor(index / 3) * h, w, h];
}

function renderExport(canvas, sprite, frames, name) {
  // Keep all five views on one landscape row in the downloaded JPG.
  const gap = 22, pad = 36, size = 302, top = 118;
  canvas.width = pad * 2 + size * frames.length + gap * (frames.length - 1);
  canvas.height = top + size + 100;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  ctx.fillStyle = "#f9f8f5";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#201c22";
  ctx.font = "bold 46px system-ui,sans-serif";
  ctx.fillText(name, pad, 66, canvas.width - pad * 2);
  ctx.font = "21px system-ui,sans-serif";
  ctx.fillText("StyleMorph AI · Five-angle barber reference", pad, 96);
  frames.forEach(({index,label}, pos) => {
    const x = pad + pos * (size + gap);
    ctx.drawImage(sprite, ...cropFor(index, sprite.naturalWidth, sprite.naturalHeight), x, top, size, size);
    ctx.font = "bold 21px system-ui,sans-serif";
    ctx.fillText(label, x, top + size + 32);
  });
  ctx.font = "18px system-ui,sans-serif";
  ctx.fillText("AI-generated reference on a model · Confirm lengths and fade with your barber.", pad, canvas.height - 24);
}

if (typeof document !== "undefined") {
  const page = document.querySelector("#angle-sheet");
  const status = page.querySelector("#sheet-status");
  const tiles = [...page.querySelectorAll(".ref-tile")];
  const frames = tiles.map(tile => ({index:Number(tile.dataset.index), label:tile.dataset.label}));
  const linkField = page.querySelector("#sheet-link");
  const zoom = page.querySelector("#sheet-zoom");
  page.querySelector(".sheet-actions").hidden = false;
  tiles.forEach((tile, i) => {
    const button = tile.querySelector("button");
    const frame = frames[i];
    button.hidden = false;
    button.addEventListener("click", () => {
      const src = tile.querySelector(".ref-photo");
      const target = zoom.querySelector(".ref-photo");
      target.style.cssText = src.style.cssText;
      target.setAttribute("aria-label", src.getAttribute("aria-label"));
      zoom.querySelector("h2").textContent = frame.label;
      zoom.showModal();
    });
  });
  page.querySelector("#copy-sheet").addEventListener("click", async () => {
    const url = new URL(location.pathname, location.origin).href;
    try {
      await navigator.clipboard.writeText(url);
      linkField.hidden = true;
      status.textContent = "Link copied.";
    } catch {
      status.textContent = "Copy the selected link to share it.";
      linkField.value = url;
      linkField.hidden = false;
      linkField.focus();
      linkField.select();
    }
  });
  const download = page.querySelector("#download-sheet");
  download.addEventListener("click", async () => {
    download.disabled = true;
    status.textContent = "Preparing your JPG…";
    try {
      const sprite = new Image();
      sprite.src = page.dataset.sprite;
      await sprite.decode();
      const canvas = document.createElement("canvas");
      renderExport(canvas, sprite, frames, page.dataset.name);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", .93));
      if (!blob) throw new Error("Export unavailable");
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = page.dataset.slug + "-barber-sheet.jpg";
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      status.textContent = "JPG ready. Find it in your downloads.";
    } catch {
      status.textContent = "Couldn’t create the JPG. Try again or use Copy link.";
    } finally {
      download.disabled = false;
    }
  });
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
}
