import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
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

interface TouchHoldButtonProps {
  controlKey: keyof TouchInputState;
  label: string;
  ariaLabel: string;
  className: string;
  pressedClassName: string;
  idleClassName: string;
  isPressed: boolean;
  onStateChange: (key: keyof TouchInputState, active: boolean) => void;
  children: React.ReactNode;
}

const TouchHoldButton: React.FC<TouchHoldButtonProps> = ({
  controlKey,
  label,
  ariaLabel,
  className,
  pressedClassName,
  idleClassName,
  isPressed,
  onStateChange,
  children,
}) => {
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const activeIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const el = btnRef.current;
    if (!el) return;

    const activeIds = activeIdsRef.current;

    const syncState = () => {
      onStateChange(controlKey, activeIds.size > 0);
    };

    const onTouchStart = (e: TouchEvent) => {
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        activeIds.add(`t:${e.changedTouches[i].identifier}`);
      }
      syncState();
    };

    const onTouchEndOrCancel = (e: TouchEvent) => {
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        activeIds.delete(`t:${e.changedTouches[i].identifier}`);
      }
      syncState();
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return; // Handled via non-passive touchstart for true multitouch
      e.preventDefault();
      activeIds.add(`p:${e.pointerId}`);
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is unsupported
      }
      syncState();
    };

    const onPointerEnd = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      activeIds.delete(`p:${e.pointerId}`);
      syncState();
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    el.addEventListener('touchstart', onTouchStart, { passive: false });
    el.addEventListener('touchend', onTouchEndOrCancel, { passive: false });
    el.addEventListener('touchcancel', onTouchEndOrCancel, { passive: false });
    el.addEventListener('pointerdown', onPointerDown, { passive: false });
    el.addEventListener('pointerup', onPointerEnd);
    el.addEventListener('pointercancel', onPointerEnd);
    el.addEventListener('lostpointercapture', onPointerEnd);
    el.addEventListener('contextmenu', onContextMenu);

    return () => {
      activeIds.clear();
      onStateChange(controlKey, false);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchend', onTouchEndOrCancel);
      el.removeEventListener('touchcancel', onTouchEndOrCancel);
      el.removeEventListener('pointerdown', onPointerDown);
      el.removeEventListener('pointerup', onPointerEnd);
      el.removeEventListener('pointercancel', onPointerEnd);
      el.removeEventListener('lostpointercapture', onPointerEnd);
      el.removeEventListener('contextmenu', onContextMenu);
    };
  }, [controlKey, onStateChange]);

  return (
    <button
      ref={btnRef}
      type="button"
      aria-label={ariaLabel}
      className={`touch-control select-none flex flex-col items-center justify-center shadow-xl transition-transform duration-75 cursor-pointer ${className} ${
        isPressed ? pressedClassName : idleClassName
      }`}
    >
      {children}
      <span className="font-display font-bold tracking-wide leading-none mt-1 whitespace-nowrap">
        {label}
      </span>
    </button>
  );
};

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

  const [pressed, setPressed] = useState<Record<keyof TouchInputState, boolean>>({
    left: false,
    right: false,
    accelerate: false,
    brake: false,
    nitro: false,
    drift: false,
  });

  const handleTouchStateChange = useCallback(
    (key: keyof TouchInputState, val: boolean) => {
      touchRef.current[key] = val;
      setPressed((prev) => (prev[key] === val ? prev : { ...prev, [key]: val }));
    },
    [touchRef],
  );

  useEffect(() => {
    const clearAll = () => {
      touchRef.current.left = false;
      touchRef.current.right = false;
      touchRef.current.accelerate = false;
      touchRef.current.brake = false;
      touchRef.current.nitro = false;
      touchRef.current.drift = false;
      setPressed({
        left: false,
        right: false,
        accelerate: false,
        brake: false,
        nitro: false,
        drift: false,
      });
    };
    window.addEventListener('blur', clearAll);
    return () => {
      clearAll();
      window.removeEventListener('blur', clearAll);
    };
  }, [touchRef]);

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-2.5 sm:p-4 md:p-5">
      {/* TOP BAR */}
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        {/* Top-Left: Position, Lap, Timer, Coins */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 flex-wrap">
          {showRacers && (
            <div className="px-3 py-1.5 sm:px-4 sm:py-2 rounded-2xl bg-slate-900/90 border border-slate-700/80 shadow-lg flex items-baseline gap-1">
              <span className={`font-display text-2xl sm:text-3xl md:text-4xl font-bold tabular-nums ${posInfo.color}`}>
                {posInfo.num}
              </span>
              <span className={`font-display text-xs sm:text-sm font-bold ${posInfo.color}`}>
                {posInfo.suffix}
              </span>
              <span className="text-[11px] sm:text-xs text-slate-400 font-semibold ml-0.5 tabular-nums">
                / {hud.totalRacers}
              </span>
            </div>
          )}

          {gameMode !== 'free_drive' && gameMode !== 'coin_rush' && (
            <div className="px-2.5 py-1.5 sm:px-3.5 sm:py-2 rounded-2xl bg-slate-900/90 border border-slate-700/80 shadow-lg">
              <div className="text-[9px] sm:text-[10px] font-bold text-slate-400 uppercase tracking-wider">Lap</div>
              <div className="font-display text-base sm:text-xl font-bold text-white tabular-nums leading-tight">
                {hud.lap} <span className="text-xs sm:text-sm text-slate-400">/ {hud.totalLaps}</span>
              </div>
            </div>
          )}

          <div className="px-2.5 py-1.5 sm:px-3.5 sm:py-2 rounded-2xl bg-slate-900/90 border border-slate-700/80 shadow-lg">
            <div className="text-[9px] sm:text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              {gameMode === 'coin_rush' ? 'Time Left' : 'Race Time'}
            </div>
            <div
              className={`font-mono-num text-sm sm:text-lg md:text-xl font-bold leading-tight ${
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

          <div className="px-2.5 py-1.5 sm:px-3.5 sm:py-2 rounded-2xl bg-slate-900/90 border border-slate-700/80 shadow-lg flex items-center gap-1.5">
            <Coins className="w-4 h-4 text-amber-400" />
            <span className="font-mono-num text-sm sm:text-base font-bold text-amber-300">
              {hud.coinsCollectedInRun}
            </span>
          </div>

          {/* Compact Mobile Speed Chip (< sm) */}
          <div className="sm:hidden px-2.5 py-1.5 rounded-2xl bg-slate-900/90 border border-slate-700/80 shadow-lg flex items-baseline gap-1">
            <span className="font-mono-num text-sm font-bold text-white">{hud.speedKmh}</span>
            <span className="text-[9px] font-bold text-slate-400">KM/H</span>
          </div>
        </div>

        {/* Top-Right: Minimap + Pause / Audio Buttons */}
        <div className="flex items-start gap-2 shrink-0">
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

          <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto">
            <button
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute Sound' : 'Mute Sound'}
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-white flex items-center justify-center shadow-lg transition-colors"
            >
              {muted ? <VolumeX className="w-5 h-5 text-rose-400" /> : <Volume2 className="w-5 h-5" />}
            </button>
            <button
              onClick={onPause}
              aria-label="Pause Game"
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-white flex items-center justify-center shadow-lg transition-colors"
            >
              <Pause className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      {/* CENTER OVERLAYS: Countdown / Lap Banner / Wrong Way */}
      <div className="flex flex-col items-center justify-center pointer-events-none">
        {hud.countdownValue > 0 && (
          <div className="font-display text-7xl sm:text-8xl md:text-9xl font-bold text-amber-300 drop-shadow-[0_6px_0_rgba(15,23,42,0.95)] tabular-nums">
            {hud.countdownValue}
          </div>
        )}
        {hud.countdownValue === 0 && (
          <div className="font-display text-6xl sm:text-7xl md:text-8xl font-bold text-emerald-400 drop-shadow-[0_6px_0_rgba(15,23,42,0.95)]">
            GO!
          </div>
        )}
        {hud.lapBannerText && hud.countdownValue < 0 && (
          <div className="px-5 py-2 rounded-2xl bg-slate-900/90 border border-amber-400/70 font-display text-xl sm:text-2xl md:text-3xl font-bold text-amber-300 shadow-2xl">
            {hud.lapBannerText}
          </div>
        )}
        {hud.wrongWay && (
          <div className="mt-2 px-4 py-1.5 sm:px-5 sm:py-2 rounded-2xl bg-rose-600 border border-rose-300 font-display text-base sm:text-xl font-bold text-white shadow-xl">
            WRONG WAY! TURN AROUND
          </div>
        )}
      </div>

      {/* BOTTOM BAR: 4 Driving Buttons on Bottom-Left + Speedometer & Nitro on Bottom-Right */}
      <div className="flex items-end justify-between gap-2 sm:gap-4">
        {/* Bottom-Left: All 4 Driving Buttons (ACCEL, LEFT, BRAKE, RIGHT) */}
        {showTouch ? (
          <div className="flex flex-col items-center gap-1.5 sm:gap-2 pointer-events-auto pb-0.5">
            {/* Top Row: ACCELERATE */}
            <TouchHoldButton
              controlKey="accelerate"
              label="ACCEL"
              ariaLabel="Accelerate Forward"
              isPressed={pressed.accelerate}
              onStateChange={handleTouchStateChange}
              className="w-[66px] h-[64px] sm:w-[76px] sm:h-[72px] rounded-2xl sm:rounded-3xl border-2 border-b-[5px] text-[10px] sm:text-xs"
              idleClassName="bg-emerald-500 hover:bg-emerald-400 border-emerald-200 border-b-emerald-800 text-slate-950"
              pressedClassName="bg-emerald-300 border-white border-b-2 text-slate-950 translate-y-1 scale-95"
            >
              <ArrowUp className="w-7 h-7 sm:w-8 sm:h-8 stroke-[2.75]" />
            </TouchHoldButton>

            {/* Bottom Row: LEFT · BRAKE · RIGHT */}
            <div className="flex items-center gap-1.5 sm:gap-2">
              <TouchHoldButton
                controlKey="left"
                label="LEFT"
                ariaLabel="Steer Left"
                isPressed={pressed.left}
                onStateChange={handleTouchStateChange}
                className="w-[66px] h-[64px] sm:w-[76px] sm:h-[72px] rounded-2xl sm:rounded-3xl border-2 border-b-[5px] text-[10px] sm:text-xs"
                idleClassName="bg-sky-500 hover:bg-sky-400 border-sky-200 border-b-sky-800 text-white"
                pressedClassName="bg-sky-300 border-white border-b-2 text-slate-950 translate-y-1 scale-95"
              >
                <ArrowLeft className="w-7 h-7 sm:w-8 sm:h-8 stroke-[2.75]" />
              </TouchHoldButton>

              <TouchHoldButton
                controlKey="brake"
                label="BRAKE"
                ariaLabel="Brake and Reverse"
                isPressed={pressed.brake}
                onStateChange={handleTouchStateChange}
                className="w-[66px] h-[64px] sm:w-[76px] sm:h-[72px] rounded-2xl sm:rounded-3xl border-2 border-b-[5px] text-[10px] sm:text-xs"
                idleClassName="bg-rose-500 hover:bg-rose-400 border-rose-200 border-b-rose-800 text-white"
                pressedClassName="bg-rose-300 border-white border-b-2 text-slate-950 translate-y-1 scale-95"
              >
                <ArrowDown className="w-7 h-7 sm:w-8 sm:h-8 stroke-[2.75]" />
              </TouchHoldButton>

              <TouchHoldButton
                controlKey="right"
                label="RIGHT"
                ariaLabel="Steer Right"
                isPressed={pressed.right}
                onStateChange={handleTouchStateChange}
                className="w-[66px] h-[64px] sm:w-[76px] sm:h-[72px] rounded-2xl sm:rounded-3xl border-2 border-b-[5px] text-[10px] sm:text-xs"
                idleClassName="bg-sky-500 hover:bg-sky-400 border-sky-200 border-b-sky-800 text-white"
                pressedClassName="bg-sky-300 border-white border-b-2 text-slate-950 translate-y-1 scale-95"
              >
                <ArrowRight className="w-7 h-7 sm:w-8 sm:h-8 stroke-[2.75]" />
              </TouchHoldButton>
            </div>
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

        {/* Bottom-Right: Speedometer + Nitro Gauge + Nitro Boost Button */}
        <div className="flex flex-col items-end gap-2 ml-auto">
          <div className="hidden sm:block px-4 py-3 rounded-2xl bg-slate-900/90 border border-slate-700/80 shadow-xl min-w-[164px]">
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
            <div className="pointer-events-auto pb-0.5">
              <TouchHoldButton
                controlKey="nitro"
                label={`NITRO ${hud.nitro}%`}
                ariaLabel="Nitro Boost"
                isPressed={pressed.nitro}
                onStateChange={handleTouchStateChange}
                className="w-24 h-16 sm:w-28 sm:h-18 rounded-3xl border-2 border-b-[5px] text-[10px] sm:text-xs"
                idleClassName="bg-amber-400 hover:bg-amber-300 border-amber-100 border-b-amber-700 text-slate-950"
                pressedClassName="bg-yellow-200 border-white border-b-2 text-slate-950 translate-y-1 scale-95"
              >
                <Flame className="w-6 h-6 sm:w-7 sm:h-7 fill-current" />
              </TouchHoldButton>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
