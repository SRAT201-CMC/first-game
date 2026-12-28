export type GamePhase = 'title' | 'playing' | 'dialogue' | 'victory' | 'defeat';

export type MissionId = 1 | 2 | 3 | 4 | 5;

export interface DialogueMessage {
  speaker: string;
  role?: string;
  text: string;
  voiceText?: string;
  accent?: 'gold' | 'emerald' | 'crimson' | 'indigo';
  onCloseAction?: () => void;
}

export interface WorldLabel {
  id: string;
  text: string;
  subtext?: string;
  kind: 'leader' | 'speech' | 'enemy' | 'boss' | 'item' | 'target';
  x: number;
  y: number;
  visible: boolean;
  hpRatio?: number;
  isCurrentTarget?: boolean;
}

export interface HudSnapshot {
  phase: GamePhase;
  mission: MissionId;
  missionTitle: string;
  missionObjective: string;
  cratesCollected: number;
  totalCrates: number;
  patrolDefeated: number;
  patrolTotal: number;
  playerHp: number;
  playerMaxHp: number;
  bossActive: boolean;
  bossName: string;
  bossHp: number;
  bossMaxHp: number;
  interactPrompt: string | null;
  interactAvailable: boolean;
  attackCooldownRatio: number; // 0 = ready, 1 = full cooldown
  dashCooldownRatio: number; // 0 = ready, 1 = full cooldown
  targetAngleDeg: number | null; // relative screen angle for compass arrow
  targetDistance: number | null;
  muted: boolean;
  dialogue: {
    speaker: string;
    role?: string;
    text: string;
    accent: 'gold' | 'emerald' | 'crimson' | 'indigo';
    stepIndex: number;
    totalSteps: number;
  } | null;
  bannerText: string | null;
  labels: WorldLabel[];
  stats: {
    elapsedSec: number;
    hitsLanded: number;
    cratesCollected: number;
  };
  passwordLearned: boolean;
  damageFlash: number; // 0..1
  webglError: boolean;
}

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}
