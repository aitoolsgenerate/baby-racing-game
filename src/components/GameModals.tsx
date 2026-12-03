import React from 'react';
import {
  Award,
  Coins,
  Gift,
  Home,
  Play,
  RotateCcw,
  Sliders,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { DAILY_REWARDS, getTrackById } from '../game/catalog';
import {
  AudioSettings,
  ControlSettings,
  RaceResultsPayload,
  TrophyRecord,
} from '../game/types';

function formatRaceTime(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = (sec % 60).toFixed(2).padStart(5, '0');
  return `${mins}:${rem}`;
}

export const PauseModal: React.FC<{
  onResume: () => void;
  onRestart: () => void;
  onQuit: () => void;
  onOpenSettings: () => void;
}> = ({ onResume, onRestart, onQuit, onOpenSettings }) => (
  <div className="fixed inset-0 z-30 bg-slate-950/75 flex items-center justify-center p-4">
    <div className="w-full max-w-sm rounded-3xl bg-slate-900 border border-slate-700 p-6 text-white shadow-2xl">
      <h2 className="font-display text-3xl font-bold text-center mb-6">Race Paused</h2>
      <div className="flex flex-col gap-3">
        <button
          onClick={onResume}
          className="w-full py-3.5 px-5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display text-lg font-bold flex items-center justify-center gap-2 transition-colors"
        >
          <Play className="w-5 h-5 fill-current" /> Resume Race
        </button>
        <button
          onClick={onRestart}
          className="w-full py-3 px-5 rounded-2xl bg-slate-800 hover:bg-slate-700 font-semibold flex items-center justify-center gap-2 transition-colors"
        >
          <RotateCcw className="w-4 h-4" /> Restart Race
        </button>
        <button
          onClick={onOpenSettings}
          className="w-full py-3 px-5 rounded-2xl bg-slate-800 hover:bg-slate-700 font-semibold flex items-center justify-center gap-2 transition-colors"
        >
          <Sliders className="w-4 h-4" /> Audio & Controls
        </button>
        <button
          onClick={onQuit}
          className="w-full py-3 px-5 rounded-2xl bg-rose-600/90 hover:bg-rose-500 font-semibold flex items-center justify-center gap-2 transition-colors"
        >
          <Home className="w-4 h-4" /> Main Menu
        </button>
      </div>
    </div>
  </div>
);

export const ResultsModal: React.FC<{
  results: RaceResultsPayload;
  onReplay: () => void;
  onNextRace: () => void;
  onMainMenu: () => void;
}> = ({ results, onReplay, onNextRace, onMainMenu }) => {
  const track = getTrackById(results.trackId);
  const top4 = results.standings.slice(0, 4);
  const headline =
    results.mode === 'coin_rush'
      ? `Collected ${results.coinRushCount ?? 0} Coins!`
      : results.mode === 'time_trial'
      ? 'Time Trial Complete!'
      : results.playerPosition === 1
      ? '1st Place Winner!'
      : results.playerPosition === 2
      ? '2nd Place Finish!'
      : results.playerPosition === 3
      ? '3rd Place Podium!'
      : `${results.playerPosition}th Place Finish!`;

  return (
    <div className="fixed inset-0 z-30 pointer-events-none flex items-center justify-end p-4 md:p-8">
      <div className="pointer-events-auto w-full max-w-md rounded-3xl bg-slate-900/95 border border-slate-700 p-6 text-white shadow-2xl">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-sky-400">{track.name}</div>
            <h2 className="font-display text-3xl font-bold text-white mt-0.5">{headline}</h2>
          </div>
          <div className="w-14 h-14 rounded-2xl bg-amber-400/20 border border-amber-400/50 flex items-center justify-center shrink-0">
            <Trophy className="w-8 h-8 text-amber-300" />
          </div>
        </div>

        {/* Summary Metrics */}
        <div className="grid grid-cols-3 gap-2.5 mt-4">
          <div className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800">
            <div className="text-[11px] text-slate-400 font-semibold">Race Time</div>
            <div className="font-mono-num text-base font-bold text-white mt-0.5">
              {formatRaceTime(results.playerTimeSec)}
            </div>
          </div>
          <div className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800">
            <div className="text-[11px] text-slate-400 font-semibold">Best Lap</div>
            <div className="font-mono-num text-base font-bold text-sky-300 mt-0.5">
              {formatRaceTime(results.bestLapSec)}
            </div>
          </div>
          <div className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800">
            <div className="text-[11px] text-slate-400 font-semibold">Coins Earned</div>
            <div className="font-mono-num text-base font-bold text-amber-300 mt-0.5 flex items-center gap-1">
              <Coins className="w-4 h-4" /> +{results.coinsEarned}
            </div>
          </div>
        </div>

        {results.trophyEarned && (
          <div className="mt-3 px-4 py-2.5 rounded-2xl bg-amber-400/15 border border-amber-400/40 flex items-center gap-2.5 text-sm font-bold text-amber-200">
            <Award className="w-5 h-5 text-amber-300 shrink-0" />
            <span>Trophy Unlocked: {results.trophyEarned}</span>
          </div>
        )}

        {/* Standings (1st - 4th) */}
        {(results.mode === 'quick_race' || results.mode === 'championship') && (
          <div className="mt-4 space-y-1.5">
            <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">
              {results.championshipRound
                ? `Round ${results.championshipRound} / 3 Finishers`
                : 'Top Finishers'}
            </div>
            {top4.map((r) => (
              <div
                key={r.id}
                className={`flex items-center justify-between px-3.5 py-2 rounded-xl border text-sm ${
                  r.isPlayer
                    ? 'bg-sky-500/20 border-sky-400/60 font-bold text-white'
                    : 'bg-slate-950/60 border-slate-800 text-slate-200'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="font-display font-bold w-5 text-amber-300">{r.position}.</span>
                  <span
                    className="w-3 h-3 rounded-full shrink-0"
                    style={{ backgroundColor: r.color }}
                  />
                  <span className="truncate">{r.name}</span>
                </div>
                <span className="font-mono-num text-xs text-slate-300 shrink-0 ml-2">
                  {formatRaceTime(r.finishTimeSec)}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Championship Standings if active */}
        {results.championshipStandings && (
          <div className="mt-3 pt-3 border-t border-slate-800">
            <div className="text-xs font-bold text-amber-300 mb-1.5">
              Championship Points Standings
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-xs">
              {results.championshipStandings.slice(0, 4).map((cs, i) => (
                <div
                  key={cs.id}
                  className={`px-2.5 py-1.5 rounded-lg flex items-center justify-between ${
                    cs.isPlayer ? 'bg-amber-400/20 text-amber-200 font-bold' : 'bg-slate-950/60 text-slate-300'
                  }`}
                >
                  <span className="truncate">
                    {i + 1}. {cs.name}
                  </span>
                  <span className="font-mono-num ml-1">{cs.points} pts</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5 mt-5">
          <button
            onClick={onReplay}
            className="py-3 px-4 rounded-2xl bg-slate-800 hover:bg-slate-700 font-bold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <RotateCcw className="w-4 h-4" /> Replay
          </button>
          <button
            onClick={onNextRace}
            className="py-3 px-4 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <Play className="w-4 h-4 fill-current" />
            {results.mode === 'championship' && (results.championshipRound ?? 1) < 3
              ? 'Next Round'
              : 'Next Race'}
          </button>
        </div>
        <button
          onClick={onMainMenu}
          className="w-full mt-2.5 py-2.5 px-4 rounded-2xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
        >
          <Home className="w-4 h-4" /> Back to Main Menu
        </button>
      </div>
    </div>
  );
};

export const SettingsModal: React.FC<{
  audio: AudioSettings;
  controls: ControlSettings;
  onChangeAudio: (next: AudioSettings) => void;
  onChangeControls: (next: ControlSettings) => void;
  onClose: () => void;
}> = ({ audio, controls, onChangeAudio, onChangeControls, onClose }) => (
  <div className="fixed inset-0 z-40 bg-slate-950/75 flex items-center justify-center p-4">
    <div className="w-full max-w-md rounded-3xl bg-slate-900 border border-slate-700 p-6 text-white shadow-2xl">
      <div className="flex items-center justify-between mb-5">
        <h2 className="font-display text-2xl font-bold">Settings & Sound</h2>
        <button
          onClick={onClose}
          className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="space-y-4">
        <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-950/80 border border-slate-800">
          <div className="flex items-center gap-2.5 font-semibold text-sm">
            {audio.muted ? <VolumeX className="w-5 h-5 text-rose-400" /> : <Volume2 className="w-5 h-5 text-sky-400" />}
            <span>Game Sound</span>
          </div>
          <button
            onClick={() => onChangeAudio({ ...audio, muted: !audio.muted })}
            className={`px-4 py-1.5 rounded-xl text-xs font-bold ${
              audio.muted ? 'bg-rose-600 text-white' : 'bg-emerald-500 text-slate-950'
            }`}
          >
            {audio.muted ? 'Muted' : 'Sound On'}
          </button>
        </div>

        <div>
          <div className="flex justify-between text-xs font-semibold text-slate-300 mb-1">
            <span>Music Volume</span>
            <span className="font-mono-num">{Math.round(audio.musicVolume * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(audio.musicVolume * 100)}
            onChange={(e) =>
              onChangeAudio({ ...audio, musicVolume: Number(e.target.value) / 100 })
            }
            className="w-full accent-sky-400"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs font-semibold text-slate-300 mb-1">
            <span>Engine & SFX Volume</span>
            <span className="font-mono-num">{Math.round(audio.sfxVolume * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(audio.sfxVolume * 100)}
            onChange={(e) =>
              onChangeAudio({ ...audio, sfxVolume: Number(e.target.value) / 100 })
            }
            className="w-full accent-sky-400"
          />
        </div>

        <div>
          <div className="text-xs font-semibold text-slate-300 mb-1.5">Camera Distance</div>
          <div className="grid grid-cols-3 gap-2">
            {(['close', 'medium', 'far'] as const).map((dist) => (
              <button
                key={dist}
                onClick={() => onChangeControls({ ...controls, cameraDistance: dist })}
                className={`py-2 rounded-xl text-xs font-bold capitalize border ${
                  controls.cameraDistance === dist
                    ? 'bg-sky-500 border-sky-300 text-slate-950'
                    : 'bg-slate-950 border-slate-800 text-slate-300'
                }`}
              >
                {dist}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="text-xs font-semibold text-slate-300 mb-1.5">On-Screen Drive Buttons</div>
          <div className="grid grid-cols-3 gap-2">
            {([
              { id: 'always', label: 'Always On' },
              { id: 'auto', label: 'Touch Only' },
              { id: 'off', label: 'Off' },
            ] as const).map((opt) => (
              <button
                key={opt.id}
                onClick={() => onChangeControls({ ...controls, showTouchControls: opt.id })}
                className={`py-2 rounded-xl text-xs font-bold border ${
                  controls.showTouchControls === opt.id
                    ? 'bg-sky-500 border-sky-300 text-slate-950'
                    : 'bg-slate-950 border-slate-800 text-slate-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <button
        onClick={onClose}
        className="w-full mt-6 py-3 rounded-2xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-sm transition-colors"
      >
        Done
      </button>
    </div>
  </div>
);

export const DailyRewardModal: React.FC<{
  streak: number;
  canClaim: boolean;
  onClaim: () => void;
  onClose: () => void;
}> = ({ streak, canClaim, onClaim, onClose }) => {
  const activeIdx = streak % DAILY_REWARDS.length;
  return (
    <div className="fixed inset-0 z-40 bg-slate-950/75 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl bg-slate-900 border border-slate-700 p-6 text-white shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <Gift className="w-6 h-6 text-amber-300" />
            <h2 className="font-display text-2xl font-bold">Daily Rewards</h2>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700">
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-xs text-slate-300 mb-4">
          Come back every day to earn bonus coins and unlock supercars faster!
        </p>

        <div className="grid grid-cols-4 gap-2.5">
          {DAILY_REWARDS.map((amt, idx) => {
            const claimed = idx < activeIdx || (!canClaim && idx === activeIdx);
            const isToday = canClaim && idx === activeIdx;
            return (
              <div
                key={idx}
                className={`p-2.5 rounded-2xl border text-center ${
                  isToday
                    ? 'bg-amber-400/20 border-amber-300'
                    : claimed
                    ? 'bg-emerald-500/15 border-emerald-500/40'
                    : 'bg-slate-950/70 border-slate-800'
                }`}
              >
                <div className="text-[11px] font-bold text-slate-400">Day {idx + 1}</div>
                <div className="font-mono-num text-sm font-bold text-amber-300 mt-1 flex items-center justify-center gap-1">
                  <Coins className="w-3.5 h-3.5" /> {amt}
                </div>
                <div className="text-[10px] font-semibold mt-1 text-slate-300">
                  {isToday ? 'Ready!' : claimed ? 'Claimed' : 'Locked'}
                </div>
              </div>
            );
          })}
        </div>

        <button
          onClick={canClaim ? onClaim : onClose}
          className={`w-full mt-5 py-3 rounded-2xl font-display text-lg font-bold transition-colors ${
            canClaim
              ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
              : 'bg-slate-800 hover:bg-slate-700 text-white'
          }`}
        >
          {canClaim ? `Claim +${DAILY_REWARDS[activeIdx]} Coins` : 'Come Back Tomorrow'}
        </button>
      </div>
    </div>
  );
};

export const TrophiesModal: React.FC<{
  trophies: TrophyRecord[];
  bestCoinRushScore: number;
  onClose: () => void;
}> = ({ trophies, bestCoinRushScore, onClose }) => (
  <div className="fixed inset-0 z-40 bg-slate-950/75 flex items-center justify-center p-4">
    <div className="w-full max-w-md rounded-3xl bg-slate-900 border border-slate-700 p-6 text-white shadow-2xl">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2.5">
          <Trophy className="w-6 h-6 text-amber-300" />
          <h2 className="font-display text-2xl font-bold">Trophy Cabinet</h2>
        </div>
        <button onClick={onClose} className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700">
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800 flex items-center justify-between text-sm mb-3">
        <span className="text-slate-300 font-semibold">Best Coin Rush Run</span>
        <span className="font-mono-num font-bold text-amber-300">{bestCoinRushScore} Coins</span>
      </div>

      {trophies.length === 0 ? (
        <div className="py-8 text-center text-sm text-slate-400">
          Win races, finish on the podium, or beat Gold Time Trials to earn trophies!
        </div>
      ) : (
        <div className="space-y-2 max-h-64 overflow-y-auto custom-scroll pr-1">
          {trophies.map((t) => (
            <div
              key={t.id}
              className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800 flex items-center justify-between"
            >
              <div className="flex items-center gap-2.5">
                <Trophy className="w-5 h-5 text-amber-300 shrink-0" />
                <div>
                  <div className="text-sm font-bold text-white">{t.title}</div>
                  <div className="text-[11px] text-slate-400">
                    {getTrackById(t.trackId).name}
                  </div>
                </div>
              </div>
              <span className="text-[11px] font-semibold text-slate-400">
                {new Date(t.earnedAt).toLocaleDateString()}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  </div>
);
