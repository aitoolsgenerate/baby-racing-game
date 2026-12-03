import React from 'react';
import { Check, Coins, Lock, Palette, X } from 'lucide-react';
import { CARS_CATALOG, HELMET_SWATCHES, PAINT_SWATCHES } from '../game/catalog';
import { CarSpec } from '../game/types';

interface GarageDrawerProps {
  coins: number;
  unlockedCars: string[];
  selectedCarId: string;
  customCarColors: Record<string, string>;
  customHelmetColors: Record<string, string>;
  onSelectCar: (carId: string) => void;
  onUnlockCar: (car: CarSpec) => void;
  onChangeCarColor: (carId: string, hex: string) => void;
  onChangeHelmetColor: (carId: string, hex: string) => void;
  onClose: () => void;
}

export const GarageDrawer: React.FC<GarageDrawerProps> = ({
  coins,
  unlockedCars,
  selectedCarId,
  customCarColors,
  customHelmetColors,
  onSelectCar,
  onUnlockCar,
  onChangeCarColor,
  onChangeHelmetColor,
  onClose,
}) => {
  const activeCar = CARS_CATALOG.find((c) => c.id === selectedCarId) ?? CARS_CATALOG[0];
  const isUnlocked = unlockedCars.includes(activeCar.id);
  const currentPaint = customCarColors[activeCar.id] ?? activeCar.defaultColor;
  const currentHelmet = customHelmetColors[activeCar.id] ?? activeCar.driverHelmetColor;

  return (
    <div className="fixed inset-x-0 bottom-0 z-20 pointer-events-auto px-3 pb-3 md:px-6 md:pb-5 flex flex-col items-center">
      <div className="w-full max-w-5xl rounded-3xl bg-slate-900/95 border border-slate-700/80 shadow-2xl text-white overflow-hidden">
        {/* Top bar: selected car info, stats, & customization */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 px-5 py-4 border-b border-slate-800">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-3 flex-wrap">
              <h2 className="font-display text-xl md:text-2xl font-bold text-white truncate">
                {activeCar.name}
              </h2>
              <span className="text-xs font-semibold text-amber-300">
                Driver: {activeCar.driverName}
              </span>
            </div>
            <p className="text-xs md:text-sm text-slate-300 mt-0.5 truncate">{activeCar.tagline}</p>
          </div>

          {/* 4 Stat Bars */}
          <div className="grid grid-cols-4 gap-3 lg:w-80 shrink-0">
            {[
              { label: 'Speed', val: activeCar.stats.speed, color: 'bg-sky-400' },
              { label: 'Accel', val: activeCar.stats.accel, color: 'bg-emerald-400' },
              { label: 'Handl', val: activeCar.stats.handling, color: 'bg-amber-400' },
              { label: 'Nitro', val: activeCar.stats.nitro, color: 'bg-rose-400' },
            ].map((s) => (
              <div key={s.label}>
                <div className="flex justify-between text-[11px] font-semibold text-slate-300 mb-1">
                  <span>{s.label}</span>
                  <span className="tabular-nums">{s.val}</span>
                </div>
                <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${s.color} transition-all duration-200`}
                    style={{ width: `${s.val}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Paint & Helmet Customizer */}
          <div className="flex items-center gap-4 flex-wrap shrink-0">
            <div className="flex items-center gap-1.5">
              <Palette className="w-4 h-4 text-sky-400 shrink-0" />
              <div className="flex items-center gap-1">
                {PAINT_SWATCHES.slice(0, 7).map((sw) => (
                  <button
                    key={sw.hex}
                    title={`Car Paint: ${sw.name}`}
                    onClick={() => onChangeCarColor(activeCar.id, sw.hex)}
                    className={`w-5 h-5 rounded-full border-2 transition-transform hover:scale-110 ${
                      currentPaint.toLowerCase() === sw.hex.toLowerCase()
                        ? 'border-white scale-110'
                        : 'border-slate-700'
                    }`}
                    style={{ backgroundColor: sw.hex }}
                  />
                ))}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-400">Helmet</span>
              <div className="flex items-center gap-1">
                {HELMET_SWATCHES.slice(0, 5).map((hex) => (
                  <button
                    key={hex}
                    title="Helmet Color"
                    onClick={() => onChangeHelmetColor(activeCar.id, hex)}
                    className={`w-4 h-4 rounded-full border-2 transition-transform hover:scale-110 ${
                      currentHelmet.toLowerCase() === hex.toLowerCase()
                        ? 'border-amber-300 scale-110'
                        : 'border-slate-700'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>

            {!isUnlocked && (
              <button
                onClick={() => onUnlockCar(activeCar)}
                disabled={coins < activeCar.cost}
                className={`px-4 py-2 rounded-xl font-bold text-sm flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                  coins >= activeCar.cost
                    ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                    : 'bg-slate-800 text-slate-400 cursor-not-allowed'
                }`}
              >
                <Coins className="w-4 h-4" />
                <span>Unlock {activeCar.cost}</span>
              </button>
            )}

            <button
              onClick={onClose}
              aria-label="Close Garage"
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Horizontal 10-car roster */}
        <div className="flex items-center gap-2.5 px-5 py-3 overflow-x-auto custom-scroll">
          {CARS_CATALOG.map((car) => {
            const owned = unlockedCars.includes(car.id);
            const active = car.id === selectedCarId;
            const paint = customCarColors[car.id] ?? car.defaultColor;
            return (
              <button
                key={car.id}
                onClick={() => onSelectCar(car.id)}
                className={`group relative flex flex-col items-start justify-between p-3 rounded-2xl min-w-[152px] h-20 border text-left transition-all shrink-0 ${
                  active
                    ? 'bg-slate-800 border-sky-400 shadow-lg'
                    : 'bg-slate-950/70 border-slate-800 hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span
                    className="w-5 h-5 rounded-md border border-white/30 shrink-0"
                    style={{ backgroundColor: paint }}
                  />
                  {owned ? (
                    active ? (
                      <span className="flex items-center gap-1 text-[11px] font-bold text-sky-400">
                        <Check className="w-3.5 h-3.5" /> Selected
                      </span>
                    ) : (
                      <span className="text-[11px] font-medium text-emerald-400">Owned</span>
                    )
                  ) : (
                    <span className="flex items-center gap-1 text-[11px] font-bold text-amber-300 tabular-nums">
                      <Lock className="w-3 h-3" /> {car.cost}
                    </span>
                  )}
                </div>
                <div className="w-full">
                  <div className="text-xs font-bold text-white truncate">{car.name}</div>
                  <div className="text-[11px] text-slate-400 truncate">{car.driverName}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
