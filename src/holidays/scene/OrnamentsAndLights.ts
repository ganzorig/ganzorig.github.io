import * as THREE from 'three';
import gsap from 'gsap';
import type { MoodPalette, PerformanceTier, SecretOrnamentId } from '../types';
import {
  type BranchAnchor,
  TREE_BASE_Y,
  TREE_HEIGHT,
  TREE_TOP_Y,
  getTreeRadiusAt,
} from './ChristmasTree';

interface BaubleRecord {
  finishIdx: number;
  instanceIdx: number;
  globalIndex: number;
  position: THREE.Vector3;
  baseScale: number;
  heightNorm: number;
  swayPhase: number;
  swayAngle: number;
  swayVelocity: number;
  rotY: number;
}

interface SpecialtyRecord {
  position: THREE.Vector3;
  scale: number;
  heightNorm: number;
  rotY: number;
  phase: number;
}

interface WishOrnamentRecord {
  group: THREE.Group;
  coreMat: THREE.MeshStandardMaterial;
  swayPhase: number;
  swayEnergy: number;
}

interface SecretOrnamentRecord {
  id: SecretOrnamentId;
  group: THREE.Group;
  medallionMesh: THREE.Mesh;
  haloRing: THREE.Mesh;
  haloMat: THREE.MeshStandardMaterial;
  glowSprite: THREE.Sprite;
  glowMat: THREE.SpriteMaterial;
  medallionTex: THREE.CanvasTexture;
  worldPosition: THREE.Vector3;
  heightNorm: number;
  baseAngle: number;
  accentColor: THREE.Color;
  swayPhase: number;
  swayEnergy: number;
  found: boolean;
}

const FAIRY_VERTEX_SHADER = /* glsl */ `
  attribute float aHeight;
  attribute float aPhase;
  attribute float aSpeed;
  attribute float aSize;
  attribute float aColorGroup;

  uniform float uTime;
  uniform float uBuildProgress;
  uniform float uBlizzard;
  uniform float uPixelRatio;

  varying float vVisible;
  varying float vTwinkle;
  varying float vGroup;

  void main() {
    float waveStart = aHeight * 0.80;
    float prog = clamp((uBuildProgress - waveStart) / 0.14, 0.0, 1.0);
    float pop = smoothstep(0.0, 1.0, prog);

    // Subtle sway in wind
    vec3 pos = position;
    float sway = (0.012 + uBlizzard * 0.055) * pop;
    pos.x += sin(uTime * (1.5 + uBlizzard * 3.8) + aPhase) * sway;
    pos.z += cos(uTime * (1.2 + uBlizzard * 3.2) + aPhase * 1.2) * sway;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float freq = aSpeed * (1.0 + uBlizzard * 2.2);
    float twinkle = 0.56 + 0.44 * sin(uTime * freq + aPhase);
    // Boost shimmer on blizzard gust or initial ignition flash
    float flash = exp(-pow((prog - 0.55) * 4.5, 2.0)) * 0.9 * step(0.01, prog) * step(prog, 0.99);

    vTwinkle = twinkle * (1.0 + uBlizzard * 0.52) + flash;
    vVisible = pop;
    vGroup = aColorGroup;

    float crownTaper = mix(1.0, 0.54, aHeight);
    float sizeScale = pop * crownTaper * (0.82 + 0.28 * vTwinkle);
    gl_PointSize = aSize * sizeScale * uPixelRatio * (15.0 / max(1.0, -mvPos.z));
  }
`;

const FAIRY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uWarm;
  uniform vec3 uSecondary;
  uniform vec3 uAccent;

  varying float vVisible;
  varying float vTwinkle;
  varying float vGroup;

  void main() {
    if (vVisible < 0.01) discard;
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;

    // Crisp pinpoint incandescent bulb filament + tight selective optical aura
    float core = exp(-d * d * 78.0);
    float halo = exp(-d * d * 18.0) * 0.36;
    float intensity = (core * 2.15 + halo) * vTwinkle * vVisible;

    vec3 baseCol = uWarm;
    if (vGroup > 1.5) {
      baseCol = uAccent;
    } else if (vGroup > 0.5) {
      baseCol = uSecondary;
    }

    // White-hot pinpoint center blending to warm-amber/accent halo (HDR > 1.1 triggers crisp selective bloom!)
    vec3 finalCol = mix(baseCol, vec3(1.0, 0.99, 0.96), core * 0.78) * (1.15 + intensity * 1.15);
    float alpha = clamp((core * 1.1 + halo) * vVisible, 0.0, 1.0);
    gl_FragColor = vec4(finalCol, alpha);
  }
`;

function createRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Builds a realistic bauble cap + curved metallic hanging hook sitting above y = 0.
 */
function createCapAndHookGeometry(): THREE.BufferGeometry {
  const capPts = [
    new THREE.Vector2(0.0, 0.92),
    new THREE.Vector2(0.28, 0.92),
    new THREE.Vector2(0.26, 1.12),
    new THREE.Vector2(0.18, 1.18),
    new THREE.Vector2(0.06, 1.22),
    new THREE.Vector2(0.06, 1.38),
    new THREE.Vector2(0.0, 1.4),
  ];
  return new THREE.LatheGeometry(capPts, 10);
}

/**
 * Builds a faceted elongated crystal icicle hanging downward from y = 0.
 */
function createIcicleGeometry(): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.022, -0.02),
    new THREE.Vector2(0.042, -0.09),
    new THREE.Vector2(0.036, -0.18),
    new THREE.Vector2(0.028, -0.29),
    new THREE.Vector2(0.017, -0.41),
    new THREE.Vector2(0.008, -0.52),
    new THREE.Vector2(0.0, -0.62),
  ];
  const geo = new THREE.LatheGeometry(pts, 6); // 6-sided faceted crystal prism
  const pos = geo.attributes.position as THREE.BufferAttribute;
  // Subtle helical crystal fluting twist
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const twist = y * 4.5;
    const c = Math.cos(twist);
    const s = Math.sin(twist);
    pos.setX(i, x * c - z * s);
    pos.setZ(i, x * s + z * c);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a sculpted miniature pinecone with undulating overlapping bract tiers.
 */
function createPineconeGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  const steps = 22;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = -t * 0.28;
    const body = Math.sin(Math.pow(t, 0.85) * Math.PI) * 0.088;
    const scales = 1 + 0.16 * Math.sin(t * Math.PI * 10);
    pts.push(new THREE.Vector2(Math.max(0.002, body * scales), y));
  }
  return new THREE.LatheGeometry(pts, 10);
}

/**
 * Builds a delicate 3D extruded filigree star ornament with an open center.
 */
function createFiligreeStarGeometry(): THREE.BufferGeometry {
  const outer = new THREE.Shape();
  const points = 8;
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const isMajor = i % 4 === 0;
    const r = i % 2 === 0 ? (isMajor ? 0.14 : 0.105) : 0.044;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) outer.moveTo(x, y);
    else outer.lineTo(x, y);
  }
  outer.closePath();

  const hole = new THREE.Path();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const x = Math.cos(a) * 0.028;
    const y = Math.sin(a) * 0.028;
    if (i === 0) hole.moveTo(x, y);
    else hole.lineTo(x, y);
  }
  hole.closePath();
  outer.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: 0.016,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.006,
    bevelThickness: 0.006,
  });
  geo.center();
  return geo;
}

/**
 * Builds an intricate multifaceted 3D crystalline Bethlehem star for the tree topper.
 */
function createMultifacetedStarTopperGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const points = 8;
  const frontApex = new THREE.Vector3(0, 0, 0.16);
  const backApex = new THREE.Vector3(0, 0, -0.16);

  const ringPts: THREE.Vector3[] = [];
  for (let i = 0; i < points * 2; i++) {
    const angle = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2;
    let r = 0.16;
    if (i % 2 === 0) {
      // Cardinal vertical/horizontal major crystalline rays vs diagonal secondary rays
      const rayIdx = i / 2;
      if (rayIdx === 0) r = 0.62; // Tall regal top spire
      else if (rayIdx === 4) r = 0.56; // Long bottom tail
      else if (rayIdx % 2 === 0) r = 0.48; // Left/right major rays
      else r = 0.34; // Diagonal crystal rays
    }
    ringPts.push(new THREE.Vector3(Math.cos(angle) * r, Math.sin(angle) * r, 0));
  }

  const pushTri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  };

  for (let i = 0; i < ringPts.length; i++) {
    const cur = ringPts[i];
    const next = ringPts[(i + 1) % ringPts.length];
    pushTri(frontApex, cur, next);
    pushTri(backApex, next, cur);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

function springPop(x: number): number {
  const t = THREE.MathUtils.clamp(x, 0, 1);
  if (t <= 0.001) return 0;
  if (t >= 0.999) return 1;
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

/**
 * Creates a glowing circular etched-glass medallion texture with a hidden name inside ("Ella" / "Amelia").
 */
function createSecretNameMedallionTexture(name: string, accentHex: string): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Soft translucent luminous disc inside the crystal orb
  const bg = ctx.createRadialGradient(half, half, 12, half, half, half * 0.9);
  bg.addColorStop(0, 'rgba(255, 250, 238, 0.42)');
  bg.addColorStop(0.58, `${accentHex}38`);
  bg.addColorStop(0.88, `${accentHex}16`);
  bg.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(half, half, half * 0.9, 0, Math.PI * 2);
  ctx.fill();

  // Delicate double filigree circle
  ctx.strokeStyle = 'rgba(255, 236, 194, 0.78)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(half, half, half * 0.78, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = `${accentHex}aa`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(half, half, half * 0.7, 0, Math.PI * 2);
  ctx.stroke();

  // Tiny top & bottom star glints
  ctx.fillStyle = '#fff5dc';
  ctx.font = '32px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('✦', half, half - 118);
  ctx.fillText('✦', half, half + 120);

  // Hidden calligraphic name etched in luminous gold-ivory
  ctx.save();
  ctx.shadowColor = accentHex;
  ctx.shadowBlur = 22;
  ctx.fillStyle = '#fffaf0';
  ctx.font = 'italic 600 108px "Fraunces", "Cormorant Garamond", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, half, half + 4);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export class OrnamentsAndLights {
  public readonly group = new THREE.Group();
  public readonly baubleMeshes: THREE.InstancedMesh[] = [];
  public readonly secretOrnamentHitMeshes: THREE.Mesh[] = [];
  public readonly topperWorldPosition = new THREE.Vector3(0, TREE_TOP_Y + 0.32, 0);

  private readonly baubleMaterials: THREE.MeshPhysicalMaterial[] = [];
  private readonly baubleRecords: BaubleRecord[] = [];
  private readonly baubleLookup = new Map<string, BaubleRecord>();
  private readonly capMesh: THREE.InstancedMesh;
  private readonly capMaterial: THREE.MeshStandardMaterial;

  private readonly icicleMesh: THREE.InstancedMesh;
  private readonly icicleMaterial: THREE.MeshPhysicalMaterial;
  private readonly icicleRecords: SpecialtyRecord[] = [];

  private readonly pineconeMesh: THREE.InstancedMesh;
  private readonly pineconeMaterial: THREE.MeshStandardMaterial;
  private readonly pineconeRecords: SpecialtyRecord[] = [];

  private readonly starOrnamentMesh: THREE.InstancedMesh;
  private readonly starOrnamentMaterial: THREE.MeshStandardMaterial;
  private readonly starOrnamentRecords: SpecialtyRecord[] = [];

  private readonly ribbonMesh: THREE.Mesh;
  private readonly ribbonMaterial: THREE.MeshPhysicalMaterial;
  private readonly ribbonTotalIndices: number;

  private readonly garlandBeadMesh: THREE.InstancedMesh;
  private readonly garlandBeadMaterial: THREE.MeshStandardMaterial;
  private readonly garlandBeadPositions: Array<{ pos: THREE.Vector3; heightNorm: number }> = [];

  private readonly fairyPoints: THREE.Points;
  private readonly fairyMaterial: THREE.ShaderMaterial;

  private readonly topperGroup = new THREE.Group();
  private readonly topperStarMesh: THREE.Mesh;
  private readonly topperStarMaterial: THREE.MeshPhysicalMaterial;
  private readonly topperHaloRing: THREE.Mesh;
  private readonly topperGlowSprite: THREE.Sprite;
  private readonly topperGlowMaterial: THREE.SpriteMaterial;
  private readonly topperPointLight: THREE.PointLight;

  private readonly wishGroup = new THREE.Group();
  private readonly wishRecords: WishOrnamentRecord[] = [];
  private readonly wishGeo: THREE.SphereGeometry;
  private readonly wishCapGeo: THREE.BufferGeometry;
  private readonly wishShellMat: THREE.MeshPhysicalMaterial;

  private readonly secretRecords: SecretOrnamentRecord[] = [];
  private readonly secretGlobeGeo: THREE.SphereGeometry;
  private readonly secretGlobeMat: THREE.MeshPhysicalMaterial;
  private readonly secretMedallionGeo: THREE.CircleGeometry;
  private readonly secretHaloGeo: THREE.TorusGeometry;
  private readonly secretHitGeo: THREE.SphereGeometry;
  private readonly secretHitMat: THREE.MeshBasicMaterial;

  private readonly dummy = new THREE.Object3D();
  private readonly tmpVec = new THREE.Vector3();

  constructor(
    anchors: BranchAnchor[],
    palette: MoodPalette,
    glowTexture: THREE.Texture,
    tier: PerformanceTier,
    pixelRatio: number
  ) {
    const rng = createRng(7741225);

    // --- 1. PBR Glass Baubles (5 distinct clearcoat finishes) + Metallic Caps ---
    const baubleGeo = new THREE.SphereGeometry(1, 32, 24);
    const capGeo = createCapAndHookGeometry();

    const targetBaubles = tier === 'high' ? 176 : tier === 'medium' ? 132 : 96;
    const perFinishBuckets: BaubleRecord[][] = [[], [], [], [], []];

    const usableAnchors = anchors.filter((a) => a.heightNorm >= 0.04 && a.heightNorm <= 0.93);
    for (let i = 0; i < targetBaubles; i++) {
      const anchor = usableAnchors[Math.floor(rng() * usableAnchors.length)];
      const finishIdx = i % 5;

      // Hang slightly beneath the outer-to-mid bough tip
      const radialLerp = 0.58 + rng() * 0.42;
      const pos = new THREE.Vector3().lerpVectors(anchor.position, anchor.tipPosition, radialLerp);
      const jitterAngle = (rng() - 0.5) * 0.24;
      const cosJ = Math.cos(jitterAngle);
      const sinJ = Math.sin(jitterAngle);
      const rx = pos.x * cosJ - pos.z * sinJ;
      const rz = pos.x * sinJ + pos.z * cosJ;
      pos.set(rx, pos.y - (0.08 + rng() * 0.08), rz);

      const sizeBase = THREE.MathUtils.lerp(0.118, 0.062, anchor.heightNorm) * (0.82 + rng() * 0.36);

      const rec: BaubleRecord = {
        finishIdx,
        instanceIdx: perFinishBuckets[finishIdx].length,
        globalIndex: i,
        position: pos,
        baseScale: sizeBase,
        heightNorm: THREE.MathUtils.clamp((pos.y - TREE_BASE_Y) / TREE_HEIGHT, 0, 1),
        swayPhase: rng() * Math.PI * 2,
        swayAngle: 0,
        swayVelocity: 0,
        rotY: rng() * Math.PI * 2,
      };
      perFinishBuckets[finishIdx].push(rec);
      this.baubleRecords.push(rec);
    }

    for (let f = 0; f < 5; f++) {
      const spec = palette.baubleFinishes[f];
      const mat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(spec.color),
        metalness: spec.metalness,
        roughness: spec.roughness,
        clearcoat: spec.clearcoat,
        clearcoatRoughness: 0.03,
        reflectivity: 1.0,
        envMapIntensity: 2.35,
      });
      this.baubleMaterials.push(mat);

      const bucket = perFinishBuckets[f];
      const mesh = new THREE.InstancedMesh(baubleGeo, mat, Math.max(1, bucket.length));
      mesh.userData.finishIdx = f;
      mesh.frustumCulled = false;
      this.baubleMeshes.push(mesh);
      this.group.add(mesh);

      bucket.forEach((rec) => {
        this.baubleLookup.set(`${f}:${rec.instanceIdx}`, rec);
      });
    }

    this.capMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ecd08c'),
      metalness: 0.94,
      roughness: 0.2,
      envMapIntensity: 1.8,
    });
    this.capMesh = new THREE.InstancedMesh(capGeo, this.capMaterial, this.baubleRecords.length);
    this.capMesh.frustumCulled = false;
    this.group.add(this.capMesh);

    // --- 2. Specialty Ornaments: Faceted Crystal Icicles ---
    const icicleGeo = createIcicleGeometry();
    this.icicleMaterial = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#dff2ff'),
      metalness: 0.32,
      roughness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      transparent: true,
      opacity: 0.86,
      emissive: new THREE.Color('#8bc8f2'),
      emissiveIntensity: 0.32,
      envMapIntensity: 2.5,
    });

    const icicleCount = tier === 'high' ? 54 : tier === 'medium' ? 40 : 28;
    const outerAnchors = anchors.filter((a) => a.heightNorm >= 0.08 && a.heightNorm <= 0.85);
    for (let i = 0; i < icicleCount; i++) {
      const a = outerAnchors[Math.floor(rng() * outerAnchors.length)];
      const pos = a.tipPosition.clone().multiplyScalar(0.96);
      pos.y -= 0.02;
      this.icicleRecords.push({
        position: pos,
        scale: THREE.MathUtils.lerp(0.88, 0.52, a.heightNorm) * (0.82 + rng() * 0.34),
        heightNorm: a.heightNorm,
        rotY: rng() * Math.PI * 2,
        phase: rng() * Math.PI * 2,
      });
    }
    this.icicleMesh = new THREE.InstancedMesh(icicleGeo, this.icicleMaterial, icicleCount);
    this.icicleMesh.frustumCulled = false;
    this.group.add(this.icicleMesh);

    // --- 3. Specialty Ornaments: Miniature Golden Pinecones ---
    const pineconeGeo = createPineconeGeometry();
    this.pineconeMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#d9a959'),
      metalness: 0.86,
      roughness: 0.28,
      envMapIntensity: 1.7,
    });
    const pineconeCount = tier === 'high' ? 44 : tier === 'medium' ? 32 : 22;
    for (let i = 0; i < pineconeCount; i++) {
      const a = usableAnchors[Math.floor(rng() * usableAnchors.length)];
      const pos = new THREE.Vector3().lerpVectors(a.position, a.tipPosition, 0.72);
      pos.y -= 0.03;
      this.pineconeRecords.push({
        position: pos,
        scale: THREE.MathUtils.lerp(1.05, 0.65, a.heightNorm) * (0.85 + rng() * 0.3),
        heightNorm: a.heightNorm,
        rotY: rng() * Math.PI * 2,
        phase: rng() * Math.PI * 2,
      });
    }
    this.pineconeMesh = new THREE.InstancedMesh(pineconeGeo, this.pineconeMaterial, pineconeCount);
    this.pineconeMesh.frustumCulled = false;
    this.group.add(this.pineconeMesh);

    // --- 4. Specialty Ornaments: Delicate Filigree Stars ---
    const starOrnGeo = createFiligreeStarGeometry();
    this.starOrnamentMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f4dca0'),
      metalness: 0.92,
      roughness: 0.16,
      emissive: new THREE.Color('#a67c32'),
      emissiveIntensity: 0.36,
      envMapIntensity: 2.0,
    });
    const starOrnCount = tier === 'high' ? 36 : tier === 'medium' ? 26 : 18;
    for (let i = 0; i < starOrnCount; i++) {
      const a = usableAnchors[Math.floor(rng() * usableAnchors.length)];
      const pos = a.tipPosition.clone().multiplyScalar(0.99);
      pos.y -= 0.04;
      this.starOrnamentRecords.push({
        position: pos,
        scale: THREE.MathUtils.lerp(1.02, 0.62, a.heightNorm) * (0.82 + rng() * 0.32),
        heightNorm: a.heightNorm,
        rotY: Math.atan2(pos.x, pos.z),
        phase: rng() * Math.PI * 2,
      });
    }
    this.starOrnamentMesh = new THREE.InstancedMesh(
      starOrnGeo,
      this.starOrnamentMaterial,
      starOrnCount
    );
    this.starOrnamentMesh.frustumCulled = false;
    this.group.add(this.starOrnamentMesh);

    // --- 5. Spiraling Luminous Ribbon & Beaded Golden Garland ---
    const ribbonPoints: THREE.Vector3[] = [];
    const ribbonTurns = 5.6;
    const ribbonSteps = 220;
    for (let i = 0; i <= ribbonSteps; i++) {
      const t = i / ribbonSteps;
      const y = TREE_BASE_Y + 0.16 + t * (TREE_HEIGHT - 0.52);
      const angle = t * Math.PI * 2 * ribbonTurns;
      const scallop = Math.abs(Math.sin(t * ribbonTurns * Math.PI * 3.0)) * 0.12 * (1 - t * 0.45);
      const r = getTreeRadiusAt(t) * 0.985 + 0.035;
      ribbonPoints.push(new THREE.Vector3(Math.cos(angle) * r, y - scallop, Math.sin(angle) * r));
    }
    const ribbonCurve = new THREE.CatmullRomCurve3(ribbonPoints);
    const ribbonGeo = new THREE.TubeGeometry(ribbonCurve, 320, 0.023, 12, false);
    this.ribbonTotalIndices = ribbonGeo.index ? ribbonGeo.index.count : 0;

    this.ribbonMaterial = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(palette.ribbonColor),
      emissive: new THREE.Color(palette.ribbonEmissive),
      emissiveIntensity: 0.55,
      metalness: 0.88,
      roughness: 0.16,
      clearcoat: 0.85,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.9,
    });
    this.ribbonMesh = new THREE.Mesh(ribbonGeo, this.ribbonMaterial);
    this.group.add(this.ribbonMesh);

    // Counter-phased golden beaded garland strand
    const beadCount = tier === 'high' ? 420 : tier === 'medium' ? 300 : 200;
    const beadGeo = new THREE.SphereGeometry(0.026, 12, 10);
    this.garlandBeadMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color(palette.garlandColor),
      emissive: new THREE.Color(palette.garlandColor),
      emissiveIntensity: 0.35,
      metalness: 0.94,
      roughness: 0.16,
      envMapIntensity: 1.9,
    });
    const garlandTurns = 6.2;
    for (let i = 0; i < beadCount; i++) {
      const t = i / (beadCount - 1);
      const y = TREE_BASE_Y + 0.22 + t * (TREE_HEIGHT - 0.48);
      const angle = t * Math.PI * 2 * garlandTurns + Math.PI * 0.85;
      const swag = Math.sin(t * garlandTurns * Math.PI * 4.0);
      const sag = Math.abs(swag) * 0.14 * (1 - t * 0.45);
      const r = getTreeRadiusAt(t) * 0.96 + 0.04;
      this.garlandBeadPositions.push({
        pos: new THREE.Vector3(Math.cos(angle) * r, y - sag, Math.sin(angle) * r),
        heightNorm: t,
      });
    }
    this.garlandBeadMesh = new THREE.InstancedMesh(beadGeo, this.garlandBeadMaterial, beadCount);
    this.garlandBeadMesh.frustumCulled = false;
    this.group.add(this.garlandBeadMesh);

    // --- 6. Hundreds of Warm-White & Soft-Amber Fairy Lights (Outer & Deep Interior) ---
    const fairyCount = tier === 'high' ? 620 : tier === 'medium' ? 460 : 320;
    const fairyGeo = new THREE.BufferGeometry();
    const fPos = new Float32Array(fairyCount * 3);
    const fHeight = new Float32Array(fairyCount);
    const fPhase = new Float32Array(fairyCount);
    const fSpeed = new Float32Array(fairyCount);
    const fSize = new Float32Array(fairyCount);
    const fGroup = new Float32Array(fairyCount);

    for (let i = 0; i < fairyCount; i++) {
      // 70% spiraling along outer bough silhouette, 30% woven deep inside the branches for lush core depth
      const isHelix = i < fairyCount * 0.7;
      let t: number;
      let angle: number;
      let r: number;
      let y: number;

      if (isHelix) {
        const strand = i % 2;
        const frac = i / (fairyCount * 0.7);
        t = Math.pow(frac, 0.92) * 0.96 + 0.02;
        angle = t * Math.PI * 2 * 9.5 + strand * Math.PI + (rng() - 0.5) * 0.32;
        r = getTreeRadiusAt(t) * (0.86 + rng() * 0.18);
        y = TREE_BASE_Y + t * TREE_HEIGHT + (rng() - 0.5) * 0.14;
      } else {
        t = Math.pow(rng(), 0.75) * 0.92 + 0.04;
        angle = rng() * Math.PI * 2;
        r = getTreeRadiusAt(t) * (0.34 + rng() * 0.48);
        y = TREE_BASE_Y + t * TREE_HEIGHT;
      }

      fPos[i * 3] = Math.cos(angle) * r;
      fPos[i * 3 + 1] = y;
      fPos[i * 3 + 2] = Math.sin(angle) * r;
      fHeight[i] = t;
      fPhase[i] = rng() * Math.PI * 2;
      fSpeed[i] = 1.6 + rng() * 3.1;
      fSize[i] = isHelix ? 4.4 + rng() * 4.2 : 5.2 + rng() * 3.8;

      const roll = rng();
      fGroup[i] = roll < 0.54 ? 0 : roll < 0.86 ? 1 : 2;
    }

    fairyGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
    fairyGeo.setAttribute('aHeight', new THREE.BufferAttribute(fHeight, 1));
    fairyGeo.setAttribute('aPhase', new THREE.BufferAttribute(fPhase, 1));
    fairyGeo.setAttribute('aSpeed', new THREE.BufferAttribute(fSpeed, 1));
    fairyGeo.setAttribute('aSize', new THREE.BufferAttribute(fSize, 1));
    fairyGeo.setAttribute('aColorGroup', new THREE.BufferAttribute(fGroup, 1));

    this.fairyMaterial = new THREE.ShaderMaterial({
      vertexShader: FAIRY_VERTEX_SHADER,
      fragmentShader: FAIRY_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uBuildProgress: { value: 1 },
        uBlizzard: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uWarm: { value: new THREE.Color(palette.fairyWarm) },
        uSecondary: { value: new THREE.Color(palette.fairySecondary) },
        uAccent: { value: new THREE.Color(palette.fairyAccent) },
      },
    });
    this.fairyPoints = new THREE.Points(fairyGeo, this.fairyMaterial);
    this.group.add(this.fairyPoints);

    // --- 7. Multifaceted 3D Crystalline Star Tree Topper ---
    this.topperGroup.position.copy(this.topperWorldPosition);
    const topperGeo = createMultifacetedStarTopperGeometry();
    this.topperStarMaterial = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(palette.starCore),
      emissive: new THREE.Color(palette.starHalo),
      emissiveIntensity: 1.75,
      metalness: 0.65,
      roughness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 2.4,
    });
    this.topperStarMesh = new THREE.Mesh(topperGeo, this.topperStarMaterial);
    this.topperGroup.add(this.topperStarMesh);

    // Delicate golden filigree halo ring framing the star topper
    const haloRingGeo = new THREE.TorusGeometry(0.46, 0.011, 10, 48);
    const haloRingMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f7df9c'),
      emissive: new THREE.Color(palette.starHalo),
      emissiveIntensity: 0.9,
      metalness: 0.94,
      roughness: 0.14,
    });
    this.topperHaloRing = new THREE.Mesh(haloRingGeo, haloRingMat);
    this.topperGroup.add(this.topperHaloRing);

    // Volumetric soft halo sprite behind the star
    this.topperGlowMaterial = new THREE.SpriteMaterial({
      map: glowTexture,
      color: new THREE.Color(palette.starHalo),
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.topperGlowSprite = new THREE.Sprite(this.topperGlowMaterial);
    this.topperGlowSprite.scale.set(2.5, 2.5, 1);
    this.topperGroup.add(this.topperGlowSprite);

    this.topperPointLight = new THREE.PointLight(palette.starHalo, 2.8, 7.5, 1.8);
    this.topperGroup.add(this.topperPointLight);
    this.group.add(this.topperGroup);

    // --- 8. User-Hung Wish Ornaments Container ---
    this.wishGeo = new THREE.SphereGeometry(0.115, 20, 16);
    this.wishCapGeo = createCapAndHookGeometry();
    this.wishShellMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#ffffff'),
      metalness: 0.18,
      roughness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      transparent: true,
      opacity: 0.55,
      envMapIntensity: 2.4,
    });
    this.group.add(this.wishGroup);

    // --- 9. Hidden Heirloom Crystal Ornaments ("Ella" & "Amelia") ---
    this.secretGlobeGeo = new THREE.SphereGeometry(0.155, 32, 24);
    this.secretGlobeMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#fff9f0'),
      metalness: 0.14,
      roughness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      envMapIntensity: 2.6,
    });
    this.secretMedallionGeo = new THREE.CircleGeometry(0.128, 32);
    this.secretHaloGeo = new THREE.TorusGeometry(0.192, 0.0085, 12, 42);
    this.secretHitGeo = new THREE.SphereGeometry(0.25, 14, 12);
    this.secretHitMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
    });

    const secretConfigs: Array<{
      id: SecretOrnamentId;
      name: string;
      accentHex: string;
      heightNorm: number;
      angle: number;
    }> = [
      // Ella: front-left mid-lower outer bough (glints subtly from hero framing)
      { id: 'ella', name: 'Ella', accentHex: '#f4b6c2', heightNorm: 0.35, angle: Math.PI * 0.68 },
      // Amelia: right-side mid-upper outer bough (rewards orbiting & close inspection)
      { id: 'amelia', name: 'Amelia', accentHex: '#9ee6f5', heightNorm: 0.52, angle: Math.PI * 0.16 },
    ];

    for (const cfg of secretConfigs) {
      const y = TREE_BASE_Y + cfg.heightNorm * TREE_HEIGHT;
      const r = getTreeRadiusAt(cfg.heightNorm) * 1.04;
      const worldPosition = new THREE.Vector3(
        Math.cos(cfg.angle) * r,
        y,
        Math.sin(cfg.angle) * r
      );

      const holder = new THREE.Group();
      holder.position.copy(worldPosition);
      holder.scale.setScalar(0.0001);

      // Etched glowing name medallion suspended inside the crystal globe
      const medallionTex = createSecretNameMedallionTexture(cfg.name, cfg.accentHex);
      const medallionMat = new THREE.MeshBasicMaterial({
        map: medallionTex,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const medallionMesh = new THREE.Mesh(this.secretMedallionGeo, medallionMat);
      medallionMesh.rotation.y = Math.atan2(worldPosition.x, worldPosition.z);
      holder.add(medallionMesh);

      // Clearcoat outer crystal sphere
      const globe = new THREE.Mesh(this.secretGlobeGeo, this.secretGlobeMat);
      holder.add(globe);

      // Rotating golden filigree ring orbiting the heirloom locket
      const accentColor = new THREE.Color(cfg.accentHex);
      const haloMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#f7e2ad'),
        emissive: accentColor.clone(),
        emissiveIntensity: 0.95,
        metalness: 0.94,
        roughness: 0.14,
        envMapIntensity: 2.1,
      });
      const haloRing = new THREE.Mesh(this.secretHaloGeo, haloMat);
      haloRing.rotation.x = 0.42;
      holder.add(haloRing);

      // Metallic crown cap + hanging hook
      const cap = new THREE.Mesh(this.wishCapGeo, this.capMaterial);
      cap.scale.setScalar(0.155);
      holder.add(cap);

      // Subtle inner magical glow sprite
      const glowMat = new THREE.SpriteMaterial({
        map: glowTexture,
        color: accentColor.clone(),
        transparent: true,
        opacity: 0.46,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const glowSprite = new THREE.Sprite(glowMat);
      glowSprite.scale.set(0.62, 0.62, 1);
      holder.add(glowSprite);

      // Generous invisible raycast hit sphere for effortless desktop/touch clicking
      const hitMesh = new THREE.Mesh(this.secretHitGeo, this.secretHitMat);
      hitMesh.userData.secretId = cfg.id;
      holder.add(hitMesh);
      this.secretOrnamentHitMeshes.push(hitMesh);

      this.group.add(holder);

      this.secretRecords.push({
        id: cfg.id,
        group: holder,
        medallionMesh,
        haloRing,
        haloMat,
        glowSprite,
        glowMat,
        medallionTex,
        worldPosition,
        heightNorm: cfg.heightNorm,
        baseAngle: Math.atan2(worldPosition.x, worldPosition.z),
        accentColor,
        swayPhase: cfg.id === 'ella' ? 0.6 : 3.2,
        swayEnergy: 0,
        found: false,
      });
    }
  }

  /**
   * Triggers a gentle magical sway when hovering over Ella's or Amelia's hidden ornament.
   */
  public triggerSecretHover(id: SecretOrnamentId): void {
    const rec = this.secretRecords.find((r) => r.id === id);
    if (!rec) return;
    rec.swayEnergy = Math.min(1.2, rec.swayEnergy + 0.85);
  }

  /**
   * Marks Ella's or Amelia's hidden ornament as discovered with a celebratory pulse and returns its 3D location.
   */
  public revealSecretOrnament(
    id: SecretOrnamentId
  ): { position: THREE.Vector3; accent: THREE.Color } | null {
    const rec = this.secretRecords.find((r) => r.id === id);
    if (!rec) return null;
    rec.found = true;
    rec.swayEnergy = 1.4;
    gsap.fromTo(
      rec.group.scale,
      { x: 1.32, y: 1.32, z: 1.32 },
      { x: 1.08, y: 1.08, z: 1.08, duration: 0.9, ease: 'elastic.out(1.1, 0.4)' }
    );
    return {
      position: rec.worldPosition.clone(),
      accent: rec.accentColor.clone(),
    };
  }

  /**
   * Triggers a realistic jingle/pendulum sway on a hovered bauble.
   */
  public triggerBaubleSway(finishIdx: number, instanceIdx: number): number | null {
    const rec = this.baubleLookup.get(`${finishIdx}:${instanceIdx}`);
    if (!rec) return null;
    const impulse = (Math.random() > 0.5 ? 1 : -1) * (4.6 + Math.random() * 2.4);
    rec.swayVelocity = THREE.MathUtils.clamp(rec.swayVelocity + impulse, -9, 9);
    return rec.globalIndex;
  }

  /**
   * Hangs a brand-new glowing custom wish ornament at the exact 3D branch point clicked by the visitor.
   */
  public addWishOrnament(worldPoint: THREE.Vector3, glowColor: THREE.Color): number {
    const holder = new THREE.Group();
    // Hang slightly below the clicked branch touch point
    holder.position.copy(worldPoint);
    holder.scale.setScalar(0.001);

    // Inner incandescent crystal wish core (triggers soft selective bloom!)
    const coreMat = new THREE.MeshStandardMaterial({
      color: glowColor.clone().lerp(new THREE.Color('#ffffff'), 0.5),
      emissive: glowColor.clone(),
      emissiveIntensity: 2.3,
      roughness: 0.15,
      metalness: 0.25,
    });
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.068, 1), coreMat);
    core.position.y = -0.11;
    holder.add(core);

    // Outer clearcoat glass sphere
    const shell = new THREE.Mesh(this.wishGeo, this.wishShellMat);
    shell.position.y = -0.11;
    holder.add(shell);

    // Metallic cap + hook connecting to branch
    const cap = new THREE.Mesh(this.wishCapGeo, this.capMaterial);
    cap.scale.setScalar(0.11);
    cap.position.y = -0.11;
    holder.add(cap);

    this.wishGroup.add(holder);

    const record: WishOrnamentRecord = {
      group: holder,
      coreMat,
      swayPhase: Math.random() * Math.PI * 2,
      swayEnergy: 1.0,
    };
    this.wishRecords.push(record);

    gsap.to(holder.scale, {
      x: 1,
      y: 1,
      z: 1,
      duration: 0.85,
      ease: 'elastic.out(1.15, 0.42)',
    });

    return this.wishRecords.length;
  }

  public clearWishOrnaments(): void {
    for (const rec of this.wishRecords) {
      rec.coreMat.dispose();
      this.wishGroup.remove(rec.group);
    }
    this.wishRecords.length = 0;
  }

  public applyPaletteValues(colors: {
    baubleColors: THREE.Color[];
    fairyWarm: THREE.Color;
    fairySecondary: THREE.Color;
    fairyAccent: THREE.Color;
    garlandColor: THREE.Color;
    ribbonColor: THREE.Color;
    ribbonEmissive: THREE.Color;
    starCore: THREE.Color;
    starHalo: THREE.Color;
  }): void {
    for (let i = 0; i < this.baubleMaterials.length; i++) {
      if (colors.baubleColors[i]) {
        this.baubleMaterials[i].color.copy(colors.baubleColors[i]);
      }
    }
    this.fairyMaterial.uniforms.uWarm.value.copy(colors.fairyWarm);
    this.fairyMaterial.uniforms.uSecondary.value.copy(colors.fairySecondary);
    this.fairyMaterial.uniforms.uAccent.value.copy(colors.fairyAccent);
    this.garlandBeadMaterial.color.copy(colors.garlandColor);
    this.garlandBeadMaterial.emissive.copy(colors.garlandColor);
    this.ribbonMaterial.color.copy(colors.ribbonColor);
    this.ribbonMaterial.emissive.copy(colors.ribbonEmissive);
    this.topperStarMaterial.color.copy(colors.starCore);
    this.topperStarMaterial.emissive.copy(colors.starHalo);
    this.topperGlowMaterial.color.copy(colors.starHalo);
    this.topperPointLight.color.copy(colors.starHalo);
  }

  public update(
    elapsed: number,
    dt: number,
    buildProgress: number,
    starIgnite: number,
    blizzard: number,
    pixelRatio: number
  ): void {
    const safeDt = Math.min(dt, 0.05);

    // 1. Update baubles + caps with rising-wave spring pop-in & pendulum sway physics
    const windBase = 0.045 + blizzard * 0.24;
    for (let i = 0; i < this.baubleRecords.length; i++) {
      const rec = this.baubleRecords[i];
      const waveStart = rec.heightNorm * 0.78 + 0.04;
      const localProg = THREE.MathUtils.clamp((buildProgress - waveStart) / 0.16, 0, 1);
      const scalePop = springPop(localProg);

      // Spring-damped pendulum physics for interactive hover jingle + intro settle
      const springForce = -24.0 * rec.swayAngle - 3.6 * rec.swayVelocity;
      rec.swayVelocity += springForce * safeDt;
      rec.swayAngle += rec.swayVelocity * safeDt;

      const ambientSwing = Math.sin(elapsed * (1.8 + blizzard * 3.8) + rec.swayPhase) * windBase;
      const introSwing = (1 - localProg) * 0.45 * Math.sin(rec.swayPhase);
      const totalSwing = (ambientSwing + rec.swayAngle + introSwing) * Math.min(1, localProg * 1.4);

      const finalScale = Math.max(0.0001, rec.baseScale * scalePop);

      // Pivot slightly above sphere so bauble swings naturally from its hook
      const pivotOffset = finalScale * 1.15;
      this.dummy.position.set(
        rec.position.x + Math.sin(totalSwing) * pivotOffset,
        rec.position.y + (1 - Math.cos(totalSwing)) * pivotOffset * 0.4,
        rec.position.z
      );
      this.dummy.rotation.set(totalSwing * 0.45, rec.rotY, totalSwing);
      this.dummy.scale.setScalar(finalScale);
      this.dummy.updateMatrix();

      this.baubleMeshes[rec.finishIdx].setMatrixAt(rec.instanceIdx, this.dummy.matrix);
      this.capMesh.setMatrixAt(i, this.dummy.matrix);
    }

    for (const m of this.baubleMeshes) {
      m.instanceMatrix.needsUpdate = true;
    }
    this.capMesh.instanceMatrix.needsUpdate = true;

    // 2. Specialty ornaments: icicles, pinecones, filigree stars
    for (let i = 0; i < this.icicleRecords.length; i++) {
      const rec = this.icicleRecords[i];
      const localProg = THREE.MathUtils.clamp((buildProgress - (rec.heightNorm * 0.78 + 0.06)) / 0.16, 0, 1);
      const s = Math.max(0.0001, rec.scale * springPop(localProg));
      const sway = Math.sin(elapsed * (1.5 + blizzard * 3.5) + rec.phase) * (0.04 + blizzard * 0.18);
      this.dummy.position.copy(rec.position);
      this.dummy.rotation.set(sway * 0.6, rec.rotY + elapsed * 0.25, sway);
      this.dummy.scale.setScalar(s);
      this.dummy.updateMatrix();
      this.icicleMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.icicleMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < this.pineconeRecords.length; i++) {
      const rec = this.pineconeRecords[i];
      const localProg = THREE.MathUtils.clamp((buildProgress - (rec.heightNorm * 0.78 + 0.05)) / 0.16, 0, 1);
      const s = Math.max(0.0001, rec.scale * springPop(localProg));
      const sway = Math.sin(elapsed * (1.6 + blizzard * 3.0) + rec.phase) * (0.04 + blizzard * 0.16);
      this.dummy.position.copy(rec.position);
      this.dummy.rotation.set(0.12 + sway * 0.5, rec.rotY, sway);
      this.dummy.scale.setScalar(s);
      this.dummy.updateMatrix();
      this.pineconeMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.pineconeMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < this.starOrnamentRecords.length; i++) {
      const rec = this.starOrnamentRecords[i];
      const localProg = THREE.MathUtils.clamp((buildProgress - (rec.heightNorm * 0.78 + 0.07)) / 0.16, 0, 1);
      const s = Math.max(0.0001, rec.scale * springPop(localProg));
      this.dummy.position.copy(rec.position);
      this.dummy.rotation.set(0, rec.rotY + Math.sin(elapsed * 0.9 + rec.phase) * 0.35, 0);
      this.dummy.scale.setScalar(s);
      this.dummy.updateMatrix();
      this.starOrnamentMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.starOrnamentMesh.instanceMatrix.needsUpdate = true;

    // 3. Spiraling ribbon & beaded garland trace upward concurrently with the build wave
    const ribbonProg = THREE.MathUtils.clamp((buildProgress - 0.04) / 0.86, 0, 1);
    this.ribbonMesh.geometry.setDrawRange(0, Math.floor(this.ribbonTotalIndices * ribbonProg));

    for (let i = 0; i < this.garlandBeadPositions.length; i++) {
      const bead = this.garlandBeadPositions[i];
      const localProg = THREE.MathUtils.clamp((buildProgress - (bead.heightNorm * 0.82 + 0.03)) / 0.1, 0, 1);
      const s = Math.max(0.0001, springPop(localProg));
      const pulse = 1 + 0.12 * Math.sin(elapsed * 2.4 + i * 0.35);
      this.dummy.position.copy(bead.pos);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(s * pulse);
      this.dummy.updateMatrix();
      this.garlandBeadMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.garlandBeadMesh.instanceMatrix.needsUpdate = true;

    // 4. Fairy lights uniforms
    this.fairyMaterial.uniforms.uTime.value = elapsed;
    this.fairyMaterial.uniforms.uBuildProgress.value = buildProgress;
    this.fairyMaterial.uniforms.uBlizzard.value = blizzard;
    this.fairyMaterial.uniforms.uPixelRatio.value = pixelRatio;

    // 5. Tree Topper Star ignition, gentle celestial rotation, and pulsing volumetric halo
    const starScale = Math.max(0.0001, springPop(starIgnite));
    this.topperGroup.scale.setScalar(starScale);
    this.topperStarMesh.rotation.y = elapsed * 0.36;
    this.topperHaloRing.rotation.y = -elapsed * 0.28;
    this.topperHaloRing.rotation.x = Math.sin(elapsed * 0.65) * 0.22;

    const haloPulse = 1 + 0.07 * Math.sin(elapsed * 2.2) + blizzard * 0.22;
    const igniteFlash = Math.exp(-Math.pow((starIgnite - 0.52) * 3.8, 2)) * 1.45;
    this.topperStarMaterial.emissiveIntensity = (1.75 + igniteFlash * 1.9) * starIgnite;
    this.topperGlowMaterial.opacity = THREE.MathUtils.clamp(
      (0.54 + igniteFlash * 0.42) * starIgnite,
      0,
      0.95
    );
    const haloSize = (1.92 + igniteFlash * 1.55) * haloPulse;
    this.topperGlowSprite.scale.set(haloSize, haloSize, 1);
    this.topperPointLight.intensity = (2.6 + igniteFlash * 3.4 + blizzard * 0.9) * starIgnite;

    // 6. User-hung wish ornaments gentle sway & warm heartbeat pulse
    for (const rec of this.wishRecords) {
      rec.swayEnergy = Math.max(0, rec.swayEnergy - safeDt * 0.35);
      const swing =
        Math.sin(elapsed * (2.6 + blizzard * 3.0) + rec.swayPhase) *
        (0.06 + rec.swayEnergy * 0.24 + blizzard * 0.22);
      rec.group.rotation.z = swing;
      rec.group.rotation.x = swing * 0.45;
      rec.coreMat.emissiveIntensity = 2.0 + 0.45 * Math.sin(elapsed * 3.2 + rec.swayPhase);
    }

    // 7. Hidden Ella & Amelia heirloom ornaments rising pop-in, delicate rotation & shimmer
    for (const rec of this.secretRecords) {
      const waveStart = rec.heightNorm * 0.78 + 0.06;
      const localProg = THREE.MathUtils.clamp((buildProgress - waveStart) / 0.16, 0, 1);
      const pop = springPop(localProg);
      const targetBase = rec.found ? 1.08 : 1.0;
      if (localProg < 0.999) {
        rec.group.scale.setScalar(Math.max(0.0001, pop * targetBase));
      } else if (!rec.found) {
        rec.group.scale.setScalar(1.0);
      }

      rec.swayEnergy = Math.max(0, rec.swayEnergy - safeDt * 0.45);
      const swing =
        Math.sin(elapsed * (2.2 + blizzard * 3.2) + rec.swayPhase) *
        (0.05 + rec.swayEnergy * 0.22 + blizzard * 0.2);
      rec.group.rotation.z = swing;
      rec.group.rotation.x = swing * 0.4;

      // Medallion gently turns around its outward angle so the etched name catches the eye
      rec.medallionMesh.rotation.y =
        rec.baseAngle + Math.sin(elapsed * 0.65 + rec.swayPhase) * 0.42;
      rec.haloRing.rotation.y = elapsed * (rec.found ? 0.9 : 0.45);
      rec.haloRing.rotation.z = Math.sin(elapsed * 0.8 + rec.swayPhase) * 0.25;

      const shimmer = 0.5 + 0.5 * Math.sin(elapsed * 2.8 + rec.swayPhase);
      rec.haloMat.emissiveIntensity = (rec.found ? 1.65 : 0.9) + shimmer * 0.45;
      rec.glowMat.opacity = (rec.found ? 0.72 : 0.42) + shimmer * 0.16;
      const glowScale = (rec.found ? 0.78 : 0.6) + shimmer * 0.1;
      rec.glowSprite.scale.set(glowScale, glowScale, 1);
    }

    // Keep tmpVec referenced cleanly if needed later
    this.tmpVec.set(0, 0, 0);
  }

  public dispose(): void {
    this.baubleMeshes.forEach((m) => m.geometry.dispose());
    this.baubleMaterials.forEach((m) => m.dispose());
    this.capMesh.geometry.dispose();
    this.capMaterial.dispose();
    this.icicleMesh.geometry.dispose();
    this.icicleMaterial.dispose();
    this.pineconeMesh.geometry.dispose();
    this.pineconeMaterial.dispose();
    this.starOrnamentMesh.geometry.dispose();
    this.starOrnamentMaterial.dispose();
    this.ribbonMesh.geometry.dispose();
    this.ribbonMaterial.dispose();
    this.garlandBeadMesh.geometry.dispose();
    this.garlandBeadMaterial.dispose();
    this.fairyPoints.geometry.dispose();
    this.fairyMaterial.dispose();
    this.topperStarMesh.geometry.dispose();
    this.topperStarMaterial.dispose();
    this.topperHaloRing.geometry.dispose();
    (this.topperHaloRing.material as THREE.Material).dispose();
    this.topperGlowMaterial.dispose();
    this.wishGeo.dispose();
    this.wishCapGeo.dispose();
    this.wishShellMat.dispose();
    this.clearWishOrnaments();

    this.secretGlobeGeo.dispose();
    this.secretGlobeMat.dispose();
    this.secretMedallionGeo.dispose();
    this.secretHaloGeo.dispose();
    this.secretHitGeo.dispose();
    this.secretHitMat.dispose();
    for (const rec of this.secretRecords) {
      rec.medallionTex.dispose();
      (rec.medallionMesh.material as THREE.Material).dispose();
      rec.haloMat.dispose();
      rec.glowMat.dispose();
    }
  }
}
