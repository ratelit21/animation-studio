// One transparent document. Coordinates arrive from the physical LCD, bottom-up;
// Canvas2D and the flipY=false LCD texture both store their first row at the top.
export const DRAWING_LIMITS = Object.freeze({ min: 1, max: 64, default: 7 });
export const DRAWING_PAPER = '#eeeae1';
const TOOLS = new Set(['pencil', 'pen', 'brush', 'eraser']);
const HISTORY_BYTES = 16 * 1024 * 1024;

export function createFreePaintSurface(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const stamp = document.createElement('canvas');
  stamp.width = stamp.height = 128;
  const sc = stamp.getContext('2d');
  let tool = 'pen', color = '#292b2d', size = DRAWING_LIMITS.default;
  let revision = 0, version = 0, hasInk = false, drawing = false, touched = false;
  let last = null, stampKey = '';
  let history = [context.getImageData(0, 0, width, height)], cursor = 0;
  const capacity = Math.max(2, Math.floor(HISTORY_BYTES / (width * height * 4)));
  const snapshot = () => context.getImageData(0, 0, width, height);
  const inkIn = image => image.data.some((value, i) => i % 4 === 3 && value > 0);

  function prepareStamp() {
    const key = `${tool}:${color}`;
    if (stampKey === key) return;
    stampKey = key;
    sc.clearRect(0, 0, 128, 128);
    if (tool === 'brush') {
      const gradient = sc.createRadialGradient(64, 64, 0, 64, 64, 63);
      gradient.addColorStop(0, color); gradient.addColorStop(.35, color + 'c0');
      gradient.addColorStop(1, color + '00');
      sc.fillStyle = gradient; sc.fillRect(0, 0, 128, 128);
    } else {
      sc.fillStyle = color; sc.beginPath(); sc.arc(64, 64, 63, 0, Math.PI * 2); sc.fill();
      if (tool === 'pencil') {
        // Fixed grain, so a replay/undo does not invent a different texture.
        const pixels = sc.getImageData(0, 0, 128, 128);
        for (let i = 0; i < pixels.data.length; i += 4) {
          const n = Math.imul(i / 4 + 17, 2654435761) >>> 0;
          pixels.data[i + 3] *= .12 + .72 * (n % 101) / 100;
        }
        sc.putImageData(pixels, 0, 0);
      }
    }
  }

  function sample(point, input = {}) {
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y) ||
      point.x < 0 || point.x > 1 || point.y < 0 || point.y > 1) return null;
    // Mouse and touch pressure fields are browser conventions, not a sensor.
    const pressure = input.pointerType === 'pen' && Number.isFinite(input.pressure)
      ? .25 + .75 * Math.max(0, Math.min(1, input.pressure)) : 1;
    return { x: point.x * width, y: (1 - point.y) * height, pressure };
  }

  function dab(p) {
    const diameter = size * p.pressure; // Size is the diameter in document px.
    context.globalCompositeOperation = tool === 'eraser' ? 'destination-out' : 'source-over';
    context.globalAlpha = tool === 'brush' ? .19 : tool === 'pencil' ? .52 : 1;
    if (tool === 'eraser') {
      context.fillStyle = '#000'; context.beginPath();
      context.arc(p.x, p.y, diameter / 2, 0, Math.PI * 2); context.fill();
    } else {
      prepareStamp();
      context.drawImage(stamp, p.x - diameter / 2, p.y - diameter / 2, diameter, diameter);
      hasInk = true;
    }
    context.globalAlpha = 1; context.globalCompositeOperation = 'source-over';
    touched = true; version++;
  }

  function extend(point, input) {
    if (!drawing) return false;
    const next = sample(point, input);
    if (!next) { last = null; return false; }
    if (!last) dab(next);
    else {
      const distance = Math.hypot(next.x - last.x, next.y - last.y);
      if (distance < .001 && Math.abs(next.pressure - last.pressure) < .001) return false;
      const count = Math.max(1, Math.ceil(distance / Math.max(.25, size * Math.min(last.pressure, next.pressure) * .15)));
      for (let i = 1; i <= count; i++) {
        const t = i / count;
        dab({ x: last.x + (next.x - last.x) * t, y: last.y + (next.y - last.y) * t,
          pressure: last.pressure + (next.pressure - last.pressure) * t });
      }
    }
    last = next; return true;
  }

  function commit() {
    drawing = false; last = null;
    if (!touched) return false;
    touched = false;
    const image = snapshot(), before = history[cursor].data;
    hasInk = inkIn(image);
    if (image.data.every((v, i) => v === before[i])) return false;
    history.length = cursor + 1; history.push(image);
    if (history.length > capacity) history.shift();
    cursor = history.length - 1; revision++;
    return true;
  }

  function restore(index) {
    commit();
    if (index < 0 || index >= history.length || index === cursor) return false;
    cursor = index; context.putImageData(history[cursor], 0, 0);
    hasInk = inkIn(history[cursor]); revision++; version++; return true;
  }

  return {
    canvas,
    begin(point, input) { commit(); drawing = true; return extend(point, input); },
    extend,
    breakLine() { last = null; },
    end: commit,
    setTool(value) { if (!TOOLS.has(value) || value === tool) return false; commit(); tool = value; return true; },
    setColor(value) {
      if (typeof value !== 'string' || !/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(value)) return false;
      const hex = (value.length === 4 ? '#' + [...value.slice(1)].map(c => c + c).join('') : value).toLowerCase();
      if (hex === color) return false;
      commit(); color = hex; return true;
    },
    setSize(value) {
      const n = Number(value);
      if (!Number.isFinite(n)) return false;
      const next = Math.max(DRAWING_LIMITS.min, Math.min(DRAWING_LIMITS.max, n));
      if (next === size) return false;
      commit(); size = next; return true;
    },
    undo() { commit(); return restore(cursor - 1); },
    redo() { commit(); return restore(cursor + 1); },
    clear() {
      commit(); if (!hasInk) return false;
      context.clearRect(0, 0, width, height); touched = true; version++;
      return commit();
    },
    exportPNG() {
      // Snapshot now, so strokes made while toBlob runs cannot alter this export.
      const output = document.createElement('canvas'); output.width = width; output.height = height;
      const out = output.getContext('2d'); out.fillStyle = DRAWING_PAPER;
      out.fillRect(0, 0, width, height); out.drawImage(canvas, 0, 0);
      return new Promise((resolve, reject) => output.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG export failed')), 'image/png'));
    },
    get version() { return version; },
    get state() { return { tool, color, size, canUndo: cursor > 0, canRedo: cursor < history.length - 1,
      hasInk, revision, width, height }; },
  };
}
