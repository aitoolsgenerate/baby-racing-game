import React from 'react';
import { Check, Coins, Flag, Lock, Trophy, X } from 'lucide-react';
import { TRACKS_CATALOG } from '../game/catalog';
import { TrackId, TrackSpec } from '../game/types';

interface TracksDrawerProps {
  coins: number;
  unlockedTracks: TrackId[];
  selectedTrackId: TrackId;
  bestTimesSec: Partial<Record<TrackId, number>>;
  onSelectTrack: (trackId: TrackId) => void;
  onUnlockTrack: (track: TrackSpec) => void;
  onClose: () => void;
}

function formatTime(sec?: number): string {
  if (!sec || !Number.isFinite(sec)) return '--:--';
  const m = Math.floor(sec / 60);
  const s = (sec % 60).toFixed(1).padStart(4, '0');
  return `${m}:${s}`;
}

export const TracksDrawer: React.FC<TracksDrawerProps> = ({
  coins,
  unlockedTracks,
  selectedTrackId,
  bestTimesSec,
  onSelectTrack,
  onUnlockTrack,
  onClose,
}) => {
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 pointer-events-auto px-3 pb-3 md:px-6 md:pb-5 flex justify-center">
      <div className="w-full max-w-5xl rounded-3xl bg-slate-900/95 border border-slate-700/80 shadow-2xl text-white overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <Flag className="w-5 h-5 text-sky-400" />
            <h2 className="font-display text-xl font-bold">Select Racing World</h2>
            <span className="text-xs text-slate-400 hidden sm:inline">
              · 5 unique themed circuits
            </span>
          </div>
          <button
            onClick={onClose}
            aria-label="Close Track Selection"
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 p-4 max-h-[55vh] overflow-y-auto custom-scroll">
          {TRACKS_CATALOG.map((track) => {
            const owned = unlockedTracks.includes(track.id);
            const active = track.id === selectedTrackId;
            const best = bestTimesSec[track.id];

            return (
              <div
                key={track.id}
                onClick={() => owned && onSelectTrack(track.id)}
                className={`flex flex-col justify-between p-3.5 rounded-2xl border transition-all ${
                  owned ? 'cursor-pointer' : ''
                } ${
                  active
                    ? 'bg-slate-800 border-sky-400 shadow-lg'
                    : 'bg-slate-950/75 border-slate-800 hover:border-slate-600'
                }`}
              >
                <div>
                  {/* Color swatch banner */}
                  <div
                    className="h-14 rounded-xl mb-2.5 flex items-end justify-between p-2"
                    style={{
                      background: `linear-gradient(135deg, ${track.skyTop}, ${track.groundColor})`,
                    }}
                  >
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-slate-950/75 text-white">
                      {track.laps} Laps
                    </span>
                    {owned ? (
                      active && (
                        <span className="w-6 h-6 rounded-full bg-sky-500 text-white flex items-center justify-center">
                          <Check className="w-3.5 h-3.5" />
                        </span>
                      )
                    ) : (
                      <span className="w-6 h-6 rounded-full bg-slate-950/80 text-amber-300 flex items-center justify-center">
                        <Lock className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>

                  <h3 className="font-display text-sm font-bold text-white leading-tight">
                    {track.name}
                  </h3>
                  <p className="text-[11px] text-slate-300 mt-1 leading-snug">{track.subtitle}</p>
                  <p className="text-[11px] text-sky-300 mt-1.5 leading-snug">
                    {track.challengeNote}
                  </p>
                </div>

                <div className="mt-3 pt-2 border-t border-slate-800/80 flex items-center justify-between">
                  {owned ? (
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-300 font-mono-num">
                      <Trophy className="w-3.5 h-3.5 text-amber-400" />
                      <span>Best: {formatTime(best)}</span>
                    </div>
                  ) : (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onUnlockTrack(track);
                      }}
                      disabled={coins < track.cost}
                      className={`w-full py-1.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                        coins >= track.cost
                          ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                          : 'bg-slate-800 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      <Coins className="w-3.5 h-3.5" />
                      <span>Unlock {track.cost}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
