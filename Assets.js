import { WHUtil } from "./WHUtil.js";

let ready;

// Composite once so transparent pixels have the same backing on every canvas.
async function sheet(file, width, height, stride, first) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.fillRect(0, 0, width, height);
  const image = new Image();
  let timeout;
  try {
    image.src = "./images/" + file;
    await Promise.race([
      image.decode(),
      new Promise((_, reject) => timeout = setTimeout(reject, 15000)),
    ]);
    if (image.naturalWidth !== width || image.naturalHeight !== height) {
      throw Error(file);
    }
    ctx.drawImage(image, 0, 0);
    return { canvas, failed: false };
  } catch {
    ctx.fillStyle = "#FCD385";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold 12px monospace";
    for (let x = stride / 2; x < width; x += stride) {
      ctx.fillText(String(first++), x, height / 2);
    }
    return { canvas, failed: true };
  } finally {
    clearTimeout(timeout);
  }
}

/** Resolve once per page, including concurrent callers and degraded startup. */
export function loadAssets() {
  return ready ??= Promise.all([
    sheet("powerups-ex.png", 523, 30, 29, 2),
    sheet("small_powerups-ex.png", 310, 17, 22, 6),
  ]).then(([full, small]) => {
    WHUtil.setSheets(full.canvas, small.canvas);
    return full.failed || small.failed;
  });
}
