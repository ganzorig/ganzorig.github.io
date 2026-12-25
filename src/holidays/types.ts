export type LightingMood = 'midnight-aurora' | 'classic-hearth' | 'frosted-crystal';

export type PerformanceTier = 'high' | 'medium' | 'low';

export interface BaubleFinish {
  color: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
  emissive?: string;
  emissiveIntensity?: number;
}

export interface MoodPalette {
  id: LightingMood;
  label: string;
  tagline: string;
  swatch: string;
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  fogColor: string;
  fogDensity: number;
  auroraPrimary: string;
  auroraSecondary: string;
  auroraAccent: string;
  auroraIntensity: number;
  keyLight: string;
  keyIntensity: number;
  fillLight: string;
  fillIntensity: number;
  rimLight: string;
  rimIntensity: number;
  coreGlow: string;
  coreGlowIntensity: number;
  ambientSky: string;
  ambientGround: string;
  ambientIntensity: number;
  baubleFinishes: BaubleFinish[];
  fairyWarm: string;
  fairySecondary: string;
  fairyAccent: string;
  garlandColor: string;
  ribbonColor: string;
  ribbonEmissive: string;
  starCore: string;
  starHalo: string;
  stardustPrimary: string;
  stardustSecondary: string;
  groundTint: string;
  snowGlintColor: string;
  bloomStrength: number;
  bloomThreshold: number;
  bloomRadius: number;
}

export type SecretOrnamentId = 'ella' | 'amelia';

export interface HolidaySceneCallbacks {
  onPhaseChange?: (phase: 'building' | 'finale' | 'interactive') => void;
  onFinaleReveal?: () => void;
  onWishCountChange?: (count: number) => void;
  onBlizzardChange?: (active: boolean) => void;
  onOrnamentHoverChange?: (hovering: boolean) => void;
  onSecretOrnamentFound?: (id: SecretOrnamentId) => void;
}
