import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchScores,
  getLastPlayerName,
  loadLocalScores,
  MAX_HIGH_SCORES,
  saveScore,
  type SaveScoreResult,
  type ScoreEntry,
  type StorageMode,
} from '../utils/scoreboard';

import type { ThemeMode } from '../hooks/useThemeTransition';

interface GiftGameProps {
  theme: ThemeMode;
  onExit: () => void;
}

type GamePhase = 'ready' | 'playing' | 'gameover';

interface GiftPalette {
  box: string;
  shade: string;
  ribbon: string;
  bow: string;
}

interface GiftObstacle {
  x: number;
  y: number;
  width: number;
  height: number;
  palette: GiftPalette;
  stacked?: boolean;
  topPalette?: GiftPalette;
  flying?: boolean;
  bobPhase?: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

interface Snowflake {
  x: number;
  y: number;
  r: number;
  speedY: number;
  drift: number;
  phase: number;
}

interface SceneryProp {
  x: number;
  scale: number;
  layer: 0 | 1;
  kind: 'tree' | 'ger';
  ornamentColor: string;
}

const GIFT_PALETTES: GiftPalette[] = [
  { box: '#EF476F', shade: '#C93257', ribbon: '#FFD166', bow: '#FFE49E' }, // Ruby & Gold
  { box: '#06D6A0', shade: '#04A77D', ribbon: '#FFF4E6', bow: '#FFD166' }, // Emerald & Cream
  { box: '#3A86FF', shade: '#2563CC', ribbon: '#FFBE0B', bow: '#FF6B9D' }, // Sapphire & Marigold
  { box: '#9B5DE5', shade: '#793EC4', ribbon: '#F15BB5', bow: '#FEE440' }, // Plum & Berry
  { box: '#FF7B54', shade: '#D95A36', ribbon: '#06D6A0', bow: '#FFF4E6' }, // Tangerine & Mint
  { box: '#F15BB5', shade: '#C93A91', ribbon: '#00F5D4', bow: '#FFF4E6' }, // Candy Rose & Aqua
];

const FAIRY_LIGHT_COLORS = ['#FF595E', '#FFCA3A', '#8AC926', '#1982C4', '#FF70A6', '#06D6A0'];

const RUNNER_CALLOUTS = ['Ella on the run!', 'Amelia on the run!'] as const;

const BASE_SPEED = 330;
const MAX_SPEED = 860;
const GRAVITY = 2150;
const JUMP_VELOCITY = -760;

// Tiny Web Audio synthesizer for crisp festive sound effects (zero asset files)
function playTone(
  type: 'jump' | 'milestone' | 'gameover',
  muted: boolean,
  audioCtxRef: React.MutableRefObject<AudioContext | null>
) {
  if (muted || typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioCtx();
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'jump') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(380, now);
      osc.frequency.exponentialRampToValueAtTime(720, now + 0.11);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.start(now);
      osc.stop(now + 0.14);
    } else if (type === 'milestone') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.setValueAtTime(783.99, now + 0.08);
      osc.frequency.setValueAtTime(1046.5, now + 0.16);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.start(now);
      osc.stop(now + 0.35);
    } else {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.24);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.start(now);
      osc.stop(now + 0.28);
    }
  } catch {
    // Ignore audio errors
  }
}

export function GiftGame({ theme, onExit }: GiftGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const themeRef = useRef<ThemeMode>(theme);
  themeRef.current = theme;

  const [phase, setPhase] = useState<GamePhase>('ready');
  const [score, setScore] = useState(0);
  const [speedMultiplier, setSpeedMultiplier] = useState(1);
  const [scores, setScores] = useState<ScoreEntry[]>(() => loadLocalScores());
  const [storageMode, setStorageMode] = useState<StorageMode>('local');
  const [saving, setSaving] = useState(false);
  const [playerName, setPlayerName] = useState(() => getLastPlayerName());
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [scoreSaved, setScoreSaved] = useState(false);
  const [showScoreboard, setShowScoreboard] = useState(false);
  const [muted, setMuted] = useState(false);
  const touchStartYRef = useRef<number | null>(null);

  // Load global leaderboard on mount (falls back to localStorage automatically)
  useEffect(() => {
    let active = true;
    fetchScores().then((res) => {
      if (!active) return;
      setScores(res.scores);
      setStorageMode(res.mode);
    });
    return () => {
      active = false;
    };
  }, []);

  const bestScore = scores.length > 0 ? scores[0].score : 0;

  const gameRef = useRef({
    phase: 'ready' as GamePhase,
    width: 960,
    height: 440,
    groundY: 368,
    speed: BASE_SPEED,
    distance: 0,
    score: 0,
    lastMilestone: 0,
    milestoneBanner: { text: '', timer: 0 },
    player: {
      x: 112,
      y: 368,
      vy: 0,
      width: 36,
      height: 54,
      onGround: true,
      runPhase: 0,
      scarfPhase: 0,
      coyoteTimer: 0,
    },
    obstacles: [] as GiftObstacle[],
    nextSpawnIn: 1.0,
    particles: [] as Particle[],
    snowflakes: [] as Snowflake[],
    props: [] as SceneryProp[],
    muted: false,
  });

  useEffect(() => {
    gameRef.current.muted = muted;
  }, [muted]);

  const spawnBurst = useCallback((x: number, y: number, count: number, colorful: boolean) => {
    const g = gameRef.current;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 210;
      g.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 90,
        size: colorful ? 3 + Math.random() * 4 : 2 + Math.random() * 2.5,
        color: colorful
          ? FAIRY_LIGHT_COLORS[i % FAIRY_LIGHT_COLORS.length]
          : 'rgba(255, 250, 245, 0.9)',
        life: 0,
        maxLife: 0.45 + Math.random() * 0.45,
      });
    }
  }, []);

  const startRun = useCallback(() => {
    const g = gameRef.current;
    g.phase = 'playing';
    g.speed = BASE_SPEED;
    g.distance = 0;
    g.score = 0;
    g.lastMilestone = 0;
    const callout = RUNNER_CALLOUTS[Math.floor(Math.random() * RUNNER_CALLOUTS.length)];
    g.milestoneBanner = { text: callout, timer: 1.85 };
    g.obstacles = [];
    g.particles = [];
    g.nextSpawnIn = 0.85;
    g.player.y = g.groundY;
    g.player.vy = 0;
    g.player.onGround = true;
    g.player.coyoteTimer = 0;

    setScore(0);
    setSpeedMultiplier(1);
    setScoreSaved(false);
    setSaveFeedback(null);
    setShowScoreboard(false);
    setPhase('playing');
  }, []);

  const triggerJump = useCallback(() => {
    const g = gameRef.current;
    if (g.phase === 'ready') {
      startRun();
    }
    if (g.phase !== 'playing') return;

    if (g.player.onGround || g.player.coyoteTimer > 0) {
      g.player.vy = JUMP_VELOCITY;
      g.player.onGround = false;
      g.player.coyoteTimer = 0;
      spawnBurst(g.player.x + 12, g.groundY - 2, 8, false);
      playTone('jump', g.muted, audioCtxRef);
    }
  }, [startRun, spawnBurst]);

  const triggerFastFall = useCallback(() => {
    const g = gameRef.current;
    if (g.phase === 'playing' && !g.player.onGround && g.player.vy < 460) {
      g.player.vy = 540;
    }
  }, []);

  // Keyboard controls (disabled while typing name in input)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        if (gameRef.current.phase === 'gameover') {
          if (scoreSaved) startRun();
        } else {
          triggerJump();
        }
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        triggerFastFall();
      } else if (e.code === 'Escape') {
        if (showScoreboard) {
          setShowScoreboard(false);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [triggerJump, triggerFastFall, startRun, scoreSaved, showScoreboard]);

  // Focus name input automatically on game over
  useEffect(() => {
    if (phase === 'gameover' && !scoreSaved) {
      const id = window.setTimeout(() => {
        nameInputRef.current?.focus();
      }, 120);
      return () => window.clearTimeout(id);
    }
  }, [phase, scoreSaved]);

  const handleSaveScore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (scoreSaved || saving) return;
    setSaving(true);
    const result: SaveScoreResult = await saveScore(playerName, score);
    setSaving(false);
    setScores(result.scores);
    setStorageMode(result.mode);
    setScoreSaved(true);

    const suffix = result.mode === 'global' ? '' : ' (saved locally)';
    if (result.status === 'improved') {
      setSaveFeedback(`New personal best saved (${result.bestForName})${suffix}!`);
    } else if (result.status === 'kept_higher') {
      setSaveFeedback(`Kept your higher score (${result.bestForName})${suffix}.`);
    } else if (result.status === 'outside_top_10') {
      setSaveFeedback(`Only the Top ${MAX_HIGH_SCORES} scores are kept.`);
    } else {
      setSaveFeedback(`Saved to Top ${MAX_HIGH_SCORES}${suffix}.`);
    }
  };

  // Main 60fps Canvas Game Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const g = gameRef.current;

    const initScenery = (w: number, h: number) => {
      g.snowflakes = Array.from({ length: 65 }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 1 + Math.random() * 2.6,
        speedY: 18 + Math.random() * 38,
        drift: 0.4 + Math.random() * 1.1,
        phase: Math.random() * Math.PI * 2,
      }));

      g.props = Array.from({ length: 12 }, (_, i) => ({
        x: (w / 9) * i + Math.random() * 55,
        scale: i % 2 === 0 ? 0.68 + Math.random() * 0.2 : 0.92 + Math.random() * 0.26,
        layer: (i % 2) as 0 | 1,
        kind: i % 3 === 1 ? 'ger' : 'tree',
        ornamentColor: FAIRY_LIGHT_COLORS[i % FAIRY_LIGHT_COLORS.length],
      }));
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      g.width = Math.max(320, Math.floor(rect.width));
      g.height = Math.max(280, Math.floor(rect.height));
      g.groundY = Math.floor(g.height * 0.81);
      g.player.x = Math.min(130, Math.max(64, Math.floor(g.width * 0.13)));
      if (g.player.onGround) {
        g.player.y = g.groundY;
      }

      canvas.width = Math.floor(g.width * dpr);
      canvas.height = Math.floor(g.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (g.snowflakes.length === 0) {
        initScenery(g.width, g.height);
      }
    };

    resize();
    window.addEventListener('resize', resize);

    const spawnObstacle = () => {
      const palette = GIFT_PALETTES[Math.floor(Math.random() * GIFT_PALETTES.length)];
      const roll = Math.random();

      if (g.score > 160 && roll < 0.2) {
        // Floating festive gift-balloon/ornament at jump height
        const size = 34;
        g.obstacles.push({
          x: g.width + 40,
          y: g.groundY - 58 - Math.random() * 26,
          width: size,
          height: size,
          palette,
          flying: true,
          bobPhase: Math.random() * Math.PI * 2,
        });
      } else if (g.score > 70 && roll < 0.48) {
        // Stacked double colorful gift tower
        const width = 38 + Math.floor(Math.random() * 8);
        const height = 56 + Math.floor(Math.random() * 10);
        const topPalette =
          GIFT_PALETTES[(GIFT_PALETTES.indexOf(palette) + 2) % GIFT_PALETTES.length];
        g.obstacles.push({
          x: g.width + 40,
          y: g.groundY - height,
          width,
          height,
          palette,
          stacked: true,
          topPalette,
        });
      } else {
        // Classic colorful wrapped gift box
        const width = 32 + Math.floor(Math.random() * 18);
        const height = 34 + Math.floor(Math.random() * 18);
        g.obstacles.push({
          x: g.width + 40,
          y: g.groundY - height,
          width,
          height,
          palette,
        });
      }
    };

    const drawGiftBox = (
      x: number,
      y: number,
      w: number,
      h: number,
      p: GiftPalette
    ) => {
      // Soft snow shadow on ground
      ctx.save();

      // Main box body
      ctx.fillStyle = p.box;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 5);
      ctx.fill();

      // Side depth shading
      ctx.fillStyle = p.shade;
      ctx.beginPath();
      ctx.roundRect(x + w * 0.72, y, w * 0.28, h, [0, 5, 5, 0]);
      ctx.fill();

      // Lid overhang
      ctx.fillStyle = p.box;
      ctx.beginPath();
      ctx.roundRect(x - 2, y, w + 4, Math.max(8, h * 0.22), 3);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(x, y + Math.max(8, h * 0.22), w, 2);

      // Vertical & horizontal festive ribbons
      const ribW = Math.max(5, w * 0.17);
      ctx.fillStyle = p.ribbon;
      ctx.fillRect(x + (w - ribW) / 2, y, ribW, h);
      ctx.fillRect(x, y + h * 0.48, w, Math.max(4, h * 0.14));

      // Cute bow loops on top
      const cx = x + w / 2;
      ctx.strokeStyle = p.bow;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(cx - 6, y - 4, 6, 4, -0.35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx + 6, y - 4, 6, 4, 0.35, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = p.ribbon;
      ctx.beginPath();
      ctx.arc(cx, y - 1, 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    };

    const drawSmallGirl = (
      px: number,
      py: number,
      runPhase: number,
      scarfPhase: number,
      onGround: boolean,
      isGameOver: boolean
    ) => {
      ctx.save();
      // py is the bottom of her boots (groundY when grounded)
      const bob = onGround && !isGameOver ? Math.abs(Math.sin(runPhase)) * 3.5 : 0;
      ctx.translate(px, py - bob);

      // Ground contact shadow
      if (onGround) {
        ctx.fillStyle = 'rgba(18, 24, 48, 0.26)';
        ctx.beginPath();
        ctx.ellipse(18, bob + 1, 16, 4, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Animated boots / legs
      const stride = onGround && !isGameOver ? Math.sin(runPhase) * 9 : 6;
      const backLift = onGround && !isGameOver ? Math.max(0, -Math.cos(runPhase)) * 4 : 4;
      const frontLift = onGround && !isGameOver ? Math.max(0, Math.cos(runPhase)) * 4 : 6;

      // Back leg + boot
      ctx.strokeStyle = '#332940';
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(15, -14);
      ctx.lineTo(14 - stride, -3 - backLift);
      ctx.stroke();
      ctx.fillStyle = '#5C3D2E';
      ctx.beginPath();
      ctx.roundRect(10 - stride, -6 - backLift, 9, 6, 3);
      ctx.fill();

      // Front leg + boot
      ctx.beginPath();
      ctx.moveTo(20, -14);
      ctx.lineTo(20 + stride, -3 - frontLift);
      ctx.stroke();
      ctx.fillStyle = '#7A4E3A';
      ctx.beginPath();
      ctx.roundRect(17 + stride, -6 - frontLift, 9, 6, 3);
      ctx.fill();

      // Fluttering holiday scarf tail behind her
      const wave1 = Math.sin(scarfPhase) * 4;
      const wave2 = Math.cos(scarfPhase * 1.2) * 5;
      ctx.strokeStyle = '#06D6A0';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(13, -33);
      ctx.quadraticCurveTo(2, -31 + wave1, -10, -27 + wave2);
      ctx.stroke();
      // Gold stripe on scarf
      ctx.strokeStyle = '#FFD166';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(10, -32.5);
      ctx.quadraticCurveTo(1, -30.5 + wave1, -9, -27 + wave2);
      ctx.stroke();

      // Cozy ruby-red holiday A-line winter coat
      ctx.fillStyle = '#EF476F';
      ctx.beginPath();
      ctx.moveTo(11, -34);
      ctx.lineTo(25, -34);
      ctx.lineTo(30, -12);
      ctx.lineTo(6, -12);
      ctx.closePath();
      ctx.fill();

      // White faux-fur coat hem & buttons
      ctx.fillStyle = '#FFF8F0';
      ctx.beginPath();
      ctx.roundRect(5, -15, 26, 4.5, 2);
      ctx.fill();
      ctx.fillStyle = '#FFD166';
      ctx.beginPath();
      ctx.arc(20, -27, 1.5, 0, Math.PI * 2);
      ctx.arc(21, -21, 1.5, 0, Math.PI * 2);
      ctx.fill();

      // Swinging arm with cozy mitten
      const armSwing = onGround && !isGameOver ? -Math.sin(runPhase) * 7 : -9;
      ctx.strokeStyle = '#D6385E';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(18, -30);
      ctx.lineTo(23 + armSwing * 0.7, -21 + (onGround ? 0 : -6));
      ctx.stroke();
      ctx.fillStyle = '#FFD166';
      ctx.beginPath();
      ctx.arc(24 + armSwing * 0.7, -20 + (onGround ? 0 : -6), 3.3, 0, Math.PI * 2);
      ctx.fill();

      // Scarf collar
      ctx.fillStyle = '#06D6A0';
      ctx.beginPath();
      ctx.roundRect(10, -37, 17, 5.5, 3);
      ctx.fill();

      // Dark flowing pigtail behind head
      ctx.fillStyle = '#2B1E2E';
      ctx.beginPath();
      ctx.ellipse(6, -42 + wave1 * 0.25, 6.5, 4.2, -0.35, 0, Math.PI * 2);
      ctx.fill();

      // Head / face
      ctx.fillStyle = '#FFE0C8';
      ctx.beginPath();
      ctx.arc(19, -45, 10.5, 0, Math.PI * 2);
      ctx.fill();

      // Hair bangs
      ctx.fillStyle = '#2B1E2E';
      ctx.beginPath();
      ctx.arc(18.5, -47, 10.5, Math.PI * 0.92, Math.PI * 1.95);
      ctx.fill();

      // Rosy winter cheek
      ctx.fillStyle = 'rgba(255, 107, 139, 0.55)';
      ctx.beginPath();
      ctx.ellipse(23.5, -42.5, 2.6, 1.7, 0, 0, Math.PI * 2);
      ctx.fill();

      // Eyes & expression
      ctx.fillStyle = '#1E152A';
      if (isGameOver) {
        // Cute surprised X eye
        ctx.strokeStyle = '#1E152A';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(21.5, -47.5);
        ctx.lineTo(25, -44);
        ctx.moveTo(25, -47.5);
        ctx.lineTo(21.5, -44);
        ctx.stroke();
        // Little "o" mouth
        ctx.beginPath();
        ctx.arc(24.5, -40, 1.8, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        // Bright happy eye
        ctx.beginPath();
        ctx.arc(23.5, -45.5, 1.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(24, -46.1, 0.6, 0, Math.PI * 2);
        ctx.fill();

        // Happy smile (or excited open smile while jumping)
        ctx.strokeStyle = '#9E4B5A';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        if (!onGround) {
          ctx.arc(24, -40.8, 2.1, 0, Math.PI);
        } else {
          ctx.arc(23.5, -41.5, 2.2, 0.15, Math.PI * 0.85);
        }
        ctx.stroke();
      }

      // Festive knit beanie + bouncing white pom-pom
      ctx.fillStyle = '#FFBE0B';
      ctx.beginPath();
      ctx.arc(18, -50.5, 10.5, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#FFF8F0';
      ctx.beginPath();
      ctx.roundRect(7.5, -52.5, 21.5, 4.2, 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(17.5, -62.5 + wave1 * 0.2, 4.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    };

    const drawScenery = (now: number) => {
      const { width: w, height: h, groundY } = g;
      const isLight = themeRef.current === 'light';

      // Obsidian Solstice / Frost Paper sky matching the Home Page palette
      const sky = ctx.createLinearGradient(0, 0, 0, groundY);
      if (isLight) {
        sky.addColorStop(0, '#E8ECF0');
        sky.addColorStop(0.55, '#D7E2EA');
        sky.addColorStop(1, '#F0ECE4');
      } else {
        sky.addColorStop(0, '#060709');
        sky.addColorStop(0.48, '#0B1A22');
        sky.addColorStop(0.82, '#123544');
        sky.addColorStop(1, '#1E293B');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Soft Solstice aurora ribbon matching the home shader
      const auroraGrad = ctx.createLinearGradient(0, h * 0.12, w, h * 0.48);
      auroraGrad.addColorStop(0, isLight ? 'rgba(158, 123, 71, 0.08)' : 'rgba(18, 53, 68, 0.34)');
      auroraGrad.addColorStop(0.5, isLight ? 'rgba(6, 214, 160, 0.08)' : 'rgba(6, 214, 160, 0.11)');
      auroraGrad.addColorStop(1, isLight ? 'rgba(158, 123, 71, 0.08)' : 'rgba(216, 184, 136, 0.14)');
      ctx.fillStyle = auroraGrad;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.34);
      for (let x = 0; x <= w; x += 60) {
        const y = h * 0.25 + Math.sin(x * 0.006 + now * 0.0012) * 26;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h * 0.52);
      ctx.lineTo(0, h * 0.52);
      ctx.closePath();
      ctx.fill();

      // Champagne Gold Solstice crescent moon
      ctx.save();
      const moonX = w * 0.84;
      const moonY = h * 0.2;
      const moonGlow = ctx.createRadialGradient(moonX, moonY, 8, moonX, moonY, 54);
      moonGlow.addColorStop(0, isLight ? 'rgba(158, 123, 71, 0.22)' : 'rgba(216, 184, 136, 0.32)');
      moonGlow.addColorStop(1, 'rgba(216, 184, 136, 0)');
      ctx.fillStyle = moonGlow;
      ctx.beginPath();
      ctx.arc(moonX, moonY, 54, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = isLight ? '#9E7B47' : '#F2EFE9';
      ctx.beginPath();
      ctx.arc(moonX, moonY, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = isLight ? '#DCE5EC' : '#0A161D';
      ctx.beginPath();
      ctx.arc(moonX + 7, moonY - 4, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Distant snowy solstice hills
      ctx.fillStyle = isLight ? 'rgba(17, 19, 23, 0.06)' : 'rgba(242, 239, 233, 0.07)';
      ctx.beginPath();
      ctx.moveTo(0, groundY);
      for (let x = 0; x <= w; x += 40) {
        const y = groundY - 36 - Math.sin((x + g.distance * 0.08) * 0.008) * 22;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, groundY);
      ctx.closePath();
      ctx.fill();

      // Grounded parallax evergreen pine trees & traditional Mongolian gers (yurts)
      g.props.forEach((prop) => {
        const px = prop.x;
        const baseY = groundY + 1;
        const s = prop.scale;
        ctx.save();
        ctx.translate(px, baseY);
        ctx.scale(s, s);

        if (prop.kind === 'ger') {
          // Cozy Mongolian Ger (Yurt) seated firmly on the snow
          const alpha = prop.layer === 0 ? 0.68 : 0.94;
          ctx.globalAlpha = alpha;

          // Subtle snow shadow / drift anchoring base to ground
          ctx.fillStyle = isLight ? 'rgba(17, 19, 23, 0.12)' : 'rgba(6, 7, 9, 0.38)';
          ctx.beginPath();
          ctx.ellipse(0, 1, 31, 4.5, 0, 0, Math.PI * 2);
          ctx.fill();

          // Warm hearth chimney & gentle drifting winter smoke
          ctx.strokeStyle = isLight ? 'rgba(17, 19, 23, 0.28)' : 'rgba(242, 239, 233, 0.32)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(6, -34);
          ctx.lineTo(6, -45);
          ctx.stroke();

          // Soft curling smoke puffs
          const smokeWave = Math.sin(now * 0.0022 + px * 0.05) * 4;
          ctx.fillStyle = isLight ? 'rgba(17, 19, 23, 0.1)' : 'rgba(242, 239, 233, 0.16)';
          ctx.beginPath();
          ctx.arc(7 + smokeWave * 0.5, -51, 3.2, 0, Math.PI * 2);
          ctx.arc(11 + smokeWave, -59, 4.5, 0, Math.PI * 2);
          ctx.arc(16 + smokeWave * 1.2, -68, 5.2, 0, Math.PI * 2);
          ctx.fill();

          // White / warm bone felt cylindrical wall (hana)
          ctx.fillStyle = isLight ? '#F8F6F1' : '#E8E3D9';
          ctx.beginPath();
          ctx.roundRect(-27, -21, 54, 21, [2, 2, 0, 0]);
          ctx.fill();

          // Subtle side shading for 3D roundness
          ctx.fillStyle = isLight ? 'rgba(17, 19, 23, 0.07)' : 'rgba(18, 53, 68, 0.22)';
          ctx.fillRect(15, -21, 12, 21);

          // Conical felt dome roof (uni)
          ctx.fillStyle = isLight ? '#FFFFFF' : '#F2EFE9';
          ctx.beginPath();
          ctx.moveTo(-29, -20);
          ctx.quadraticCurveTo(-15, -34, -7, -36);
          ctx.lineTo(7, -36);
          ctx.quadraticCurveTo(15, -34, 29, -20);
          ctx.closePath();
          ctx.fill();

          // Wooden crown ring (toono) at apex with warm interior glow
          ctx.fillStyle = '#D8B888';
          ctx.beginPath();
          ctx.roundRect(-7, -38.5, 14, 3.5, 1.5);
          ctx.fill();
          ctx.fillStyle = 'rgba(255, 209, 102, 0.55)';
          ctx.fillRect(-4.5, -36.5, 9, 1.8);

          // Decorative horizontal belt (büs) around the ger
          ctx.strokeStyle = isLight ? 'rgba(158, 123, 71, 0.6)' : 'rgba(216, 184, 136, 0.72)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(-27, -11);
          ctx.lineTo(27, -11);
          ctx.stroke();

          // Traditional painted wooden door (haalga) with warm cozy glow
          ctx.fillStyle = '#C94A38';
          ctx.beginPath();
          ctx.roundRect(-6.5, -17, 13, 17, [1.5, 1.5, 0, 0]);
          ctx.fill();
          ctx.strokeStyle = '#D8B888';
          ctx.lineWidth = 1.1;
          ctx.strokeRect(-5, -15.5, 10, 14.5);
          // Tiny warm lantern highlight on door
          ctx.fillStyle = '#FFD166';
          ctx.beginPath();
          ctx.arc(0, -10, 1.4, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Grounded evergreen pine tree with solid trunk seated in the snow
          ctx.fillStyle = isLight ? 'rgba(74, 54, 42, 0.55)' : 'rgba(92, 66, 48, 0.85)';
          ctx.fillRect(-3.5, -12, 7, 13);

          ctx.fillStyle = isLight
            ? prop.layer === 0
              ? 'rgba(30, 58, 68, 0.28)'
              : 'rgba(18, 53, 68, 0.48)'
            : prop.layer === 0
            ? 'rgba(18, 53, 68, 0.56)'
            : 'rgba(22, 78, 86, 0.82)';

          for (let tier = 0; tier < 3; tier++) {
            const ty = -8 - tier * 17;
            const tw = 24 - tier * 5;
            ctx.beginPath();
            ctx.moveTo(0, ty - 24);
            ctx.lineTo(tw, ty);
            ctx.lineTo(-tw, ty);
            ctx.closePath();
            ctx.fill();
          }
          // Snow cap on tree tip
          ctx.fillStyle = isLight ? 'rgba(255, 255, 255, 0.88)' : 'rgba(242, 239, 233, 0.66)';
          ctx.beginPath();
          ctx.moveTo(0, -66);
          ctx.lineTo(6, -54);
          ctx.lineTo(-6, -54);
          ctx.closePath();
          ctx.fill();

          // Tiny holiday ornament lights on foreground trees
          if (prop.layer === 1) {
            ctx.fillStyle = prop.ornamentColor;
            ctx.beginPath();
            ctx.arc(-6, -26, 2.2, 0, Math.PI * 2);
            ctx.arc(7, -15, 2.0, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
      });

      // Colorful festive fairy-light garland strung along the top
      ctx.save();
      ctx.strokeStyle = isLight ? 'rgba(17, 19, 23, 0.2)' : 'rgba(242, 239, 233, 0.22)';
      ctx.lineWidth = 1.2;
      const sagCount = Math.max(3, Math.floor(w / 210));
      const sagW = w / sagCount;
      ctx.beginPath();
      for (let i = 0; i < sagCount; i++) {
        const sx = i * sagW;
        ctx.moveTo(sx, 8);
        ctx.quadraticCurveTo(sx + sagW * 0.5, 34, sx + sagW, 8);
      }
      ctx.stroke();

      const bulbSpacing = 38;
      for (let bx = 18, idx = 0; bx < w - 12; bx += bulbSpacing, idx++) {
        const localT = (bx % sagW) / sagW;
        const by = 8 + 4 * localT * (1 - localT) * 26;
        const color = FAIRY_LIGHT_COLORS[idx % FAIRY_LIGHT_COLORS.length];
        const pulse = 0.65 + 0.35 * Math.sin(now * 0.004 + idx * 0.9);

        ctx.fillStyle = color;
        ctx.globalAlpha = pulse * 0.34;
        ctx.beginPath();
        ctx.arc(bx, by + 3, 8.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = 0.95;
        ctx.beginPath();
        ctx.arc(bx, by + 3, 3.0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Warm bone / alabaster snowy ground track
      const snowGrad = ctx.createLinearGradient(0, groundY, 0, h);
      if (isLight) {
        snowGrad.addColorStop(0, '#FFFFFF');
        snowGrad.addColorStop(1, '#E6E4DE');
      } else {
        snowGrad.addColorStop(0, '#F2EFE9');
        snowGrad.addColorStop(0.32, '#DCD9D2');
        snowGrad.addColorStop(1, '#B8C2C9');
      }
      ctx.fillStyle = snowGrad;
      ctx.fillRect(0, groundY, w, h - groundY);

      // Champagne gold hairline ground trim & scrolling snow dashes
      ctx.fillStyle = isLight ? 'rgba(158, 123, 71, 0.35)' : 'rgba(216, 184, 136, 0.55)';
      ctx.fillRect(0, groundY, w, 2);

      ctx.fillStyle = isLight ? 'rgba(17, 19, 23, 0.14)' : 'rgba(18, 53, 68, 0.22)';
      const dashOffset = -(g.distance % 48);
      for (let x = dashOffset; x < w; x += 48) {
        ctx.fillRect(x, groundY + 14, 18, 2);
        ctx.fillRect(x + 22, groundY + 26, 10, 1.8);
      }

      // Gently falling frost-snowflakes
      ctx.fillStyle = isLight ? 'rgba(17, 19, 23, 0.35)' : 'rgba(242, 239, 233, 0.78)';
      g.snowflakes.forEach((f) => {
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      });
    };

    let rafId = 0;
    let lastTime = performance.now();
    let scoreUiTick = 0;

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) * 0.001);
      lastTime = now;

      // Update ambient snowfall
      g.snowflakes.forEach((f) => {
        f.phase += dt * f.drift;
        f.y += f.speedY * dt;
        f.x += Math.sin(f.phase) * 14 * dt - (g.phase === 'playing' ? g.speed * 0.08 * dt : 0);
        if (f.y > g.height + 6) {
          f.y = -6;
          f.x = Math.random() * g.width;
        }
        if (f.x < -6) f.x = g.width + 6;
      });

      if (g.phase === 'playing') {
        // Scale base speed gently on narrower mobile screens for fair reaction time
        const mobileFactor = g.width < 540 ? 0.78 : g.width < 768 ? 0.9 : 1;
        const effectiveBase = BASE_SPEED * mobileFactor;
        const effectiveMax = MAX_SPEED * mobileFactor;
        const targetSpeed = Math.min(effectiveMax, effectiveBase + g.score * 0.52 * mobileFactor);
        g.speed += (targetSpeed - g.speed) * Math.min(1, dt * 3);
        g.distance += g.speed * dt;
        g.score = Math.floor(g.distance / (18 * mobileFactor));

        // Milestone celebration every 100 points
        const milestone = Math.floor(g.score / 100) * 100;
        if (milestone >= 100 && milestone > g.lastMilestone) {
          g.lastMilestone = milestone;
          g.milestoneBanner = { text: `${milestone} pts! ✨`, timer: 1.4 };
          spawnBurst(g.player.x + 22, g.player.y - 44, 18, true);
          playTone('milestone', g.muted, audioCtxRef);
        }

        if (g.milestoneBanner.timer > 0) {
          g.milestoneBanner.timer = Math.max(0, g.milestoneBanner.timer - dt);
        }

        // Scroll parallax trees & Mongolian gers
        g.props.forEach((prop) => {
          const factor = prop.layer === 0 ? 0.18 : 0.34;
          prop.x -= g.speed * factor * dt;
          if (prop.x < -70) {
            prop.x = g.width + 50 + Math.random() * 110;
          }
        });

        // Player jump & gravity physics
        const p = g.player;
        p.runPhase += dt * (g.speed / 26);
        p.scarfPhase += dt * (7 + g.speed / 85);

        if (!p.onGround) {
          p.vy += GRAVITY * dt;
          p.y += p.vy * dt;
          if (p.y >= g.groundY) {
            p.y = g.groundY;
            p.vy = 0;
            p.onGround = true;
            spawnBurst(p.x + 16, g.groundY - 2, 5, false);
          }
        } else {
          p.coyoteTimer = 0.085;
        }
        if (!p.onGround && p.coyoteTimer > 0) {
          p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
        }

        // Spawn colorful gifts with dynamic spacing scaled to speed
        g.nextSpawnIn -= dt;
        if (g.nextSpawnIn <= 0) {
          spawnObstacle();
          const minGapSec = Math.max(0.58, 1.18 - (g.speed - BASE_SPEED) / 920);
          g.nextSpawnIn = minGapSec + Math.random() * 0.72;
        }

        // Move obstacles & check forgiving AABB collision
        const hitPadX = 9;
        const hitPadY = 7;
        const px1 = p.x + 8;
        const py1 = p.y - p.height + 10;
        const px2 = p.x + p.width - 7;
        const py2 = p.y - 3;

        for (let i = g.obstacles.length - 1; i >= 0; i--) {
          const ob = g.obstacles[i];
          ob.x -= g.speed * dt;
          if (ob.flying && ob.bobPhase !== undefined) {
            ob.bobPhase += dt * 4.2;
          }

          if (ob.x + ob.width < -60) {
            g.obstacles.splice(i, 1);
            continue;
          }

          const obY = ob.flying && ob.bobPhase !== undefined
            ? ob.y + Math.sin(ob.bobPhase) * 8
            : ob.y;

          const ox1 = ob.x + hitPadX;
          const oy1 = obY + hitPadY;
          const ox2 = ob.x + ob.width - hitPadX;
          const oy2 = obY + ob.height - 2;

          if (px1 < ox2 && px2 > ox1 && py1 < oy2 && py2 > oy1) {
            g.phase = 'gameover';
            spawnBurst(p.x + 20, p.y - 26, 22, true);
            playTone('gameover', g.muted, audioCtxRef);
            setScore(g.score);
            setPhase('gameover');
            break;
          }
        }

        scoreUiTick += dt;
        if (scoreUiTick >= 0.08) {
          scoreUiTick = 0;
          setScore(g.score);
          const mobileFactor = g.width < 540 ? 0.78 : g.width < 768 ? 0.9 : 1;
          setSpeedMultiplier(Number((g.speed / (BASE_SPEED * mobileFactor)).toFixed(1)));
        }
      } else {
        // Idle breathing scarf animation
        g.player.scarfPhase += dt * 4.5;
      }

      // Update burst particles
      for (let i = g.particles.length - 1; i >= 0; i--) {
        const pt = g.particles[i];
        pt.life += dt;
        if (pt.life >= pt.maxLife) {
          g.particles.splice(i, 1);
          continue;
        }
        pt.vy += 460 * dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
      }

      // Render frame
      drawScenery(now);

      // Draw colorful gift obstacles
      g.obstacles.forEach((ob) => {
        const drawY =
          ob.flying && ob.bobPhase !== undefined
            ? ob.y + Math.sin(ob.bobPhase) * 8
            : ob.y;

        if (ob.stacked && ob.topPalette) {
          const bottomH = Math.floor(ob.height * 0.56);
          const topH = ob.height - bottomH;
          const topW = Math.floor(ob.width * 0.78);
          drawGiftBox(ob.x, drawY + topH, ob.width, bottomH, ob.palette);
          drawGiftBox(
            ob.x + (ob.width - topW) / 2,
            drawY,
            topW,
            topH + 2,
            ob.topPalette
          );
        } else {
          drawGiftBox(ob.x, drawY, ob.width, ob.height, ob.palette);
          // Little festive sparkle string if flying
          if (ob.flying) {
            ctx.strokeStyle = 'rgba(255, 232, 163, 0.55)';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(ob.x + ob.width / 2, drawY - 7);
            ctx.lineTo(ob.x + ob.width / 2, drawY - 22);
            ctx.stroke();
          }
        }
      });

      // Draw small girl character
      drawSmallGirl(
        g.player.x,
        g.player.y,
        g.player.runPhase,
        g.player.scarfPhase,
        g.player.onGround,
        g.phase === 'gameover'
      );

      // Draw confetti & snow burst particles
      g.particles.forEach((pt) => {
        const alpha = 1 - pt.life / pt.maxLife;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // Floating start / milestone callout
      if (g.milestoneBanner.timer > 0) {
        const alpha = Math.min(1, g.milestoneBanner.timer * 1.35);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = '300 24px "Fraunces", Georgia, serif';
        ctx.fillStyle = themeRef.current === 'light' ? '#9E7B47' : '#D8B888';
        ctx.textAlign = 'center';
        ctx.fillText(
          g.milestoneBanner.text,
          g.width * 0.5,
          g.height * 0.28 - (1.85 - Math.min(1.85, g.milestoneBanner.timer)) * 12
        );
        ctx.restore();
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [spawnBurst]);

  return (
    <div
      className="fixed inset-0 z-30 flex flex-col items-center justify-between px-4 py-5 sm:p-9 md:p-11 overflow-y-auto"
      style={{
        color: 'var(--ink)',
        userSelect: 'auto',
        paddingTop: 'max(1.25rem, env(safe-area-inset-top))',
        paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))',
      }}
    >
      {/* Top Editorial HUD Bar matching Home Page */}
      <header className="w-full max-w-5xl flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3.5">
          <button
            type="button"
            onClick={onExit}
            className="hud-pill inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 font-mono"
          >
            <span aria-hidden="true" style={{ color: 'var(--accent)' }}>
              ←
            </span>
            <span>ganzo</span>
          </button>

          <h1
            className="text-2xl sm:text-3xl font-light tracking-[-0.03em]"
            style={{
              fontFamily: '"Fraunces", Georgia, serif',
              fontVariationSettings: "'wght' 340, 'opsz' 72, 'SOFT' 30",
              color: 'var(--ink)',
            }}
          >
            Gift Game
          </h1>
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5">
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Unmute game sound' : 'Mute game sound'}
            className="hud-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-mono"
          >
            <span aria-hidden="true">{muted ? '🔇' : '🔔'}</span>
            <span className="hidden sm:inline">{muted ? 'Muted' : 'Sound'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowScoreboard((s) => !s)}
            className="hud-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-mono"
            style={{
              borderColor: showScoreboard ? 'var(--border-strong)' : undefined,
              color: showScoreboard ? 'var(--accent)' : undefined,
            }}
          >
            <span aria-hidden="true" style={{ color: 'var(--accent)' }}>
              🏆
            </span>
            <span>Top {MAX_HIGH_SCORES} ({scores.length})</span>
          </button>
        </div>
      </header>

      {/* Main Game Stage */}
      <main className="w-full max-w-5xl flex-1 flex flex-col items-center justify-center my-4 gap-3.5">
        {/* Live Score & Speed Readout */}
        <div
          className="w-full flex items-center justify-between px-1 text-[11.5px] font-mono tracking-[0.03em]"
          style={{ color: 'var(--ink-muted)' }}
        >
          <div className="flex items-center gap-4">
            <span>
              Score:{' '}
              <strong
                className="text-base font-light tabular-nums"
                style={{ fontFamily: '"Fraunces", Georgia, serif', color: 'var(--accent)' }}
              >
                {String(score).padStart(4, '0')}
              </strong>
            </span>
            <span>
              Best:{' '}
              <strong className="tabular-nums" style={{ color: 'var(--ink)' }}>
                {String(Math.max(bestScore, score)).padStart(4, '0')}
              </strong>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span>Speed</span>
            <span
              className="hud-pill px-2.5 py-0.5 rounded-full tabular-nums"
              style={{ color: 'var(--accent)' }}
            >
              {speedMultiplier.toFixed(1)}x
            </span>
          </div>
        </div>

        {/* Interactive 2D Runner Canvas Container */}
        <div
          className="relative w-full h-[50dvh] min-h-[290px] max-h-[450px] rounded-[4px] overflow-hidden border"
          style={{
            borderColor: 'var(--border)',
            boxShadow: '0 24px 64px rgba(0, 0, 0, 0.45)',
          }}
        >
          <canvas
            ref={canvasRef}
            onPointerDown={(e) => {
              e.preventDefault();
              touchStartYRef.current = e.clientY;
              triggerJump();
            }}
            onPointerMove={(e) => {
              if (touchStartYRef.current !== null && e.clientY - touchStartYRef.current > 36) {
                touchStartYRef.current = null;
                triggerFastFall();
              }
            }}
            onPointerUp={() => {
              touchStartYRef.current = null;
            }}
            className="w-full h-full block cursor-pointer touch-none"
          />

          {/* Ready Start Overlay */}
          {phase === 'ready' && !showScoreboard && (
            <div
              className="absolute inset-0 flex flex-col items-center justify-center backdrop-blur-[3px] p-6 text-center"
              style={{ backgroundColor: 'rgba(6, 7, 9, 0.56)' }}
            >
              <div className="max-w-sm flex flex-col items-center gap-3">
                <span
                  className="hud-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-mono"
                  style={{ color: 'var(--accent)' }}
                >
                  ❄ Solstice Edition
                </span>
                <h2
                  className="text-4xl sm:text-5xl font-light tracking-[-0.03em]"
                  style={{
                    fontFamily: '"Fraunces", Georgia, serif',
                    fontVariationSettings: "'wght' 320, 'opsz' 144, 'SOFT' 30",
                    color: '#F2EFE9',
                  }}
                >
                  Jump the Gifts
                </h2>
                <p className="text-[11.5px] font-mono text-[#F2EFE9]/75 leading-relaxed">
                  Press <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-[#D8B888]">Space</kbd>,{' '}
                  <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-[#D8B888]">↑</kbd>, or tap
                  to leap over colorful holiday gifts. Speed rises with your score.
                </p>
                <button
                  type="button"
                  onClick={startRun}
                  className="mt-2 inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-xs font-mono tracking-[0.04em] border transition-transform hover:scale-105 active:scale-95"
                  style={{
                    backgroundColor: '#D8B888',
                    borderColor: '#D8B888',
                    color: '#060709',
                  }}
                >
                  <span>Start Running</span>
                  <span aria-hidden="true">→</span>
                </button>
              </div>
            </div>
          )}

          {/* Game Over — Name Entry to Store Score */}
          {phase === 'gameover' && !showScoreboard && (
            <div
              className="absolute inset-0 flex items-center justify-center backdrop-blur-sm p-4"
              style={{ backgroundColor: 'rgba(6, 7, 9, 0.72)' }}
            >
              <div
                className="w-full max-w-sm rounded-xl p-5 sm:p-6 border text-center flex flex-col gap-3.5"
                style={{
                  backgroundColor: 'rgba(11, 14, 19, 0.94)',
                  borderColor: 'rgba(216, 184, 136, 0.35)',
                  color: '#F2EFE9',
                }}
              >
                <div className="flex flex-col items-center gap-1">
                  <span className="text-[11px] font-mono tracking-[0.08em] text-[#D8B888]">
                    {score > bestScore && score > 0 ? '✨ New High Score ✨' : 'Tripped on a gift'}
                  </span>
                  <div
                    className="text-5xl font-light tabular-nums"
                    style={{
                      fontFamily: '"Fraunces", Georgia, serif',
                      fontVariationSettings: "'wght' 340, 'opsz' 144",
                      color: '#F2EFE9',
                    }}
                  >
                    {score}
                  </div>
                </div>

                {!scoreSaved ? (
                  <form onSubmit={handleSaveScore} className="flex flex-col gap-2.5">
                    <label
                      htmlFor="gift-game-player-name"
                      className="text-[11.5px] font-mono text-[#F2EFE9]/75"
                    >
                      Enter your name to save your score:
                    </label>
                    <input
                      id="gift-game-player-name"
                      ref={nameInputRef}
                      type="text"
                      maxLength={24}
                      value={playerName}
                      onChange={(e) => setPlayerName(e.target.value)}
                      placeholder="Ganzo, Amelia, or Ella..."
                      className="w-full rounded-lg px-3.5 py-2 text-[16px] sm:text-xs font-mono bg-white/5 border border-white/15 text-[#F2EFE9] placeholder:text-white/35 focus:outline-none focus:border-[#D8B888]"
                    />
                    <div className="flex items-center gap-2 mt-1">
                      <button
                        type="submit"
                        disabled={saving}
                        className="flex-1 rounded-full py-2 text-xs font-mono transition-transform hover:scale-[1.02] active:scale-95 disabled:opacity-60"
                        style={{
                          backgroundColor: '#D8B888',
                          color: '#060709',
                        }}
                      >
                        {saving ? 'Saving...' : 'Save Score'}
                      </button>
                      <button
                        type="button"
                        onClick={startRun}
                        className="rounded-full px-4 py-2 text-xs font-mono border border-white/15 bg-white/5 text-[#F2EFE9] hover:border-[#D8B888]/60"
                      >
                        Retry
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-col gap-3">
                    <p className="text-[11.5px] font-mono text-[#D8B888]">
                      {saveFeedback ?? `Saved to Top ${MAX_HIGH_SCORES} scoreboard.`}
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={startRun}
                        className="flex-1 rounded-full py-2 text-xs font-mono transition-transform hover:scale-[1.02] active:scale-95"
                        style={{
                          backgroundColor: '#D8B888',
                          color: '#060709',
                        }}
                      >
                        Play Again
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowScoreboard(true)}
                        className="rounded-full px-4 py-2 text-xs font-mono border border-[#D8B888]/45 bg-[#D8B888]/10 text-[#D8B888] hover:bg-[#D8B888]/20"
                      >
                        🏆 Board
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Scoreboard Overlay */}
          {showScoreboard && (
            <div
              className="absolute inset-0 flex items-center justify-center backdrop-blur-md p-4"
              style={{ backgroundColor: 'rgba(6, 7, 9, 0.8)' }}
            >
              <div
                className="w-full max-w-md max-h-full rounded-xl p-5 border flex flex-col gap-3"
                style={{
                  backgroundColor: 'rgba(11, 14, 19, 0.96)',
                  borderColor: 'rgba(216, 184, 136, 0.35)',
                  color: '#F2EFE9',
                }}
              >
                <div className="flex items-center justify-between">
                  <h2
                    className="text-2xl font-light tracking-[-0.02em] flex items-center gap-2"
                    style={{
                      fontFamily: '"Fraunces", Georgia, serif',
                      fontVariationSettings: "'wght' 340, 'opsz' 72",
                      color: '#F2EFE9',
                    }}
                  >
                    <span aria-hidden="true">🏆</span>
                    <span>Top {MAX_HIGH_SCORES} Scores</span>
                  </h2>
                  <button
                    type="button"
                    onClick={() => setShowScoreboard(false)}
                    className="rounded-full px-3 py-1 text-[11px] font-mono border border-white/15 bg-white/5 hover:border-[#D8B888]/50"
                  >
                    Close
                  </button>
                </div>

                {scores.length === 0 ? (
                  <p className="py-8 text-center text-[11.5px] font-mono text-white/55">
                    No scores yet — jump some gifts to claim #1.
                  </p>
                ) : (
                  <ol className="flex-1 overflow-y-auto divide-y divide-white/10 pr-1">
                    {scores.map((entry, idx) => (
                      <li
                        key={entry.id}
                        className="flex items-center justify-between py-2 text-xs font-mono"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-6 text-center">
                            {idx === 0
                              ? '🥇'
                              : idx === 1
                              ? '🥈'
                              : idx === 2
                              ? '🥉'
                              : `${idx + 1}.`}
                          </span>
                          <span className="truncate text-[#F2EFE9]/90">{entry.name}</span>
                        </div>
                        <span className="tabular-nums text-[#D8B888] ml-3">
                          {entry.score}
                        </span>
                      </li>
                    ))}
                  </ol>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-white/10">
                  <span className="text-[10.5px] font-mono text-white/45">
                    {storageMode === 'global' ? '● Global leaderboard' : '○ Local device storage'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setShowScoreboard(false);
                      if (phase === 'gameover') startRun();
                    }}
                    className="rounded-full px-4 py-1.5 text-xs font-mono"
                    style={{
                      backgroundColor: '#D8B888',
                      color: '#060709',
                    }}
                  >
                    {phase === 'gameover' ? 'Play Again' : 'Back to Game'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Mobile-friendly touch controls */}
        <div className="w-full flex sm:hidden items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              triggerJump();
            }}
            className="hud-pill flex-1 max-w-[160px] py-3 rounded-full text-xs font-mono text-center active:scale-95"
            style={{ color: 'var(--accent)', borderColor: 'var(--border-strong)' }}
          >
            ↑ Jump
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              triggerFastFall();
            }}
            className="hud-pill flex-1 max-w-[120px] py-3 rounded-full text-xs font-mono text-center active:scale-95"
          >
            ↓ Drop
          </button>
        </div>

        {/* Subtle Bottom Controls Hint */}
        <p
          className="text-[11px] font-mono tracking-[0.03em] text-center"
          style={{ color: 'var(--ink-muted)' }}
        >
          <span className="hidden sm:inline">
            Space / ↑ / Tap to jump · ↓ for fast drop · Top {MAX_HIGH_SCORES}{' '}
            {storageMode === 'global' ? 'global board' : 'saved locally'}
          </span>
          <span className="sm:hidden">
            Tap canvas or ↑ to jump · Swipe ↓ to drop · Top {MAX_HIGH_SCORES}
          </span>
        </p>
      </main>
    </div>
  );
}
