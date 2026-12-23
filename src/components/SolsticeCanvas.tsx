import { useEffect, useRef } from 'react';
import type { ThemeMode } from '../hooks/useThemeTransition';

interface SolsticeCanvasProps {
  theme: ThemeMode;
  solsticeEnabled: boolean;
  reducedMotion: boolean;
  onFirstBloom?: () => void;
}

interface FrostParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  depth: number; // 0.25 (far) to 1.0 (near bokeh)
  alpha: number;
  baseAlpha: number;
  phase: number;
  twinkleSpeed: number;
  tint: 'ink' | 'gold' | 'teal';
  life?: number;
  maxLife?: number;
}

interface BloomMandala {
  x: number;
  y: number;
  startTime: number;
  duration: number;
  maxRadius: number;
  rotation: number;
  arms: number;
  seed: number;
  releasedParticles: boolean;
}

const VERTEX_SHADER = `
  attribute vec2 a_position;
  varying vec2 v_uv;
  void main() {
    v_uv = a_position * 0.5 + 0.5;
    gl_Position = vec4(a_position, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision mediump float;
  varying vec2 v_uv;

  uniform float u_time;
  uniform vec2 u_resolution;
  uniform vec2 u_mouse;
  uniform float u_light;
  uniform float u_intensity;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.02 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = v_uv;
    float aspect = u_resolution.x / max(u_resolution.y, 1.0);
    vec2 p = (uv - 0.5) * vec2(aspect, 1.0);

    // Subtle cursor drift
    vec2 m = (u_mouse - 0.5) * 0.14;
    float t = u_time * 0.095;

    // Flowing aurora curtain waves
    float wave1 = sin(p.x * 2.2 + t * 1.4 + fbm(vec2(p.x * 1.6 + t, p.y * 1.2 - t * 0.5)) * 2.4);
    float band1 = exp(-pow((p.y - 0.12 - m.y * 0.6 + wave1 * 0.16) * 3.1, 2.0));

    float wave2 = cos(p.x * 1.7 - t * 1.1 + fbm(vec2(p.x * 1.1 - t * 0.8, p.y * 1.5 + t * 0.4)) * 2.2);
    float band2 = exp(-pow((p.y + 0.14 - m.y * 0.4 + wave2 * 0.18) * 2.7, 2.0));

    float curtain = fbm(vec2(p.x * 3.2 - m.x * 1.4 + t * 0.6, p.y * 1.4 - t * 0.35));
    float auroraMask = (band1 * 0.72 + band2 * 0.52) * (0.45 + 0.75 * curtain);

    // Solstice golden horizon whisper
    float solsticeCore = exp(-length(p - vec2(m.x * 0.5, -0.05 + m.y * 0.4)) * 1.9);
    float goldRibbon = band1 * smoothstep(0.45, 0.92, curtain) * 0.36;

    // Dark theme: Obsidian Solstice
    vec3 darkBg = vec3(0.0235, 0.0275, 0.0353);       // #060709
    vec3 darkTeal = vec3(0.0706, 0.2078, 0.2667);     // #123544
    vec3 darkSlate = vec3(0.1176, 0.1608, 0.2314);    // #1E293B
    vec3 darkGold = vec3(0.8471, 0.7216, 0.5333);     // #D8B888

    vec3 darkColor = darkBg;
    darkColor += darkSlate * band2 * 0.55 * u_intensity;
    darkColor += darkTeal * auroraMask * 1.15 * u_intensity;
    darkColor += darkGold * (goldRibbon * 0.38 + solsticeCore * 0.055) * u_intensity;

    // Light theme: Frost Paper
    vec3 lightBg = vec3(0.9569, 0.9529, 0.9373);      // #F4F3EF
    vec3 lightMist = vec3(0.7961, 0.8471, 0.8784);    // #CBD8E0
    vec3 lightSlate = vec3(0.8627, 0.8980, 0.9255);   // #DCE5EC
    vec3 lightBrass = vec3(0.6196, 0.4824, 0.2784);   // #9E7B47

    vec3 lightColor = lightBg;
    lightColor = mix(lightColor, lightSlate, clamp(band2 * 0.45 * u_intensity, 0.0, 0.45));
    lightColor = mix(lightColor, lightMist, clamp(auroraMask * 0.62 * u_intensity, 0.0, 0.6));
    lightColor = mix(lightColor, lightBrass, clamp((goldRibbon * 0.14 + solsticeCore * 0.03) * u_intensity, 0.0, 0.14));

    vec3 col = mix(darkColor, lightColor, u_light);

    // Subtle edge vignette for editorial framing
    float dist = length(p * vec2(0.72, 0.95));
    float vignette = smoothstep(1.35, 0.25, dist);
    col = mix(col * mix(0.78, 0.965, u_light), col, vignette);

    gl_FragColor = vec4(col, 1.0);
  }
`;

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

const HOLD_DURATION_MS = 800;

export function SolsticeCanvas({
  theme,
  solsticeEnabled,
  reducedMotion,
  onFirstBloom,
}: SolsticeCanvasProps) {
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fxCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const stateRef = useRef({
    theme,
    solsticeEnabled,
    reducedMotion,
    lightMix: theme === 'light' ? 1 : 0,
    intensityMix: solsticeEnabled ? 1 : 0,
    mouseX: 0.5,
    mouseY: 0.5,
    targetMouseX: 0.5,
    targetMouseY: 0.5,
    pointerPxX: -9999,
    pointerPxY: -9999,
    pointerVx: 0,
    pointerVy: 0,
    pointerActive: false,
    hasBloomed: false,
  });

  const onFirstBloomRef = useRef(onFirstBloom);
  onFirstBloomRef.current = onFirstBloom;

  useEffect(() => {
    stateRef.current.theme = theme;
    stateRef.current.solsticeEnabled = solsticeEnabled;
    stateRef.current.reducedMotion = reducedMotion;
  }, [theme, solsticeEnabled, reducedMotion]);

  // WebGL Aurora Shader Loop
  useEffect(() => {
    const canvas = glCanvasRef.current;
    if (!canvas) return;

    const gl =
      (canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' }) as WebGLRenderingContext | null) ||
      (canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' }) as WebGLRenderingContext | null);

    if (!gl) return;

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) return;

    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;

    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW
    );

    const posLoc = gl.getAttribLocation(program, 'a_position');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const uTime = gl.getUniformLocation(program, 'u_time');
    const uRes = gl.getUniformLocation(program, 'u_resolution');
    const uMouse = gl.getUniformLocation(program, 'u_mouse');
    const uLight = gl.getUniformLocation(program, 'u_light');
    const uIntensity = gl.getUniformLocation(program, 'u_intensity');

    const resize = () => {
      // Lower internal resolution keeps shader silky smooth at 60fps
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const scale = 0.65 * dpr;
      canvas.width = Math.max(1, Math.floor(window.innerWidth * scale));
      canvas.height = Math.max(1, Math.floor(window.innerHeight * scale));
      gl.viewport(0, 0, canvas.width, canvas.height);
    };

    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    const startTime = performance.now();

    const render = (now: number) => {
      const s = stateRef.current;
      const targetLight = s.theme === 'light' ? 1 : 0;
      const targetIntensity = s.solsticeEnabled ? 1 : 0;

      s.lightMix += (targetLight - s.lightMix) * 0.08;
      s.intensityMix += (targetIntensity - s.intensityMix) * 0.06;
      s.mouseX += (s.targetMouseX - s.mouseX) * 0.05;
      s.mouseY += (s.targetMouseY - s.mouseY) * 0.05;

      const elapsed = s.reducedMotion ? 12.0 : (now - startTime) * 0.001;

      gl.uniform1f(uTime, elapsed);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform2f(uMouse, s.mouseX, 1.0 - s.mouseY);
      gl.uniform1f(uLight, s.lightMix);
      gl.uniform1f(uIntensity, s.intensityMix);

      gl.drawArrays(gl.TRIANGLES, 0, 3);
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      gl.deleteBuffer(buffer);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteProgram(program);
    };
  }, []);

  // 2D Frost-Dust Particles & Hold-to-Bloom Frost Mandala Loop
  useEffect(() => {
    const canvas = fxCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const particles: FrostParticle[] = [];
    const blooms: BloomMandala[] = [];

    const holdState = {
      active: false,
      x: 0,
      y: 0,
      startTime: 0,
      triggered: false,
    };

    const createAmbientParticle = (randomY = true): FrostParticle => {
      const depth = 0.22 + Math.random() * 0.78;
      const isBokeh = depth > 0.84 && Math.random() > 0.55;
      const radius = isBokeh ? 2.6 + Math.random() * 4.2 : 0.65 + depth * 1.55;
      const roll = Math.random();
      const tint: FrostParticle['tint'] = roll < 0.22 ? 'gold' : roll < 0.36 ? 'teal' : 'ink';
      const baseAlpha = isBokeh
        ? 0.09 + Math.random() * 0.12
        : 0.16 + depth * 0.44;

      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : -12,
        vx: (Math.random() - 0.5) * 0.18 * depth,
        vy: (0.14 + Math.random() * 0.34) * depth,
        radius,
        depth,
        alpha: baseAlpha,
        baseAlpha,
        phase: Math.random() * Math.PI * 2,
        twinkleSpeed: 0.6 + Math.random() * 1.4,
        tint,
      };
    };

    const initParticles = () => {
      particles.length = 0;
      const count = Math.min(125, Math.max(58, Math.floor((width * height) / 14500)));
      for (let i = 0; i < count; i++) {
        particles.push(createAmbientParticle(true));
      }
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (particles.length === 0) initParticles();
    };

    resize();
    window.addEventListener('resize', resize);

    const isInteractiveTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof Element)) return false;
      return Boolean(target.closest('button, a, [data-interactive="true"]'));
    };

    const onPointerMove = (e: PointerEvent) => {
      const s = stateRef.current;
      s.targetMouseX = e.clientX / Math.max(width, 1);
      s.targetMouseY = e.clientY / Math.max(height, 1);
      if (s.pointerActive) {
        s.pointerVx = (e.clientX - s.pointerPxX) * 0.25;
        s.pointerVy = (e.clientY - s.pointerPxY) * 0.25;
      }
      s.pointerPxX = e.clientX;
      s.pointerPxY = e.clientY;
      s.pointerActive = true;

      if (holdState.active && !holdState.triggered) {
        const dist = Math.hypot(e.clientX - holdState.x, e.clientY - holdState.y);
        if (dist > 36) {
          holdState.active = false;
        }
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (isInteractiveTarget(e.target)) return;
      holdState.active = true;
      holdState.x = e.clientX;
      holdState.y = e.clientY;
      holdState.startTime = performance.now();
      holdState.triggered = false;

      const s = stateRef.current;
      s.pointerPxX = e.clientX;
      s.pointerPxY = e.clientY;
      s.pointerActive = true;
    };

    const onPointerUp = () => {
      holdState.active = false;
    };

    const onPointerLeave = () => {
      stateRef.current.pointerActive = false;
      holdState.active = false;
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('pointercancel', onPointerUp, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave);

    const spawnBloomParticles = (bx: number, by: number, radius: number) => {
      const burstCount = 30;
      for (let i = 0; i < burstCount; i++) {
        const angle = (Math.PI * 2 * i) / burstCount + (Math.random() - 0.5) * 0.18;
        const speed = 0.45 + Math.random() * 1.45;
        const ringOffset = radius * (0.28 + Math.random() * 0.52);
        particles.push({
          x: bx + Math.cos(angle) * ringOffset,
          y: by + Math.sin(angle) * ringOffset,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.12,
          radius: 0.9 + Math.random() * 2.0,
          depth: 0.6 + Math.random() * 0.4,
          alpha: 0.85,
          baseAlpha: 0.85,
          phase: Math.random() * Math.PI * 2,
          twinkleSpeed: 1.4 + Math.random() * 1.6,
          tint: i % 3 === 0 ? 'gold' : 'ink',
          life: 0,
          maxLife: 2.2 + Math.random() * 1.8,
        });
      }
    };

    const drawBloomMandala = (bloom: BloomMandala, now: number, isLight: boolean) => {
      const elapsed = now - bloom.startTime;
      const p = Math.min(1, elapsed / bloom.duration);
      if (p >= 1) return false;

      // Smooth cubic expansion & delicate dissolution
      const easeOut = 1 - Math.pow(1 - Math.min(1, p * 1.35), 3);
      const fadeOut = p < 0.58 ? 1 : 1 - Math.pow((p - 0.58) / 0.42, 1.6);
      const r = bloom.maxRadius * easeOut;

      if (!bloom.releasedParticles && p > 0.52) {
        bloom.releasedParticles = true;
        spawnBloomParticles(bloom.x, bloom.y, r);
      }

      const goldStroke = isLight ? `rgba(158, 123, 71, ${0.65 * fadeOut})` : `rgba(216, 184, 136, ${0.72 * fadeOut})`;
      const inkStroke = isLight ? `rgba(17, 19, 23, ${0.32 * fadeOut})` : `rgba(242, 239, 233, ${0.42 * fadeOut})`;
      const faintStroke = isLight ? `rgba(17, 19, 23, ${0.14 * fadeOut})` : `rgba(242, 239, 233, ${0.16 * fadeOut})`;

      ctx.save();
      ctx.translate(bloom.x, bloom.y);
      ctx.rotate(bloom.rotation + p * 0.22);

      // Outer solstice ripple rings
      ctx.strokeStyle = faintStroke;
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.08, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = goldStroke;
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
      ctx.stroke();

      // Inner geometric diamond/hexagram ring
      const innerR = r * 0.28;
      ctx.strokeStyle = inkStroke;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      for (let i = 0; i <= bloom.arms; i++) {
        const a = (Math.PI * 2 * i) / bloom.arms;
        const px = Math.cos(a) * innerR;
        const py = Math.sin(a) * innerR;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Procedural crystalline dendritic arms
      for (let i = 0; i < bloom.arms; i++) {
        const angle = (Math.PI * 2 * i) / bloom.arms;
        ctx.save();
        ctx.rotate(angle);

        const armLen = r * (i % 2 === 0 ? 0.96 : 0.72);
        ctx.strokeStyle = i % 2 === 0 ? goldStroke : inkStroke;
        ctx.lineWidth = i % 2 === 0 ? 1.05 : 0.75;

        ctx.beginPath();
        ctx.moveTo(innerR * 0.45, 0);
        ctx.lineTo(armLen, 0);

        // Two tiers of crystalline frost chevrons
        const branch1 = armLen * 0.48;
        const branch2 = armLen * 0.74;
        const span1 = armLen * 0.16;
        const span2 = armLen * 0.11;

        ctx.moveTo(branch1, 0);
        ctx.lineTo(branch1 + span1 * 0.82, -span1);
        ctx.moveTo(branch1, 0);
        ctx.lineTo(branch1 + span1 * 0.82, span1);

        ctx.moveTo(branch2, 0);
        ctx.lineTo(branch2 + span2 * 0.82, -span2);
        ctx.moveTo(branch2, 0);
        ctx.lineTo(branch2 + span2 * 0.82, span2);
        ctx.stroke();

        // Luminous crystal tip node
        ctx.fillStyle = goldStroke;
        ctx.beginPath();
        ctx.arc(armLen, 0, 1.6 * fadeOut, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }

      // Soft central star glow
      const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.35);
      grad.addColorStop(0, isLight ? `rgba(158, 123, 71, ${0.22 * fadeOut})` : `rgba(216, 184, 136, ${0.28 * fadeOut})`);
      grad.addColorStop(1, 'rgba(216, 184, 136, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.35, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
      return true;
    };

    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) * 0.001);
      lastTime = now;

      const s = stateRef.current;
      const isLight = s.theme === 'light';
      const particleVisibility = s.solsticeEnabled ? 1 : 0.14;

      ctx.clearRect(0, 0, width, height);

      // Hold-to-Bloom charging ring
      if (holdState.active && !holdState.triggered) {
        const heldMs = now - holdState.startTime;
        const progress = Math.min(1, heldMs / HOLD_DURATION_MS);

        if (heldMs > 90) {
          const ringRadius = 18 + (1 - progress) * 18;
          ctx.save();
          ctx.translate(holdState.x, holdState.y);

          ctx.strokeStyle = isLight
            ? `rgba(158, 123, 71, ${0.2 + progress * 0.55})`
            : `rgba(216, 184, 136, ${0.24 + progress * 0.65})`;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.arc(0, 0, ringRadius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
          ctx.stroke();

          // Subtle pulsing core dot
          ctx.fillStyle = isLight ? 'rgba(158, 123, 71, 0.7)' : 'rgba(216, 184, 136, 0.8)';
          ctx.beginPath();
          ctx.arc(0, 0, 1.5 + progress * 2.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        if (progress >= 1) {
          holdState.triggered = true;
          blooms.push({
            x: holdState.x,
            y: holdState.y,
            startTime: now,
            duration: 2700,
            maxRadius: Math.min(width, height) * 0.24 + 52,
            rotation: Math.random() * Math.PI * 2,
            arms: 12,
            seed: Math.random(),
            releasedParticles: false,
          });

          if (!s.hasBloomed) {
            s.hasBloomed = true;
            onFirstBloomRef.current?.();
          }
        }
      }

      // Parallax offset from cursor
      const parallaxX = (s.mouseX - 0.5) * -28;
      const parallaxY = (s.mouseY - 0.5) * -20;

      // Update & draw frost particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];

        if (pt.maxLife !== undefined && pt.life !== undefined) {
          pt.life += dt;
          if (pt.life >= pt.maxLife) {
            particles.splice(i, 1);
            continue;
          }
          pt.vx *= 0.985;
          pt.vy *= 0.985;
          pt.vy += 0.008;
          pt.x += pt.vx;
          pt.y += pt.vy;
        } else if (!s.reducedMotion) {
          // Gentle organic drift
          pt.phase += dt * pt.twinkleSpeed;
          const sway = Math.sin(pt.phase) * 0.14 * pt.depth;

          // Fluid cursor repulsion / wake physics
          if (s.pointerActive) {
            const dx = pt.x - s.pointerPxX;
            const dy = pt.y - s.pointerPxY;
            const distSq = dx * dx + dy * dy;
            const influence = 130 * pt.depth + 45;
            if (distSq < influence * influence && distSq > 1) {
              const dist = Math.sqrt(distSq);
              const force = (1 - dist / influence) * 0.42 * pt.depth;
              if (holdState.active && !holdState.triggered) {
                // Gently draw frost motes inward while charging a crystal
                pt.vx -= (dx / dist) * force * 0.45;
                pt.vy -= (dy / dist) * force * 0.45;
              } else {
                pt.vx += (dx / dist) * force + s.pointerVx * 0.025 * pt.depth;
                pt.vy += (dy / dist) * force + s.pointerVy * 0.025 * pt.depth;
              }
            }
          }

          pt.vx *= 0.965;
          pt.vy = pt.vy * 0.965 + (0.14 + 0.22 * pt.depth) * 0.035;

          pt.x += pt.vx + sway;
          pt.y += pt.vy;

          if (pt.y > height + 18) {
            pt.y = -14;
            pt.x = Math.random() * width;
          }
          if (pt.x < -18) pt.x = width + 14;
          if (pt.x > width + 18) pt.x = -14;
        }

        const lifeFade =
          pt.maxLife !== undefined && pt.life !== undefined
            ? 1 - pt.life / pt.maxLife
            : 1;
        const twinkle = 0.72 + 0.28 * Math.sin(pt.phase * 1.4);
        const alpha = pt.baseAlpha * twinkle * lifeFade * (pt.maxLife ? 1 : particleVisibility);

        if (alpha <= 0.008) continue;

        const drawX = pt.x + parallaxX * pt.depth;
        const drawY = pt.y + parallaxY * pt.depth;

        let rgb = isLight ? '17, 19, 23' : '242, 239, 233';
        if (pt.tint === 'gold') {
          rgb = isLight ? '158, 123, 71' : '216, 184, 136';
        } else if (pt.tint === 'teal') {
          rgb = isLight ? '115, 148, 166' : '116, 186, 206';
        }

        if (pt.radius > 2.3) {
          const g = ctx.createRadialGradient(drawX, drawY, 0, drawX, drawY, pt.radius * 2.2);
          g.addColorStop(0, `rgba(${rgb}, ${alpha * 0.85})`);
          g.addColorStop(1, `rgba(${rgb}, 0)`);
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(drawX, drawY, pt.radius * 2.2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(${rgb}, ${alpha})`;
          ctx.beginPath();
          ctx.arc(drawX, drawY, pt.radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Draw active Hold-to-Bloom mandalas
      for (let i = blooms.length - 1; i >= 0; i--) {
        const alive = drawBloomMandala(blooms[i], now, isLight);
        if (!alive) blooms.splice(i, 1);
      }

      // Decay pointer velocity
      s.pointerVx *= 0.85;
      s.pointerVy *= 0.85;

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      document.removeEventListener('pointerleave', onPointerLeave);
    };
  }, []);

  return (
    <div className="fixed inset-0 z-0 pointer-events-none" aria-hidden="true">
      <canvas
        ref={glCanvasRef}
        className="w-full h-full block"
        style={{ backgroundColor: 'var(--bg)' }}
      />
      <canvas
        ref={fxCanvasRef}
        className="fixed inset-0 w-full h-full block"
      />
    </div>
  );
}
