import * as THREE from 'three';

function drawBranch(
  ctx: CanvasRenderingContext2D,
  length: number,
  width: number,
  variant: number
) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Main central spine
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -length);
  ctx.stroke();

  if (variant === 0) {
    // Classic stellar dendrite with delicate feathery side-arms
    const tiers = [0.28, 0.46, 0.64, 0.81];
    tiers.forEach((t, idx) => {
      const y = -length * t;
      const armLen = length * (0.36 - idx * 0.065);
      ctx.lineWidth = width * (0.78 - idx * 0.1);
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        const ex = side * armLen * 0.866;
        const ey = y - armLen * 0.5;
        ctx.lineTo(ex, ey);
        ctx.stroke();

        // Fine tertiary crystal needles
        if (idx < 3) {
          const subLen = armLen * 0.42;
          ctx.lineWidth = width * 0.46;
          ctx.beginPath();
          ctx.moveTo(ex * 0.55, y - armLen * 0.275);
          ctx.lineTo(ex * 0.55 + side * subLen * 0.5, y - armLen * 0.275 - subLen * 0.866);
          ctx.stroke();
        }
      }
    });
    // Crystalline spear tip
    ctx.beginPath();
    ctx.moveTo(0, -length * 0.92);
    ctx.lineTo(width * 1.4, -length * 0.96);
    ctx.lineTo(0, -length * 1.04);
    ctx.lineTo(-width * 1.4, -length * 0.96);
    ctx.closePath();
    ctx.fill();
  } else if (variant === 1) {
    // Hexagonal crystal plate + faceted diamond needles
    ctx.lineWidth = width * 0.72;
    const tiers = [0.32, 0.56, 0.78];
    tiers.forEach((t, idx) => {
      const y = -length * t;
      const span = length * (0.32 - idx * 0.06);
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(side * span * 0.866, y - span * 0.5);
        ctx.stroke();
      }
      // Small faceted diamond node along spine
      const r = width * (2.2 - idx * 0.35);
      ctx.beginPath();
      ctx.moveTo(0, y - r * 1.4);
      ctx.lineTo(r, y);
      ctx.lineTo(0, y + r * 1.4);
      ctx.lineTo(-r, y);
      ctx.closePath();
      ctx.fill();
    });
  } else if (variant === 2) {
    // Ornate fernlike filigree crystal with bridged ribs
    const steps = 6;
    for (let i = 1; i <= steps; i++) {
      const t = 0.2 + (i / (steps + 1)) * 0.72;
      const y = -length * t;
      const env = Math.sin(((t - 0.15) / 0.85) * Math.PI);
      const armLen = length * 0.34 * env;
      ctx.lineWidth = width * 0.56;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(side * armLen * 0.866, y - armLen * 0.5);
        ctx.stroke();
      }
    }
  } else {
    // Sharp crystalline frost star with jewel nodes
    const y1 = -length * 0.42;
    const y2 = -length * 0.72;
    ctx.lineWidth = width * 0.7;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, y1);
      ctx.lineTo(side * length * 0.28, y1 - length * 0.16);
      ctx.moveTo(0, y2);
      ctx.lineTo(side * length * 0.17, y2 - length * 0.1);
      ctx.stroke();
    }
    // Translucent crystal kite along the outer blade
    ctx.save();
    ctx.globalAlpha *= 0.65;
    ctx.beginPath();
    ctx.moveTo(0, -length * 0.22);
    ctx.lineTo(width * 2.1, -length * 0.58);
    ctx.lineTo(0, -length * 0.98);
    ctx.lineTo(-width * 2.1, -length * 0.58);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

/**
 * Generates a high-resolution 1024x1024 2x2 atlas containing 4 distinct 6-fold dendritic snowflake crystals.
 */
export function createSnowflakeAtlasTexture(): THREE.CanvasTexture {
  const size = 1024;
  const cell = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  for (let v = 0; v < 4; v++) {
    const cx = (v % 2) * cell + cell * 0.5;
    const cy = Math.floor(v / 2) * cell + cell * 0.5;
    const radius = cell * 0.43;

    // Subtle crisp crystalline core aura (tighter so flakes stay razor-sharp, never fuzzy)
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius * 0.52);
    glow.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
    glow.addColorStop(0.24, 'rgba(225, 244, 255, 0.24)');
    glow.addColorStop(0.62, 'rgba(195, 230, 255, 0.04)');
    glow.addColorStop(1, 'rgba(195, 230, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.52, 0, Math.PI * 2);
    ctx.fill();

    // Two passes: delicate icy halo stroke + razor-sharp pure white crystal facets
    const passes = [
      { color: 'rgba(195, 234, 255, 0.34)', scaleWidth: 1.9 },
      { color: 'rgba(255, 255, 255, 0.98)', scaleWidth: 0.95 },
    ];

    for (const pass of passes) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.strokeStyle = pass.color;
      ctx.fillStyle = pass.color;

      // Central hexagonal crystal ring
      const hexR = radius * (v === 1 ? 0.24 : 0.16);
      ctx.lineWidth = 3.2 * pass.scaleWidth;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const hx = Math.cos(a) * hexR;
        const hy = Math.sin(a) * hexR;
        if (i === 0) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
      }
      ctx.closePath();
      ctx.stroke();

      // 6 radial dendritic arms
      for (let arm = 0; arm < 6; arm++) {
        ctx.save();
        ctx.rotate((arm * Math.PI) / 3);
        drawBranch(ctx, radius, 3.6 * pass.scaleWidth, v);
        ctx.restore();
      }

      ctx.restore();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates a soft volumetric radial glow sprite for the star halo, bokeh, and lights.
 */
export function createGlowTexture(size = 256): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.14, 'rgba(255, 250, 238, 0.82)');
  grad.addColorStop(0.36, 'rgba(255, 238, 204, 0.32)');
  grad.addColorStop(0.68, 'rgba(220, 235, 255, 0.08)');
  grad.addColorStop(1.0, 'rgba(200, 225, 255, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates a crisp 4-point starburst sparkle texture for stardust & ignition bursts.
 */
export function createSparkleTexture(size = 256): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  // Center core glow
  const core = ctx.createRadialGradient(half, half, 0, half, half, half * 0.4);
  core.addColorStop(0, 'rgba(255, 255, 255, 1)');
  core.addColorStop(0.32, 'rgba(255, 248, 228, 0.55)');
  core.addColorStop(1, 'rgba(255, 240, 200, 0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, size, size);

  // Horizontal & vertical primary spikes
  const drawSpike = (angle: number, length: number, thickness: number, alpha: number) => {
    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(angle);
    const g = ctx.createLinearGradient(-length, 0, length, 0);
    g.addColorStop(0, 'rgba(255, 255, 255, 0)');
    g.addColorStop(0.46, `rgba(255, 252, 242, ${alpha})`);
    g.addColorStop(0.5, `rgba(255, 255, 255, ${Math.min(1, alpha * 1.25)})`);
    g.addColorStop(0.54, `rgba(255, 252, 242, ${alpha})`);
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, length, thickness, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  drawSpike(0, half * 0.94, size * 0.016, 0.98);
  drawSpike(Math.PI / 2, half * 0.94, size * 0.016, 0.98);
  drawSpike(Math.PI / 4, half * 0.5, size * 0.01, 0.45);
  drawSpike(-Math.PI / 4, half * 0.5, size * 0.01, 0.45);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates high-resolution 512x512 snow micro-bump and roughness sparkle textures
 * with anisotropic filtering for crisp ground detail at grazing angles.
 */
export function createSnowSurfaceTextures(maxAnisotropy = 8): {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;
  const bImg = bCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const hash = (x: number, y: number) => {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;

      const drift =
        0.5 +
        0.22 * Math.sin(u * 2 + Math.cos(v * 2)) +
        0.14 * Math.cos(v * 3 - u) +
        0.08 * Math.sin(u * 6 + v * 5);
      const grain = hash(x, y);
      const bumpVal = Math.max(0, Math.min(255, Math.floor((drift * 0.8 + grain * 0.2) * 255)));

      bImg.data[idx] = bumpVal;
      bImg.data[idx + 1] = bumpVal;
      bImg.data[idx + 2] = bumpVal;
      bImg.data[idx + 3] = 255;

      // Mostly matte snow with crisp crystalline ice-glint facets
      const isGlint = grain > 0.962;
      const roughVal = isGlint ? 14 : Math.floor(176 + grain * 55);
      rImg.data[idx] = roughVal;
      rImg.data[idx + 1] = roughVal;
      rImg.data[idx + 2] = roughVal;
      rImg.data[idx + 3] = 255;
    }
  }

  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(16, 16);
  bumpMap.anisotropy = Math.min(8, maxAnisotropy);
  bumpMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(20, 20);
  roughnessMap.anisotropy = Math.min(8, maxAnisotropy);
  roughnessMap.needsUpdate = true;

  return { bumpMap, roughnessMap };
}

/**
 * Generates an HDR-like night studio PMREM environment map so PBR glass baubles
 * reflect warm fairy lights, soft aurora ribbons, and moonlit snow.
 */
export function createNightReflectionEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#07101c');

  // Soft overhead moonlit ring
  const topPanel = new THREE.Mesh(
    new THREE.SphereGeometry(14, 24, 16),
    new THREE.MeshBasicMaterial({
      color: '#102438',
      side: THREE.BackSide,
    })
  );
  envScene.add(topPanel);

  // Warm golden bokeh studio reflection strips around the horizon
  const panelGeo = new THREE.PlaneGeometry(3.8, 1.4);
  const reflectionConfigs: Array<{ pos: [number, number, number]; color: string; intensity: number }> = [
    { pos: [6, 4.5, 4], color: '#ffe5b0', intensity: 4.0 },
    { pos: [-6, 3.2, 5], color: '#7ee6d6', intensity: 2.6 },
    { pos: [0, 7.5, -5], color: '#d8efff', intensity: 2.8 },
    { pos: [5, -1.5, -5], color: '#ffbe6b', intensity: 3.2 },
    { pos: [-5, 5.5, -4], color: '#ffd28a', intensity: 3.5 },
    { pos: [0, -6, 0], color: '#395570', intensity: 1.4 },
  ];

  for (const cfg of reflectionConfigs) {
    const col = new THREE.Color(cfg.color).multiplyScalar(cfg.intensity);
    const mat = new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(panelGeo, mat);
    mesh.position.set(...cfg.pos);
    mesh.lookAt(0, 0, 0);
    envScene.add(mesh);
  }

  // Scattered fairy-light pinpoints reflected in every clearcoat bauble
  const dotGeo = new THREE.SphereGeometry(0.18, 8, 8);
  const warmDotMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#fff0c2').multiplyScalar(5.0),
  });
  const iceDotMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#b6ecff').multiplyScalar(3.5),
  });

  for (let i = 0; i < 28; i++) {
    const phi = Math.acos(1 - (2 * (i + 0.5)) / 28);
    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
    const r = 7.2;
    const dot = new THREE.Mesh(dotGeo, i % 3 === 0 ? iceDotMat : warmDotMat);
    dot.position.set(
      r * Math.sin(phi) * Math.cos(theta),
      r * Math.cos(phi),
      r * Math.sin(phi) * Math.sin(theta)
    );
    envScene.add(dot);
  }

  const renderTarget = pmrem.fromScene(envScene, 0.04);

  // Dispose temporary env scene resources
  panelGeo.dispose();
  dotGeo.dispose();
  warmDotMat.dispose();
  iceDotMat.dispose();
  topPanel.geometry.dispose();
  (topPanel.material as THREE.Material).dispose();
  pmrem.dispose();

  return renderTarget.texture;
}
