import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Coins,
  Flame,
  Pause,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { TouchInputState } from '../game/RacingEngine';
import { GameMode, HudSnapshot } from '../game/types';

interface RaceHudProps {
  hud: HudSnapshot;
  gameMode: GameMode;
  muted: boolean;
  showTouch: boolean;
  touchRef: React.MutableRefObject<TouchInputState>;
  onPause: () => void;
  onToggleMute: () => void;
}

function formatTimer(sec: number): string {
  const mins = Math.floor(sec / 60);
  const secs = Math.floor(sec % 60);
  const hundredths = Math.floor((sec * 100) % 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

function ordinalLabel(pos: number): { num: string; suffix: string; color: string } {
  if (pos === 1) return { num: '1', suffix: 'ST', color: 'text-amber-300' };
  if (pos === 2) return { num: '2', suffix: 'ND', color: 'text-slate-200' };
  if (pos === 3) return { num: '3', suffix: 'RD', color: 'text-orange-300' };
  return { num: String(pos), suffix: 'TH', color: 'text-sky-300' };
}

export const RaceHud: React.FC<RaceHudProps> = ({
  hud,
  gameMode,
  muted,
  showTouch,
  touchRef,
  onPause,
  onToggleMute,
}) => {
  const posInfo = ordinalLabel(hud.position);
  const showRacers = gameMode === 'quick_race' || gameMode === 'championship';

  const setTouch = (key: keyof TouchInputState, val: boolean) => {
    touchRef.current[key] = val;
  };

  const bindTouchBtn = (key: keyof TouchInputState) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      setTouch(key, true);
    },
    onPointerUp: (e: React.PointerEvent) => {
      e.preventDefault();
      setTouch(key, false);
    },
    onPointerCancel: () => setTouch(key, false),
    onLostPointerCapture: () => setTouch(key, false),
  });

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 md:p-5">
      {/* TOP BAR */}
      <div className="flex items-start justify-between gap-3">
        {/* Top-Left: Position, Lap, Timer, Coins */}
        <div className="flex items-center gap-2.5 flex-wrap">
          {showRacers && (
            <div className="px-4 py-2 rounded-2xl bg-slate-900/90 border border-slate-700/80 shadow-lg flex items-baseline gap-1">
              <span className={`font-display text-3xl md:text-4xl font-bold tabular-nums ${posInfo.color}`}>
                {posInfo.num}
              </span>
              <span className={`font-display text-sm font-bold ${posInfo.color}`}>
                {posInfo.suffix}
              </span>
              <span className="text-xs text-slate-400 font-semibold ml-1 tabular-nums">
                / {hud.totalRacers}
              </span>
            </div>
          )}

          {gameMode !== 'free_drive' && gameMode !== 'coin_rush' && (
            <div className="px-3.5 py-2 rounded-2xl bg-slate-900/90 border border-slate-700/80 shadow-lg">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Lap</div>
              <div className="font-display text-xl font-bold text-white tabular-nums leading-tight">
                {hud.lap} <span className="text-sm text-slate-400">/ {hud.totalLaps}</span>
              </div>
            </div>
          )}

          <div className="px-3.5 py-2 rounded-2xl bg-slate-900/90 border border-slate-700/80 shadow-lg">
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              {gameMode === 'coin_rush' ? 'Time Left' : 'Race Time'}
            </div>
            <div
              className={`font-mono-num text-lg md:text-xl font-bold leading-tight ${
                gameMode === 'coin_rush' && hud.coinRushRemainingSec <= 10
                  ? 'text-rose-400'
                  : 'text-white'
              }`}
            >
              {gameMode === 'coin_rush'
                ? `${Math.ceil(hud.coinRushRemainingSec)}s`
                : formatTimer(hud.elapsedSec)}
            </div>
          </div>

          <div className="px-3.5 py-2 rounded-2xl bg-slate-900/90 border border-slate-700/80 shadow-lg flex items-center gap-2">
            <Coins className="w-4 h-4 text-amber-400" />
            <span className="font-mono-num text-base font-bold text-amber-300">
              {hud.coinsCollectedInRun}
            </span>
          </div>
        </div>

        {/* Top-Right: Minimap + Pause / Audio Buttons */}
        <div className="flex items-start gap-2.5">
          {/* Live Radar Minimap */}
          <div className="hidden sm:block w-24 h-24 rounded-2xl bg-slate-900/90 border border-slate-700/80 p-1.5 shadow-lg">
            <svg viewBox="-1.25 -1.25 2.5 2.5" className="w-full h-full">
              <circle cx="0" cy="0" r="1.05" fill="none" stroke="rgba(148,163,184,0.22)" strokeWidth="0.06" />
              {hud.minimapRacers.map((mr) => (
                <circle
                  key={mr.id}
                  cx={mr.x}
                  cy={mr.z}
                  r={mr.isPlayer ? 0.16 : 0.1}
                  fill={mr.isPlayer ? '#facc15' : mr.color}
                  stroke="#0f172a"
                  strokeWidth="0.04"
                />
              ))}
            </svg>
          </div>

          <div className="flex items-center gap-2 pointer-events-auto">
            <button
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute Sound' : 'Mute Sound'}
              className="w-11 h-11 rounded-2xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-white flex items-center justify-center shadow-lg transition-colors"
            >
              {muted ? <VolumeX className="w-5 h-5 text-rose-400" /> : <Volume2 className="w-5 h-5" />}
            </button>
            <button
              onClick={onPause}
              aria-label="Pause Game"
              className="w-11 h-11 rounded-2xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-white flex items-center justify-center shadow-lg transition-colors"
            >
              <Pause className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      {/* CENTER OVERLAYS: Countdown / Lap Banner / Wrong Way */}
      <div className="flex flex-col items-center justify-center pointer-events-none">
        {hud.countdownValue > 0 && (
          <div className="font-display text-8xl md:text-9xl font-bold text-amber-300 drop-shadow-[0_6px_0_rgba(15,23,42,0.95)] tabular-nums">
            {hud.countdownValue}
          </div>
        )}
        {hud.countdownValue === 0 && (
          <div className="font-display text-7xl md:text-8xl font-bold text-emerald-400 drop-shadow-[0_6px_0_rgba(15,23,42,0.95)]">
            GO!
          </div>
        )}
        {hud.lapBannerText && hud.countdownValue < 0 && (
          <div className="px-6 py-2 rounded-2xl bg-slate-900/90 border border-amber-400/70 font-display text-2xl md:text-3xl font-bold text-amber-300 shadow-2xl">
            {hud.lapBannerText}
          </div>
        )}
        {hud.wrongWay && (
          <div className="mt-2 px-5 py-2 rounded-2xl bg-rose-600 border border-rose-300 font-display text-xl font-bold text-white shadow-xl">
            WRONG WAY! TURN AROUND
          </div>
        )}
      </div>

      {/* BOTTOM BAR: Controls + Speedometer / Nitro */}
      <div className="flex items-end justify-between gap-4">
        {/* Left: Mobile Steer Buttons OR PC Control Hint */}
        {showTouch ? (
          <div className="flex items-center gap-3 pointer-events-auto">
            <button
              {...bindTouchBtn('left')}
              aria-label="Steer Left"
              className="touch-control w-16 h-16 rounded-2xl bg-slate-900/90 active:bg-sky-500 border-2 border-slate-600 text-white flex items-center justify-center shadow-xl"
            >
              <ArrowLeft className="w-8 h-8" />
            </button>
            <button
              {...bindTouchBtn('right')}
              aria-label="Steer Right"
              className="touch-control w-16 h-16 rounded-2xl bg-slate-900/90 active:bg-sky-500 border-2 border-slate-600 text-white flex items-center justify-center shadow-xl"
            >
              <ArrowRight className="w-8 h-8" />
            </button>
          </div>
        ) : (
          <div className="hidden md:flex items-center gap-3 px-4 py-2 rounded-2xl bg-slate-900/85 border border-slate-700/70 text-xs font-medium text-slate-300">
            <span>WASD / Arrows Drive</span>
            <span aria-hidden="true">·</span>
            <span>Space Nitro</span>
            <span aria-hidden="true">·</span>
            <span>Shift Drift</span>
            <span aria-hidden="true">·</span>
            <span>Esc Pause</span>
          </div>
        )}

        {/* Right: Speedometer + Nitro Gauge + Optional Touch Pedals */}
        <div className="flex items-end gap-3 ml-auto">
          <div className="px-4 py-3 rounded-2xl bg-slate-900/90 border border-slate-700/80 shadow-xl min-w-[168px]">
            <div className="flex items-baseline justify-between gap-3">
              <div>
                <span className="font-mono-num text-3xl md:text-4xl font-bold text-white">
                  {hud.speedKmh}
                </span>
                <span className="text-[11px] font-bold text-slate-400 ml-1">KM/H</span>
              </div>
              {hud.isDrifting && (
                <span className="text-xs font-bold text-sky-400">DRIFT</span>
              )}
            </div>

            {/* Nitro Meter */}
            <div className="mt-2">
              <div className="flex items-center justify-between text-[11px] font-bold mb-1">
                <span className="flex items-center gap-1 text-sky-300">
                  <Flame className="w-3.5 h-3.5 text-sky-400" /> NITRO
                </span>
                <span className="font-mono-num text-slate-300">{hud.nitro}%</span>
              </div>
              <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-75 ${
                    hud.isBoosting ? 'bg-amber-400' : 'bg-sky-400'
                  }`}
                  style={{ width: `${hud.nitro}%` }}
                />
              </div>
            </div>
          </div>

          {showTouch && (
            <div className="flex items-end gap-2.5 pointer-events-auto">
              <button
                {...bindTouchBtn('brake')}
                aria-label="Brake"
                className="touch-control w-14 h-14 rounded-2xl bg-rose-600/90 active:bg-rose-500 border-2 border-rose-300/60 text-white flex flex-col items-center justify-center shadow-xl text-[10px] font-bold"
              >
                <ChevronDown className="w-6 h-6" />
                <span>BRAKE</span>
              </button>
              <button
                {...bindTouchBtn('nitro')}
                aria-label="Nitro Boost"
                className="touch-control w-14 h-16 rounded-2xl bg-sky-500/95 active:bg-amber-400 border-2 border-sky-200/70 text-white flex flex-col items-center justify-center shadow-xl text-[10px] font-bold"
              >
                <Flame className="w-6 h-6" />
                <span>NITRO</span>
              </button>
              <button
                {...bindTouchBtn('accelerate')}
                aria-label="Accelerate"
                className="touch-control w-16 h-20 rounded-2xl bg-emerald-500/95 active:bg-emerald-400 border-2 border-emerald-200/80 text-slate-950 flex flex-col items-center justify-center shadow-xl text-[11px] font-extrabold"
              >
                <ChevronUp className="w-7 h-7" />
                <span>GO</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
