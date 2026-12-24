import * as THREE from 'three';
import type { MoodPalette, PerformanceTier } from '../types';

const SNOW_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aSeed;     // x: fallSpeed, y: phase, z: rotSpeed
  attribute float aSize;
  attribute float aVariant; // 0, 1, 2, 3 (2x2 atlas)

  uniform float uTime;
  uniform float uSnowBoost;
  uniform float uBlizzard;
  uniform float uSwirlAngle;
  uniform float uPixelRatio;

  varying float vVariant;
  varying float vRot;
  varying float vTilt;
  varying float vAlpha;
  varying float vSparkle;

  void main() {
    vec3 p = position;

    // Continuous vertical looping snowfall within y in [0.1, 14.5]
    float fallRate = aSeed.x * (0.65 + uSnowBoost * 0.55 + uBlizzard * 0.75);
    float ySpan = 14.4;
    p.y = mod(p.y - uTime * fallRate, ySpan) + 0.1;

    // Gentle organic floating drift when calm
    float drift = 0.32 + uSnowBoost * 0.28;
    p.x += sin(uTime * 0.52 + aSeed.y + p.y * 0.35) * drift;
    p.z += cos(uTime * 0.44 + aSeed.y * 1.3 + p.y * 0.28) * drift;

    // Blizzard Swirl / Snow Globe Vortex: bends snow into a luminous spiral around the tree!
    float r = length(p.xz);
    float theta = atan(p.z, p.x);

    // Subtle helical wrap even in gentle snow, dramatically intensified during blizzard gust
    float vortexSpin = uSwirlAngle * (1.8 / (0.65 + r * 0.24)) + uBlizzard * (p.y * 0.42);
    float newTheta = theta + vortexSpin;

    // Pull outer flakes slightly closer into a magical luminous funnel during blizzard
    float pullIn = mix(1.0, 0.72 + 0.28 * sin(p.y * 0.45 + aSeed.y), uBlizzard * 0.65);
    float newR = max(0.8, r * pullIn);
    p.x = cos(newTheta) * newR;
    p.z = sin(newTheta) * newR;

    // Upward helical gust lift on inner flakes during blizzard
    p.y += uBlizzard * sin(newTheta * 2.0 + uTime * 2.5) * 0.35;

    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float depth = max(1.0, -mvPos.z);
    gl_PointSize = aSize * uPixelRatio * (26.0 / depth);
    gl_PointSize = clamp(gl_PointSize, 2.0, 74.0);

    vVariant = aVariant;
    vRot = uTime * aSeed.z * (1.0 + uBlizzard * 2.8) + aSeed.y;
    // Simulated 3D tumbling perspective foreshortening
    vTilt = 0.48 + 0.52 * abs(cos(uTime * (0.9 + abs(aSeed.z) * 0.7) + aSeed.y));

    float fadeGround = smoothstep(0.12, 1.1, p.y);
    float fadeTop = 1.0 - smoothstep(12.2, 14.4, p.y);
    float fadeNear = smoothstep(1.2, 3.0, depth);
    float fadeFar = 1.0 - smoothstep(18.0, 29.0, depth);

    vAlpha = fadeGround * fadeTop * fadeNear * fadeFar * (0.42 + 0.58 * uSnowBoost);
    vSparkle = 0.75 + 0.25 * sin(uTime * 3.0 + aSeed.y * 4.0) + uBlizzard * 0.35;
  }
`;

const SNOW_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uAtlas;
  uniform vec3 uTint;

  varying float vVariant;
  varying float vRot;
  varying float vTilt;
  varying float vAlpha;
  varying float vSparkle;

  void main() {
    // Rotate & apply 3D tumble foreshortening around sprite center
    vec2 centered = gl_PointCoord - 0.5;
    float c = cos(vRot);
    float s = sin(vRot);
    vec2 rotUv = vec2(
      centered.x * c - centered.y * s,
      (centered.x * s + centered.y * c) / max(0.35, vTilt)
    );

    if (abs(rotUv.x) > 0.5 || abs(rotUv.y) > 0.5) discard;

    // Select one of the 4 dendritic crystal variants from 2x2 atlas
    float idx = floor(vVariant + 0.5);
    vec2 cell = vec2(mod(idx, 2.0), floor(idx * 0.5));
    vec2 atlasUv = (rotUv + 0.5) * 0.5 + cell * 0.5;

    vec4 tex = texture2D(uAtlas, atlasUv);
    float alpha = tex.a * vAlpha;
    if (alpha < 0.015) discard;

    vec3 col = mix(uTint, vec3(1.0), 0.55) * (0.95 + vSparkle * 0.32);
    gl_FragColor = vec4(col, alpha);
  }
`;

const BOKEH_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aSeed;
  attribute float aSize;

  uniform float uTime;
  uniform float uSnowBoost;
  uniform float uBlizzard;
  uniform float uSwirlAngle;
  uniform float uPixelRatio;

  varying float vAlpha;

  void main() {
    vec3 p = position;
    float fallRate = aSeed.x * (0.55 + uSnowBoost * 0.4 + uBlizzard * 0.65);
    p.y = mod(p.y - uTime * fallRate, 13.0) + 0.3;

    float r = length(p.xz);
    float theta = atan(p.z, p.x) + uSwirlAngle * (1.2 / (0.8 + r * 0.2));
    p.x = cos(theta) * r + sin(uTime * 0.4 + aSeed.y) * 0.45;
    p.z = sin(theta) * r + cos(uTime * 0.35 + aSeed.y) * 0.45;

    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float depth = max(1.0, -mvPos.z);
    // Delicate depth-of-field foreground bokeh without hazing the tree or typography
    float nearBoost = smoothstep(8.5, 2.4, depth);
    gl_PointSize = aSize * (0.85 + nearBoost * 0.95) * uPixelRatio * (22.0 / depth);
    gl_PointSize = clamp(gl_PointSize, 4.0, 66.0);

    float fadeNear = smoothstep(1.2, 2.8, depth);
    float fadeFar = 1.0 - smoothstep(10.0, 16.5, depth);
    vAlpha = fadeNear * fadeFar * (0.07 + nearBoost * 0.14) * (0.4 + uSnowBoost * 0.6);
  }
`;

const BOKEH_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uGlow;
  uniform vec3 uColor;
  varying float vAlpha;

  void main() {
    vec4 tex = texture2D(uGlow, gl_PointCoord);
    float a = tex.a * vAlpha;
    if (a < 0.008) discard;
    gl_FragColor = vec4(uColor, a);
  }
`;

const DYNAMIC_PARTICLE_VERTEX = /* glsl */ `
  attribute float aLife;
  attribute float aSize;
  attribute vec3 aColor;

  uniform float uPixelRatio;

  varying float vLife;
  varying vec3 vColor;

  void main() {
    vLife = aLife;
    vColor = aColor;
    if (aLife <= 0.001) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      return;
    }
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;
    float depth = max(1.0, -mvPos.z);
    float env = sin(clamp(aLife, 0.0, 1.0) * 3.14159);
    gl_PointSize = aSize * env * uPixelRatio * (24.0 / depth);
  }
`;

const DYNAMIC_PARTICLE_FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  varying float vLife;
  varying vec3 vColor;

  void main() {
    if (vLife <= 0.001) discard;
    vec4 tex = texture2D(uMap, gl_PointCoord);
    float env = smoothstep(0.0, 0.22, vLife) * smoothstep(1.0, 0.72, vLife);
    float a = tex.a * env;
    if (a < 0.01) discard;
    // HDR > 1.0 so cursor stardust & wish bursts catch subtle selective bloom
    gl_FragColor = vec4(vColor * 1.55, a);
  }
`;

interface DynamicParticleSlot {
  active: boolean;
  age: number;
  maxAge: number;
  vx: number;
  vy: number;
  vz: number;
}

export class SnowAndAtmosphere {
  public readonly group = new THREE.Group();
  public readonly cursorLight: THREE.PointLight;

  private readonly snowPoints: THREE.Points;
  private readonly snowMaterial: THREE.ShaderMaterial;
  private readonly bokehPoints: THREE.Points;
  private readonly bokehMaterial: THREE.ShaderMaterial;

  private readonly burstCapacity = 340;
  private readonly burstGeo: THREE.BufferGeometry;
  private readonly burstMat: THREE.ShaderMaterial;
  private readonly burstPoints: THREE.Points;
  private readonly burstPositions: Float32Array;
  private readonly burstLives: Float32Array;
  private readonly burstSizes: Float32Array;
  private readonly burstColors: Float32Array;
  private readonly burstSlots: DynamicParticleSlot[] = [];
  private burstCursor = 0;

  private readonly trailCapacity = 150;
  private readonly trailGeo: THREE.BufferGeometry;
  private readonly trailMat: THREE.ShaderMaterial;
  private readonly trailPoints: THREE.Points;
  private readonly trailPositions: Float32Array;
  private readonly trailLives: Float32Array;
  private readonly trailSizes: Float32Array;
  private readonly trailColors: Float32Array;
  private readonly trailSlots: DynamicParticleSlot[] = [];
  private trailCursor = 0;

  private stardustPrimary = new THREE.Color();
  private stardustSecondary = new THREE.Color();
  private swirlAngle = 0;

  constructor(
    palette: MoodPalette,
    snowflakeAtlas: THREE.Texture,
    glowTexture: THREE.Texture,
    sparkleTexture: THREE.Texture,
    tier: PerformanceTier,
    pixelRatio: number
  ) {
    this.stardustPrimary.set(palette.stardustPrimary);
    this.stardustSecondary.set(palette.stardustSecondary);

    // --- 1. Multi-layered 3D Tumbling Dendritic Snowflakes ---
    const snowCount = tier === 'high' ? 1150 : tier === 'medium' ? 760 : 440;
    const snowGeo = new THREE.BufferGeometry();
    const sPos = new Float32Array(snowCount * 3);
    const sSeed = new Float32Array(snowCount * 3);
    const sSize = new Float32Array(snowCount);
    const sVariant = new Float32Array(snowCount);

    for (let i = 0; i < snowCount; i++) {
      const r = 0.8 + Math.pow(Math.random(), 0.68) * 14.5;
      const a = Math.random() * Math.PI * 2;
      sPos[i * 3] = Math.cos(a) * r;
      sPos[i * 3 + 1] = Math.random() * 14.4;
      sPos[i * 3 + 2] = Math.sin(a) * r;

      sSeed[i * 3] = 0.42 + Math.random() * 0.78;
      sSeed[i * 3 + 1] = Math.random() * Math.PI * 2;
      sSeed[i * 3 + 2] = (Math.random() - 0.5) * 2.2;

      sSize[i] = 4.6 + Math.random() * 9.2;
      sVariant[i] = Math.floor(Math.random() * 4);
    }

    snowGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    snowGeo.setAttribute('aSeed', new THREE.BufferAttribute(sSeed, 3));
    snowGeo.setAttribute('aSize', new THREE.BufferAttribute(sSize, 1));
    snowGeo.setAttribute('aVariant', new THREE.BufferAttribute(sVariant, 1));

    this.snowMaterial = new THREE.ShaderMaterial({
      vertexShader: SNOW_VERTEX_SHADER,
      fragmentShader: SNOW_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uSnowBoost: { value: 0.4 },
        uBlizzard: { value: 0 },
        uSwirlAngle: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uAtlas: { value: snowflakeAtlas },
        uTint: { value: new THREE.Color(palette.snowGlintColor) },
      },
    });
    this.snowPoints = new THREE.Points(snowGeo, this.snowMaterial);
    this.snowPoints.frustumCulled = false;
    this.group.add(this.snowPoints);

    // --- 2. Foreground Depth-of-Field Bokeh Snowflakes ---
    const bokehCount = tier === 'high' ? 110 : tier === 'medium' ? 72 : 42;
    const bokehGeo = new THREE.BufferGeometry();
    const bPos = new Float32Array(bokehCount * 3);
    const bSeed = new Float32Array(bokehCount * 3);
    const bSize = new Float32Array(bokehCount);

    for (let i = 0; i < bokehCount; i++) {
      const r = 2.8 + Math.random() * 10.5;
      const a = Math.random() * Math.PI * 2;
      bPos[i * 3] = Math.cos(a) * r;
      bPos[i * 3 + 1] = Math.random() * 13.0;
      bPos[i * 3 + 2] = Math.sin(a) * r;
      bSeed[i * 3] = 0.32 + Math.random() * 0.52;
      bSeed[i * 3 + 1] = Math.random() * Math.PI * 2;
      bSeed[i * 3 + 2] = 0;
      bSize[i] = 14 + Math.random() * 18;
    }
    bokehGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
    bokehGeo.setAttribute('aSeed', new THREE.BufferAttribute(bSeed, 3));
    bokehGeo.setAttribute('aSize', new THREE.BufferAttribute(bSize, 1));

    this.bokehMaterial = new THREE.ShaderMaterial({
      vertexShader: BOKEH_VERTEX_SHADER,
      fragmentShader: BOKEH_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uSnowBoost: { value: 0.4 },
        uBlizzard: { value: 0 },
        uSwirlAngle: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uGlow: { value: glowTexture },
        uColor: { value: new THREE.Color('#d8ecff') },
      },
    });
    this.bokehPoints = new THREE.Points(bokehGeo, this.bokehMaterial);
    this.bokehPoints.frustumCulled = false;
    this.group.add(this.bokehPoints);

    // --- 3. Golden Ignition & Wish Ornament Sparkle Bursts ---
    this.burstGeo = new THREE.BufferGeometry();
    this.burstPositions = new Float32Array(this.burstCapacity * 3);
    this.burstLives = new Float32Array(this.burstCapacity);
    this.burstSizes = new Float32Array(this.burstCapacity);
    this.burstColors = new Float32Array(this.burstCapacity * 3);
    for (let i = 0; i < this.burstCapacity; i++) {
      this.burstSlots.push({ active: false, age: 0, maxAge: 1, vx: 0, vy: 0, vz: 0 });
    }
    this.burstGeo.setAttribute('position', new THREE.BufferAttribute(this.burstPositions, 3));
    this.burstGeo.setAttribute('aLife', new THREE.BufferAttribute(this.burstLives, 1));
    this.burstGeo.setAttribute('aSize', new THREE.BufferAttribute(this.burstSizes, 1));
    this.burstGeo.setAttribute('aColor', new THREE.BufferAttribute(this.burstColors, 3));

    this.burstMat = new THREE.ShaderMaterial({
      vertexShader: DYNAMIC_PARTICLE_VERTEX,
      fragmentShader: DYNAMIC_PARTICLE_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uPixelRatio: { value: pixelRatio },
        uMap: { value: sparkleTexture },
      },
    });
    this.burstPoints = new THREE.Points(this.burstGeo, this.burstMat);
    this.burstPoints.frustumCulled = false;
    this.group.add(this.burstPoints);

    // --- 4. Cursor Stardust Trail + Soft Illuminating Pointer Light ---
    this.trailGeo = new THREE.BufferGeometry();
    this.trailPositions = new Float32Array(this.trailCapacity * 3);
    this.trailLives = new Float32Array(this.trailCapacity);
    this.trailSizes = new Float32Array(this.trailCapacity);
    this.trailColors = new Float32Array(this.trailCapacity * 3);
    for (let i = 0; i < this.trailCapacity; i++) {
      this.trailSlots.push({ active: false, age: 0, maxAge: 1, vx: 0, vy: 0, vz: 0 });
    }
    this.trailGeo.setAttribute('position', new THREE.BufferAttribute(this.trailPositions, 3));
    this.trailGeo.setAttribute('aLife', new THREE.BufferAttribute(this.trailLives, 1));
    this.trailGeo.setAttribute('aSize', new THREE.BufferAttribute(this.trailSizes, 1));
    this.trailGeo.setAttribute('aColor', new THREE.BufferAttribute(this.trailColors, 3));

    this.trailMat = new THREE.ShaderMaterial({
      vertexShader: DYNAMIC_PARTICLE_VERTEX,
      fragmentShader: DYNAMIC_PARTICLE_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uPixelRatio: { value: pixelRatio },
        uMap: { value: sparkleTexture },
      },
    });
    this.trailPoints = new THREE.Points(this.trailGeo, this.trailMat);
    this.trailPoints.frustumCulled = false;
    this.group.add(this.trailPoints);

    this.cursorLight = new THREE.PointLight(palette.stardustPrimary, 0, 5.2, 2.0);
    this.group.add(this.cursorLight);
  }

  public emitSparkleBurst(
    origin: THREE.Vector3,
    count: number,
    colorA: THREE.Color,
    colorB: THREE.Color,
    speed = 2.1
  ): void {
    const col = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const idx = this.burstCursor;
      this.burstCursor = (this.burstCursor + 1) % this.burstCapacity;

      const slot = this.burstSlots[idx];
      slot.active = true;
      slot.age = 0;
      slot.maxAge = 0.95 + Math.random() * 1.15;

      // Spherical radial burst with gentle upward lift
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const spd = (0.35 + Math.random() * 0.95) * speed;
      slot.vx = Math.sin(phi) * Math.cos(theta) * spd;
      slot.vy = Math.cos(phi) * spd * 0.85 + 0.45;
      slot.vz = Math.sin(phi) * Math.sin(theta) * spd;

      this.burstPositions[idx * 3] = origin.x + (Math.random() - 0.5) * 0.08;
      this.burstPositions[idx * 3 + 1] = origin.y + (Math.random() - 0.5) * 0.08;
      this.burstPositions[idx * 3 + 2] = origin.z + (Math.random() - 0.5) * 0.08;
      this.burstLives[idx] = 0.01;
      this.burstSizes[idx] = 5.5 + Math.random() * 7.5;

      col.copy(colorA).lerp(colorB, Math.random());
      this.burstColors[idx * 3] = col.r;
      this.burstColors[idx * 3 + 1] = col.g;
      this.burstColors[idx * 3 + 2] = col.b;
    }
  }

  public emitStardust(worldPos: THREE.Vector3): void {
    const col = new THREE.Color();
    for (let i = 0; i < 2; i++) {
      const idx = this.trailCursor;
      this.trailCursor = (this.trailCursor + 1) % this.trailCapacity;

      const slot = this.trailSlots[idx];
      slot.active = true;
      slot.age = 0;
      slot.maxAge = 0.65 + Math.random() * 0.55;
      slot.vx = (Math.random() - 0.5) * 0.36;
      slot.vy = 0.18 + Math.random() * 0.34;
      slot.vz = (Math.random() - 0.5) * 0.36;

      this.trailPositions[idx * 3] = worldPos.x + (Math.random() - 0.5) * 0.1;
      this.trailPositions[idx * 3 + 1] = worldPos.y + (Math.random() - 0.5) * 0.1;
      this.trailPositions[idx * 3 + 2] = worldPos.z + (Math.random() - 0.5) * 0.1;
      this.trailLives[idx] = 0.01;
      this.trailSizes[idx] = 4.2 + Math.random() * 5.6;

      col.copy(this.stardustPrimary).lerp(this.stardustSecondary, Math.random());
      this.trailColors[idx * 3] = col.r;
      this.trailColors[idx * 3 + 1] = col.g;
      this.trailColors[idx * 3 + 2] = col.b;
    }

    this.cursorLight.position.lerp(worldPos, 0.45);
    this.cursorLight.intensity = Math.min(1.55, this.cursorLight.intensity + 0.42);
  }

  public applyPaletteValues(colors: {
    snowGlintColor: THREE.Color;
    stardustPrimary: THREE.Color;
    stardustSecondary: THREE.Color;
  }): void {
    this.snowMaterial.uniforms.uTint.value.copy(colors.snowGlintColor);
    this.bokehMaterial.uniforms.uColor.value.copy(colors.snowGlintColor);
    this.stardustPrimary.copy(colors.stardustPrimary);
    this.stardustSecondary.copy(colors.stardustSecondary);
    this.cursorLight.color.copy(colors.stardustPrimary);
  }

  public update(
    elapsed: number,
    dt: number,
    snowBoost: number,
    blizzard: number,
    pixelRatio: number
  ): void {
    const safeDt = Math.min(dt, 0.05);

    // Smoothly integrate vortex swirl angle so ramping blizzard in/out never causes jumps!
    const swirlSpeed = 0.08 + snowBoost * 0.08 + blizzard * 2.55;
    this.swirlAngle += swirlSpeed * safeDt;

    this.snowMaterial.uniforms.uTime.value = elapsed;
    this.snowMaterial.uniforms.uSnowBoost.value = snowBoost;
    this.snowMaterial.uniforms.uBlizzard.value = blizzard;
    this.snowMaterial.uniforms.uSwirlAngle.value = this.swirlAngle;
    this.snowMaterial.uniforms.uPixelRatio.value = pixelRatio;

    this.bokehMaterial.uniforms.uTime.value = elapsed;
    this.bokehMaterial.uniforms.uSnowBoost.value = snowBoost;
    this.bokehMaterial.uniforms.uBlizzard.value = blizzard;
    this.bokehMaterial.uniforms.uSwirlAngle.value = this.swirlAngle;
    this.bokehMaterial.uniforms.uPixelRatio.value = pixelRatio;

    this.burstMat.uniforms.uPixelRatio.value = pixelRatio;
    this.trailMat.uniforms.uPixelRatio.value = pixelRatio;

    // Step sparkle bursts
    let burstDirty = false;
    for (let i = 0; i < this.burstCapacity; i++) {
      const slot = this.burstSlots[i];
      if (!slot.active) continue;
      burstDirty = true;
      slot.age += safeDt;
      if (slot.age >= slot.maxAge) {
        slot.active = false;
        this.burstLives[i] = 0;
        continue;
      }
      const drag = Math.pow(0.18, safeDt);
      slot.vx *= drag;
      slot.vy = slot.vy * drag - 0.55 * safeDt;
      slot.vz *= drag;

      this.burstPositions[i * 3] += slot.vx * safeDt;
      this.burstPositions[i * 3 + 1] += slot.vy * safeDt;
      this.burstPositions[i * 3 + 2] += slot.vz * safeDt;
      this.burstLives[i] = slot.age / slot.maxAge;
    }
    if (burstDirty) {
      (this.burstGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (this.burstGeo.attributes.aLife as THREE.BufferAttribute).needsUpdate = true;
      (this.burstGeo.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
      (this.burstGeo.attributes.aColor as THREE.BufferAttribute).needsUpdate = true;
    }

    // Step cursor stardust trail
    let trailDirty = false;
    for (let i = 0; i < this.trailCapacity; i++) {
      const slot = this.trailSlots[i];
      if (!slot.active) continue;
      trailDirty = true;
      slot.age += safeDt;
      if (slot.age >= slot.maxAge) {
        slot.active = false;
        this.trailLives[i] = 0;
        continue;
      }
      this.trailPositions[i * 3] += slot.vx * safeDt;
      this.trailPositions[i * 3 + 1] += slot.vy * safeDt;
      this.trailPositions[i * 3 + 2] += slot.vz * safeDt;
      this.trailLives[i] = slot.age / slot.maxAge;
    }
    if (trailDirty) {
      (this.trailGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (this.trailGeo.attributes.aLife as THREE.BufferAttribute).needsUpdate = true;
      (this.trailGeo.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
      (this.trailGeo.attributes.aColor as THREE.BufferAttribute).needsUpdate = true;
    }

    // Gently decay cursor illumination light when pointer rests
    this.cursorLight.intensity = Math.max(0, this.cursorLight.intensity - safeDt * 1.6);
  }

  public dispose(): void {
    this.snowPoints.geometry.dispose();
    this.snowMaterial.dispose();
    this.bokehPoints.geometry.dispose();
    this.bokehMaterial.dispose();
    this.burstGeo.dispose();
    this.burstMat.dispose();
    this.trailGeo.dispose();
    this.trailMat.dispose();
  }
}
