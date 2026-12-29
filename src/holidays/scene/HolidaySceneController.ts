import * as THREE from 'three';
import gsap from 'gsap';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type {
  HolidaySceneCallbacks,
  LightingMood,
  MoodPalette,
  PerformanceTier,
  SecretOrnamentId,
} from '../types';
import { MOOD_PALETTES } from '../palettes';
import {
  createGlowTexture,
  createNightReflectionEnvMap,
  createSnowflakeAtlasTexture,
  createSparkleTexture,
} from '../textures/proceduralTextures';
import { HolidayChimeSynth } from '../audio/chimeSynth';
import { SkyAndGround } from './SkyAndGround';
import { ChristmasTree } from './ChristmasTree';
import { OrnamentsAndLights } from './OrnamentsAndLights';
import { SnowAndAtmosphere } from './SnowAndAtmosphere';

function detectPerformanceTier(gl?: WebGLRenderingContext | WebGL2RenderingContext): PerformanceTier {
  if (typeof window === 'undefined') return 'medium';
  if (gl) {
    try {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const rendererStr = ext
        ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '')
        : String(gl.getParameter(gl.RENDERER) || '');
      if (/swiftshader|llvmpipe|software|softpipe|mesa\s*offscreen/i.test(rendererStr)) {
        return 'low';
      }
    } catch {
      // Ignore restricted WebGL debug info
    }
  }
  const isMobile =
    window.innerWidth < 768 ||
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const cores = navigator.hardwareConcurrency || 4;
  if (isMobile && cores <= 4) return 'low';
  if (isMobile || cores <= 4) return 'medium';
  return 'high';
}

interface HeroFraming {
  fov: number;
  distance: number;
  cameraY: number;
  targetY: number;
}

function computeHeroFraming(width: number, height: number): HeroFraming {
  const aspect = width / Math.max(1, height);
  if (aspect < 0.72) {
    // Mobile portrait: pull slightly back and raise framing so top typography never crowds the star
    return { fov: 46, distance: 14.4, cameraY: 4.05, targetY: 3.55 };
  }
  if (aspect < 1.1) {
    // Tablet / square
    return { fov: 44, distance: 12.6, cameraY: 3.85, targetY: 3.45 };
  }
  if (aspect > 2.05) {
    // Ultrawide desktop
    return { fov: 40, distance: 11.4, cameraY: 3.7, targetY: 3.35 };
  }
  // Standard laptop / desktop
  return { fov: 42, distance: 12.0, cameraY: 3.75, targetY: 3.4 };
}

export class HolidaySceneController {
  private readonly container: HTMLElement;
  private readonly callbacks: HolidaySceneCallbacks;
  private readonly tier: PerformanceTier;
  private readonly reducedMotion: boolean;
  private readonly isNewYear: boolean;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly fog: THREE.FogExp2;

  private readonly envMap: THREE.Texture;
  private readonly snowflakeAtlas: THREE.CanvasTexture;
  private readonly glowTexture: THREE.CanvasTexture;
  private readonly sparkleTexture: THREE.CanvasTexture;

  private readonly keyLight: THREE.DirectionalLight;
  private readonly fillLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly coreLightLow: THREE.PointLight;
  private readonly coreLightMid: THREE.PointLight;
  private readonly hemiLight: THREE.HemisphereLight;

  private readonly skyAndGround: SkyAndGround;
  private readonly tree: ChristmasTree;
  private readonly ornaments: OrnamentsAndLights;
  private readonly snow: SnowAndAtmosphere;
  public readonly chimeSynth = new HolidayChimeSynth();

  private currentMood: LightingMood = 'midnight-aurora';
  private activePaletteState: {
    skyTop: THREE.Color;
    skyMid: THREE.Color;
    skyHorizon: THREE.Color;
    fogColor: THREE.Color;
    auroraPrimary: THREE.Color;
    auroraSecondary: THREE.Color;
    auroraAccent: THREE.Color;
    auroraIntensity: number;
    keyLight: THREE.Color;
    keyIntensity: number;
    fillLight: THREE.Color;
    fillIntensity: number;
    rimLight: THREE.Color;
    rimIntensity: number;
    coreGlow: THREE.Color;
    coreGlowIntensity: number;
    ambientSky: THREE.Color;
    ambientGround: THREE.Color;
    ambientIntensity: number;
    baubleColors: THREE.Color[];
    fairyWarm: THREE.Color;
    fairySecondary: THREE.Color;
    fairyAccent: THREE.Color;
    garlandColor: THREE.Color;
    ribbonColor: THREE.Color;
    ribbonEmissive: THREE.Color;
    starCore: THREE.Color;
    starHalo: THREE.Color;
    stardustPrimary: THREE.Color;
    stardustSecondary: THREE.Color;
    groundTint: THREE.Color;
    snowGlintColor: THREE.Color;
    bloomStrength: number;
  };

  private introTimeline: gsap.core.Timeline | null = null;
  private moodTweens: gsap.core.Tween[] = [];

  private readonly animState = {
    buildProgress: 0,
    starIgnite: 0,
    snowBoost: 0.32,
    orbitAngle: -0.65,
    orbitRadius: 7.4,
    orbitY: 1.4,
    targetY: 1.35,
  };

  private isIntroPlaying = true;
  private heroFraming: HeroFraming;
  private rafId = 0;
  private clock = new THREE.Clock();
  private elapsed = 0;
  private lastUserInteraction = 0;

  // Blizzard vortex state
  private blizzardTarget = 0;
  private blizzardCurrent = 0;
  private spaceHeld = false;
  private bgHoldTimer: number | null = null;
  private bgHoldActive = false;

  // Pointer / Raycasting state
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2(-10, -10);
  private readonly dragPlane = new THREE.Plane();
  private readonly planeIntersect = new THREE.Vector3();
  private pointerDownPos = { x: 0, y: 0, time: 0 };
  private pointerDownOnTree = false;
  private lastHoverRaycast = 0;
  private lastHoveredKey = '';
  private lastStardustEmit = 0;
  private nextFireworkTime = 0;
  private fireworkIndex = 0;
  private disposed = false;

  constructor(
    container: HTMLElement,
    reducedMotion: boolean,
    callbacks: HolidaySceneCallbacks,
    isNewYear = false
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.reducedMotion = reducedMotion;
    this.isNewYear = isNewYear;

    // Ensure the ~9-second intro sequence honors real wall-clock pacing across varying GPU speeds
    gsap.ticker.lagSmoothing(0);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.heroFraming = computeHeroFraming(width, height);

    const palette = MOOD_PALETTES[this.currentMood];
    this.activePaletteState = this.clonePaletteState(palette);

    // 1. Renderer & WebGL GPU Tier Detection
    const preliminaryTier = detectPerformanceTier();
    this.renderer = new THREE.WebGLRenderer({
      antialias: preliminaryTier !== 'low',
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.tier = detectPerformanceTier(this.renderer.getContext());

    const maxDpr = this.tier === 'low' ? 1.0 : 2.0;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, maxDpr);
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = this.tier === 'high';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // 2. Scene, Fog & Procedural Night Reflection EnvMap
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(palette.skyTop);
    this.fog = new THREE.FogExp2(palette.fogColor, palette.fogDensity);
    this.scene.fog = this.fog;

    this.envMap = createNightReflectionEnvMap(this.renderer);
    this.scene.environment = this.envMap;

    // 3. Procedural Textures
    this.snowflakeAtlas = createSnowflakeAtlasTexture();
    this.glowTexture = createGlowTexture(256);
    this.sparkleTexture = createSparkleTexture(256);

    // 4. Camera & OrbitControls
    this.camera = new THREE.PerspectiveCamera(
      this.heroFraming.fov,
      width / Math.max(1, height),
      0.1,
      120
    );
    this.camera.position.set(0, this.heroFraming.cameraY, this.heroFraming.distance);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.055;
    this.controls.enablePan = false;
    this.controls.minDistance = 4.2;
    this.controls.maxDistance = 19.5;
    this.controls.minPolarAngle = 0.25;
    this.controls.maxPolarAngle = Math.PI * 0.486;
    this.controls.target.set(0, this.heroFraming.targetY, 0);
    this.controls.autoRotate = false;
    this.controls.autoRotateSpeed = 0.42;
    this.controls.enabled = false;

    this.controls.addEventListener('start', () => {
      this.lastUserInteraction = performance.now();
      this.controls.autoRotate = false;
    });

    // 5. Post-processing Composer with 4x MSAA HalfFloat RenderTarget for razor-sharp edges & true HDR selective bloom
    const isWebGL2 = this.renderer.capabilities.isWebGL2;
    const msaaSamples = isWebGL2 && this.tier !== 'low' ? 4 : 0;
    const composerTarget = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(width * pixelRatio)),
      Math.max(1, Math.floor(height * pixelRatio)),
      {
        type: THREE.HalfFloatType,
        samples: msaaSamples,
      }
    );
    this.composer = new EffectComposer(this.renderer, composerTarget);
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);

    const renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(renderPass);

    const bloomScale = this.tier === 'low' ? 0.4 : this.tier === 'medium' ? 0.75 : 1.0;
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.floor(width * bloomScale), Math.floor(height * bloomScale)),
      palette.bloomStrength,
      palette.bloomRadius,
      palette.bloomThreshold
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    // 6. Sculptural Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(
      palette.ambientSky,
      palette.ambientGround,
      palette.ambientIntensity
    );
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(palette.keyLight, palette.keyIntensity);
    this.keyLight.position.set(5.5, 9.5, 6.5);
    if (this.tier === 'high') {
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(1024, 1024);
      this.keyLight.shadow.camera.near = 1;
      this.keyLight.shadow.camera.far = 28;
      this.keyLight.shadow.camera.left = -9;
      this.keyLight.shadow.camera.right = 9;
      this.keyLight.shadow.camera.top = 10;
      this.keyLight.shadow.camera.bottom = -3;
      this.keyLight.shadow.bias = -0.0012;
    }
    this.scene.add(this.keyLight);

    this.fillLight = new THREE.DirectionalLight(palette.fillLight, palette.fillIntensity);
    this.fillLight.position.set(-7, 4.5, 3.5);
    this.scene.add(this.fillLight);

    this.rimLight = new THREE.DirectionalLight(palette.rimLight, palette.rimIntensity);
    this.rimLight.position.set(-2.5, 6.8, -8.5);
    this.scene.add(this.rimLight);

    // Warm internal tree core lights that bathe inner pine needles and snow mound in cozy radiance
    this.coreLightLow = new THREE.PointLight(palette.coreGlow, palette.coreGlowIntensity, 7.5, 1.7);
    this.coreLightLow.position.set(0, 1.85, 0);
    this.scene.add(this.coreLightLow);

    this.coreLightMid = new THREE.PointLight(palette.coreGlow, palette.coreGlowIntensity * 0.85, 7.0, 1.7);
    this.coreLightMid.position.set(0, 4.15, 0);
    this.scene.add(this.coreLightMid);

    // 7. Build Scene Layers
    const maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.skyAndGround = new SkyAndGround(
      palette,
      this.sparkleTexture,
      this.tier,
      pixelRatio,
      maxAnisotropy
    );
    this.scene.add(this.skyAndGround.group);

    this.tree = new ChristmasTree(this.tier);
    this.scene.add(this.tree.group);

    this.ornaments = new OrnamentsAndLights(
      this.tree.branchAnchors,
      palette,
      this.glowTexture,
      this.tier,
      pixelRatio
    );
    this.scene.add(this.ornaments.group);

    this.snow = new SnowAndAtmosphere(
      palette,
      this.snowflakeAtlas,
      this.glowTexture,
      this.sparkleTexture,
      this.tier,
      pixelRatio
    );
    this.scene.add(this.snow.group);

    // 8. Bind Events & Start Sequence
    this.bindEvents();
    this.applyScenePalette();

    if (this.reducedMotion) {
      this.enterStaticFinalState();
    } else {
      this.playIntroSequence();
    }

    this.clock.start();
    this.animate();
  }

  private clonePaletteState(p: MoodPalette) {
    return {
      skyTop: new THREE.Color(p.skyTop),
      skyMid: new THREE.Color(p.skyMid),
      skyHorizon: new THREE.Color(p.skyHorizon),
      fogColor: new THREE.Color(p.fogColor),
      auroraPrimary: new THREE.Color(p.auroraPrimary),
      auroraSecondary: new THREE.Color(p.auroraSecondary),
      auroraAccent: new THREE.Color(p.auroraAccent),
      auroraIntensity: p.auroraIntensity,
      keyLight: new THREE.Color(p.keyLight),
      keyIntensity: p.keyIntensity,
      fillLight: new THREE.Color(p.fillLight),
      fillIntensity: p.fillIntensity,
      rimLight: new THREE.Color(p.rimLight),
      rimIntensity: p.rimIntensity,
      coreGlow: new THREE.Color(p.coreGlow),
      coreGlowIntensity: p.coreGlowIntensity,
      ambientSky: new THREE.Color(p.ambientSky),
      ambientGround: new THREE.Color(p.ambientGround),
      ambientIntensity: p.ambientIntensity,
      baubleColors: p.baubleFinishes.map((f) => new THREE.Color(f.color)),
      fairyWarm: new THREE.Color(p.fairyWarm),
      fairySecondary: new THREE.Color(p.fairySecondary),
      fairyAccent: new THREE.Color(p.fairyAccent),
      garlandColor: new THREE.Color(p.garlandColor),
      ribbonColor: new THREE.Color(p.ribbonColor),
      ribbonEmissive: new THREE.Color(p.ribbonEmissive),
      starCore: new THREE.Color(p.starCore),
      starHalo: new THREE.Color(p.starHalo),
      stardustPrimary: new THREE.Color(p.stardustPrimary),
      stardustSecondary: new THREE.Color(p.stardustSecondary),
      groundTint: new THREE.Color(p.groundTint),
      snowGlintColor: new THREE.Color(p.snowGlintColor),
      bloomStrength: p.bloomStrength,
    };
  }

  private applyScenePalette(): void {
    const s = this.activePaletteState;
    this.scene.background = s.skyTop;
    this.fog.color.copy(s.fogColor);

    this.keyLight.color.copy(s.keyLight);
    this.keyLight.intensity = s.keyIntensity;
    this.fillLight.color.copy(s.fillLight);
    this.fillLight.intensity = s.fillIntensity;
    this.rimLight.color.copy(s.rimLight);
    this.rimLight.intensity = s.rimIntensity;
    this.hemiLight.color.copy(s.ambientSky);
    this.hemiLight.groundColor.copy(s.ambientGround);
    this.hemiLight.intensity = s.ambientIntensity;
    this.coreLightLow.color.copy(s.coreGlow);
    this.coreLightMid.color.copy(s.coreGlow);

    this.bloomPass.strength = s.bloomStrength;

    this.skyAndGround.applyPaletteValues({
      skyTop: s.skyTop,
      skyMid: s.skyMid,
      skyHorizon: s.skyHorizon,
      auroraPrimary: s.auroraPrimary,
      auroraSecondary: s.auroraSecondary,
      auroraAccent: s.auroraAccent,
      auroraIntensity: s.auroraIntensity,
      groundTint: s.groundTint,
      snowGlintColor: s.snowGlintColor,
    });

    this.ornaments.applyPaletteValues({
      baubleColors: s.baubleColors,
      fairyWarm: s.fairyWarm,
      fairySecondary: s.fairySecondary,
      fairyAccent: s.fairyAccent,
      garlandColor: s.garlandColor,
      ribbonColor: s.ribbonColor,
      ribbonEmissive: s.ribbonEmissive,
      starCore: s.starCore,
      starHalo: s.starHalo,
    });

    this.snow.applyPaletteValues({
      snowGlintColor: s.snowGlintColor,
      stardustPrimary: s.stardustPrimary,
      stardustSecondary: s.stardustSecondary,
    });
  }

  /**
   * Smoothly transitions all scene lights, aurora, baubles, garlands, and bloom to a new mood palette.
   */
  public setMood(mood: LightingMood): void {
    if (mood === this.currentMood) return;
    this.currentMood = mood;
    const target = MOOD_PALETTES[mood];

    this.moodTweens.forEach((t) => t.kill());
    this.moodTweens = [];

    const s = this.activePaletteState;
    const dur = this.reducedMotion ? 0.25 : 1.15;
    const ease = 'power2.inOut';

    const tweenColor = (cur: THREE.Color, hex: string) => {
      const dest = new THREE.Color(hex);
      this.moodTweens.push(
        gsap.to(cur, {
          r: dest.r,
          g: dest.g,
          b: dest.b,
          duration: dur,
          ease,
          onUpdate: () => this.applyScenePalette(),
        })
      );
    };

    tweenColor(s.skyTop, target.skyTop);
    tweenColor(s.skyMid, target.skyMid);
    tweenColor(s.skyHorizon, target.skyHorizon);
    tweenColor(s.fogColor, target.fogColor);
    tweenColor(s.auroraPrimary, target.auroraPrimary);
    tweenColor(s.auroraSecondary, target.auroraSecondary);
    tweenColor(s.auroraAccent, target.auroraAccent);
    tweenColor(s.keyLight, target.keyLight);
    tweenColor(s.fillLight, target.fillLight);
    tweenColor(s.rimLight, target.rimLight);
    tweenColor(s.coreGlow, target.coreGlow);
    tweenColor(s.ambientSky, target.ambientSky);
    tweenColor(s.ambientGround, target.ambientGround);
    tweenColor(s.fairyWarm, target.fairyWarm);
    tweenColor(s.fairySecondary, target.fairySecondary);
    tweenColor(s.fairyAccent, target.fairyAccent);
    tweenColor(s.garlandColor, target.garlandColor);
    tweenColor(s.ribbonColor, target.ribbonColor);
    tweenColor(s.ribbonEmissive, target.ribbonEmissive);
    tweenColor(s.starCore, target.starCore);
    tweenColor(s.starHalo, target.starHalo);
    tweenColor(s.stardustPrimary, target.stardustPrimary);
    tweenColor(s.stardustSecondary, target.stardustSecondary);
    tweenColor(s.groundTint, target.groundTint);
    tweenColor(s.snowGlintColor, target.snowGlintColor);

    target.baubleFinishes.forEach((finish, idx) => {
      if (s.baubleColors[idx]) {
        tweenColor(s.baubleColors[idx], finish.color);
      }
    });

    this.moodTweens.push(
      gsap.to(s, {
        auroraIntensity: target.auroraIntensity,
        keyIntensity: target.keyIntensity,
        fillIntensity: target.fillIntensity,
        rimIntensity: target.rimIntensity,
        coreGlowIntensity: target.coreGlowIntensity,
        ambientIntensity: target.ambientIntensity,
        bloomStrength: target.bloomStrength,
        duration: dur,
        ease,
        onUpdate: () => this.applyScenePalette(),
      })
    );
  }

  private enterStaticFinalState(): void {
    this.isIntroPlaying = false;
    this.animState.buildProgress = 1;
    this.animState.starIgnite = 1;
    this.animState.snowBoost = 0.85;
    this.camera.position.set(0, this.heroFraming.cameraY, this.heroFraming.distance);
    this.controls.target.set(0, this.heroFraming.targetY, 0);
    this.controls.enabled = true;
    this.controls.autoRotate = false;
    this.controls.update();

    this.callbacks.onFinaleReveal?.();
    this.callbacks.onPhaseChange?.('interactive');
  }

  /**
   * Choreographed ~9-second GSAP opening sequence:
   * 360° orbital ascent rounding the tree + concurrent rising-wave tree & decoration assembly
   * + star topper ignition with golden burst + hero glide + "Happy Holidays" finale reveal.
   */
  public playIntroSequence(): void {
    this.introTimeline?.kill();
    this.isIntroPlaying = true;
    this.controls.enabled = false;
    this.controls.autoRotate = false;
    this.callbacks.onPhaseChange?.('building');

    const startRadius = Math.max(5.8, this.heroFraming.distance * 0.62);
    const midRadius = Math.max(6.2, this.heroFraming.distance * 0.68);
    const crownRadius = Math.max(5.4, this.heroFraming.distance * 0.56);

    this.animState.buildProgress = 0;
    this.animState.starIgnite = 0;
    this.animState.snowBoost = 0.3;
    this.animState.orbitAngle = -0.45;
    this.animState.orbitRadius = startRadius;
    this.animState.orbitY = 1.35;
    this.animState.targetY = 1.35;

    const tl = gsap.timeline();

    // 1. 360°+ continuous orbital spiral around the tree from base to crown
    tl.to(
      this.animState,
      {
        orbitAngle: Math.PI * 2, // Full >360° sweep landing cleanly on hero front angle (0 mod 2π)
        duration: 7.4,
        ease: 'power2.inOut',
      },
      0
    );

    // Camera altitude climbs smoothly alongside the rising wave
    tl.to(
      this.animState,
      {
        orbitY: 6.35,
        targetY: 5.55,
        duration: 6.8,
        ease: 'sine.inOut',
      },
      0
    );

    // Subtle breathing zoom as we round the lower boughs and ascend to the crown
    tl.to(
      this.animState,
      {
        orbitRadius: midRadius,
        duration: 3.4,
        ease: 'sine.inOut',
      },
      0
    );
    tl.to(
      this.animState,
      {
        orbitRadius: crownRadius,
        duration: 3.4,
        ease: 'sine.inOut',
      },
      3.4
    );

    // 2. Concurrent Tree Boughs, Spiraling Garlands, Fairy Lights & Ornaments Build Wave
    tl.to(
      this.animState,
      {
        buildProgress: 1,
        duration: 6.85,
        ease: 'power1.inOut',
      },
      0.15
    );

    // Snowfall intensifies & swirls as the tree awakens
    tl.to(
      this.animState,
      {
        snowBoost: 1.0,
        duration: 5.8,
        ease: 'power1.out',
      },
      0.6
    );

    // 3. Star Topper Ignition + Golden Particle Burst + Chime
    tl.call(
      () => {
        const p = this.activePaletteState;
        this.snow.emitSparkleBurst(
          this.ornaments.topperWorldPosition,
          145,
          p.starCore,
          p.starHalo,
          2.65
        );
        this.chimeSynth.playStarIgnitionChime();
        this.callbacks.onPhaseChange?.('finale');
      },
      [],
      6.55
    );

    tl.to(
      this.animState,
      {
        starIgnite: 1,
        duration: 1.15,
        ease: 'power2.out',
      },
      6.5
    );

    // Optional New Year sky fireworks bursts flanking the illuminated crown
    if (this.isNewYear) {
      const finaleBursts: Array<{
        delay: number;
        pos: [number, number, number];
        colorA: string;
        colorB: string;
      }> = [
        { delay: 6.95, pos: [-3.4, 7.2, -3.6], colorA: '#ffe7a8', colorB: '#f4b6c2' },
        { delay: 7.45, pos: [3.6, 7.6, -4.1], colorA: '#9ee6f5', colorB: '#fff6d6' },
        { delay: 8.0, pos: [-1.1, 8.2, -4.8], colorA: '#ffd57a', colorB: '#7ee6c4' },
      ];
      finaleBursts.forEach((b) => {
        tl.call(
          () => {
            this.snow.emitSparkleBurst(
              new THREE.Vector3(b.pos[0], b.pos[1], b.pos[2]),
              60,
              new THREE.Color(b.colorA),
              new THREE.Color(b.colorB),
              2.55
            );
          },
          [],
          b.delay
        );
      });
    }

    // 4. Glide gracefully back into balanced hero framing & trigger finale typography
    tl.to(
      this.animState,
      {
        orbitRadius: this.heroFraming.distance,
        orbitY: this.heroFraming.cameraY,
        targetY: this.heroFraming.targetY,
        duration: 2.35,
        ease: 'power3.inOut',
      },
      7.05
    );

    tl.call(
      () => {
        this.callbacks.onFinaleReveal?.();
      },
      [],
      7.55
    );

    tl.call(
      () => {
        this.isIntroPlaying = false;
        this.controls.target.set(0, this.heroFraming.targetY, 0);
        this.controls.enabled = true;
        this.lastUserInteraction = performance.now() - 2500; // gently resume slow idle orbit soon
        this.nextFireworkTime = this.elapsed + 5.2;
        this.controls.update();
        this.callbacks.onPhaseChange?.('interactive');
      },
      [],
      9.45
    );

    this.introTimeline = tl;
  }

  public replayIntro(): void {
    if (this.reducedMotion) {
      this.enterStaticFinalState();
      return;
    }
    this.playIntroSequence();
  }

  public setSoundEnabled(enabled: boolean): void {
    this.chimeSynth.setEnabled(enabled);
  }

  public setBlizzardFromUI(active: boolean): void {
    this.spaceHeld = active;
    this.updateBlizzardTarget();
  }

  private updateBlizzardTarget(): void {
    const active = this.spaceHeld || this.bgHoldActive;
    const next = active ? 1 : 0;
    if (next !== this.blizzardTarget) {
      this.blizzardTarget = next;
      this.callbacks.onBlizzardChange?.(active);
    }
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointerup', this.handlePointerUp);
  }

  private readonly handleResize = (): void => {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.heroFraming = computeHeroFraming(width, height);

    const maxDpr = this.tier === 'low' ? 1.0 : 2.0;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, maxDpr);
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height);
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);

    const bloomScale = this.tier === 'low' ? 0.4 : this.tier === 'medium' ? 0.75 : 1.0;
    this.bloomPass.setSize(Math.floor(width * bloomScale), Math.floor(height * bloomScale));

    this.camera.fov = this.heroFraming.fov;
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();

    if (!this.isIntroPlaying) {
      this.controls.target.y = this.heroFraming.targetY;
    }
  };

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    this.chimeSynth.unlock();
    if (e.code === 'Space' && !e.repeat) {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'BUTTON' || target.tagName === 'INPUT')) return;
      e.preventDefault();
      this.spaceHeld = true;
      this.updateBlizzardTarget();
    }
  };

  private readonly handleKeyUp = (e: KeyboardEvent): void => {
    if (e.code === 'Space') {
      this.spaceHeld = false;
      this.updateBlizzardTarget();
    }
  };

  private readonly handleBlur = (): void => {
    this.spaceHeld = false;
    this.bgHoldActive = false;
    this.clearBgHoldTimer();
    this.updateBlizzardTarget();
  };

  private clearBgHoldTimer(): void {
    if (this.bgHoldTimer !== null) {
      window.clearTimeout(this.bgHoldTimer);
      this.bgHoldTimer = null;
    }
  }

  private updatePointerNdc(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  }

  private readonly handlePointerMove = (e: PointerEvent): void => {
    this.updatePointerNdc(e.clientX, e.clientY);

    // Cancel background hold-for-blizzard if the user starts orbiting/dragging
    if (this.bgHoldTimer !== null) {
      const dist = Math.hypot(
        e.clientX - this.pointerDownPos.x,
        e.clientY - this.pointerDownPos.y
      );
      if (dist > 10) {
        this.clearBgHoldTimer();
      }
    }

    const now = performance.now();

    // Emit delicate 3D cursor stardust trail on a camera-facing plane intersecting the tree
    if (!this.reducedMotion && now - this.lastStardustEmit > 22) {
      this.lastStardustEmit = now;
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      const camDir = new THREE.Vector3();
      this.camera.getWorldDirection(camDir);
      const planeCenter = new THREE.Vector3(0, 3.4, 0).addScaledVector(camDir, -1.6);
      this.dragPlane.setFromNormalAndCoplanarPoint(camDir, planeCenter);
      if (this.raycaster.ray.intersectPlane(this.dragPlane, this.planeIntersect)) {
        this.snow.emitStardust(this.planeIntersect);
      }
    }

    // Throttled ornament hover raycast -> subtle jingle/sway + crystalline Web Audio chime
    if (!this.isIntroPlaying && now - this.lastHoverRaycast > 42) {
      this.lastHoverRaycast = now;
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);

      // Check secret heirloom ornaments ("Ella" & "Amelia") first
      const secretHits = this.raycaster.intersectObjects(
        this.ornaments.secretOrnamentHitMeshes,
        false
      );
      if (secretHits.length > 0) {
        const secretId = secretHits[0].object.userData.secretId as SecretOrnamentId;
        const key = `secret:${secretId}`;
        if (key !== this.lastHoveredKey) {
          this.lastHoveredKey = key;
          this.ornaments.triggerSecretHover(secretId);
          this.chimeSynth.playHoverChime(secretId === 'ella' ? 7 : 9);
          this.callbacks.onOrnamentHoverChange?.(true);
        }
      } else {
        const hits = this.raycaster.intersectObjects(this.ornaments.baubleMeshes, false);

        if (hits.length > 0 && hits[0].instanceId !== undefined) {
          const mesh = hits[0].object as THREE.InstancedMesh;
          const finishIdx = mesh.userData.finishIdx as number;
          const instanceIdx = hits[0].instanceId;
          const key = `${finishIdx}:${instanceIdx}`;
          if (key !== this.lastHoveredKey) {
            this.lastHoveredKey = key;
            const seed = this.ornaments.triggerBaubleSway(finishIdx, instanceIdx);
            if (seed !== null) {
              this.chimeSynth.playHoverChime(seed);
            }
            this.callbacks.onOrnamentHoverChange?.(true);
          }
        } else if (this.lastHoveredKey !== '') {
          this.lastHoveredKey = '';
          this.callbacks.onOrnamentHoverChange?.(false);
        }
      }
    }
  };

  private readonly handlePointerDown = (e: PointerEvent): void => {
    this.chimeSynth.unlock();
    if (e.button !== 0) return;
    this.updatePointerNdc(e.clientX, e.clientY);
    this.pointerDownPos = { x: e.clientX, y: e.clientY, time: performance.now() };
    this.lastUserInteraction = performance.now();

    // Test whether press started on the tree or secret ornaments vs empty night sky background
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const secretHits = this.raycaster.intersectObjects(
      this.ornaments.secretOrnamentHitMeshes,
      false
    );
    const treeHits = this.raycaster.intersectObject(this.tree.raycastTarget, false);
    this.pointerDownOnTree = secretHits.length > 0 || treeHits.length > 0;

    // Pressing & holding anywhere on the background triggers the magical Blizzard Swirl!
    if (!this.pointerDownOnTree) {
      this.clearBgHoldTimer();
      this.bgHoldTimer = window.setTimeout(() => {
        this.bgHoldTimer = null;
        this.bgHoldActive = true;
        this.updateBlizzardTarget();
      }, 260);
    }
  };

  private readonly handlePointerUp = (e: PointerEvent): void => {
    this.clearBgHoldTimer();
    if (this.bgHoldActive) {
      this.bgHoldActive = false;
      this.updateBlizzardTarget();
    }

    if (this.isIntroPlaying || e.button !== 0) return;

    const elapsedMs = performance.now() - this.pointerDownPos.time;
    const dragDist = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y
    );

    // Clean click/tap: first check if the visitor found Ella's or Amelia's secret ornament!
    if (dragDist < 12 && elapsedMs < 850) {
      this.updatePointerNdc(e.clientX, e.clientY);
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);

      const secretHits = this.raycaster.intersectObjects(
        this.ornaments.secretOrnamentHitMeshes,
        false
      );
      if (secretHits.length > 0) {
        const secretId = secretHits[0].object.userData.secretId as SecretOrnamentId;
        const found = this.ornaments.revealSecretOrnament(secretId);
        if (found) {
          this.snow.emitSparkleBurst(
            found.position,
            68,
            found.accent,
            new THREE.Color('#fff5dc'),
            2.1
          );
        }
        this.chimeSynth.playStarIgnitionChime();
        this.callbacks.onSecretOrnamentFound?.(secretId);
        return;
      }

      const treeHits = this.raycaster.intersectObject(this.tree.raycastTarget, false);
      if (treeHits.length > 0) {
        const hitPoint = treeHits[0].point.clone();
        // Nudge slightly outward so the wish ornament rests visibly on the outer pine bough
        const radial = new THREE.Vector3(hitPoint.x, 0, hitPoint.z);
        if (radial.lengthSq() > 0.001) {
          radial.normalize().multiplyScalar(0.11);
          hitPoint.add(radial);
        }

        const p = this.activePaletteState;
        const glowColor =
          Math.random() > 0.45 ? p.stardustPrimary.clone() : p.starHalo.clone();
        const count = this.ornaments.addWishOrnament(hitPoint, glowColor);
        this.snow.emitSparkleBurst(hitPoint, 38, glowColor, p.stardustSecondary, 1.55);
        this.chimeSynth.playWishChime();
        this.callbacks.onWishCountChange?.(count);
      }
    }
  };

  private readonly animate = (): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.elapsed += dt;

    // Smooth blizzard intensity interpolation
    const blizzardLerp = 1 - Math.exp(-dt * (this.blizzardTarget > this.blizzardCurrent ? 4.2 : 2.6));
    this.blizzardCurrent += (this.blizzardTarget - this.blizzardCurrent) * blizzardLerp;
    if (Math.abs(this.blizzardCurrent) < 0.001) this.blizzardCurrent = 0;
    this.chimeSynth.setBlizzardIntensity(this.blizzardCurrent);

    // Update camera during choreographed intro vs damped interactive OrbitControls
    if (this.isIntroPlaying) {
      const a = this.animState.orbitAngle;
      const r = this.animState.orbitRadius;
      this.camera.position.set(Math.sin(a) * r, this.animState.orbitY, Math.cos(a) * r);
      this.camera.lookAt(0, this.animState.targetY, 0);
    } else {
      // Gently resume slow idle rotation after 4.2 seconds of user inactivity
      if (!this.reducedMotion && !this.controls.autoRotate) {
        if (performance.now() - this.lastUserInteraction > 4200) {
          this.controls.autoRotate = true;
        }
      }

      // Periodic subtle New Year sky firework bursts behind/above the tree
      if (this.isNewYear && !this.reducedMotion && this.elapsed >= this.nextFireworkTime) {
        this.nextFireworkTime = this.elapsed + 6.4 + Math.random() * 2.4;
        const side = this.fireworkIndex % 2 === 0 ? -1 : 1;
        const palettes: Array<[string, string]> = [
          ['#ffe5a3', '#fff6dc'],
          ['#9ee6f5', '#e8d8ff'],
          ['#f4b6c2', '#ffd884'],
        ];
        const [cA, cB] = palettes[this.fireworkIndex % palettes.length];
        this.fireworkIndex += 1;

        const burstPos = new THREE.Vector3(
          side * (2.6 + Math.random() * 2.4),
          6.2 + Math.random() * 2.2,
          -(3.2 + Math.random() * 2.4)
        );
        this.snow.emitSparkleBurst(
          burstPos,
          56,
          new THREE.Color(cA),
          new THREE.Color(cB),
          2.35
        );
      }

      this.controls.update();
    }

    // Modulate warm tree core lights with buildProgress + subtle candlelight breathe + blizzard twinkle
    const breathe = 1 + 0.08 * Math.sin(this.elapsed * 2.1) + this.blizzardCurrent * 0.22;
    const coreScale = THREE.MathUtils.smoothstep(this.animState.buildProgress, 0.05, 0.85) * breathe;
    this.coreLightLow.intensity = this.activePaletteState.coreGlowIntensity * coreScale;
    this.coreLightMid.intensity = this.activePaletteState.coreGlowIntensity * 0.86 * coreScale;

    const pixelRatio = this.renderer.getPixelRatio();

    this.skyAndGround.update(this.elapsed, this.blizzardCurrent, pixelRatio);
    this.tree.update(this.elapsed, this.animState.buildProgress, this.blizzardCurrent);
    this.ornaments.update(
      this.elapsed,
      dt,
      this.animState.buildProgress,
      this.animState.starIgnite,
      this.blizzardCurrent,
      pixelRatio
    );
    this.snow.update(
      this.elapsed,
      dt,
      this.animState.snowBoost,
      this.blizzardCurrent,
      pixelRatio
    );

    this.composer.render();
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.introTimeline?.kill();
    this.moodTweens.forEach((t) => t.kill());
    this.clearBgHoldTimer();

    const dom = this.renderer.domElement;
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointerup', this.handlePointerUp);

    this.chimeSynth.dispose();
    this.controls.dispose();
    this.skyAndGround.dispose();
    this.tree.dispose();
    this.ornaments.dispose();
    this.snow.dispose();
    this.envMap.dispose();
    this.snowflakeAtlas.dispose();
    this.glowTexture.dispose();
    this.sparkleTexture.dispose();
    this.composer.dispose();
    this.renderer.dispose();

    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
