import * as THREE from 'three';

export interface MedinaTextures {
  wallOchre: THREE.CanvasTexture;
  wallTerracotta: THREE.CanvasTexture;
  wallCream: THREE.CanvasTexture;
  wallRose: THREE.CanvasTexture;
  cobblestone: THREE.CanvasTexture;
  courtyardTile: THREE.CanvasTexture;
  zellige: THREE.CanvasTexture;
  cedarDoor: THREE.CanvasTexture;
  blueDoor: THREE.CanvasTexture;
  awningStripeA: THREE.CanvasTexture;
  awningStripeB: THREE.CanvasTexture;
  rugPattern: THREE.CanvasTexture;
  parchment: THREE.CanvasTexture;
  crateWood: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  sandOuter: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
  srgb = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createPlasterCanvas(baseHex: string, darkHex: string, lightHex: string, seed: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  let s = seed;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  // Subtle limewash mottling
  for (let i = 0; i < 420; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 8 + rand() * 28;
    ctx.globalAlpha = 0.045 + rand() * 0.05;
    ctx.fillStyle = rand() > 0.5 ? lightHex : darkHex;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Slight weathered base gradient
  ctx.globalAlpha = 0.22;
  const grad = ctx.createLinearGradient(0, 175, 0, 256);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, darkHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 175, 256, 81);

  // Fine plaster grit specks
  for (let i = 0; i < 900; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    ctx.globalAlpha = 0.08 + rand() * 0.07;
    ctx.fillStyle = rand() > 0.45 ? darkHex : lightHex;
    ctx.fillRect(x, y, 2, 2);
  }

  // Faint horizontal masonry bands
  ctx.globalAlpha = 0.06;
  ctx.fillStyle = darkHex;
  for (let y = 32; y < 256; y += 64) {
    ctx.fillRect(0, y, 256, 2);
  }
  ctx.globalAlpha = 1;
  return c;
}

function createCobblestoneCanvas(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#9a7c5c';
  ctx.fillRect(0, 0, 512, 512);

  let s = 4129;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  const rows = 12;
  const rowH = 512 / rows;
  const palette = ['#c9ac87', '#bfa07a', '#d3b896', '#b5946f', '#c7a780'];

  for (let r = 0; r < rows; r++) {
    const cols = 8 + (r % 2 === 0 ? 0 : 1);
    const colW = 512 / cols;
    const offset = r % 2 === 0 ? 0 : colW * 0.45;
    for (let i = -1; i <= cols; i++) {
      const x = i * colW + offset + 3;
      const y = r * rowH + 3;
      const w = colW - 6 + (rand() - 0.5) * 4;
      const h = rowH - 6 + (rand() - 0.5) * 3;
      ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
      ctx.beginPath();
      ctx.roundRect(x, y, Math.max(12, w), Math.max(12, h), 8);
      ctx.fill();

      // Top highlight
      ctx.fillStyle = 'rgba(255, 245, 224, 0.22)';
      ctx.beginPath();
      ctx.roundRect(x + 2, y + 2, Math.max(8, w - 6), Math.max(6, h * 0.35), 4);
      ctx.fill();
    }
  }

  return c;
}

function createZelligeCanvas(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#efe5cf';
  ctx.fillRect(0, 0, 256, 256);

  const step = 64;
  for (let gx = 0; gx < 256; gx += step) {
    for (let gy = 0; gy < 256; gy += step) {
      const cx = gx + step / 2;
      const cy = gy + step / 2;

      // Emerald diamond
      ctx.fillStyle = '#1f6f5b';
      ctx.beginPath();
      ctx.moveTo(cx, gy + 4);
      ctx.lineTo(gx + step - 4, cy);
      ctx.lineTo(cx, gy + step - 4);
      ctx.lineTo(gx + 4, cy);
      ctx.closePath();
      ctx.fill();

      // Cobalt rotated square
      ctx.fillStyle = '#244e86';
      ctx.fillRect(cx - 16, cy - 16, 32, 32);

      // Saffron 8-point inner star
      ctx.fillStyle = '#dfa034';
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillRect(-10, -10, 20, 20);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-10, -10, 20, 20);
      ctx.restore();

      // Ivory core
      ctx.fillStyle = '#faf3e6';
      ctx.beginPath();
      ctx.arc(cx, cy, 5, 0, Math.PI * 2);
      ctx.fill();

      // Tile border grout
      ctx.strokeStyle = 'rgba(70, 50, 35, 0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(gx, gy, step, step);
    }
  }
  return c;
}

function createDoorCanvas(woodHex: string, darkHex: string, studHex: string): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(256, 384);
  ctx.fillStyle = woodHex;
  ctx.fillRect(0, 0, 256, 384);

  // Vertical planks
  ctx.strokeStyle = darkHex;
  ctx.lineWidth = 3;
  for (let x = 32; x < 256; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 384);
    ctx.stroke();
  }

  // Carved double panel border
  ctx.lineWidth = 8;
  ctx.strokeRect(18, 28, 220, 340);

  // Brass studs
  ctx.fillStyle = studHex;
  for (let y = 52; y <= 340; y += 36) {
    for (let x = 44; x <= 212; x += 42) {
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Center arch seam & knocker ring
  ctx.strokeStyle = darkHex;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(128, 20);
  ctx.lineTo(128, 376);
  ctx.stroke();

  ctx.strokeStyle = studHex;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(96, 200, 12, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(160, 200, 12, 0, Math.PI * 2);
  ctx.stroke();

  return c;
}

function createAwningCanvas(colA: string, colB: string): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(256, 256);
  const stripes = 8;
  const w = 256 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? colA : colB;
    ctx.fillRect(i * w, 0, w, 256);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  for (let y = 0; y < 256; y += 4) {
    ctx.fillRect(0, y, 256, 1);
  }
  return c;
}

function createRugCanvas(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#9c2d23';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#e6c27a';
  ctx.lineWidth = 14;
  ctx.strokeRect(18, 18, 220, 220);

  ctx.strokeStyle = '#214f5e';
  ctx.lineWidth = 6;
  ctx.strokeRect(36, 36, 184, 184);

  // Center Berber diamonds
  ctx.fillStyle = '#f2e4c9';
  for (let i = 0; i < 3; i++) {
    const cy = 72 + i * 56;
    ctx.beginPath();
    ctx.moveTo(128, cy - 22);
    ctx.lineTo(156, cy);
    ctx.lineTo(128, cy + 22);
    ctx.lineTo(100, cy);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#214f5e';
    ctx.beginPath();
    ctx.moveTo(128, cy - 10);
    ctx.lineTo(140, cy);
    ctx.lineTo(128, cy + 10);
    ctx.lineTo(116, cy);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f2e4c9';
  }
  return c;
}

function createParchmentCanvas(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#efe0b9';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#8b5e34';
  ctx.lineWidth = 6;
  ctx.strokeRect(16, 16, 224, 224);

  // Faux calligraphy lines
  ctx.fillStyle = '#3b2414';
  ctx.fillRect(72, 42, 112, 14);
  ctx.fillStyle = '#8f291e';
  ctx.beginPath();
  ctx.arc(128, 76, 10, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#4a311e';
  for (let y = 104; y <= 200; y += 22) {
    ctx.fillRect(42, y, 172 - (y % 44 === 0 ? 30 : 0), 7);
  }
  return c;
}

function createCrateWoodCanvas(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#8a5d36';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 42) {
    ctx.fillStyle = y % 84 === 0 ? '#97693f' : '#7f5530';
    ctx.fillRect(0, y, 256, 39);
    ctx.fillStyle = '#4f331c';
    ctx.fillRect(0, y + 39, 256, 3);
  }

  // Diagonal reinforcement brace
  ctx.strokeStyle = '#5e3c20';
  ctx.lineWidth = 22;
  ctx.strokeRect(11, 11, 234, 234);
  ctx.beginPath();
  ctx.moveTo(16, 16);
  ctx.lineTo(240, 240);
  ctx.stroke();

  // Golden star stencil indicating resistance supply
  ctx.fillStyle = '#e5a93c';
  ctx.beginPath();
  ctx.arc(128, 128, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2d8a68';
  ctx.beginPath();
  ctx.arc(128, 128, 13, 0, Math.PI * 2);
  ctx.fill();

  return c;
}

function createContactShadowCanvas(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 58);
  g.addColorStop(0, 'rgba(30, 18, 10, 0.55)');
  g.addColorStop(0.55, 'rgba(30, 18, 10, 0.25)');
  g.addColorStop(1, 'rgba(30, 18, 10, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return c;
}

function createCourtyardTileCanvas(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#dbc4a0';
  ctx.fillRect(0, 0, 256, 256);
  const step = 64;
  for (let x = 0; x < 256; x += step) {
    for (let y = 0; y < 256; y += step) {
      const alt = ((x + y) / step) % 2 === 0;
      ctx.fillStyle = alt ? '#e4cfb0' : '#cfa87e';
      ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
      ctx.strokeStyle = '#9a7a56';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, step, step);
    }
  }
  return c;
}

export function createMedinaTextures(renderer: THREE.WebGLRenderer): MedinaTextures {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const all: THREE.CanvasTexture[] = [];
  const reg = (t: THREE.CanvasTexture) => {
    all.push(t);
    return t;
  };

  return {
    wallOchre: reg(finalizeTexture(createPlasterCanvas('#d8a872', '#a87442', '#edd0a4', 11), maxAniso, 1, 1)),
    wallTerracotta: reg(finalizeTexture(createPlasterCanvas('#c97a57', '#944f34', '#e0a282', 23), maxAniso, 1, 1)),
    wallCream: reg(finalizeTexture(createPlasterCanvas('#e5d2b3', '#b89f7c', '#f4ead8', 37), maxAniso, 1, 1)),
    wallRose: reg(finalizeTexture(createPlasterCanvas('#cf8f73', '#996049', '#e5b39c', 53), maxAniso, 1, 1)),
    cobblestone: reg(finalizeTexture(createCobblestoneCanvas(), maxAniso, 8, 8)),
    courtyardTile: reg(finalizeTexture(createCourtyardTileCanvas(), maxAniso, 4, 4)),
    zellige: reg(finalizeTexture(createZelligeCanvas(), maxAniso, 2, 1)),
    cedarDoor: reg(finalizeTexture(createDoorCanvas('#6e4427', '#3f2412', '#d7a84a'), maxAniso, 1, 1)),
    blueDoor: reg(finalizeTexture(createDoorCanvas('#255c8a', '#163a59', '#e2b857'), maxAniso, 1, 1)),
    awningStripeA: reg(finalizeTexture(createAwningCanvas('#a83c2c', '#f0e2c8'), maxAniso, 2, 1)),
    awningStripeB: reg(finalizeTexture(createAwningCanvas('#26556e', '#eee0c4'), maxAniso, 2, 1)),
    rugPattern: reg(finalizeTexture(createRugCanvas(), maxAniso, 1, 1)),
    parchment: reg(finalizeTexture(createParchmentCanvas(), maxAniso, 1, 1)),
    crateWood: reg(finalizeTexture(createCrateWoodCanvas(), maxAniso, 1, 1)),
    contactShadow: reg(finalizeTexture(createContactShadowCanvas(), maxAniso, 1, 1)),
    sandOuter: reg(finalizeTexture(createPlasterCanvas('#cfa879', '#a67f53', '#e0c097', 79), maxAniso, 10, 10)),
    dispose: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
