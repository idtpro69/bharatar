import * as THREE from 'three';

export interface StoneTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

function configureTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number,
  isColor: boolean,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  tex.needsUpdate = true;
  return tex;
}

function pseudoRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function createGraniteTextureSet(maxAnisotropy: number): StoneTextureSet {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  cCtx.fillStyle = '#b9936c';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const rand = pseudoRandom(101);
  // Ashlar granite block courses
  const rows = 8;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    const cols = 4;
    const colW = size / cols;
    const offset = r % 2 === 0 ? 0 : colW * 0.5;
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset;
      const shade = Math.round((rand() - 0.5) * 28);
      cCtx.fillStyle = `rgb(${182 + shade}, ${144 + shade * 0.8}, ${103 + shade * 0.65})`;
      cCtx.fillRect(x + 1, y + 1, colW - 2, rowH - 2);
      cCtx.strokeStyle = 'rgba(72, 48, 28, 0.42)';
      cCtx.lineWidth = 1.5;
      cCtx.strokeRect(x, y, colW, rowH);

      bCtx.fillStyle = `rgb(${120 + shade}, ${120 + shade}, ${120 + shade})`;
      bCtx.fillRect(x + 2, y + 2, colW - 4, rowH - 4);
      bCtx.strokeStyle = '#383838';
      bCtx.lineWidth = 2;
      bCtx.strokeRect(x, y, colW, rowH);
    }
  }

  // Granite mineral speckles
  for (let i = 0; i < 3200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const bright = rand() > 0.5;
    cCtx.fillStyle = bright ? 'rgba(244, 224, 194, 0.16)' : 'rgba(68, 46, 26, 0.18)';
    cCtx.fillRect(x, y, rand() * 2.2, rand() * 2.2);
    bCtx.fillStyle = bright ? 'rgba(210,210,210,0.22)' : 'rgba(60,60,60,0.24)';
    bCtx.fillRect(x, y, 1.5, 1.5);
  }

  return {
    map: configureTexture(colorCanvas, 2, 2, maxAnisotropy, true),
    bumpMap: configureTexture(bumpCanvas, 2, 2, maxAnisotropy, false),
  };
}

export function createMarbleTextureSet(maxAnisotropy: number): StoneTextureSet {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  cCtx.fillStyle = '#f3eee4';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#888888';
  bCtx.fillRect(0, 0, size, size);

  const rand = pseudoRandom(202);
  // Subtle Makrana marble veining
  for (let i = 0; i < 18; i++) {
    cCtx.beginPath();
    let x = rand() * size;
    let y = rand() * size;
    cCtx.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      x += (rand() - 0.35) * 46;
      y += (rand() - 0.5) * 28;
      cCtx.lineTo(x, y);
    }
    cCtx.strokeStyle =
      rand() > 0.45 ? 'rgba(186, 178, 165, 0.28)' : 'rgba(212, 194, 168, 0.24)';
    cCtx.lineWidth = 0.8 + rand() * 1.8;
    cCtx.stroke();
  }

  // Fine stone slab seams
  const rows = 6;
  const cols = 4;
  for (let r = 0; r < rows; r++) {
    const y = (r * size) / rows;
    cCtx.strokeStyle = 'rgba(160, 152, 140, 0.25)';
    cCtx.lineWidth = 1;
    cCtx.beginPath();
    cCtx.moveTo(0, y);
    cCtx.lineTo(size, y);
    cCtx.stroke();
    bCtx.strokeStyle = '#606060';
    bCtx.beginPath();
    bCtx.moveTo(0, y);
    bCtx.lineTo(size, y);
    bCtx.stroke();
  }
  for (let c = 0; c < cols; c++) {
    const x = (c * size) / cols;
    cCtx.strokeStyle = 'rgba(160, 152, 140, 0.16)';
    cCtx.beginPath();
    cCtx.moveTo(x, 0);
    cCtx.lineTo(x, size);
    cCtx.stroke();
  }

  return {
    map: configureTexture(colorCanvas, 2, 2, maxAnisotropy, true),
    bumpMap: configureTexture(bumpCanvas, 2, 2, maxAnisotropy, false),
  };
}

export function createSandstoneTextureSet(
  maxAnisotropy: number,
  baseHex = '#c7996b',
  seed = 303,
): StoneTextureSet {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const base = new THREE.Color(baseHex);
  const br = Math.round(base.r * 255);
  const bg = Math.round(base.g * 255);
  const bb = Math.round(base.b * 255);

  cCtx.fillStyle = baseHex;
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const rand = pseudoRandom(seed);
  const rows = 10;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    const cols = 5;
    const colW = size / cols;
    const offset = r % 2 === 0 ? 0 : colW * 0.5;
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset;
      const d = Math.round((rand() - 0.5) * 30);
      cCtx.fillStyle = `rgb(${Math.min(255, Math.max(0, br + d))}, ${Math.min(255, Math.max(0, bg + d * 0.85))}, ${Math.min(255, Math.max(0, bb + d * 0.7))})`;
      cCtx.fillRect(x + 1, y + 1, colW - 2, rowH - 2);
      cCtx.strokeStyle = 'rgba(78, 52, 32, 0.36)';
      cCtx.lineWidth = 1;
      cCtx.strokeRect(x, y, colW, rowH);

      bCtx.fillStyle = `rgb(${128 + d}, ${128 + d}, ${128 + d})`;
      bCtx.fillRect(x + 1, y + 1, colW - 2, rowH - 2);
    }
  }

  for (let i = 0; i < 2400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    cCtx.fillStyle = rand() > 0.5 ? 'rgba(255, 240, 210, 0.12)' : 'rgba(65, 42, 22, 0.14)';
    cCtx.fillRect(x, y, 2, 1.5);
  }

  return {
    map: configureTexture(colorCanvas, 3, 2, maxAnisotropy, true),
    bumpMap: configureTexture(bumpCanvas, 3, 2, maxAnisotropy, false),
  };
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.08,
    size / 2,
    size / 2,
    size * 0.5,
  );
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.52)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.22)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
