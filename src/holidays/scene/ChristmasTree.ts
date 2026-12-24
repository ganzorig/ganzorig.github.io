import * as THREE from 'three';
import type { PerformanceTier } from '../types';

export interface BranchAnchor {
  position: THREE.Vector3;
  tipPosition: THREE.Vector3;
  heightNorm: number;
  angle: number;
  radius: number;
  whorlIndex: number;
}

// Tree geometry constants shared by ornaments, lights, and camera framing
export const TREE_BASE_Y = 0.82;
export const TREE_TOP_Y = 6.62;
export const TREE_HEIGHT = TREE_TOP_Y - TREE_BASE_Y;
export const TREE_MAX_RADIUS = 2.38;

/**
 * Computes the organic tapering radius of the evergreen spruce at normalized height t in [0, 1].
 */
export function getTreeRadiusAt(t: number): number {
  const clamped = THREE.MathUtils.clamp(t, 0, 1);
  // Natural alpine spruce taper with subtle graceful fullness near the base
  const baseProfile = Math.pow(1 - clamped, 1.06) * TREE_MAX_RADIUS;
  // Slight organic whorl tier modulation so the silhouette feels scalloped, never geometric
  const tierRipple = 1 + 0.055 * Math.sin(clamped * Math.PI * 15);
  return Math.max(0.06, baseProfile * tierRipple);
}

/**
 * Deterministic seeded PRNG so tree layout & ornament anchors stay harmonious across reloads.
 */
function createRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Builds a richly detailed 3D spruce bough spray geometry (twig + layered pine-needle chevrons
 * with natural downward gravity droop and vertex color attributes for inner shadow & snow-frosted tips).
 * Oriented along +Z from z=0 (attachment at trunk/limb) to z=1 (outer frosted tip).
 */
function createPineSprayGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const tipMask: number[] = [];

  const pushTri = (
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    colA: THREE.Color,
    colB: THREE.Color,
    colC: THREE.Color,
    tipA: number,
    tipB: number,
    tipC: number
  ) => {
    const ab = new THREE.Vector3().subVectors(b, a);
    const ac = new THREE.Vector3().subVectors(c, a);
    const n = new THREE.Vector3().crossVectors(ab, ac).normalize();
    if (n.lengthSq() < 0.0001) n.set(0, 1, 0);

    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    normals.push(n.x, n.y, n.z, n.x, n.y, n.z, n.x, n.y, n.z);
    colors.push(colA.r, colA.g, colA.b, colB.r, colB.g, colB.b, colC.r, colC.g, colC.b);
    tipMask.push(tipA, tipB, tipC);
  };

  const deepSpruce = new THREE.Color('#133a27');
  const richPine = new THREE.Color('#215d3e');
  const outerPine = new THREE.Color('#328056');
  const frostSnow = new THREE.Color('#e4f2fc');

  const spineAt = (t: number) => {
    // Natural downward gravity sag with subtle graceful upturned outer tip
    const droop = -0.17 * t * t + 0.085 * Math.pow(t, 3.0);
    return new THREE.Vector3(0, droop, t);
  };

  // Sculpted tapered woody branch core along the center spine
  const spineSteps = 3;
  for (let i = 0; i < spineSteps; i++) {
    const t0 = i / spineSteps;
    const t1 = (i + 1) / spineSteps;
    const p0 = spineAt(t0);
    const p1 = spineAt(t1);
    const w0 = 0.032 * (1 - t0 * 0.72);
    const w1 = 0.032 * (1 - t1 * 0.72);
    const wood = new THREE.Color('#3a2a1e');

    pushTri(
      new THREE.Vector3(p0.x - w0, p0.y, p0.z),
      new THREE.Vector3(p0.x + w0, p0.y, p0.z),
      new THREE.Vector3(p1.x + w1, p1.y, p1.z),
      wood,
      wood,
      wood,
      t0,
      t0,
      t1
    );
    pushTri(
      new THREE.Vector3(p0.x - w0, p0.y, p0.z),
      new THREE.Vector3(p1.x + w1, p1.y, p1.z),
      new THREE.Vector3(p1.x - w1, p1.y, p1.z),
      wood,
      wood,
      wood,
      t0,
      t1,
      t1
    );
  }

  // Layered 3D needle chevron fronds radiating along the bough (left, right, and upper-center)
  const segments = 8;
  const tmpA = new THREE.Vector3();
  const tmpB = new THREE.Vector3();
  const tmpC = new THREE.Vector3();
  const baseCol = new THREE.Color();
  const tipCol = new THREE.Color();

  for (let s = 0; s < segments; s++) {
    const t = 0.08 + (s / (segments - 1)) * 0.89;
    const origin = spineAt(t);
    const envelope = Math.sin(Math.pow(t, 0.72) * Math.PI * 0.92);
    const needleLen = (0.16 + 0.27 * envelope) * (1.0 - t * 0.22);
    const needleWidth = 0.068 + 0.048 * envelope;

    // Color progression from deep trunk shadow to lush alpine pine to frosted snow tips
    baseCol.copy(deepSpruce).lerp(richPine, t * 0.88);
    const frostAmount = THREE.MathUtils.smoothstep(t, 0.52, 0.96) * 0.84;
    tipCol.copy(richPine).lerp(outerPine, t).lerp(frostSnow, frostAmount);

    // Side needle fronds (left & right with gentle upward V-dihedral & forward sweep)
    for (const side of [-1, 1]) {
      const sweepZ = needleLen * 0.76;
      const spreadX = side * needleLen * 0.98;
      const liftY = needleLen * (0.24 - t * 0.05);

      tmpA.set(origin.x, origin.y - 0.012, origin.z - needleWidth * 0.55);
      tmpB.set(origin.x + spreadX, origin.y + liftY, origin.z + sweepZ);
      tmpC.set(origin.x, origin.y + 0.02, origin.z + needleWidth * 0.74);

      // Upper face
      if (side > 0) {
        pushTri(tmpA, tmpC, tmpB, baseCol, baseCol, tipCol, t * 0.65, t * 0.72, Math.min(1, t + 0.12));
      } else {
        pushTri(tmpA, tmpB, tmpC, baseCol, tipCol, baseCol, t * 0.65, Math.min(1, t + 0.12), t * 0.72);
      }

      // Secondary lower-angled needle cluster for volumetric fullness from any camera angle
      const lowSpreadX = side * needleLen * 0.74;
      const lowDropY = -needleLen * 0.22;
      const lowCol = deepSpruce.clone().lerp(richPine, 0.35 + t * 0.55);
      tmpA.set(origin.x, origin.y - 0.018, origin.z - needleWidth * 0.42);
      tmpB.set(origin.x + lowSpreadX, origin.y + lowDropY, origin.z + sweepZ * 0.86);
      tmpC.set(origin.x, origin.y + 0.008, origin.z + needleWidth * 0.54);

      if (side > 0) {
        pushTri(tmpA, tmpB, tmpC, deepSpruce, lowCol, deepSpruce, t * 0.5, t * 0.9, t * 0.6);
      } else {
        pushTri(tmpA, tmpC, tmpB, deepSpruce, deepSpruce, lowCol, t * 0.5, t * 0.6, t * 0.9);
      }
    }

    // Upper frosted crest needles catching overhead moonlight & snow
    const crestLift = needleLen * 0.54;
    const crestCol = outerPine
      .clone()
      .lerp(frostSnow, THREE.MathUtils.smoothstep(t, 0.35, 0.95) * 0.86);
    tmpA.set(origin.x - needleWidth * 0.36, origin.y + 0.01, origin.z);
    tmpB.set(origin.x + needleWidth * 0.36, origin.y + 0.01, origin.z);
    tmpC.set(origin.x, origin.y + crestLift, origin.z + needleLen * 0.82);
    pushTri(tmpA, tmpB, tmpC, baseCol, baseCol, crestCol, t * 0.7, t * 0.7, Math.min(1, t + 0.15));
  }

  // Final frosted leader bud at z = 1.05
  const endOrigin = spineAt(0.95);
  const budCol = outerPine.clone().lerp(frostSnow, 0.85);
  pushTri(
    new THREE.Vector3(-0.045, endOrigin.y, endOrigin.z),
    new THREE.Vector3(0.045, endOrigin.y, endOrigin.z),
    new THREE.Vector3(0, endOrigin.y + 0.04, 1.12),
    outerPine,
    outerPine,
    budCol,
    0.92,
    0.92,
    1.0
  );

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('aTip', new THREE.Float32BufferAttribute(tipMask, 1));
  return geo;
}

export class ChristmasTree {
  public readonly group = new THREE.Group();
  public readonly branchAnchors: BranchAnchor[] = [];
  public readonly raycastTarget: THREE.Mesh;

  private readonly trunkMesh: THREE.Mesh;
  private readonly foliageMesh: THREE.InstancedMesh;
  private readonly foliageMaterial: THREE.MeshStandardMaterial;
  private readonly trunkMaterial: THREE.MeshStandardMaterial;
  private shaderUniforms: {
    uTime: { value: number };
    uBuildProgress: { value: number };
    uBlizzard: { value: number };
  } = {
    uTime: { value: 0 },
    uBuildProgress: { value: 1 },
    uBlizzard: { value: 0 },
  };

  constructor(tier: PerformanceTier) {
    const rng = createRng(20261225);

    // 1. Sculpted dark-bark trunk with subtle organic root flare
    const trunkGeo = new THREE.CylinderGeometry(0.045, 0.25, TREE_TOP_Y - 0.15, 16, 18);
    trunkGeo.translate(0, (TREE_TOP_Y - 0.15) * 0.5, 0);
    const tPos = trunkGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < tPos.count; i++) {
      const x = tPos.getX(i);
      const y = tPos.getY(i);
      const z = tPos.getZ(i);
      const angle = Math.atan2(z, x);
      const rootFlare = y < 0.7 ? (1 - y / 0.7) * 0.14 * (0.6 + 0.4 * Math.sin(angle * 5)) : 0;
      const barkNoise = 1 + 0.07 * Math.sin(angle * 7 + y * 3.1) + rootFlare;
      tPos.setX(i, x * barkNoise);
      tPos.setZ(i, z * barkNoise);
    }
    trunkGeo.computeVertexNormals();

    this.trunkMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#2a1d15'),
      roughness: 0.92,
      metalness: 0.04,
    });
    this.trunkMesh = new THREE.Mesh(trunkGeo, this.trunkMaterial);
    this.trunkMesh.castShadow = true;
    this.trunkMesh.receiveShadow = true;
    this.group.add(this.trunkMesh);

    // 2. Build whorled evergreen bough instance transforms
    const sprayGeo = createPineSprayGeometry();
    const whorlCount = tier === 'high' ? 20 : tier === 'medium' ? 17 : 14;
    const densityScale = tier === 'high' ? 0.92 : tier === 'medium' ? 0.72 : 0.54;

    const matrices: THREE.Matrix4[] = [];
    const buildParams: number[] = []; // heightNorm, angleNorm, swayPhase, jitter
    const instanceColors: THREE.Color[] = [];

    const dummy = new THREE.Object3D();
    const goldenAngle = 2.399963229728653;

    for (let w = 0; w < whorlCount; w++) {
      const t = w / (whorlCount - 1);
      const whorlY = TREE_BASE_Y + t * TREE_HEIGHT;
      const whorlRadius = getTreeRadiusAt(t);

      // More branches in wider lower whorls, tapering cleanly to delicate sprays at crown
      const primaryCount = Math.max(
        5,
        Math.round((14 - t * 8.5) * densityScale)
      );

      for (let b = 0; b < primaryCount; b++) {
        const baseAngle =
          w * goldenAngle + (b / primaryCount) * Math.PI * 2 + (rng() - 0.5) * 0.24;
        const boughLen = whorlRadius * (0.88 + rng() * 0.22);
        // Lower boughs sweep gracefully above the snow mound; upper crown sprays point slightly skyward
        const pitch = THREE.MathUtils.lerp(0.11, -0.52, Math.pow(t, 0.85)) + (rng() - 0.5) * 0.12;
        const roll = (rng() - 0.5) * 0.26;
        const widthScale = THREE.MathUtils.lerp(1.24, 0.44, t) * (0.88 + rng() * 0.26);

        // Primary main bough radiating from trunk
        const startOffset = 0.04 + (1 - t) * 0.08;
        const sx = Math.cos(baseAngle) * startOffset;
        const sz = Math.sin(baseAngle) * startOffset;
        const sy = whorlY + (rng() - 0.5) * 0.1;

        dummy.position.set(sx, sy, sz);
        dummy.rotation.set(0, 0, 0);
        dummy.rotateY(-baseAngle + Math.PI / 2);
        dummy.rotateX(pitch);
        dummy.rotateZ(roll);
        dummy.scale.set(widthScale, widthScale * 0.95, boughLen);
        dummy.updateMatrix();
        matrices.push(dummy.matrix.clone());

        buildParams.push(t, (baseAngle % (Math.PI * 2)) / (Math.PI * 2), rng() * Math.PI * 2, 0.8 + rng() * 0.4);
        instanceColors.push(
          new THREE.Color().setHSL(
            0.41 + (rng() - 0.5) * 0.03,
            0.18 + rng() * 0.12,
            0.88 + t * 0.09 + (rng() - 0.5) * 0.08
          )
        );

        // Compute true outer tip world position for ornaments, icicles, and fairy lights
        const tipLocal = new THREE.Vector3(0, -0.095, 0.96).applyMatrix4(dummy.matrix);
        const midLocal = new THREE.Vector3(0, -0.045, 0.62).applyMatrix4(dummy.matrix);

        this.branchAnchors.push({
          position: midLocal,
          tipPosition: tipLocal,
          heightNorm: t,
          angle: baseAngle,
          radius: boughLen,
          whorlIndex: w,
        });

        // Secondary lateral sub-boughs fanning off each main bough for ultra-lush layered silhouette
        const subCount = t > 0.86 ? 2 : tier === 'low' ? 2 : 4;
        for (let sb = 0; sb < subCount; sb++) {
          const frac = 0.26 + (sb / Math.max(1, subCount - 1)) * 0.56;
          const side = sb % 2 === 0 ? 1 : -1;
          const attachPoint = new THREE.Vector3(0, -0.09 * frac * frac, frac).applyMatrix4(dummy.matrix);

          const subAngle = baseAngle + side * (0.42 + rng() * 0.34);
          const subLen = boughLen * (0.58 - frac * 0.26) * (0.85 + rng() * 0.3);
          const subWidth = widthScale * (0.76 - frac * 0.15);
          const subPitch = pitch + (rng() - 0.5) * 0.22 - 0.04;

          dummy.position.copy(attachPoint);
          dummy.rotation.set(0, 0, 0);
          dummy.rotateY(-subAngle + Math.PI / 2);
          dummy.rotateX(subPitch);
          dummy.rotateZ(side * 0.22 + (rng() - 0.5) * 0.25);
          dummy.scale.set(subWidth, subWidth * 0.9, Math.max(0.2, subLen));
          dummy.updateMatrix();
          matrices.push(dummy.matrix.clone());

          buildParams.push(
            THREE.MathUtils.clamp(t + (rng() - 0.5) * 0.03, 0, 1),
            (subAngle % (Math.PI * 2)) / (Math.PI * 2),
            rng() * Math.PI * 2,
            0.7 + rng() * 0.5
          );
          instanceColors.push(
            new THREE.Color().setHSL(
              0.405 + (rng() - 0.5) * 0.035,
              0.16 + rng() * 0.12,
              0.84 + frac * 0.12 + (rng() - 0.5) * 0.08
            )
          );
        }
      }
    }

    // Delicate crown spire tip sprays pointing skyward beneath the star topper
    for (let c = 0; c < 8; c++) {
      const angle = (c / 8) * Math.PI * 2;
      dummy.position.set(Math.cos(angle) * 0.02, TREE_TOP_Y - 0.24, Math.sin(angle) * 0.02);
      dummy.rotation.set(0, 0, 0);
      dummy.rotateY(-angle + Math.PI / 2);
      dummy.rotateX(-1.12);
      dummy.scale.set(0.34, 0.34, 0.44);
      dummy.updateMatrix();
      matrices.push(dummy.matrix.clone());
      buildParams.push(0.985, c / 8, rng() * Math.PI * 2, 1.0);
      instanceColors.push(new THREE.Color('#e2f2ea'));
    }

    const totalInstances = matrices.length;
    const aBuild = new Float32Array(totalInstances * 4);
    for (let i = 0; i < buildParams.length; i++) {
      aBuild[i] = buildParams[i];
    }
    sprayGeo.setAttribute('aBuild', new THREE.InstancedBufferAttribute(aBuild, 4));

    this.foliageMaterial = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.68,
      metalness: 0.06,
      side: THREE.DoubleSide,
      envMapIntensity: 0.72,
    });

    // Inject GPU-driven elastic rising-wave unfurling + natural wind sway into MeshStandardMaterial
    this.foliageMaterial.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.shaderUniforms.uTime;
      shader.uniforms.uBuildProgress = this.shaderUniforms.uBuildProgress;
      shader.uniforms.uBlizzard = this.shaderUniforms.uBlizzard;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          /* glsl */ `
          #include <common>
          attribute vec4 aBuild;
          attribute float aTip;
          uniform float uTime;
          uniform float uBuildProgress;
          uniform float uBlizzard;

          float elasticUnfurl(float x) {
            x = clamp(x, 0.0, 1.0);
            if (x <= 0.001) return 0.0;
            if (x >= 0.999) return 1.0;
            float inv = 1.0 - x;
            // Smooth elastic bounce outward
            return 1.0 - pow(inv, 3.0) * cos(x * 7.8) * 0.92;
          }
          `
        )
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `
          #include <begin_vertex>
          float waveStart = aBuild.x * 0.78;
          float localProg = clamp((uBuildProgress - waveStart) / 0.22, 0.0, 1.0);
          float unfurl = elasticUnfurl(localProg);

          // Scale bough outward from trunk attachment during rising wave
          transformed.z *= max(0.0001, unfurl);
          transformed.xy *= max(0.0001, smoothstep(0.0, 0.75, localProg) * (0.85 + 0.15 * unfurl));

          // Extra upward curl that relaxes into natural gravity droop as bough opens
          float curlUp = (1.0 - localProg) * 0.35 * aTip;
          transformed.y += curlUp;

          // Subtle organic wind sway on outer tips (intensifies during Blizzard Swirl!)
          float windAmp = (0.016 + uBlizzard * 0.095) * aTip * aTip * unfurl;
          float windFreq = 1.45 + uBlizzard * 4.4;
          float phase = aBuild.z + aBuild.x * 5.0;
          transformed.x += sin(uTime * windFreq + phase) * windAmp * aBuild.w;
          transformed.y += cos(uTime * (windFreq * 0.78) + phase * 1.3) * windAmp * 0.65;
          `
        );
    };

    this.foliageMesh = new THREE.InstancedMesh(sprayGeo, this.foliageMaterial, totalInstances);
    this.foliageMesh.castShadow = tier === 'high';
    this.foliageMesh.receiveShadow = tier !== 'low';
    this.foliageMesh.frustumCulled = false;

    for (let i = 0; i < totalInstances; i++) {
      this.foliageMesh.setMatrixAt(i, matrices[i]);
      this.foliageMesh.setColorAt(i, instanceColors[i]);
    }
    this.foliageMesh.instanceMatrix.needsUpdate = true;
    if (this.foliageMesh.instanceColor) {
      this.foliageMesh.instanceColor.needsUpdate = true;
    }

    this.group.add(this.foliageMesh);

    // 3. Invisible contoured tree silhouette shell for accurate click-to-hang-wish raycasting
    const shellPts: THREE.Vector2[] = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const y = TREE_BASE_Y + t * TREE_HEIGHT;
      const r = getTreeRadiusAt(t) * 1.02;
      shellPts.push(new THREE.Vector2(r, y));
    }
    const shellGeo = new THREE.LatheGeometry(shellPts, 28);
    const shellMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
      side: THREE.DoubleSide,
    });
    this.raycastTarget = new THREE.Mesh(shellGeo, shellMat);
    this.group.add(this.raycastTarget);
  }

  public update(elapsed: number, buildProgress: number, blizzard: number): void {
    this.shaderUniforms.uTime.value = elapsed;
    this.shaderUniforms.uBuildProgress.value = buildProgress;
    this.shaderUniforms.uBlizzard.value = blizzard;

    // Trunk smoothly rises right ahead of the bough unfurl wave
    const trunkScaleY = THREE.MathUtils.clamp(buildProgress * 1.25, 0.001, 1);
    this.trunkMesh.scale.set(1, trunkScaleY, 1);
  }

  public dispose(): void {
    this.trunkMesh.geometry.dispose();
    this.trunkMaterial.dispose();
    this.foliageMesh.geometry.dispose();
    this.foliageMaterial.dispose();
    this.raycastTarget.geometry.dispose();
    (this.raycastTarget.material as THREE.Material).dispose();
  }
}
