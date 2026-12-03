export type GameScreen =
  | 'menu'
  | 'garage'
  | 'tracks'
  | 'racing'
  | 'paused'
  | 'results';

export type GameMode =
  | 'quick_race'
  | 'championship'
  | 'time_trial'
  | 'free_drive'
  | 'coin_rush';

export type Difficulty = 'easy' | 'medium' | 'hard';

export type TrackId =
  | 'baby_city'
  | 'cartoon_jungle'
  | 'candy_land'
  | 'beach_racing'
  | 'snow_mountain';

export type CarBodyStyle =
  | 'honda_city'
  | 'super'
  | 'sports'
  | 'lambo'
  | 'pink_cute'
  | 'monster'
  | 'speedster'
  | 'luxury'
  | 'police'
  | 'firetruck'
  | 'golden';

export interface CarSpec {
  id: string;
  name: string;
  tagline: string;
  bodyStyle: CarBodyStyle;
  defaultColor: string;
  accentColor: string;
  driverName: string;
  driverSuitColor: string;
  driverHelmetColor: string;
  skinTone: string;
  cost: number;
  stats: {
    speed: number; // 1 - 100
    accel: number; // 1 - 100
    handling: number; // 1 - 100
    nitro: number; // 1 - 100
  };
}

export interface TrackSpec {
  id: TrackId;
  name: string;
  subtitle: string;
  challengeNote: string;
  cost: number;
  laps: number;
  roadWidth: number;
  skyTop: string;
  skyHorizon: string;
  fogColor: string;
  groundColor: string;
  roadColor: string;
  curbColorA: string;
  curbColorB: string;
  gripMultiplier: number; // 1.0 normal, 0.78 icy snow
  goldTimeSec: number;
  silverTimeSec: number;
  accentHex: string;
}

export interface TrophyRecord {
  id: string;
  title: string;
  trackId: TrackId;
  mode: GameMode;
  place: number;
  earnedAt: number;
}

export interface AudioSettings {
  muted: boolean;
  masterVolume: number; // 0..1
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
}

export interface ControlSettings {
  showTouchControls: 'auto' | 'always' | 'off';
  cameraDistance: 'close' | 'medium' | 'far';
  controlsDefaultedV2?: boolean;
  hondaCityDefaulted?: boolean;
  whiteHelmetDefaulted?: boolean;
}

export interface SaveData {
  coins: number;
  unlockedCars: string[];
  unlockedTracks: TrackId[];
  selectedCarId: string;
  selectedTrackId: TrackId;
  customCarColors: Record<string, string>;
  customHelmetColors: Record<string, string>;
  bestTimesSec: Partial<Record<TrackId, number>>;
  bestCoinRushScore: number;
  trophies: TrophyRecord[];
  dailyRewardStreak: number;
  lastDailyClaimDate: string | null; // YYYY-MM-DD
  audio: AudioSettings;
  controls: ControlSettings;
}

export interface HudSnapshot {
  speedKmh: number;
  nitro: number; // 0..100
  isBoosting: boolean;
  isDrifting: boolean;
  driftCharge: number; // 0..1
  lap: number;
  totalLaps: number;
  position: number;
  totalRacers: number;
  elapsedSec: number;
  countdownValue: number; // 3, 2, 1, 0 (GO), -1 (active)
  wrongWay: boolean;
  coinsCollectedInRun: number;
  coinRushRemainingSec: number;
  lapBannerText: string | null;
  minimapRacers: Array<{
    id: string;
    x: number; // normalized -1..1
    z: number; // normalized -1..1
    isPlayer: boolean;
    color: string;
  }>;
}

export interface RacerResultEntry {
  id: string;
  name: string;
  carName: string;
  color: string;
  isPlayer: boolean;
  position: number;
  finishTimeSec: number;
  pointsAwarded: number;
}

export interface RaceResultsPayload {
  mode: GameMode;
  trackId: TrackId;
  difficulty: Difficulty;
  playerPosition: number;
  playerTimeSec: number;
  bestLapSec: number;
  coinsEarned: number;
  trophyEarned: string | null;
  standings: RacerResultEntry[];
  championshipRound?: number; // 1..3
  championshipStandings?: Array<{
    id: string;
    name: string;
    color: string;
    isPlayer: boolean;
    points: number;
  }>;
  coinRushCount?: number;
  isNewRecord?: boolean;
}
