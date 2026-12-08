import React from 'react';
import { POWER_DEFS, POWER_KEYS, uid } from '../../constants/powers';
import { SoundFX } from '../../engine/soundFX';
import type { GameConfig, GameDeck, LobbyPlayer, PowerId } from '../../types/trivia';

export function PlayLobbyView({
  decks,
  config,
  setConfig,
  lobbyPlayers,
  setLobbyPlayers,
  roomCode,
  totalPowersPerPlayer,
  onNavigate,
  onStartGame
}: {
  decks: GameDeck[];
  config: GameConfig;
  setConfig: React.Dispatch<React.SetStateAction<GameConfig>>;
  lobbyPlayers: LobbyPlayer[];
  setLobbyPlayers: React.Dispatch<React.SetStateAction<LobbyPlayer[]>>;
  roomCode: string;
  totalPowersPerPlayer: number;
  onNavigate: (view: 'play' | 'settings' | 'decks') => void;
  onStartGame: () => void;
}) {
  return (
    <div className="max-w-2xl mx-auto space-y-8 py-2 animate-pop">
      <div className="text-center space-y-2">
        <h2 className="text-3xl sm:text-4xl font-black text-white tracking-tight">
          Ready to Play?
        </h2>
        <p className="text-sm text-slate-400">
          Pick your trivia deck, confirm your players, and launch the board.
        </p>
      </div>

      <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-6 sm:p-7 space-y-4 shadow-xl">
        <div className="flex items-center justify-between">
          <label className="text-xs font-bold uppercase tracking-wider text-slate-400">
            1. Trivia Deck
          </label>
          <button
            onClick={() => onNavigate('decks')}
            className="text-xs font-semibold text-amber-400 hover:text-amber-300 transition"
          >
            Edit Decks →
          </button>
        </div>

        <div className="relative">
          <select
            value={config.selectedDeckId}
            onChange={(e) => {
              SoundFX.click();
              setConfig((prev) => ({ ...prev, selectedDeckId: e.target.value }));
            }}
            className="appearance-none w-full bg-slate-950 border border-slate-700/90 rounded-2xl pl-4 pr-10 py-3.5 text-base font-bold text-white focus:outline-none focus:border-amber-500 cursor-pointer"
          >
            {decks.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.stages.length} stage{d.stages.length === 1 ? '' : 's'})
              </option>
            ))}
          </select>
          <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 text-sm">
            ▾
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-400">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-300">
              {config.answeringMode === 'everyone' ? '👥 Everyone Answers' : '🎯 Single-Winner'}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-300">
              ⚡ {totalPowersPerPlayer} Powers / Player
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-300">
              📱 Room:{' '}
              <strong className="font-mono text-indigo-300">
                {roomCode && roomCode !== 'OFFLINE' ? roomCode : 'Local'}
              </strong>
            </span>
          </div>
          <button
            onClick={() => onNavigate('settings')}
            className="text-xs font-semibold text-slate-400 hover:text-white underline"
          >
            Customize Rules
          </button>
        </div>
      </div>

      <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-6 sm:p-7 space-y-4 shadow-xl">
        <div className="flex items-center justify-between">
          <label className="text-xs font-bold uppercase tracking-wider text-slate-400">
            2. Players ({lobbyPlayers.length})
          </label>
          <button
            onClick={() => {
              SoundFX.click();
              setLobbyPlayers((prev) => [
                ...prev,
                { id: uid('p'), name: `Player ${prev.length + 1}` }
              ]);
            }}
            className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold transition"
          >
            + Add Player
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {lobbyPlayers.map((p, idx) => (
            <div
              key={p.id}
              className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-2xl px-3.5 py-2.5"
            >
              <span className="text-xs font-bold text-slate-500 w-5">{idx + 1}.</span>
              <input
                type="text"
                value={p.name}
                onChange={(e) => {
                  const val = e.target.value;
                  setLobbyPlayers((prev) =>
                    prev.map((item) => (item.id === p.id ? { ...item, name: val } : item))
                  );
                }}
                className="flex-1 bg-transparent text-sm font-bold text-white focus:outline-none"
              />
              {lobbyPlayers.length > 1 && (
                <button
                  onClick={() => {
                    SoundFX.click();
                    setLobbyPlayers((prev) => prev.filter((item) => item.id !== p.id));
                  }}
                  className="text-slate-600 hover:text-rose-400 text-xs font-bold px-1"
                  title="Remove"
                >
                  ✕
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      <button
        onClick={onStartGame}
        className="w-full py-4 rounded-2xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-black text-lg shadow-xl shadow-amber-500/20 transition transform hover:-translate-y-0.5"
      >
        ▶ Start Game
      </button>
    </div>
  );
}

export function SettingsView({
  config,
  setConfig,
  soundEnabled,
  setSoundEnabled,
  roomCode,
  onBack
}: {
  config: GameConfig;
  setConfig: React.Dispatch<React.SetStateAction<GameConfig>>;
  soundEnabled: boolean;
  setSoundEnabled: (val: boolean) => void;
  roomCode: string;
  onBack: () => void;
}) {
  const isClassic = config.answeringMode === 'classic';
  const roomCodeDisplay = roomCode && roomCode !== 'OFFLINE' ? roomCode : 'Offline / Local';

  const updateField = <K extends keyof GameConfig>(key: K, value: GameConfig[K]) => {
    SoundFX.click();
    setConfig((prev) => ({ ...prev, [key]: value }));
  };

  const adjustPower = (powerKey: PowerId, delta: number) => {
    SoundFX.click();
    setConfig((prev) => ({
      ...prev,
      powerQuantities: {
        ...prev.powerQuantities,
        [powerKey]: Math.max(0, Math.min(9, (prev.powerQuantities[powerKey] ?? 0) + delta))
      }
    }));
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 py-2 animate-pop">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            Game Rules & Power Loadouts
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            Configure timers, scoring rules, and how many powers each player receives.
          </p>
        </div>
        <button
          onClick={onBack}
          className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs sm:text-sm shadow transition"
        >
          ← Back to Play
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-6 space-y-5">
          <h3 className="text-sm font-black uppercase tracking-wider text-slate-300">
            Gameplay & Scoring Rules
          </h3>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-400 block">Answering Mode</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => updateField('answeringMode', 'everyone')}
                className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition ${
                  config.answeringMode === 'everyone'
                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                    : 'bg-slate-950 border-slate-800 text-slate-300'
                }`}
              >
                👥 Everyone Answers
              </button>
              <button
                onClick={() => updateField('answeringMode', 'classic')}
                className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition ${
                  config.answeringMode === 'classic'
                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                    : 'bg-slate-950 border-slate-800 text-slate-300'
                }`}
              >
                🎯 Single-Winner
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            {[
              {
                key: 'wrongPenalty' as const,
                title: 'Wrong-Answer Point Penalty',
                desc: 'Deduct points on wrong answers'
              },
              {
                key: 'enableDailyDoubles' as const,
                title: 'Enable Daily Doubles',
                desc: 'Powers are locked out during Daily Double wagers'
              },
              {
                key: 'enableCategorySlideshow' as const,
                title: 'Category Reveal Slideshow',
                desc: 'Introduce categories one by one before each board'
              },
              {
                key: 'finalWrongPenalty' as const,
                title: 'Final Wager Wrong Deduction',
                desc: 'Subtract wager if wrong in Final Wager rounds'
              }
            ].map((item) => (
              <label
                key={item.key}
                className="flex items-center justify-between bg-slate-950 border border-slate-800 rounded-2xl px-4 py-3 cursor-pointer"
              >
                <div>
                  <div className="text-xs font-bold text-white">{item.title}</div>
                  <div className="text-[11px] text-slate-400">{item.desc}</div>
                </div>
                <input
                  type="checkbox"
                  checked={!!config[item.key]}
                  onChange={(e) => updateField(item.key, e.target.checked)}
                  className="accent-amber-500 w-4 h-4"
                />
              </label>
            ))}

            <label className="flex items-center justify-between bg-slate-950 border border-slate-800 rounded-2xl px-4 py-3 cursor-pointer">
              <div>
                <div className="text-xs font-bold text-white">Sound Effects</div>
                <div className="text-[11px] text-slate-400">
                  Built-in chimes, power clashes & countdown cues
                </div>
              </div>
              <input
                type="checkbox"
                checked={!!soundEnabled}
                onChange={(e) => setSoundEnabled(e.target.checked)}
                className="accent-amber-500 w-4 h-4"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label className="text-xs font-bold text-slate-400 block mb-1">
                Pre-Question Timer
              </label>
              <div className="relative">
                <select
                  value={config.preTimerSec}
                  onChange={(e) => updateField('preTimerSec', Number(e.target.value))}
                  className="appearance-none w-full bg-slate-950 border border-slate-800 rounded-xl pl-3 pr-8 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  <option value={0}>Untimed</option>
                  <option value={10}>10 seconds</option>
                  <option value={15}>15 seconds</option>
                  <option value={20}>20 seconds</option>
                  <option value={30}>30 seconds</option>
                </select>
                <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-[11px]">
                  ▾
                </span>
              </div>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-400 block mb-1">
                Answering Timer
              </label>
              <div className="relative">
                <select
                  value={config.answeringTimerSec}
                  onChange={(e) => updateField('answeringTimerSec', Number(e.target.value))}
                  className="appearance-none w-full bg-slate-950 border border-slate-800 rounded-xl pl-3 pr-8 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  <option value={0}>Untimed</option>
                  <option value={15}>15 seconds</option>
                  <option value={30}>30 seconds</option>
                  <option value={45}>45 seconds</option>
                  <option value={60}>60 seconds</option>
                </select>
                <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-[11px]">
                  ▾
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black uppercase tracking-wider text-slate-300">
              Power-Up Loadout
            </h3>
            <span className="text-xs font-mono text-indigo-300 bg-indigo-500/15 px-2.5 py-1 rounded-lg border border-indigo-500/30">
              Room: {roomCodeDisplay}
            </span>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-400 block">Power Refresh Scope</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => updateField('powerScope', 'per_board')}
                className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition ${
                  config.powerScope === 'per_board'
                    ? 'bg-indigo-600 text-white border-indigo-400'
                    : 'bg-slate-950 border-slate-800 text-slate-300'
                }`}
              >
                🔄 Refresh Per Board
              </button>
              <button
                onClick={() => updateField('powerScope', 'entire_game')}
                className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition ${
                  config.powerScope === 'entire_game'
                    ? 'bg-indigo-600 text-white border-indigo-400'
                    : 'bg-slate-950 border-slate-800 text-slate-300'
                }`}
              >
                🎯 Entire Game Pool
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            {POWER_KEYS.map((k) => {
              const def = POWER_DEFS[k];
              const disabledByMode = isClassic && (k === 'copy' || k === 'swap');
              const qty = disabledByMode ? 0 : (config.powerQuantities[k] ?? 0);
              return (
                <div
                  key={k}
                  className={`bg-slate-950 border border-slate-800 rounded-2xl p-3.5 flex items-center justify-between gap-3 ${
                    disabledByMode ? 'opacity-45' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white flex items-center gap-1.5">
                      <span>{def.icon}</span>
                      <span>{def.name}</span>
                      {disabledByMode && (
                        <span className="text-[10px] text-rose-300">
                          (Disabled in Single-Winner)
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">{def.desc}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      disabled={disabledByMode}
                      onClick={() => adjustPower(k, -1)}
                      className="w-7 h-7 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-white font-bold text-xs"
                    >
                      −
                    </button>
                    <span className="w-5 text-center font-black text-sm text-amber-400">{qty}</span>
                    <button
                      disabled={disabledByMode}
                      onClick={() => adjustPower(k, 1)}
                      className="w-7 h-7 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-white font-bold text-xs"
                    >
                      +
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
