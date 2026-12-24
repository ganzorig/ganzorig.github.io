import * as THREE from 'three';
import type { MoodPalette, PerformanceTier } from '../types';
import { createSnowSurfaceTextures } from '../textures/proceduralTextures';

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uAuroraIntensity;
  uniform float uBlizzard;
  uniform vec3 uSkyTop;
  uniform vec3 uSkyMid;
  uniform vec3 uSkyHorizon;
  uniform vec3 uAuroraPrimary;
  uniform vec3 uAuroraSecondary;
  uniform vec3 uAuroraAccent;

  varying vec3 vWorldDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 435.345));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += amp * noise(p);
      p = rot * p * 2.04 + vec2(1.7, 9.2);
      amp *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float h = clamp(dir.y, -0.2, 1.0);

    // Deep OLED-dark winter night sky gradient
    vec3 col = mix(uSkyHorizon, uSkyMid, smoothstep(-0.04, 0.24, h));
    col = mix(col, uSkyTop, smoothstep(0.18, 0.78, h));

    // Midnight aurora curtain ribbons high in the sky
    if (h > 0.01) {
      float azimuth = atan(dir.z, dir.x);
      float flow = uTime * (0.045 + uBlizzard * 0.08);
      vec2 uv = vec2(azimuth * 1.45, h * 2.6);

      float wave1 = sin(azimuth * 2.1 + flow * 1.8 + fbm(vec2(azimuth * 1.1, flow * 0.6)) * 3.1);
      float ribbon1 = exp(-pow((h - (0.32 + wave1 * 0.11)) * 7.5, 2.0));
      float streaks1 = fbm(vec2(azimuth * 6.5 + flow * 2.0, h * 2.2 - flow * 0.4));

      float wave2 = cos(azimuth * 1.6 - flow * 1.3 + fbm(vec2(azimuth * 1.7 + 4.0, flow * 0.5)) * 2.6);
      float ribbon2 = exp(-pow((h - (0.44 + wave2 * 0.12)) * 6.0, 2.0));
      float streaks2 = fbm(vec2(azimuth * 8.2 - flow * 1.6, h * 3.1 + flow * 0.5));

      float curtain1 = ribbon1 * smoothstep(0.28, 0.85, streaks1);
      float curtain2 = ribbon2 * smoothstep(0.32, 0.88, streaks2);
      float horizonFade = smoothstep(0.03, 0.22, h) * (1.0 - smoothstep(0.65, 0.94, h));

      vec3 auroraCol =
        uAuroraPrimary * curtain1 * 0.62 +
        uAuroraSecondary * curtain2 * 0.54 +
        uAuroraAccent * pow(curtain1 * curtain2, 0.7) * 0.48;

      col += auroraCol * horizonFade * uAuroraIntensity * (0.48 + uBlizzard * 0.22);

      // Subtle high-altitude crisp starfield
      vec2 starGrid = vec2(azimuth * 38.0, h * 42.0);
      vec2 cell = floor(starGrid);
      vec2 local = fract(starGrid) - 0.5;
      float rnd = hash21(cell);
      if (rnd > 0.945) {
        vec2 offset = vec2(hash21(cell + 13.7), hash21(cell + 71.3)) - 0.5;
        float dist = length(local - offset * 0.55);
        float twinkle = 0.58 + 0.42 * sin(uTime * (1.4 + rnd * 3.0) + rnd * 62.0);
        float star = smoothstep(0.11, 0.0, dist) * twinkle * smoothstep(0.08, 0.35, h);
        vec3 starTint = mix(vec3(0.84, 0.92, 1.0), vec3(1.0, 0.94, 0.82), fract(rnd * 19.3));
        col += starTint * star * 0.72;
      }
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

const GLINT_VERTEX_SHADER = /* glsl */ `
  attribute float aPhase;
  attribute float aSize;
  uniform float uTime;
  uniform float uPixelRatio;
  varying float vAlpha;

  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;

    // View-dependent crystalline snow sparkle
    float shimmer = pow(0.5 + 0.5 * sin(uTime * 1.9 + aPhase + mvPos.x * 0.9 + mvPos.z * 0.7), 6.0);
    vAlpha = shimmer * smoothstep(26.0, 4.0, -mvPos.z);
    gl_PointSize = aSize * uPixelRatio * (18.0 / max(1.0, -mvPos.z));
  }
`;

const GLINT_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uColor;
  varying float vAlpha;

  void main() {
    vec4 tex = texture2D(uMap, gl_PointCoord);
    float alpha = tex.a * vAlpha * 0.92;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(uColor * 1.35, alpha);
  }
`;

export class SkyAndGround {
  public readonly group = new THREE.Group();
  private readonly skyMaterial: THREE.ShaderMaterial;
  private readonly groundMaterial: THREE.MeshStandardMaterial;
  private readonly glintMaterial: THREE.ShaderMaterial;
  private readonly skyMesh: THREE.Mesh;
  private readonly groundMesh: THREE.Mesh;
  private readonly glintPoints: THREE.Points;
  private readonly bumpMap: THREE.CanvasTexture;
  private readonly roughnessMap: THREE.CanvasTexture;

  constructor(
    palette: MoodPalette,
    sparkleTexture: THREE.Texture,
    tier: PerformanceTier,
    pixelRatio: number,
    maxAnisotropy = 8
  ) {
    // 1. Sky dome with midnight aurora & starfield
    const skyGeo = new THREE.SphereGeometry(54, 48, 32);
    this.skyMaterial = new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX_SHADER,
      fragmentShader: SKY_FRAGMENT_SHADER,
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uAuroraIntensity: { value: palette.auroraIntensity },
        uBlizzard: { value: 0 },
        uSkyTop: { value: new THREE.Color(palette.skyTop) },
        uSkyMid: { value: new THREE.Color(palette.skyMid) },
        uSkyHorizon: { value: new THREE.Color(palette.skyHorizon) },
        uAuroraPrimary: { value: new THREE.Color(palette.auroraPrimary) },
        uAuroraSecondary: { value: new THREE.Color(palette.auroraSecondary) },
        uAuroraAccent: { value: new THREE.Color(palette.auroraAccent) },
      },
    });
    this.skyMesh = new THREE.Mesh(skyGeo, this.skyMaterial);
    this.group.add(this.skyMesh);

    // 2. Sculpted gently rolling snowy ground plane with a soft mound around tree base
    const segments = tier === 'low' ? 48 : 80;
    const groundGeo = new THREE.PlaneGeometry(58, 58, segments, segments);
    groundGeo.rotateX(-Math.PI / 2);

    const posAttr = groundGeo.attributes.position as THREE.BufferAttribute;
    const groundColors = new Float32Array(posAttr.count * 3);
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const dist = Math.hypot(x, z);

      // Gentle snow mound around tree base + organic distant snowdrifts
      const baseMound = Math.exp(-dist * dist * 0.24) * 0.22;
      const drifts =
        (Math.sin(x * 0.24 + z * 0.14) * 0.16 +
          Math.cos(z * 0.28 - x * 0.19) * 0.13 +
          Math.sin((x + z) * 0.45) * 0.045) *
        THREE.MathUtils.smoothstep(dist, 1.5, 9.0);
      const edgeDip = -THREE.MathUtils.smoothstep(dist, 16.0, 28.0) * 1.1;

      posAttr.setY(i, baseMound + drifts + edgeDip);

      // Smooth radial twilight vignette: brighter glistening snow around the tree, melting cleanly into night horizon
      const radialFade = 1.0 - THREE.MathUtils.smoothstep(dist, 4.5, 22.0) * 0.88;
      const centerPool = 1.0 + Math.exp(-dist * dist * 0.12) * 0.28;
      const shade = Math.min(1.25, radialFade * centerPool);
      groundColors[i * 3] = shade;
      groundColors[i * 3 + 1] = shade;
      groundColors[i * 3 + 2] = shade;
    }
    groundGeo.setAttribute('color', new THREE.BufferAttribute(groundColors, 3));
    groundGeo.computeVertexNormals();

    const { bumpMap, roughnessMap } = createSnowSurfaceTextures(maxAnisotropy);
    this.bumpMap = bumpMap;
    this.roughnessMap = roughnessMap;

    this.groundMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color(palette.groundTint),
      vertexColors: true,
      roughness: 0.76,
      metalness: 0.1,
      bumpMap,
      bumpScale: 0.07,
      roughnessMap,
      envMapIntensity: 0.55,
    });

    this.groundMesh = new THREE.Mesh(groundGeo, this.groundMaterial);
    this.groundMesh.receiveShadow = true;
    this.group.add(this.groundMesh);

    // 3. Crystalline snow micro-glints catching light across the snow blanket
    const glintCount = tier === 'high' ? 420 : tier === 'medium' ? 280 : 160;
    const glintGeo = new THREE.BufferGeometry();
    const glintPos = new Float32Array(glintCount * 3);
    const glintPhases = new Float32Array(glintCount);
    const glintSizes = new Float32Array(glintCount);

    for (let i = 0; i < glintCount; i++) {
      const radius = 0.9 + Math.pow(Math.random(), 0.72) * 16.5;
      const angle = Math.random() * Math.PI * 2;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const y = this.sampleGroundHeight(x, z) + 0.03;

      glintPos[i * 3] = x;
      glintPos[i * 3 + 1] = y;
      glintPos[i * 3 + 2] = z;
      glintPhases[i] = Math.random() * Math.PI * 2;
      glintSizes[i] = 2.6 + Math.random() * 4.4;
    }

    glintGeo.setAttribute('position', new THREE.BufferAttribute(glintPos, 3));
    glintGeo.setAttribute('aPhase', new THREE.BufferAttribute(glintPhases, 1));
    glintGeo.setAttribute('aSize', new THREE.BufferAttribute(glintSizes, 1));

    this.glintMaterial = new THREE.ShaderMaterial({
      vertexShader: GLINT_VERTEX_SHADER,
      fragmentShader: GLINT_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uMap: { value: sparkleTexture },
        uColor: { value: new THREE.Color(palette.snowGlintColor) },
      },
    });

    this.glintPoints = new THREE.Points(glintGeo, this.glintMaterial);
    this.group.add(this.glintPoints);
  }

  public sampleGroundHeight(x: number, z: number): number {
    const dist = Math.hypot(x, z);
    const baseMound = Math.exp(-dist * dist * 0.22) * 0.28;
    const drifts =
      (Math.sin(x * 0.24 + z * 0.14) * 0.18 +
        Math.cos(z * 0.28 - x * 0.19) * 0.14 +
        Math.sin((x + z) * 0.45) * 0.05) *
      THREE.MathUtils.smoothstep(dist, 1.4, 9.0);
    return baseMound + drifts;
  }

  public applyPaletteValues(colors: {
    skyTop: THREE.Color;
    skyMid: THREE.Color;
    skyHorizon: THREE.Color;
    auroraPrimary: THREE.Color;
    auroraSecondary: THREE.Color;
    auroraAccent: THREE.Color;
    auroraIntensity: number;
    groundTint: THREE.Color;
    snowGlintColor: THREE.Color;
  }): void {
    this.skyMaterial.uniforms.uSkyTop.value.copy(colors.skyTop);
    this.skyMaterial.uniforms.uSkyMid.value.copy(colors.skyMid);
    this.skyMaterial.uniforms.uSkyHorizon.value.copy(colors.skyHorizon);
    this.skyMaterial.uniforms.uAuroraPrimary.value.copy(colors.auroraPrimary);
    this.skyMaterial.uniforms.uAuroraSecondary.value.copy(colors.auroraSecondary);
    this.skyMaterial.uniforms.uAuroraAccent.value.copy(colors.auroraAccent);
    this.skyMaterial.uniforms.uAuroraIntensity.value = colors.auroraIntensity;
    this.groundMaterial.color.copy(colors.groundTint);
    this.glintMaterial.uniforms.uColor.value.copy(colors.snowGlintColor);
  }

  public update(elapsed: number, blizzard: number, pixelRatio: number): void {
    this.skyMaterial.uniforms.uTime.value = elapsed;
    this.skyMaterial.uniforms.uBlizzard.value = blizzard;
    this.glintMaterial.uniforms.uTime.value = elapsed;
    this.glintMaterial.uniforms.uPixelRatio.value = pixelRatio;
  }

  public dispose(): void {
    this.skyMesh.geometry.dispose();
    this.skyMaterial.dispose();
    this.groundMesh.geometry.dispose();
    this.groundMaterial.dispose();
    this.glintPoints.geometry.dispose();
    this.glintMaterial.dispose();
    this.bumpMap.dispose();
    this.roughnessMap.dispose();
  }
}
