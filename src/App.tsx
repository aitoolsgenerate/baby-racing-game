import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Car,
  Coins,
  Flag,
  Gift,
  Play,
  Settings,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GameAudioEngine } from './game/audio';
import {
  CHAMPIONSHIP_ORDER,
  DAILY_REWARDS,
  getCarById,
  getTrackById,
  TRACKS_CATALOG,
} from './game/catalog';
import { RacingEngine, TouchInputState } from './game/RacingEngine';
import {
  canClaimDailyReward,
  getTodayKey,
  loadSaveData,
  persistSaveData,
} from './game/storage';
import {
  CarSpec,
  Difficulty,
  GameMode,
  GameScreen,
  HudSnapshot,
  RaceResultsPayload,
  SaveData,
  TrackId,
  TrackSpec,
} from './game/types';
import { GarageDrawer } from './components/GarageDrawer';
import {
  DailyRewardModal,
  PauseModal,
  ResultsModal,
  SettingsModal,
  TrophiesModal,
} from './components/GameModals';
import { RaceHud } from './components/RaceHud';
import { TracksDrawer } from './components/TracksDrawer';

const INITIAL_HUD: HudSnapshot = {
  speedKmh: 0,
  nitro: 100,
  isBoosting: false,
  isDrifting: false,
  driftCharge: 0,
  lap: 1,
  totalLaps: 3,
  position: 1,
  totalRacers: 6,
  elapsedSec: 0,
  countdownValue: 3,
  wrongWay: false,
  coinsCollectedInRun: 0,
  coinRushRemainingSec: 60,
  lapBannerText: null,
  minimapRacers: [],
};

const GAME_MODES: Array<{ id: GameMode; label: string }> = [
  { id: 'quick_race', label: 'Quick Race' },
  { id: 'championship', label: 'Championship' },
  { id: 'time_trial', label: 'Time Trial' },
  { id: 'coin_rush', label: 'Coin Rush' },
  { id: 'free_drive', label: 'Free Drive' },
];

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RacingEngine | null>(null);
  const audioRef = useRef<GameAudioEngine | null>(null);
  const touchFallbackRef = useRef<TouchInputState>({
    left: false,
    right: false,
    accelerate: false,
    brake: false,
    nitro: false,
    drift: false,
  });

  const [save, setSave] = useState<SaveData>(() => loadSaveData());
  const [screen, setScreen] = useState<GameScreen>('menu');
  const [gameMode, setGameMode] = useState<GameMode>('quick_race');
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [results, setResults] = useState<RaceResultsPayload | null>(null);

  const [showSettings, setShowSettings] = useState(false);
  const [showDaily, setShowDaily] = useState(false);
  const [showTrophies, setShowTrophies] = useState(false);
  const [isTouchDevice, setIsTouchDevice] = useState(false);

  // Championship session state
  const [champRound, setChampRound] = useState(1);
  const [champPoints, setChampPoints] = useState<Record<string, number>>({});

  // Persist save changes
  useEffect(() => {
    persistSaveData(save);
    audioRef.current?.updateSettings(save.audio);
    engineRef.current?.setCameraDistance(save.controls.cameraDistance);
  }, [save]);

  useEffect(() => {
    const checkTouch = () => {
      const hasTouch =
        'ontouchstart' in window ||
        navigator.maxTouchPoints > 0 ||
        window.matchMedia('(pointer: coarse)').matches;
      setIsTouchDevice(hasTouch || window.innerWidth <= 1024);
    };
    checkTouch();
    const preventZoom = (e: Event) => e.preventDefault();
    window.addEventListener('resize', checkTouch);
    document.addEventListener('gesturestart', preventZoom, { passive: false });
    return () => {
      window.removeEventListener('resize', checkTouch);
      document.removeEventListener('gesturestart', preventZoom);
    };
  }, []);

  const handleRaceFinish = useCallback((payload: RaceResultsPayload) => {
    setResults(payload);
    setScreen('results');

    // Save earned coins, best time, trophy, and championship points
    setSave((prev) => {
      const nextBestTimes = { ...prev.bestTimesSec };
      const existingBest = nextBestTimes[payload.trackId];
      if (
        payload.mode !== 'coin_rush' &&
        payload.mode !== 'free_drive' &&
        (!existingBest || payload.playerTimeSec < existingBest)
      ) {
        nextBestTimes[payload.trackId] = payload.playerTimeSec;
      }

      const nextTrophies = [...prev.trophies];
      if (payload.trophyEarned) {
        nextTrophies.unshift({
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          title: payload.trophyEarned,
          trackId: payload.trackId,
          mode: payload.mode,
          place: payload.playerPosition,
          earnedAt: Date.now(),
        });
      }

      return {
        ...prev,
        coins: prev.coins + payload.coinsEarned,
        bestTimesSec: nextBestTimes,
        bestCoinRushScore:
          payload.coinRushCount !== undefined
            ? Math.max(prev.bestCoinRushScore, payload.coinRushCount)
            : prev.bestCoinRushScore,
        trophies: nextTrophies.slice(0, 30),
      };
    });

    if (payload.championshipStandings) {
      const nextPts: Record<string, number> = {};
      payload.championshipStandings.forEach((cs) => {
        nextPts[cs.id] = cs.points;
      });
      setChampPoints(nextPts);
    }
  }, []);

  // Initialize isolated WebGL canvas & RacingEngine once
  useEffect(() => {
    if (!mountRef.current) return;
    const audio = new GameAudioEngine(save.audio);
    audioRef.current = audio;

    const engine = new RacingEngine(mountRef.current, audio, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onRaceFinish: handleRaceFinish,
    });
    engine.touchInput = touchFallbackRef.current;
    engineRef.current = engine;

    const car = getCarById(save.selectedCarId);
    const track = getTrackById(save.selectedTrackId);
    engine.showShowroom(
      car.id,
      save.customCarColors[car.id] ?? car.defaultColor,
      save.customHelmetColors[car.id] ?? car.driverHelmetColor,
      track.accentHex,
    );

    return () => {
      engine.dispose();
      audio.dispose();
      engineRef.current = null;
      audioRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const syncShowroom = useCallback(
    (nextSave: SaveData) => {
      const car = getCarById(nextSave.selectedCarId);
      const track = getTrackById(nextSave.selectedTrackId);
      engineRef.current?.showShowroom(
        car.id,
        nextSave.customCarColors[car.id] ?? car.defaultColor,
        nextSave.customHelmetColors[car.id] ?? car.driverHelmetColor,
        track.accentHex,
      );
    },
    [],
  );

  const launchRace = useCallback(
    (overrideTrack?: TrackId, round = 1, points: Record<string, number> = {}) => {
      audioRef.current?.unlock();
      audioRef.current?.playClick();

      const trackToPlay =
        overrideTrack ??
        (gameMode === 'championship' ? CHAMPIONSHIP_ORDER[round - 1] : save.selectedTrackId);

      // Ensure selected car is owned
      const activeCarId = save.unlockedCars.includes(save.selectedCarId)
        ? save.selectedCarId
        : 'honda_city_black';
      const car = getCarById(activeCarId);

      setResults(null);
      setScreen('racing');
      setChampRound(round);

      engineRef.current?.startRace({
        trackId: trackToPlay,
        carId: activeCarId,
        customBodyColor: save.customCarColors[activeCarId] ?? car.defaultColor,
        customHelmetColor: save.customHelmetColors[activeCarId] ?? car.driverHelmetColor,
        gameMode,
        difficulty,
        cameraDistance: save.controls.cameraDistance,
        championshipRound: round,
        championshipPoints: points,
      });
    },
    [difficulty, gameMode, save],
  );

  // Escape key toggles Pause while racing, Enter starts from menu
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        if (screen === 'racing') {
          engineRef.current?.setPaused(true);
          setScreen('paused');
        } else if (screen === 'paused') {
          engineRef.current?.setPaused(false);
          setScreen('racing');
        }
      } else if (e.code === 'Enter' && screen === 'menu' && !showSettings && !showDaily && !showTrophies) {
        launchRace();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [launchRace, screen, showDaily, showSettings, showTrophies]);

  const handleReturnMenu = () => {
    audioRef.current?.playClick();
    audioRef.current?.startMusic('menu');
    setScreen('menu');
    setResults(null);
    syncShowroom(save);
  };

  const handleSelectCar = (carId: string) => {
    audioRef.current?.playClick();
    const car = getCarById(carId);
    const owned = save.unlockedCars.includes(carId);
    const nextSave = owned ? { ...save, selectedCarId: carId } : save;
    if (owned) setSave(nextSave);

    // Preview selected car in 3D showroom even if locked!
    const track = getTrackById(save.selectedTrackId);
    engineRef.current?.showShowroom(
      car.id,
      save.customCarColors[car.id] ?? car.defaultColor,
      save.customHelmetColors[car.id] ?? car.driverHelmetColor,
      track.accentHex,
    );
    setPreviewCarId(carId);
  };

  const [previewCarId, setPreviewCarId] = useState(save.selectedCarId);

  const handleUnlockCar = (car: CarSpec) => {
    if (save.coins < car.cost || save.unlockedCars.includes(car.id)) return;
    audioRef.current?.playCoin();
    const next: SaveData = {
      ...save,
      coins: save.coins - car.cost,
      unlockedCars: [...save.unlockedCars, car.id],
      selectedCarId: car.id,
    };
    setSave(next);
    setPreviewCarId(car.id);
  };

  const handleUnlockTrack = (track: TrackSpec) => {
    if (save.coins < track.cost || save.unlockedTracks.includes(track.id)) return;
    audioRef.current?.playCoin();
    const next: SaveData = {
      ...save,
      coins: save.coins - track.cost,
      unlockedTracks: [...save.unlockedTracks, track.id],
      selectedTrackId: track.id,
    };
    setSave(next);
    syncShowroom(next);
  };

  const handleClaimDaily = () => {
    if (!canClaimDailyReward(save)) return;
    audioRef.current?.playVictoryFanfare();
    const amt = DAILY_REWARDS[save.dailyRewardStreak % DAILY_REWARDS.length];
    setSave((prev) => ({
      ...prev,
      coins: prev.coins + amt,
      dailyRewardStreak: prev.dailyRewardStreak + 1,
      lastDailyClaimDate: getTodayKey(),
    }));
  };

  const activeCar = getCarById(save.selectedCarId);
  const activeTrack = getTrackById(save.selectedTrackId);
  const dailyAvailable = canClaimDailyReward(save);
  const showTouchControls =
    save.controls.showTouchControls === 'always' ||
    (save.controls.showTouchControls === 'auto' && isTouchDevice);

  return (
    <div
      className="relative w-full h-full overflow-hidden bg-slate-950"
      onPointerDown={() => {
        audioRef.current?.unlock();
        if (screen === 'menu') audioRef.current?.startMusic('menu');
      }}
    >
      {/* Dedicated Isolated 3D WebGL Canvas Container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* MAIN MENU / GARAGE / TRACK SELECT OVERLAY */}
      {(screen === 'menu' || screen === 'garage' || screen === 'tracks') && (
        <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-4 md:p-6">
          {/* Top Header Bar: Title SVG Lockup + Coins + Utility Icons */}
          <div className="flex items-start justify-between gap-4">
            {/* Bespoke Inline SVG Title Lockup */}
            <div className="pointer-events-auto flex items-center gap-3">
              <div className="px-4 py-2.5 rounded-2xl bg-slate-900/90 border border-slate-700/80 shadow-xl flex items-center gap-3">
                <svg
                  width="42"
                  height="42"
                  viewBox="0 0 48 48"
                  fill="none"
                  aria-hidden="true"
                  className="shrink-0"
                >
                  <circle cx="24" cy="24" r="22" fill="#0284c7" stroke="#facc15" strokeWidth="3" />
                  <path
                    d="M11 29C11 24 15 20 20 20H28C33 20 37 24 37 29H11Z"
                    fill="#ef4444"
                  />
                  <path d="M16 20L19 13H29L32 20H16Z" fill="#fde047" />
                  <circle cx="17" cy="30" r="4.5" fill="#0f172a" stroke="#e2e8f0" strokeWidth="2" />
                  <circle cx="31" cy="30" r="4.5" fill="#0f172a" stroke="#e2e8f0" strokeWidth="2" />
                </svg>
                <div>
                  <h1 className="font-display text-xl md:text-2xl font-bold text-white leading-none tracking-tight">
                    Baby Racing <span className="text-amber-300">Adventure 3D</span>
                  </h1>
                  <div className="text-[11px] font-medium text-sky-300 mt-1">
                    {activeCar.name} · {activeTrack.name}
                  </div>
                </div>
              </div>
            </div>

            {/* Top-Right: Coins + Daily Reward + Trophies + Sound + Settings */}
            <div className="pointer-events-auto flex items-center gap-2 flex-wrap justify-end">
              <div className="px-3.5 py-2 rounded-2xl bg-slate-900/90 border border-amber-400/50 text-amber-300 font-mono-num font-bold text-sm flex items-center gap-2 shadow-lg">
                <Coins className="w-4 h-4 text-amber-400" />
                <span>{save.coins}</span>
              </div>

              <button
                onClick={() => {
                  audioRef.current?.playClick();
                  setShowDaily(true);
                }}
                className={`px-3 py-2 rounded-2xl border text-xs font-bold flex items-center gap-1.5 shadow-lg transition-colors ${
                  dailyAvailable
                    ? 'bg-amber-400 hover:bg-amber-300 border-amber-200 text-slate-950'
                    : 'bg-slate-900/90 hover:bg-slate-800 border-slate-700 text-slate-200'
                }`}
              >
                <Gift className="w-4 h-4" />
                <span className="hidden sm:inline">
                  {dailyAvailable ? 'Daily Gift!' : 'Rewards'}
                </span>
              </button>

              <button
                onClick={() => {
                  audioRef.current?.playClick();
                  setShowTrophies(true);
                }}
                aria-label="Trophies"
                className="p-2.5 rounded-2xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-amber-300 shadow-lg transition-colors"
              >
                <Trophy className="w-4 h-4" />
              </button>

              <button
                onClick={() =>
                  setSave((p) => ({ ...p, audio: { ...p.audio, muted: !p.audio.muted } }))
                }
                aria-label="Toggle Mute"
                className="p-2.5 rounded-2xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-white shadow-lg transition-colors"
              >
                {save.audio.muted ? (
                  <VolumeX className="w-4 h-4 text-rose-400" />
                ) : (
                  <Volume2 className="w-4 h-4 text-sky-400" />
                )}
              </button>

              <button
                onClick={() => {
                  audioRef.current?.playClick();
                  setShowSettings(true);
                }}
                aria-label="Settings"
                className="p-2.5 rounded-2xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-white shadow-lg transition-colors"
              >
                <Settings className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Subtle drag hint over 3D car */}
          {screen === 'menu' && (
            <div className="text-center text-xs font-medium text-slate-300/80 pointer-events-none">
              Drag car to spin 360° · Enter to Race
            </div>
          )}

          {/* MAIN MENU BOTTOM UNIFIED DOCK (Zero Viewport Occlusion) */}
          {screen === 'menu' && (
            <div className="pointer-events-auto mx-auto w-full max-w-4xl rounded-3xl bg-slate-900/92 border border-slate-700/80 p-3.5 md:p-4 shadow-2xl text-white">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                {/* Mode & Difficulty Selectors */}
                <div className="flex flex-col gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {GAME_MODES.map((m) => (
                      <button
                        key={m.id}
                        onClick={() => {
                          audioRef.current?.playClick();
                          setGameMode(m.id);
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
                          gameMode === m.id
                            ? 'bg-sky-500 text-slate-950'
                            : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-slate-400 font-semibold">Difficulty:</span>
                    {(['easy', 'medium', 'hard'] as Difficulty[]).map((diff) => (
                      <button
                        key={diff}
                        onClick={() => {
                          audioRef.current?.playClick();
                          setDifficulty(diff);
                        }}
                        className={`px-2.5 py-1 rounded-lg font-bold capitalize transition-colors ${
                          difficulty === diff
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {diff}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Primary Actions: Garage, Tracks, Play Game */}
                <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
                  <button
                    onClick={() => {
                      audioRef.current?.playClick();
                      setPreviewCarId(save.selectedCarId);
                      setScreen('garage');
                    }}
                    className="px-4 py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white text-sm font-bold flex items-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <Car className="w-4 h-4 text-sky-400" />
                    <span>Garage</span>
                  </button>

                  <button
                    onClick={() => {
                      audioRef.current?.playClick();
                      setScreen('tracks');
                    }}
                    className="px-4 py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white text-sm font-bold flex items-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <Flag className="w-4 h-4 text-emerald-400" />
                    <span>Tracks</span>
                  </button>

                  <button
                    onClick={() => launchRace()}
                    className="flex-1 sm:flex-initial px-7 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display text-lg font-bold flex items-center justify-center gap-2 shadow-lg transition-colors whitespace-nowrap"
                  >
                    <Play className="w-5 h-5 fill-current" />
                    <span>Play Game</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* GARAGE DRAWER */}
      {screen === 'garage' && (
        <GarageDrawer
          coins={save.coins}
          unlockedCars={save.unlockedCars}
          selectedCarId={previewCarId}
          customCarColors={save.customCarColors}
          customHelmetColors={save.customHelmetColors}
          onSelectCar={handleSelectCar}
          onUnlockCar={handleUnlockCar}
          onChangeCarColor={(carId, hex) => {
            audioRef.current?.playClick();
            setSave((prev) => ({
              ...prev,
              customCarColors: { ...prev.customCarColors, [carId]: hex },
            }));
            engineRef.current?.updateShowroomColors(hex, undefined);
          }}
          onChangeHelmetColor={(carId, hex) => {
            audioRef.current?.playClick();
            setSave((prev) => ({
              ...prev,
              customHelmetColors: { ...prev.customHelmetColors, [carId]: hex },
            }));
            engineRef.current?.updateShowroomColors(undefined, hex);
          }}
          onClose={() => {
            audioRef.current?.playClick();
            syncShowroom(save);
            setScreen('menu');
          }}
        />
      )}

      {/* TRACKS DRAWER */}
      {screen === 'tracks' && (
        <TracksDrawer
          coins={save.coins}
          unlockedTracks={save.unlockedTracks}
          selectedTrackId={save.selectedTrackId}
          bestTimesSec={save.bestTimesSec}
          onSelectTrack={(trackId) => {
            audioRef.current?.playClick();
            const next = { ...save, selectedTrackId: trackId };
            setSave(next);
            syncShowroom(next);
          }}
          onUnlockTrack={handleUnlockTrack}
          onClose={() => {
            audioRef.current?.playClick();
            setScreen('menu');
          }}
        />
      )}

      {/* IN-RACE HUD */}
      {(screen === 'racing' || screen === 'paused') && (
        <RaceHud
          hud={hud}
          gameMode={gameMode}
          muted={save.audio.muted}
          showTouch={showTouchControls}
          touchRef={touchFallbackRef}
          onPause={() => {
            audioRef.current?.playClick();
            engineRef.current?.setPaused(true);
            setScreen('paused');
          }}
          onToggleMute={() =>
            setSave((p) => ({ ...p, audio: { ...p.audio, muted: !p.audio.muted } }))
          }
        />
      )}

      {/* PAUSE MODAL */}
      {screen === 'paused' && (
        <PauseModal
          onResume={() => {
            audioRef.current?.playClick();
            engineRef.current?.setPaused(false);
            setScreen('racing');
          }}
          onRestart={() => launchRace(undefined, champRound, champPoints)}
          onQuit={handleReturnMenu}
          onOpenSettings={() => setShowSettings(true)}
        />
      )}

      {/* RACE RESULTS & VICTORY CELEBRATION */}
      {screen === 'results' && results && (
        <ResultsModal
          results={results}
          onReplay={() => launchRace(results.trackId, champRound, champPoints)}
          onNextRace={() => {
            if (gameMode === 'championship' && champRound < 3) {
              launchRace(undefined, champRound + 1, champPoints);
            } else {
              const unlocked = save.unlockedTracks;
              const currIdx = unlocked.indexOf(results.trackId);
              const nextTrack =
                unlocked[(currIdx + 1) % unlocked.length] ?? TRACKS_CATALOG[0].id;
              setSave((prev) => ({ ...prev, selectedTrackId: nextTrack }));
              launchRace(nextTrack, 1, {});
            }
          }}
          onMainMenu={handleReturnMenu}
        />
      )}

      {/* SETTINGS MODAL */}
      {showSettings && (
        <SettingsModal
          audio={save.audio}
          controls={save.controls}
          onChangeAudio={(audio) => setSave((prev) => ({ ...prev, audio }))}
          onChangeControls={(controls) => setSave((prev) => ({ ...prev, controls }))}
          onClose={() => setShowSettings(false)}
        />
      )}

      {/* DAILY REWARDS MODAL */}
      {showDaily && (
        <DailyRewardModal
          streak={save.dailyRewardStreak}
          canClaim={dailyAvailable}
          onClaim={handleClaimDaily}
          onClose={() => setShowDaily(false)}
        />
      )}

      {/* TROPHIES MODAL */}
      {showTrophies && (
        <TrophiesModal
          trophies={save.trophies}
          bestCoinRushScore={save.bestCoinRushScore}
          onClose={() => setShowTrophies(false)}
        />
      )}
    </div>
  );
}
