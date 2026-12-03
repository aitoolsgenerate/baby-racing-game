import * as THREE from 'three';
import { TrackId } from './types';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createRoadTexture(
  trackId: TrackId,
  roadColor: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);

  // Base road fill
  ctx.fillStyle = roadColor;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle surface grain / speckles
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const alpha = 0.04 + Math.random() * 0.06;
    ctx.fillStyle = Math.random() > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`;
    ctx.fillRect(x, y, 2, 3);
  }

  if (trackId === 'candy_land') {
    // Colorful candy sprinkles embedded in chocolate road
    const sprinkleColors = ['#f472b6', '#facc15', '#38bdf8', '#4ade80', '#ffffff'];
    for (let i = 0; i < 140; i++) {
      ctx.save();
      ctx.translate(40 + Math.random() * 432, Math.random() * 512);
      ctx.rotate(Math.random() * Math.PI);
      ctx.fillStyle = sprinkleColors[i % sprinkleColors.length];
      ctx.fillRect(-5, -2, 10, 4);
      ctx.restore();
    }
  } else if (trackId === 'snow_mountain') {
    // Icy glossy streaks along the road
    ctx.fillStyle = 'rgba(186, 230, 253, 0.25)';
    for (let i = 0; i < 28; i++) {
      const x = 36 + Math.random() * 440;
      const y = Math.random() * 512;
      ctx.fillRect(x, y, 6 + Math.random() * 14, 60 + Math.random() * 120);
    }
  } else if (trackId === 'beach_racing') {
    // Wooden boardwalk planks hint on edges
    ctx.fillStyle = 'rgba(254, 240, 138, 0.14)';
    for (let y = 0; y < 512; y += 32) {
      ctx.fillRect(0, y, 512, 3);
    }
  }

  // Outer lane edge lines
  ctx.fillStyle = trackId === 'candy_land' ? '#fdf2f8' : '#f8fafc';
  ctx.fillRect(18, 0, 12, 512);
  ctx.fillRect(482, 0, 12, 512);

  // Dashed center line
  ctx.fillStyle = trackId === 'baby_city' ? '#facc15' : 'rgba(255,255,255,0.85)';
  for (let y = 16; y < 512; y += 64) {
    ctx.fillRect(250, y, 12, 36);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createCurbTexture(
  colorA: string,
  colorB: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 256);
  const stripes = 4;
  const step = 256 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? colorA : colorB;
    ctx.fillRect(0, i * step, 128, step);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createGroundTexture(
  trackId: TrackId,
  baseColor: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 512, 512);

  // Soft organic blotches so terrain feels alive and shows speed sensation
  for (let i = 0; i < 220; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 10 + Math.random() * 34;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    if (trackId === 'snow_mountain') {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(226, 232, 240, 0.55)' : 'rgba(255, 255, 255, 0.7)';
    } else if (trackId === 'beach_racing') {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(245, 158, 11, 0.16)' : 'rgba(254, 243, 199, 0.25)';
    } else if (trackId === 'candy_land') {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(244, 114, 182, 0.22)' : 'rgba(253, 242, 248, 0.28)';
    } else {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)';
    }
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(36, 36);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createCheckeredTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 128);
  const cols = 16;
  const rows = 4;
  const cw = 512 / cols;
  const ch = 128 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#0f172a' : '#ffffff';
      ctx.fillRect(c * cw, r * ch, cw, ch);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const grad = ctx.createRadialGradient(128, 128, 20, 128, 128, 124);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.58)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.28)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSkyDomeTexture(topHex: string, horizonHex: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(32, 512);
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, topHex);
  grad.addColorStop(0.58, horizonHex);
  grad.addColorStop(1, horizonHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 512);

  // Soft fluffy cartoon cloud bands near mid-sky
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.fillRect(0, 190, 32, 22);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSoftParticleTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(64, 64);
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.75)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
