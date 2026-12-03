import { DAILY_REWARDS } from './catalog';
import { SaveData, TrackId } from './types';

const STORAGE_KEY = 'baby_racing_adventure_3d_save_v1';

export function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const DEFAULT_SAVE_DATA: SaveData = {
  coins: 200,
  unlockedCars: ['red_super', 'blue_sports'],
  unlockedTracks: ['baby_city', 'cartoon_jungle'],
  selectedCarId: 'red_super',
  selectedTrackId: 'baby_city',
  customCarColors: {},
  customHelmetColors: {},
  bestTimesSec: {},
  bestCoinRushScore: 0,
  trophies: [],
  dailyRewardStreak: 0,
  lastDailyClaimDate: null,
  audio: {
    muted: false,
    masterVolume: 0.75,
    musicVolume: 0.45,
    sfxVolume: 0.8,
  },
  controls: {
    showTouchControls: 'auto',
    cameraDistance: 'medium',
  },
};

export function loadSaveData(): SaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_SAVE_DATA);
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return {
      ...structuredClone(DEFAULT_SAVE_DATA),
      ...parsed,
      audio: {
        ...DEFAULT_SAVE_DATA.audio,
        ...(parsed.audio ?? {}),
      },
      controls: {
        ...DEFAULT_SAVE_DATA.controls,
        ...(parsed.controls ?? {}),
      },
      unlockedCars:
        Array.isArray(parsed.unlockedCars) && parsed.unlockedCars.length > 0
          ? parsed.unlockedCars
          : [...DEFAULT_SAVE_DATA.unlockedCars],
      unlockedTracks:
        Array.isArray(parsed.unlockedTracks) && parsed.unlockedTracks.length > 0
          ? (parsed.unlockedTracks as TrackId[])
          : [...DEFAULT_SAVE_DATA.unlockedTracks],
      trophies: Array.isArray(parsed.trophies) ? parsed.trophies : [],
    };
  } catch {
    return structuredClone(DEFAULT_SAVE_DATA);
  }
}

export function persistSaveData(data: SaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota issues in restricted iframes
  }
}

export function canClaimDailyReward(save: SaveData): boolean {
  return save.lastDailyClaimDate !== getTodayKey();
}

export function getNextDailyRewardAmount(save: SaveData): number {
  const idx = save.dailyRewardStreak % DAILY_REWARDS.length;
  return DAILY_REWARDS[idx];
}
