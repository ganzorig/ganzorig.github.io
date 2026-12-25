import { useCallback, useEffect, useRef, useState } from 'react';
import type { ThemeMode } from '../hooks/useThemeTransition';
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

interface GiftGameProps {
  theme: ThemeMode;
  onExit: () => void;
}

type GamePhase = 'ready' | 'playing' | 'gameover';
type RunnerKind = 'ella' | 'amelia';

interface GiftPalette {
  front: string;
  side: string;
  top: string;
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

interface PaperScrap {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vRot: number;
  color: string;
  life: number;
  maxLife: number;
  shape: 'diamond' | 'rect' | 'tri';
}

interface Snowflake {
  x: number;
  y: number;
  size: number;
  speedY: number;
  drift: number;
  phase: number;
  rot: number;
}

interface SceneryProp {
  x: number;
  scale: number;
  layer: 0 | 1;
  kind: 'tree' | 'ger';
  ornamentColor: string;
}

interface PaperBird {
  x: number;
  y: number;
  speed: number;
  wingPhase: number;
  scale: number;
}

// Rich construction-paper holiday palettes (Tearaway-inspired warm cardstock tones)
const GIFT_PALETTES: GiftPalette[] = [
  { front: '#E63956', side: '#B5243D', top: '#F55B75', ribbon: '#FFD166', bow: '#FFE599' }, // Crimson & Gold
  { front: '#11B58C', side: '#0B8768', top: '#2BD4A9', ribbon: '#FFF6E8', bow: '#FFD166' }, // Emerald & Cream
  { front: '#3B82F6', side: '#2359B8', top: '#60A5FA', ribbon: '#FFBE0B', bow: '#FF6B9D' }, // Cobalt & Marigold
  { front: '#9348D6', side: '#6B2CA8', top: '#B16CEB', ribbon: '#FF70A6', bow: '#FFE66D' }, // Plum & Rose
  { front: '#F26B3A', side: '#C24A20', top: '#FF8A5C', ribbon: '#11B58C', bow: '#FFF6E8' }, // Tangerine & Mint
  { front: '#E84A97', side: '#B52E70', top: '#FA73B5', ribbon: '#38BDF8', bow: '#FFF6E8' }, // Berry & Ice
];

const GARLAND_COLORS = ['#E63956', '#FFD166', '#11B58C', '#3B82F6', '#FF70A6', '#F26B3A'];

const BASE_SPEED = 330;
const MAX_SPEED = 990;
const GRAVITY = 2150;
const JUMP_VELOCITY = -760;

// Create a lightweight offscreen cardstock paper-grain tile once
function createPaperPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  try {
    const tile = document.createElement('canvas');
    tile.width = 64;
    tile.height = 64;
    const tctx = tile.getContext('2d');
    if (!tctx) return null;

    for (let i = 0; i < 140; i++) {
      const x = Math.random() * 64;
      const y = Math.random() * 64;
      const w = 1 + Math.random() * 2;
      const h = 1 + Math.random() * 2;
      tctx.fillStyle =
        i % 2 === 0 ? 'rgba(255, 250, 240, 0.035)' : 'rgba(10, 12, 18, 0.04)';
      tctx.fillRect(x, y, w, h);
    }
    return ctx.createPattern(tile, 'repeat');
  } catch {
    return null;
  }
}

// Tiny Web Audio synthesizer for crisp festive sound effects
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
    height: 460,
    groundY: 382,
    speed: BASE_SPEED,
    distance: 0,
    score: 0,
    lastMilestone: 0,
    milestoneBanner: { text: '', timer: 0 },
    runner: (Math.random() < 0.5 ? 'ella' : 'amelia') as RunnerKind,
    player: {
      x: 112,
      y: 382,
      vy: 0,
      width: 40,
      height: 58,
      onGround: true,
      runPhase: 0,
      scarfPhase: 0,
      coyoteTimer: 0,
    },
    obstacles: [] as GiftObstacle[],
    nextSpawnIn: 1.0,
    scraps: [] as PaperScrap[],
    snowflakes: [] as Snowflake[],
    props: [] as SceneryProp[],
    birds: [] as PaperBird[],
    muted: false,
  });

  useEffect(() => {
    gameRef.current.muted = muted;
  }, [muted]);

  const spawnPaperBurst = useCallback((x: number, y: number, count: number, colorful: boolean) => {
    const g = gameRef.current;
    const shapes: PaperScrap['shape'][] = ['diamond', 'rect', 'tri'];
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 210;
      g.scraps.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 110,
        size: colorful ? 4 + Math.random() * 4.5 : 3 + Math.random() * 2.5,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 14,
        color: colorful
          ? GARLAND_COLORS[i % GARLAND_COLORS.length]
          : '#F7F3EB',
        life: 0,
        maxLife: 0.48 + Math.random() * 0.45,
        shape: shapes[i % shapes.length],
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
    const nextRunner: RunnerKind = Math.random() < 0.5 ? 'ella' : 'amelia';
    g.runner = nextRunner;
    g.milestoneBanner = {
      text: nextRunner === 'amelia' ? 'Amelia on the run!' : 'Ella on the run!',
      timer: 1.85,
    };
    g.obstacles = [];
    g.scraps = [];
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
      spawnPaperBurst(g.player.x + 14, g.groundY - 2, 7, false);
      playTone('jump', g.muted, audioCtxRef);
    }
  }, [startRun, spawnPaperBurst]);

  const triggerFastFall = useCallback(() => {
    const g = gameRef.current;
    if (g.phase === 'playing' && !g.player.onGround && g.player.vy < 460) {
      g.player.vy = 540;
    }
  }, []);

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

  // Main 60fps Papercraft Diorama Canvas Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const g = gameRef.current;
    const paperPattern = createPaperPattern(ctx);

    const initScenery = (w: number, h: number) => {
      // Significantly reduced snowflake count on mobile for clean readability
      const isMobile = w < 640;
      const snowCount = isMobile ? 16 : 44;

      g.snowflakes = Array.from({ length: snowCount }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        size: isMobile ? 2.2 + Math.random() * 2.2 : 2.2 + Math.random() * 3.0,
        speedY: 18 + Math.random() * 32,
        drift: 0.4 + Math.random() * 1.0,
        phase: Math.random() * Math.PI * 2,
        rot: Math.random() * Math.PI,
      }));

      const propCount = isMobile ? 8 : 12;
      g.props = Array.from({ length: propCount }, (_, i) => ({
        x: (w / (propCount - 2)) * i + Math.random() * 48,
        scale: i % 2 === 0 ? 0.68 + Math.random() * 0.18 : 0.92 + Math.random() * 0.24,
        layer: (i % 2) as 0 | 1,
        kind: i % 3 === 1 ? 'ger' : 'tree',
        ornamentColor: GARLAND_COLORS[i % GARLAND_COLORS.length],
      }));

      g.birds = Array.from({ length: isMobile ? 2 : 3 }, (_, i) => ({
        x: w * (0.28 + i * 0.3) + Math.random() * 60,
        y: h * (0.18 + i * 0.08),
        speed: 22 + Math.random() * 18,
        wingPhase: Math.random() * Math.PI * 2,
        scale: 0.7 + Math.random() * 0.35,
      }));
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const prevMobile = g.width < 640;
      g.width = Math.max(320, Math.floor(rect.width));
      g.height = Math.max(320, Math.floor(rect.height));
      g.groundY = Math.floor(g.height * 0.82);
      g.player.x = Math.min(126, Math.max(52, Math.floor(g.width * 0.13)));
      if (g.player.onGround) {
        g.player.y = g.groundY;
      }

      canvas.width = Math.floor(g.width * dpr);
      canvas.height = Math.floor(g.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (g.snowflakes.length === 0 || prevMobile !== (g.width < 640)) {
        initScenery(g.width, g.height);
      }
    };

    resize();
    window.addEventListener('resize', resize);

    const spawnObstacle = () => {
      const palette = GIFT_PALETTES[Math.floor(Math.random() * GIFT_PALETTES.length)];
      const roll = Math.random();
      // Ramps smoothly from 0 at 450 pts up to 1 at 1,850 pts for long-run challenge
      const longRun = Math.min(1, Math.max(0, (g.score - 450) / 1400));

      const flyingChance = 0.22 + longRun * 0.1;
      const twinChance = g.score > 500 ? 0.12 + longRun * 0.14 : 0;
      const stackedChance = 0.26 + longRun * 0.08;

      if (g.score > 160 && roll < flyingChance) {
        // Winged origami flying gift (nod to Tearaway paper-plane aesthetic!)
        const size = 34;
        g.obstacles.push({
          x: g.width + 44,
          y: g.groundY - (58 + Math.random() * (28 + longRun * 14)),
          width: size,
          height: size,
          palette,
          flying: true,
          bobPhase: Math.random() * Math.PI * 2,
        });
      } else if (g.score > 500 && roll < flyingChance + twinChance) {
        // Tight side-by-side twin gift cluster on longer runs (requires a clean full jump)
        const w1 = 30 + Math.floor(Math.random() * 8);
        const h1 = 32 + Math.floor(Math.random() * 12);
        const w2 = 30 + Math.floor(Math.random() * 8);
        const h2 = 36 + Math.floor(Math.random() * 14);
        const secondPalette =
          GIFT_PALETTES[(GIFT_PALETTES.indexOf(palette) + 1) % GIFT_PALETTES.length];
        const gap = 8 + Math.floor(Math.random() * 8);
        g.obstacles.push({
          x: g.width + 44,
          y: g.groundY - h1,
          width: w1,
          height: h1,
          palette,
        });
        g.obstacles.push({
          x: g.width + 44 + w1 + gap,
          y: g.groundY - h2,
          width: w2,
          height: h2,
          palette: secondPalette,
        });
      } else if (g.score > 70 && roll < flyingChance + twinChance + stackedChance) {
        // Stacked double papercraft gift tower
        const width = 38 + Math.floor(Math.random() * 8);
        const height = 56 + Math.floor(Math.random() * (10 + longRun * 8));
        const topPalette =
          GIFT_PALETTES[(GIFT_PALETTES.indexOf(palette) + 2) % GIFT_PALETTES.length];
        g.obstacles.push({
          x: g.width + 44,
          y: g.groundY - height,
          width,
          height,
          palette,
          stacked: true,
          topPalette,
        });
      } else {
        // Classic faceted folded-paper gift box
        const width = 34 + Math.floor(Math.random() * 16);
        const height = 34 + Math.floor(Math.random() * 18);
        g.obstacles.push({
          x: g.width + 44,
          y: g.groundY - height,
          width,
          height,
          palette,
        });
      }
    };

    // Faceted 3D Papercraft Gift Box with folded bevel, cast shadow & curled ribbon bow
    const drawPapercraftGift = (
      x: number,
      y: number,
      w: number,
      h: number,
      p: GiftPalette,
      isFlying = false,
      bobPhase = 0
    ) => {
      ctx.save();
      const sideW = Math.max(7, w * 0.24);
      const frontW = w - sideW;

      // Diorama ground contact shadow
      if (!isFlying) {
        ctx.fillStyle = 'rgba(10, 18, 28, 0.24)';
        ctx.beginPath();
        ctx.moveTo(x - 3, y + h);
        ctx.lineTo(x + w + 8, y + h);
        ctx.lineTo(x + w + 4, y + h + 5);
        ctx.lineTo(x - 1, y + h + 4);
        ctx.closePath();
        ctx.fill();
      } else {
        // Flapping folded-paper origami wings on flying gifts
        const flap = Math.sin(bobPhase * 2.2) * 8;
        ctx.fillStyle = '#F7F3EB';
        ctx.beginPath();
        ctx.moveTo(x + 4, y + h * 0.42);
        ctx.lineTo(x - 16, y + h * 0.12 - flap);
        ctx.lineTo(x - 8, y + h * 0.62 - flap * 0.4);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#DCD6CA';
        ctx.beginPath();
        ctx.moveTo(x + w - 2, y + h * 0.42);
        ctx.lineTo(x + w + 16, y + h * 0.15 - flap);
        ctx.lineTo(x + w + 8, y + h * 0.62 - flap * 0.4);
        ctx.closePath();
        ctx.fill();
      }

      // Main front cardstock face
      ctx.fillStyle = p.front;
      ctx.fillRect(x, y + 6, frontW, h - 6);

      // Right folded shadow facet
      ctx.fillStyle = p.side;
      ctx.beginPath();
      ctx.moveTo(x + frontW, y + 6);
      ctx.lineTo(x + w, y + 2);
      ctx.lineTo(x + w, y + h - 3);
      ctx.lineTo(x + frontW, y + h);
      ctx.closePath();
      ctx.fill();

      // Subtle paper fold crease diagonal highlight on front face
      ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.beginPath();
      ctx.moveTo(x, y + 6);
      ctx.lineTo(x + frontW, y + 6);
      ctx.lineTo(x, y + h);
      ctx.closePath();
      ctx.fill();

      // Folded lid overhang + crisp lid drop shadow
      const lidH = Math.max(7, h * 0.2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
      ctx.fillRect(x, y + 6 + lidH - 2, frontW, 3);

      ctx.fillStyle = p.top;
      ctx.beginPath();
      ctx.moveTo(x - 2, y + 6);
      ctx.lineTo(x + frontW + 1, y + 6);
      ctx.lineTo(x + w + 2, y + 1);
      ctx.lineTo(x + 4, y + 1);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = p.front;
      ctx.fillRect(x - 2, y + 6, frontW + 3, lidH - 2);
      ctx.fillStyle = p.side;
      ctx.beginPath();
      ctx.moveTo(x + frontW + 1, y + 6);
      ctx.lineTo(x + w + 2, y + 1);
      ctx.lineTo(x + w + 2, y + lidH - 1);
      ctx.lineTo(x + frontW + 1, y + 4 + lidH);
      ctx.closePath();
      ctx.fill();

      // Construction-paper ribbons (front + side wrap)
      const ribW = Math.max(5, frontW * 0.22);
      const ribX = x + (frontW - ribW) * 0.5;
      ctx.fillStyle = p.ribbon;
      ctx.fillRect(ribX, y + 6, ribW, h - 6);
      ctx.fillRect(x, y + h * 0.52, frontW, Math.max(4, h * 0.13));

      // Ribbon wrap on shaded side
      ctx.fillStyle = p.bow;
      ctx.beginPath();
      ctx.moveTo(x + frontW, y + h * 0.52);
      ctx.lineTo(x + w, y + h * 0.52 - 3);
      ctx.lineTo(x + w, y + h * 0.52 + Math.max(4, h * 0.13) - 3);
      ctx.lineTo(x + frontW, y + h * 0.52 + Math.max(4, h * 0.13));
      ctx.closePath();
      ctx.fill();

      // Folded origami paper bow loops on top
      const bx = x + frontW * 0.5 + 2;
      const by = y + 3;
      ctx.fillStyle = p.bow;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx - 10, by - 7);
      ctx.lineTo(bx - 6, by - 1);
      ctx.lineTo(bx - 11, by + 2);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = p.ribbon;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + 11, by - 7);
      ctx.lineTo(bx + 7, by - 1);
      ctx.lineTo(bx + 11, by + 2);
      ctx.closePath();
      ctx.fill();

      // Center folded ribbon knot
      ctx.fillStyle = p.bow;
      ctx.fillRect(bx - 2.5, by - 2.5, 5, 5);

      ctx.restore();
    };

    // Cute Tearaway-inspired Papercraft Girl #1: ELLA
    // Flowing curled crimson paper-ribbon hair & pigtail, teal headband with pink bow,
    // pink paper-tape cheek, flared pleated ruby holiday paper dress!
    const drawPapercraftElla = (
      px: number,
      py: number,
      runPhase: number,
      scarfPhase: number,
      onGround: boolean,
      isGameOver: boolean
    ) => {
      ctx.save();
      const bob = onGround && !isGameOver ? Math.abs(Math.sin(runPhase)) * 4 : 0;
      const tilt = !onGround ? -0.1 : isGameOver ? -0.18 : Math.sin(runPhase) * 0.035;
      ctx.translate(px + 20, py - bob);
      ctx.rotate(tilt);
      ctx.translate(-20, 0);

      // Crisp diorama cast shadow on snow
      if (onGround) {
        ctx.fillStyle = 'rgba(10, 18, 28, 0.28)';
        ctx.beginPath();
        ctx.moveTo(2, bob + 1);
        ctx.lineTo(36, bob + 1);
        ctx.lineTo(32, bob + 5);
        ctx.lineTo(6, bob + 5);
        ctx.closePath();
        ctx.fill();
      }

      const stride = onGround && !isGameOver ? Math.sin(runPhase) * 9.5 : 7;
      const backLift = onGround && !isGameOver ? Math.max(0, -Math.cos(runPhase)) * 5 : 4;
      const frontLift = onGround && !isGameOver ? Math.max(0, Math.cos(runPhase)) * 5 : 7;
      const w1 = Math.sin(scarfPhase) * 4;
      const w2 = Math.cos(scarfPhase * 1.15) * 5;

      // Back slender folded-paper leg (cozy plum tights) + white paper boot
      ctx.fillStyle = '#5E2B7A';
      ctx.beginPath();
      ctx.moveTo(15, -16);
      ctx.lineTo(19, -16);
      ctx.lineTo(17 - stride, -5 - backLift);
      ctx.lineTo(13 - stride, -5 - backLift);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#EFE9DD';
      ctx.beginPath();
      ctx.moveTo(12 - stride, -7 - backLift);
      ctx.lineTo(18 - stride, -7 - backLift);
      ctx.lineTo(20 - stride, -1 - backLift);
      ctx.lineTo(11 - stride, -1 - backLift);
      ctx.closePath();
      ctx.fill();

      // Front slender folded-paper leg + sunlit white paper boot
      ctx.fillStyle = '#7E3BA3';
      ctx.beginPath();
      ctx.moveTo(19, -16);
      ctx.lineTo(23, -16);
      ctx.lineTo(24 + stride, -5 - frontLift);
      ctx.lineTo(20 + stride, -5 - frontLift);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FAF6EE';
      ctx.beginPath();
      ctx.moveTo(19 + stride, -7 - frontLift);
      ctx.lineTo(26 + stride, -7 - frontLift);
      ctx.lineTo(29 + stride, -1 - frontLift);
      ctx.lineTo(19 + stride, -1 - frontLift);
      ctx.closePath();
      ctx.fill();

      // Multi-segment folded origami teal holiday scarf fluttering behind
      ctx.fillStyle = '#0B8768';
      ctx.beginPath();
      ctx.moveTo(14, -33);
      ctx.lineTo(3, -31 + w1);
      ctx.lineTo(-11, -26 + w2);
      ctx.lineTo(-8, -20 + w2);
      ctx.lineTo(5, -26 + w1);
      ctx.lineTo(15, -28);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#14B8A6';
      ctx.beginPath();
      ctx.moveTo(14, -33);
      ctx.lineTo(3, -31 + w1);
      ctx.lineTo(5, -28 + w1);
      ctx.lineTo(15, -30);
      ctx.closePath();
      ctx.fill();

      // Flared pleated origami holiday dress / coat (distinct A-line skirt silhouette!)
      ctx.fillStyle = '#B5243D'; // Shaded back dress pleat
      ctx.beginPath();
      ctx.moveTo(13, -34);
      ctx.lineTo(26, -34);
      ctx.lineTo(34, -13);
      ctx.lineTo(5, -13);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#E63956'; // Sunlit front folded dress pleat
      ctx.beginPath();
      ctx.moveTo(14, -34);
      ctx.lineTo(24, -34);
      ctx.lineTo(29, -13);
      ctx.lineTo(8, -13);
      ctx.closePath();
      ctx.fill();

      // Center vertical origami pleat highlight on dress
      ctx.fillStyle = '#F55B75';
      ctx.beginPath();
      ctx.moveTo(18, -34);
      ctx.lineTo(21, -34);
      ctx.lineTo(23, -13);
      ctx.lineTo(15, -13);
      ctx.closePath();
      ctx.fill();

      // White cut-paper snow-fur hem along flared dress bottom
      ctx.fillStyle = '#FAF6EE';
      ctx.beginPath();
      ctx.moveTo(5, -15.5);
      ctx.lineTo(34, -15.5);
      ctx.lineTo(35, -12);
      ctx.lineTo(4, -12);
      ctx.closePath();
      ctx.fill();

      // Teal paper waist sash + golden paper bow/medallion
      ctx.fillStyle = '#14B8A6';
      ctx.fillRect(11.5, -26.5, 16, 4);
      ctx.fillStyle = '#FFD166';
      ctx.beginPath();
      ctx.arc(16, -24.5, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#E84A97';
      ctx.beginPath();
      ctx.moveTo(16, -26.8);
      ctx.lineTo(18.3, -24.5);
      ctx.lineTo(16, -22.2);
      ctx.lineTo(13.7, -24.5);
      ctx.closePath();
      ctx.fill();

      // Swinging folded-paper arm with cozy golden mitten
      const armSwing = onGround && !isGameOver ? -Math.sin(runPhase) * 8 : -9;
      ctx.fillStyle = '#C92A47';
      ctx.beginPath();
      ctx.moveTo(19, -31);
      ctx.lineTo(23.5, -31);
      ctx.lineTo(26.5 + armSwing * 0.6, -22 + (onGround ? 0 : -5));
      ctx.lineTo(22 + armSwing * 0.6, -22 + (onGround ? 0 : -5));
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FFD166';
      ctx.beginPath();
      ctx.arc(24.5 + armSwing * 0.6, -21 + (onGround ? 0 : -5), 3.3, 0, Math.PI * 2);
      ctx.fill();

      // Long flowing curled crimson paper-ribbon hair & bouncing pigtail behind her
      ctx.fillStyle = '#8F1D2C';
      ctx.beginPath();
      ctx.moveTo(11, -53);
      ctx.lineTo(0, -40 + w1 * 0.35);
      ctx.lineTo(3, -32 + w1 * 0.35);
      ctx.lineTo(13, -36 + w1 * 0.2);
      ctx.lineTo(16, -49);
      ctx.closePath();
      ctx.fill();
      // Curled paper ringlet spiral at bottom of pigtail
      ctx.fillStyle = '#CC293F';
      ctx.beginPath();
      ctx.arc(4, -34 + w1 * 0.35, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8F1D2C';
      ctx.beginPath();
      ctx.arc(4.5, -34 + w1 * 0.35, 2.2, 0, Math.PI * 2);
      ctx.fill();

      // Warm peach-cream cardstock head (softer rounded-paper silhouette!)
      ctx.fillStyle = '#EDD8BF'; // Subtle folded lower jaw shading
      ctx.beginPath();
      ctx.roundRect(9, -55, 23, 20, [7, 7, 9, 9]);
      ctx.fill();

      ctx.fillStyle = '#FCEBD7'; // Sunlit warm cream cardstock face
      ctx.beginPath();
      ctx.roundRect(10, -55, 21.5, 18.5, [7, 7, 8, 8]);
      ctx.fill();

      // Subtle Tearaway envelope fold crease on forehead
      ctx.strokeStyle = 'rgba(155, 118, 84, 0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(12, -52);
      ctx.lineTo(22.5, -46);
      ctx.lineTo(31, -51);
      ctx.stroke();

      // Side curled paper hair lock framing her cheek
      ctx.fillStyle = '#B82236';
      ctx.beginPath();
      ctx.moveTo(11, -53);
      ctx.lineTo(7.5, -40);
      ctx.lineTo(13.5, -39);
      ctx.lineTo(15, -51);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#E03A4F';
      ctx.beginPath();
      ctx.arc(10.5, -39.5, 3.6, 0, Math.PI * 2);
      ctx.fill();

      // Tiny golden triangle paper nose
      ctx.fillStyle = '#F5B82E';
      ctx.beginPath();
      ctx.moveTo(23.5, -45.5);
      ctx.lineTo(25.4, -43);
      ctx.lineTo(21.8, -43);
      ctx.closePath();
      ctx.fill();

      // Signature pink paper-tape blush strip on cheek
      ctx.fillStyle = '#F26CA7';
      ctx.save();
      ctx.translate(27.5, -40.8);
      ctx.rotate(-0.12);
      ctx.fillRect(-3.6, -1.7, 6.8, 3.2);
      ctx.restore();

      // Cute magenta cut-paper eyelashes (signature girl detail from reference!)
      ctx.strokeStyle = '#C92467';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(28.5, -47.5);
      ctx.lineTo(32, -49.5);
      ctx.moveTo(29.2, -45.8);
      ctx.lineTo(32.5, -46.8);
      ctx.stroke();

      // Big expressive cut-paper eye
      ctx.fillStyle = '#181424';
      ctx.beginPath();
      ctx.arc(25.8, -45.8, 4.1, 0, Math.PI * 2);
      ctx.fill();
      if (isGameOver) {
        ctx.strokeStyle = '#FAF6EE';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(23.8, -47.8);
        ctx.lineTo(27.8, -43.8);
        ctx.moveTo(27.8, -47.8);
        ctx.lineTo(23.8, -43.8);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(26.9, -46.9, 1.85, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(24.5, -44.2, 0.85, 0, Math.PI * 2);
        ctx.fill();
      }

      // Sweet cut-paper smile
      ctx.strokeStyle = '#7A284C';
      ctx.lineWidth = 1.45;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (isGameOver) {
        ctx.arc(23.5, -39.5, 1.8, 0, Math.PI * 2);
      } else if (!onGround) {
        ctx.arc(23.5, -40.2, 2.4, 0.1, Math.PI - 0.1);
      } else {
        ctx.moveTo(20.5, -40.4);
        ctx.quadraticCurveTo(23.5, -37.8, 26.2, -40.5);
      }
      ctx.stroke();

      // Teal torn-paper headband across forehead
      ctx.fillStyle = '#FAF6EE';
      ctx.beginPath();
      ctx.roundRect(8.5, -56.5, 24, 5.2, 2);
      ctx.fill();
      ctx.fillStyle = '#149E9B';
      ctx.fillRect(9, -55.4, 23, 3.2);

      // Rolled crimson paper-ribbon hair bangs (3 lush curls across crown)
      const rollColors = ['#A81D31', '#CC293F', '#E03A4F'];
      for (let r = 0; r < 3; r++) {
        ctx.fillStyle = rollColors[r];
        ctx.beginPath();
        ctx.roundRect(9.5 + r * 7.2, -62.5, 8.2, 7.2, [4.5, 4.5, 1, 1]);
        ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,0.16)';
        ctx.fillRect(16 + r * 7.2, -62, 1.3, 6.2);
      }

      // Cute festive folded-paper bow tucked on top-left of her headband!
      ctx.fillStyle = '#FF70A6';
      ctx.beginPath();
      ctx.moveTo(11, -56);
      ctx.lineTo(5, -61);
      ctx.lineTo(6.5, -54.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#F24C8B';
      ctx.beginPath();
      ctx.moveTo(11, -56);
      ctx.lineTo(15.5, -61.5);
      ctx.lineTo(15, -55);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FFD166';
      ctx.beginPath();
      ctx.arc(11, -56.5, 2.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    };

    // Cute Tearaway-inspired Papercraft Girl #2: AMELIA
    // Thinner & slightly taller silhouette, royal sapphire-blue pleated winter coat-dress,
    // long flowing honey-chestnut paper hair, white & gold snowflake ribbon, berry scarf,
    // slender face with soft coral blush & bright starry eye!
    const drawPapercraftAmelia = (
      px: number,
      py: number,
      runPhase: number,
      scarfPhase: number,
      onGround: boolean,
      isGameOver: boolean
    ) => {
      ctx.save();
      const bob = onGround && !isGameOver ? Math.abs(Math.sin(runPhase)) * 4 : 0;
      const tilt = !onGround ? -0.09 : isGameOver ? -0.17 : Math.sin(runPhase) * 0.03;
      ctx.translate(px + 20, py - bob);
      ctx.rotate(tilt);
      ctx.translate(-20, 0);

      // Crisp diorama cast shadow on snow (slightly narrower)
      if (onGround) {
        ctx.fillStyle = 'rgba(10, 18, 28, 0.26)';
        ctx.beginPath();
        ctx.moveTo(5, bob + 1);
        ctx.lineTo(34, bob + 1);
        ctx.lineTo(31, bob + 5);
        ctx.lineTo(8, bob + 5);
        ctx.closePath();
        ctx.fill();
      }

      const stride = onGround && !isGameOver ? Math.sin(runPhase) * 10.5 : 7.5;
      const backLift = onGround && !isGameOver ? Math.max(0, -Math.cos(runPhase)) * 5.5 : 4.5;
      const frontLift = onGround && !isGameOver ? Math.max(0, Math.cos(runPhase)) * 5.5 : 7.5;
      const w1 = Math.sin(scarfPhase) * 4.5;
      const w2 = Math.cos(scarfPhase * 1.15) * 5.5;

      // Longer, slenderer folded-paper legs (deep navy tights) + warm gold-tan boots
      ctx.fillStyle = '#1E2A4A';
      ctx.beginPath();
      ctx.moveTo(16, -20);
      ctx.lineTo(19.2, -20);
      ctx.lineTo(17.2 - stride, -5.5 - backLift);
      ctx.lineTo(14 - stride, -5.5 - backLift);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#C9975B';
      ctx.beginPath();
      ctx.moveTo(13 - stride, -7.5 - backLift);
      ctx.lineTo(18.5 - stride, -7.5 - backLift);
      ctx.lineTo(20.5 - stride, -1 - backLift);
      ctx.lineTo(12.5 - stride, -1 - backLift);
      ctx.closePath();
      ctx.fill();

      // Front slender leg + sunlit caramel-gold paper boot
      ctx.fillStyle = '#2B3E6B';
      ctx.beginPath();
      ctx.moveTo(19.5, -20);
      ctx.lineTo(22.7, -20);
      ctx.lineTo(23.5 + stride, -5.5 - frontLift);
      ctx.lineTo(20.3 + stride, -5.5 - frontLift);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#E0B277';
      ctx.beginPath();
      ctx.moveTo(19.5 + stride, -7.5 - frontLift);
      ctx.lineTo(25.5 + stride, -7.5 - frontLift);
      ctx.lineTo(28.5 + stride, -1 - frontLift);
      ctx.lineTo(19.5 + stride, -1 - frontLift);
      ctx.closePath();
      ctx.fill();

      // Long flowing honey-chestnut folded paper hair streaming behind her
      ctx.fillStyle = '#8C5828';
      ctx.beginPath();
      ctx.moveTo(13, -61);
      ctx.lineTo(1, -46 + w1 * 0.35);
      ctx.lineTo(-3, -31 + w2 * 0.4);
      ctx.lineTo(6, -28 + w2 * 0.35);
      ctx.lineTo(14, -42 + w1 * 0.2);
      ctx.lineTo(17, -56);
      ctx.closePath();
      ctx.fill();
      // Sunlit golden hair ribbon highlight
      ctx.fillStyle = '#B87B3E';
      ctx.beginPath();
      ctx.moveTo(12, -58);
      ctx.lineTo(2, -42 + w1 * 0.35);
      ctx.lineTo(5, -34 + w2 * 0.35);
      ctx.lineTo(14, -46 + w1 * 0.2);
      ctx.closePath();
      ctx.fill();

      // Berry-rose & champagne-gold folded origami scarf fluttering behind
      ctx.fillStyle = '#C9386A';
      ctx.beginPath();
      ctx.moveTo(15, -39);
      ctx.lineTo(3, -37 + w1);
      ctx.lineTo(-10, -32 + w2);
      ctx.lineTo(-7, -26.5 + w2);
      ctx.lineTo(5, -32 + w1);
      ctx.lineTo(16, -34.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#F2749F';
      ctx.beginPath();
      ctx.moveTo(15, -39);
      ctx.lineTo(3, -37 + w1);
      ctx.lineTo(5, -34 + w1);
      ctx.lineTo(16, -36.5);
      ctx.closePath();
      ctx.fill();

      // Thinner, taller pleated sapphire-blue winter coat-dress
      ctx.fillStyle = '#244A9E'; // Shaded back pleat
      ctx.beginPath();
      ctx.moveTo(14.5, -40);
      ctx.lineTo(24.5, -40);
      ctx.lineTo(30.5, -16.5);
      ctx.lineTo(8.5, -16.5);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#3B6EE0'; // Sunlit front blue fold
      ctx.beginPath();
      ctx.moveTo(15.5, -40);
      ctx.lineTo(23, -40);
      ctx.lineTo(27, -16.5);
      ctx.lineTo(11, -16.5);
      ctx.closePath();
      ctx.fill();

      // Icy-periwinkle center pleat highlight
      ctx.fillStyle = '#6B96F5';
      ctx.beginPath();
      ctx.moveTo(18.5, -40);
      ctx.lineTo(20.8, -40);
      ctx.lineTo(22.5, -16.5);
      ctx.lineTo(16.5, -16.5);
      ctx.closePath();
      ctx.fill();

      // Frost-white snow-fur hem & collar trim
      ctx.fillStyle = '#F7F5F0';
      ctx.beginPath();
      ctx.moveTo(8.5, -19);
      ctx.lineTo(30.5, -19);
      ctx.lineTo(31.5, -15.8);
      ctx.lineTo(7.5, -15.8);
      ctx.closePath();
      ctx.fill();

      // Champagne-gold waist belt + starry diamond clasp
      ctx.fillStyle = '#D8B888';
      ctx.fillRect(13, -31, 13, 3.2);
      ctx.fillStyle = '#FFF3C4';
      ctx.beginPath();
      ctx.moveTo(19.5, -32.2);
      ctx.lineTo(22, -29.4);
      ctx.lineTo(19.5, -26.6);
      ctx.lineTo(17, -29.4);
      ctx.closePath();
      ctx.fill();

      // Slender swinging folded-paper arm with white cuff & berry mitten
      const armSwing = onGround && !isGameOver ? -Math.sin(runPhase) * 8 : -9;
      ctx.fillStyle = '#2E5BC2';
      ctx.beginPath();
      ctx.moveTo(19, -37);
      ctx.lineTo(22.8, -37);
      ctx.lineTo(25.5 + armSwing * 0.6, -26.5 + (onGround ? 0 : -5));
      ctx.lineTo(21.8 + armSwing * 0.6, -26.5 + (onGround ? 0 : -5));
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#F2749F';
      ctx.beginPath();
      ctx.arc(24 + armSwing * 0.6, -25.5 + (onGround ? 0 : -5), 3.0, 0, Math.PI * 2);
      ctx.fill();

      // Slenderer, taller warm-ivory cardstock head
      ctx.fillStyle = '#EAD8C3';
      ctx.beginPath();
      ctx.roundRect(11, -62.5, 19.5, 21, [8, 8, 9, 9]);
      ctx.fill();

      ctx.fillStyle = '#FDF1E3';
      ctx.beginPath();
      ctx.roundRect(11.8, -62.5, 18.2, 19.6, [8, 8, 8.5, 8.5]);
      ctx.fill();

      // Delicate side-swept golden-chestnut paper hair framing her face
      ctx.fillStyle = '#A86B32';
      ctx.beginPath();
      ctx.moveTo(11, -61);
      ctx.lineTo(9.5, -44);
      ctx.lineTo(14.5, -45);
      ctx.lineTo(16, -59);
      ctx.closePath();
      ctx.fill();

      // Swept side bangs across her forehead
      ctx.fillStyle = '#C48342';
      ctx.beginPath();
      ctx.moveTo(11, -62.5);
      ctx.lineTo(29.5, -62.5);
      ctx.lineTo(29.5, -57.5);
      ctx.quadraticCurveTo(21, -55, 11.5, -58.5);
      ctx.closePath();
      ctx.fill();

      // Soft coral-peach paper-tape blush on cheek
      ctx.fillStyle = '#F78DA7';
      ctx.save();
      ctx.translate(26.5, -47.2);
      ctx.rotate(-0.08);
      ctx.fillRect(-3.2, -1.5, 6.0, 2.8);
      ctx.restore();

      // Delicate dark-plum curved eyelashes
      ctx.strokeStyle = '#4A2545';
      ctx.lineWidth = 1.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(27.2, -53.8);
      ctx.lineTo(30.4, -55.8);
      ctx.moveTo(27.8, -52.2);
      ctx.lineTo(30.8, -53.2);
      ctx.stroke();

      // Bright expressive eye (deep teal-navy iris with crisp star sparkle)
      ctx.fillStyle = '#14293D';
      ctx.beginPath();
      ctx.arc(24.8, -52.2, 3.8, 0, Math.PI * 2);
      ctx.fill();
      if (isGameOver) {
        ctx.strokeStyle = '#FAF6EE';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(23, -54);
        ctx.lineTo(26.6, -50.4);
        ctx.moveTo(26.6, -54);
        ctx.lineTo(23, -50.4);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#5EEAD4';
        ctx.beginPath();
        ctx.arc(24.3, -51.4, 1.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(25.9, -53.3, 1.65, 0, Math.PI * 2);
        ctx.fill();
      }

      // Gentle joyful smile
      ctx.strokeStyle = '#8C3B58';
      ctx.lineWidth = 1.35;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (isGameOver) {
        ctx.arc(22.8, -45.8, 1.6, 0, Math.PI * 2);
      } else if (!onGround) {
        ctx.arc(22.8, -46.5, 2.2, 0.1, Math.PI - 0.1);
      } else {
        ctx.moveTo(20.2, -46.8);
        ctx.quadraticCurveTo(23, -44.4, 25.4, -47);
      }
      ctx.stroke();

      // White & champagne-gold winter headband with origami snowflake-star crest!
      ctx.fillStyle = '#F7F5F0';
      ctx.beginPath();
      ctx.roundRect(10.5, -64.5, 19.5, 4.2, 2);
      ctx.fill();
      ctx.fillStyle = '#D8B888';
      ctx.fillRect(11, -63.4, 18.5, 2);

      // Origami diamond snowflake star on top of headband
      ctx.fillStyle = '#FFF6D6';
      ctx.beginPath();
      ctx.moveTo(19, -70);
      ctx.lineTo(21, -66.5);
      ctx.lineTo(24.5, -65.5);
      ctx.lineTo(21, -64.2);
      ctx.lineTo(19, -61);
      ctx.lineTo(17, -64.2);
      ctx.lineTo(13.5, -65.5);
      ctx.lineTo(17, -66.5);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    };

    const drawScenery = (now: number) => {
      const { width: w, height: h, groundY } = g;
      const isLight = themeRef.current === 'light';

      // Obsidian Solstice / Frost Paper twilight sky
      const sky = ctx.createLinearGradient(0, 0, 0, groundY);
      if (isLight) {
        sky.addColorStop(0, '#E4E9EE');
        sky.addColorStop(0.55, '#D4E0E8');
        sky.addColorStop(1, '#EFEBE1');
      } else {
        sky.addColorStop(0, '#060709');
        sky.addColorStop(0.45, '#0B1C24');
        sky.addColorStop(0.8, '#133747');
        sky.addColorStop(1, '#1E2F42');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Cut-paper folded aurora ribbon across the upper sky
      ctx.save();
      ctx.fillStyle = isLight ? 'rgba(158, 123, 71, 0.08)' : 'rgba(20, 184, 166, 0.12)';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.34);
      const segW = Math.max(70, w / 8);
      for (let x = 0; x <= w + segW; x += segW) {
        const y = h * 0.24 + Math.sin(x * 0.008 + now * 0.001) * 20;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h * 0.44);
      ctx.lineTo(0, h * 0.44);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Folded-paper crescent moon with soft diorama halo
      ctx.save();
      const moonX = w * 0.84;
      const moonY = h * 0.2;
      const moonGlow = ctx.createRadialGradient(moonX, moonY, 8, moonX, moonY, 54);
      moonGlow.addColorStop(0, isLight ? 'rgba(158, 123, 71, 0.2)' : 'rgba(216, 184, 136, 0.3)');
      moonGlow.addColorStop(1, 'rgba(216, 184, 136, 0)');
      ctx.fillStyle = moonGlow;
      ctx.beginPath();
      ctx.arc(moonX, moonY, 54, 0, Math.PI * 2);
      ctx.fill();

      // Faceted polygonal paper moon
      ctx.fillStyle = isLight ? '#B58E52' : '#F2EFE9';
      ctx.beginPath();
      ctx.arc(moonX, moonY, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = isLight ? '#D8E3EA' : '#0A1921';
      ctx.beginPath();
      ctx.arc(moonX + 7, moonY - 4, 14.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Tiny origami paper birds gliding across the sky (inspired by Tearaway silhouettes!)
      g.birds.forEach((b) => {
        const flap = Math.sin(b.wingPhase) * 5;
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.scale(b.scale, b.scale);
        ctx.fillStyle = isLight ? 'rgba(17, 19, 23, 0.24)' : 'rgba(242, 239, 233, 0.28)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-10, -5 + flap);
        ctx.lineTo(-3, 2);
        ctx.lineTo(10, -4 + flap);
        ctx.lineTo(3, 3);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      });

      // Layer 1 (Far): Sharp faceted cut-paper winter mountain peaks
      const farOffset = (g.distance * 0.05) % 240;
      ctx.save();
      for (let mx = -240 - farOffset; mx < w + 240; mx += 240) {
        const peakY = groundY - 96;
        // Left sunlit paper facet
        ctx.fillStyle = isLight ? 'rgba(162, 180, 194, 0.45)' : 'rgba(25, 58, 74, 0.65)';
        ctx.beginPath();
        ctx.moveTo(mx, groundY);
        ctx.lineTo(mx + 115, peakY);
        ctx.lineTo(mx + 115, groundY);
        ctx.closePath();
        ctx.fill();
        // Right shaded paper fold
        ctx.fillStyle = isLight ? 'rgba(138, 158, 174, 0.45)' : 'rgba(15, 38, 50, 0.72)';
        ctx.beginPath();
        ctx.moveTo(mx + 115, peakY);
        ctx.lineTo(mx + 240, groundY);
        ctx.lineTo(mx + 115, groundY);
        ctx.closePath();
        ctx.fill();
        // Cut-paper snow cap
        ctx.fillStyle = isLight ? 'rgba(255, 255, 255, 0.7)' : 'rgba(242, 239, 233, 0.22)';
        ctx.beginPath();
        ctx.moveTo(mx + 115, peakY);
        ctx.lineTo(mx + 86, peakY + 26);
        ctx.lineTo(mx + 115, peakY + 18);
        ctx.lineTo(mx + 146, peakY + 28);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Layer 2 (Mid): Cut-paper rolling snow hill with diorama edge shadow
      ctx.save();
      ctx.fillStyle = isLight ? 'rgba(218, 228, 236, 0.78)' : 'rgba(20, 46, 58, 0.85)';
      ctx.beginPath();
      ctx.moveTo(0, groundY);
      const hillStep = 55;
      for (let x = 0; x <= w + hillStep; x += hillStep) {
        const y = groundY - 30 - Math.sin((x + g.distance * 0.1) * 0.009) * 18;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, groundY);
      ctx.closePath();
      ctx.fill();
      // Crisp cardstock top rim highlight
      ctx.strokeStyle = isLight ? 'rgba(255, 255, 255, 0.75)' : 'rgba(216, 184, 136, 0.16)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();

      // Grounded Papercraft Evergreen Trees & Folded-Paper Mongolian Gers (Yurts)
      g.props.forEach((prop) => {
        const px = prop.x;
        const baseY = groundY + 1;
        const s = prop.scale;
        ctx.save();
        ctx.translate(px, baseY);
        ctx.scale(s, s);

        if (prop.kind === 'ger') {
          ctx.globalAlpha = prop.layer === 0 ? 0.78 : 0.98;

          // Diorama paper cast shadow
          ctx.fillStyle = isLight ? 'rgba(17, 19, 23, 0.14)' : 'rgba(6, 7, 9, 0.42)';
          ctx.beginPath();
          ctx.moveTo(-30, 0);
          ctx.lineTo(34, 0);
          ctx.lineTo(28, 4.5);
          ctx.lineTo(-26, 4.5);
          ctx.closePath();
          ctx.fill();

          // Cut-paper chimney + origami geometric smoke puffs
          ctx.fillStyle = isLight ? '#6B7280' : '#94A3B8';
          ctx.fillRect(5, -45, 3, 12);
          const sw = Math.sin(now * 0.0022 + px * 0.05) * 4;
          ctx.fillStyle = isLight ? 'rgba(17, 19, 23, 0.12)' : 'rgba(242, 239, 233, 0.22)';
          // Diamond-cut paper smoke scraps
          [
            { cx: 7 + sw * 0.5, cy: -52, r: 4 },
            { cx: 12 + sw, cy: -60, r: 5 },
            { cx: 18 + sw * 1.2, cy: -69, r: 5.5 },
          ].forEach((sm) => {
            ctx.beginPath();
            ctx.moveTo(sm.cx, sm.cy - sm.r);
            ctx.lineTo(sm.cx + sm.r, sm.cy);
            ctx.lineTo(sm.cx, sm.cy + sm.r);
            ctx.lineTo(sm.cx - sm.r, sm.cy);
            ctx.closePath();
            ctx.fill();
          });

          // Faceted cardstock cylindrical wall (left sunlit, center warm, right shaded)
          ctx.fillStyle = isLight ? '#FAF8F3' : '#EFEAE0';
          ctx.fillRect(-27, -22, 34, 22);
          ctx.fillStyle = isLight ? '#E6E1D6' : '#D5CFC2';
          ctx.fillRect(7, -22, 20, 22);

          // Pleated origami dome roof (sunlit left plane + shaded right fold)
          ctx.fillStyle = isLight ? '#FFFFFF' : '#F7F3EB';
          ctx.beginPath();
          ctx.moveTo(-30, -21);
          ctx.lineTo(-7, -37);
          ctx.lineTo(4, -37);
          ctx.lineTo(7, -21);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = isLight ? '#E8E3D8' : '#DCD6C9';
          ctx.beginPath();
          ctx.moveTo(4, -37);
          ctx.lineTo(8, -37);
          ctx.lineTo(30, -21);
          ctx.lineTo(7, -21);
          ctx.closePath();
          ctx.fill();

          // Folded golden paper roof crown (toono)
          ctx.fillStyle = '#D8B888';
          ctx.fillRect(-8, -40, 16, 4);
          ctx.fillStyle = '#FFD166';
          ctx.fillRect(-5, -38, 10, 2);

          // Decorative paper belt (büs)
          ctx.fillStyle = isLight ? '#9E7B47' : '#D8B888';
          ctx.fillRect(-27, -12, 54, 1.8);

          // Folded ruby-red wooden door (haalga) with crisp gold paper frame
          ctx.fillStyle = '#C93A2B';
          ctx.fillRect(-7, -18, 14, 18);
          ctx.strokeStyle = '#FFD166';
          ctx.lineWidth = 1.2;
          ctx.strokeRect(-5.5, -16.5, 11, 15.5);
          ctx.fillStyle = '#FFD166';
          ctx.fillRect(-1.5, -11, 3, 3);
        } else {
          // Origami Evergreen Pine Tree with vertical center fold (sunlit left / shaded right)
          ctx.fillStyle = isLight ? '#7A543E' : '#6B4631';
          ctx.fillRect(-4, -13, 4, 14);
          ctx.fillStyle = isLight ? '#5C3D2B' : '#4A2F20';
          ctx.fillRect(0, -13, 4, 14);

          const leftCol = isLight
            ? prop.layer === 0
              ? '#5A858E'
              : '#237A74'
            : prop.layer === 0
            ? '#184A57'
            : '#147A75';
          const rightCol = isLight
            ? prop.layer === 0
              ? '#426B73'
              : '#175955'
            : prop.layer === 0
            ? '#103540'
            : '#0D5754';

          for (let tier = 0; tier < 3; tier++) {
            const ty = -8 - tier * 17;
            const tw = 24 - tier * 5;
            // Left sunlit folded facet
            ctx.fillStyle = leftCol;
            ctx.beginPath();
            ctx.moveTo(0, ty - 25);
            ctx.lineTo(0, ty);
            ctx.lineTo(-tw, ty);
            ctx.closePath();
            ctx.fill();
            // Right shaded folded facet
            ctx.fillStyle = rightCol;
            ctx.beginPath();
            ctx.moveTo(0, ty - 25);
            ctx.lineTo(tw, ty);
            ctx.lineTo(0, ty);
            ctx.closePath();
            ctx.fill();
          }

          // Sharp cut-paper snow cap
          ctx.fillStyle = isLight ? '#FFFFFF' : '#F2EFE9';
          ctx.beginPath();
          ctx.moveTo(0, -67);
          ctx.lineTo(0, -54);
          ctx.lineTo(-7, -54);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = isLight ? '#E6E3DC' : '#D5D0C7';
          ctx.beginPath();
          ctx.moveTo(0, -67);
          ctx.lineTo(7, -54);
          ctx.lineTo(0, -54);
          ctx.closePath();
          ctx.fill();

          // Diamond cut-paper holiday ornaments on foreground trees
          if (prop.layer === 1) {
            ctx.fillStyle = prop.ornamentColor;
            ctx.beginPath();
            ctx.moveTo(-7, -29);
            ctx.lineTo(-4.5, -26.5);
            ctx.lineTo(-7, -24);
            ctx.lineTo(-9.5, -26.5);
            ctx.closePath();
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(7, -18);
            ctx.lineTo(9.5, -15.5);
            ctx.lineTo(7, -13);
            ctx.lineTo(4.5, -15.5);
            ctx.closePath();
            ctx.fill();
          }
        }
        ctx.restore();
      });

      // Cut-paper holiday bunting flags & twinkling fairy lights strung along the top
      ctx.save();
      ctx.strokeStyle = isLight ? 'rgba(17, 19, 23, 0.22)' : 'rgba(242, 239, 233, 0.26)';
      ctx.lineWidth = 1.2;
      const sagCount = Math.max(2, Math.floor(w / 220));
      const sagW = w / sagCount;
      ctx.beginPath();
      for (let i = 0; i < sagCount; i++) {
        const sx = i * sagW;
        ctx.moveTo(sx, 6);
        ctx.quadraticCurveTo(sx + sagW * 0.5, 32, sx + sagW, 6);
      }
      ctx.stroke();

      const flagStep = w < 520 ? 34 : 38;
      for (let bx = 18, idx = 0; bx < w - 12; bx += flagStep, idx++) {
        const localT = (bx % sagW) / sagW;
        const by = 6 + 4 * localT * (1 - localT) * 26;
        const color = GARLAND_COLORS[idx % GARLAND_COLORS.length];

        if (idx % 2 === 0) {
          // Folded triangular paper bunting pennant
          ctx.fillStyle = color;
          ctx.globalAlpha = 0.88;
          ctx.beginPath();
          ctx.moveTo(bx - 6, by);
          ctx.lineTo(bx + 6, by);
          ctx.lineTo(bx, by + 11);
          ctx.closePath();
          ctx.fill();
        } else {
          // Glowing holiday bulb
          const pulse = 0.65 + 0.35 * Math.sin(now * 0.004 + idx * 0.9);
          ctx.fillStyle = color;
          ctx.globalAlpha = pulse * 0.32;
          ctx.beginPath();
          ctx.arc(bx, by + 4, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 0.95;
          ctx.beginPath();
          ctx.arc(bx, by + 4, 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      // Layered Cut-Paper Snow Ground Track
      const snowGrad = ctx.createLinearGradient(0, groundY, 0, h);
      if (isLight) {
        snowGrad.addColorStop(0, '#FFFFFF');
        snowGrad.addColorStop(1, '#E2DFD7');
      } else {
        snowGrad.addColorStop(0, '#F4F1EA');
        snowGrad.addColorStop(0.35, '#DFDCD3');
        snowGrad.addColorStop(1, '#BFC7CE');
      }
      ctx.fillStyle = snowGrad;
      ctx.fillRect(0, groundY, w, h - groundY);

      // Folded lower snowbank cardstock layer
      ctx.fillStyle = isLight ? 'rgba(17, 19, 23, 0.05)' : 'rgba(18, 53, 68, 0.1)';
      ctx.beginPath();
      ctx.moveTo(0, groundY + 18);
      const bankOffset = -(g.distance % 96);
      for (let x = bankOffset - 96; x <= w + 96; x += 96) {
        ctx.lineTo(x + 48, groundY + 13);
        ctx.lineTo(x + 96, groundY + 20);
      }
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      // Champagne gold cardstock edge trim
      ctx.fillStyle = isLight ? 'rgba(158, 123, 71, 0.4)' : 'rgba(216, 184, 136, 0.6)';
      ctx.fillRect(0, groundY, w, 2.2);

      // Cut-paper diamond snowflakes (reduced count on mobile!)
      ctx.fillStyle = isLight ? 'rgba(17, 19, 23, 0.3)' : 'rgba(247, 243, 235, 0.8)';
      g.snowflakes.forEach((f) => {
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(f.rot);
        const r = f.size;
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.lineTo(r * 0.75, 0);
        ctx.lineTo(0, r);
        ctx.lineTo(-r * 0.75, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      });
    };

    let rafId = 0;
    let lastTime = performance.now();
    let scoreUiTick = 0;

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) * 0.001);
      lastTime = now;

      // Update cut-paper snowflakes & origami birds
      g.snowflakes.forEach((f) => {
        f.phase += dt * f.drift;
        f.rot += dt * 0.7;
        f.y += f.speedY * dt;
        f.x += Math.sin(f.phase) * 14 * dt - (g.phase === 'playing' ? g.speed * 0.08 * dt : 0);
        if (f.y > g.height + 6) {
          f.y = -6;
          f.x = Math.random() * g.width;
        }
        if (f.x < -6) f.x = g.width + 6;
      });

      g.birds.forEach((b) => {
        b.wingPhase += dt * 6;
        b.x -= (b.speed + (g.phase === 'playing' ? g.speed * 0.05 : 0)) * dt;
        if (b.x < -30) {
          b.x = g.width + 30 + Math.random() * 80;
          b.y = g.height * (0.14 + Math.random() * 0.22);
        }
      });

      if (g.phase === 'playing') {
        const mobileFactor = g.width < 540 ? 0.78 : g.width < 768 ? 0.9 : 1;
        const effectiveBase = BASE_SPEED * mobileFactor;
        const effectiveMax = MAX_SPEED * mobileFactor;
        const targetSpeed = Math.min(effectiveMax, effectiveBase + g.score * 0.52 * mobileFactor);
        g.speed += (targetSpeed - g.speed) * Math.min(1, dt * 3);
        g.distance += g.speed * dt;
        g.score = Math.floor(g.distance / (18 * mobileFactor));

        const milestone = Math.floor(g.score / 100) * 100;
        if (milestone >= 100 && milestone > g.lastMilestone) {
          g.lastMilestone = milestone;
          g.milestoneBanner = { text: `${milestone} pts! ✨`, timer: 1.4 };
          spawnPaperBurst(g.player.x + 22, g.player.y - 44, 18, true);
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
            spawnPaperBurst(p.x + 16, g.groundY - 2, 5, false);
          }
        } else {
          p.coyoteTimer = 0.085;
        }
        if (!p.onGround && p.coyoteTimer > 0) {
          p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
        }

        g.nextSpawnIn -= dt;
        if (g.nextSpawnIn <= 0) {
          spawnObstacle();
          const longRun = Math.min(1, Math.max(0, (g.score - 450) / 1400));
          const speedRatio = Math.max(0, (g.speed - effectiveBase) / Math.max(1, effectiveMax - effectiveBase));
          const minGapSec = Math.max(0.46, 1.16 - speedRatio * 0.56 - longRun * 0.14);
          const randomSlack = Math.max(0.34, 0.72 - longRun * 0.34);
          g.nextSpawnIn = minGapSec + Math.random() * randomSlack;
        }

        // Forgiving AABB collision
        const hitPadX = 9;
        const hitPadY = 7;
        const px1 = p.x + 9;
        const py1 = p.y - p.height + 10;
        const px2 = p.x + p.width - 7;
        const py2 = p.y - 3;

        const longRunMotion = Math.min(1, Math.max(0, (g.score - 450) / 1400));
        for (let i = g.obstacles.length - 1; i >= 0; i--) {
          const ob = g.obstacles[i];
          ob.x -= g.speed * dt;
          if (ob.flying && ob.bobPhase !== undefined) {
            ob.bobPhase += dt * (4.2 + longRunMotion * 1.4);
          }

          if (ob.x + ob.width < -70) {
            g.obstacles.splice(i, 1);
            continue;
          }

          const bobAmp = 8 + longRunMotion * 4;
          const obY =
            ob.flying && ob.bobPhase !== undefined
              ? ob.y + Math.sin(ob.bobPhase) * bobAmp
              : ob.y;

          const ox1 = ob.x + hitPadX;
          const oy1 = obY + hitPadY;
          const ox2 = ob.x + ob.width - hitPadX;
          const oy2 = obY + ob.height - 2;

          if (px1 < ox2 && px2 > ox1 && py1 < oy2 && py2 > oy1) {
            g.phase = 'gameover';
            spawnPaperBurst(p.x + 20, p.y - 26, 22, true);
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
          setSpeedMultiplier(Number((g.speed / effectiveBase).toFixed(1)));
        }
      } else {
        g.player.scarfPhase += dt * 4.5;
      }

      // Update tumbling paper confetti scraps
      for (let i = g.scraps.length - 1; i >= 0; i--) {
        const pt = g.scraps[i];
        pt.life += dt;
        if (pt.life >= pt.maxLife) {
          g.scraps.splice(i, 1);
          continue;
        }
        pt.vy += 460 * dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.rot += pt.vRot * dt;
      }

      // Render papercraft diorama frame
      drawScenery(now);

      g.obstacles.forEach((ob) => {
        const drawY =
          ob.flying && ob.bobPhase !== undefined
            ? ob.y + Math.sin(ob.bobPhase) * 8
            : ob.y;

        if (ob.stacked && ob.topPalette) {
          const bottomH = Math.floor(ob.height * 0.56);
          const topH = ob.height - bottomH;
          const topW = Math.floor(ob.width * 0.78);
          drawPapercraftGift(ob.x, drawY + topH, ob.width, bottomH, ob.palette);
          drawPapercraftGift(
            ob.x + (ob.width - topW) / 2,
            drawY,
            topW,
            topH + 2,
            ob.topPalette
          );
        } else {
          drawPapercraftGift(
            ob.x,
            drawY,
            ob.width,
            ob.height,
            ob.palette,
            Boolean(ob.flying),
            ob.bobPhase ?? 0
          );
        }
      });

      if (g.runner === 'amelia') {
        drawPapercraftAmelia(
          g.player.x,
          g.player.y,
          g.player.runPhase,
          g.player.scarfPhase,
          g.player.onGround,
          g.phase === 'gameover'
        );
      } else {
        drawPapercraftElla(
          g.player.x,
          g.player.y,
          g.player.runPhase,
          g.player.scarfPhase,
          g.player.onGround,
          g.phase === 'gameover'
        );
      }

      // Draw tumbling colored paper scraps
      g.scraps.forEach((pt) => {
        const alpha = 1 - pt.life / pt.maxLife;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rot);
        ctx.fillStyle = pt.color;
        const s = pt.size;
        if (pt.shape === 'rect') {
          ctx.fillRect(-s * 0.6, -s * 0.4, s * 1.2, s * 0.8);
        } else if (pt.shape === 'tri') {
          ctx.beginPath();
          ctx.moveTo(0, -s * 0.7);
          ctx.lineTo(s * 0.7, s * 0.6);
          ctx.lineTo(-s * 0.7, s * 0.6);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.moveTo(0, -s * 0.7);
          ctx.lineTo(s * 0.55, 0);
          ctx.lineTo(0, s * 0.7);
          ctx.lineTo(-s * 0.55, 0);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      });

      // Subtle tactile cardstock grain overlay across the diorama
      if (paperPattern) {
        ctx.save();
        ctx.fillStyle = paperPattern;
        ctx.fillRect(0, 0, g.width, g.height);
        ctx.restore();
      }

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
  }, [spawnPaperBurst]);

  return (
    <div
      className="fixed inset-0 z-30 flex flex-col items-center justify-between px-3 py-2.5 sm:px-6 sm:py-5 md:px-8 md:py-6 overflow-y-auto"
      style={{
        color: 'var(--ink)',
        userSelect: 'auto',
        paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
      }}
    >
      {/* Top Editorial HUD Bar */}
      <header className="w-full max-w-7xl flex flex-wrap items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onExit}
            title="Back to ganzo"
            aria-label="Back to ganzo"
            className="hud-pill inline-flex items-center justify-center rounded-full h-9 w-9"
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              style={{ color: 'var(--accent)' }}
            >
              <path d="M19 12H5" />
              <path d="m12 19-7-7 7-7" />
            </svg>
          </button>

          <h1
            className="text-xl sm:text-3xl font-light tracking-[-0.03em]"
            style={{
              fontFamily: '"Fraunces", Georgia, serif',
              fontVariationSettings: "'wght' 340, 'opsz' 72, 'SOFT' 30",
              color: 'var(--ink)',
            }}
          >
            Gift Game
          </h1>
        </div>

        <div className="flex items-center gap-2">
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
            <span>
              Top {MAX_HIGH_SCORES} ({scores.length})
            </span>
          </button>
        </div>
      </header>

      {/* Main Game Stage — expansive canvas on both mobile and desktop */}
      <main className="w-full max-w-7xl flex-1 flex flex-col items-center justify-center my-2 sm:my-3 gap-2 sm:gap-2.5 min-h-0">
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

        {/* Interactive 2D Papercraft Runner Canvas — generously sized on mobile & desktop */}
        <div
          className="relative w-full flex-1 h-[70dvh] min-h-[420px] sm:h-[72dvh] sm:min-h-[500px] max-h-[760px] rounded-[4px] overflow-hidden border"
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
              style={{ backgroundColor: 'rgba(6, 7, 9, 0.54)' }}
            >
              <div className="max-w-sm flex flex-col items-center gap-3">
                <span
                  className="hud-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-mono"
                  style={{ color: 'var(--accent)' }}
                >
                  ❄ Papercraft Solstice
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
                  to leap over folded holiday gifts. Speed rises with your score.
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
                      placeholder="Your name..."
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
        <div className="w-full flex sm:hidden items-center justify-center gap-3 pt-0.5">
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              triggerJump();
            }}
            className="hud-pill flex-1 max-w-[165px] py-2.5 rounded-full text-xs font-mono text-center active:scale-95"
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
            className="hud-pill flex-1 max-w-[125px] py-2.5 rounded-full text-xs font-mono text-center active:scale-95"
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
            Space / ↑ / Tap to jump · ↓ for fast drop
          </span>
          <span className="sm:hidden">
            Tap canvas or ↑ to jump · Swipe ↓ to drop
          </span>
        </p>
      </main>
    </div>
  );
}
