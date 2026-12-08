import React, { useState } from 'react';
import { POWER_DEFS, POWER_KEYS } from '../../constants/powers';
import { computePlayerDelta, getSyncedJudgments } from '../../engine/powerResolver';
import { SoundFX } from '../../engine/soundFX';
import { MediaRenderer } from '../common/CommonUI';
import type {
  GamePlayer,
  LiveGameState,
  PowerId,
  ResolutionLogEntry,
  ToastMessage
} from '../../types/trivia';

export function LiveGameplayView({
  game,
  setGame,
  boardMenuOpen,
  setBoardMenuOpen,
  selectBoardTile,
  startAnswerRevealPhase,
  commitTurnScoresAndContinue,
  enterStage,
  runPlayerSlotMachine,
  runRandomTileSlotMachine,
  setManualScorePlayerId,
  setHostSecretModalOpen,
  setPowersUsedModalOpen,
  addToast
}: {
  game: LiveGameState;
  setGame: React.Dispatch<React.SetStateAction<LiveGameState | null>>;
  boardMenuOpen: boolean;
  setBoardMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  selectBoardTile: (cIdx: number, rIdx: number) => void;
  startAnswerRevealPhase: () => void;
  commitTurnScoresAndContinue: () => void;
  enterStage: (baseGame: LiveGameState, stageIdx: number, isFirst?: boolean) => LiveGameState;
  runPlayerSlotMachine: (candidates: GamePlayer[], subtitle: string) => void;
  runRandomTileSlotMachine: () => void;
  setManualScorePlayerId: (pid: string | null) => void;
  setHostSecretModalOpen: (open: boolean) => void;
  setPowersUsedModalOpen: (open: boolean) => void;
  addToast: (msg: string, type?: ToastMessage['type']) => void;
}) {
  const renderTimerBadge = () => {
    if (game.timerExpired) {
      return (
        <span className="px-3.5 py-1.5 rounded-xl bg-rose-500 text-white font-black text-xs animate-bounce">
          ⏰ TIME'S UP!
        </span>
      );
    }
    if (game.timerRemaining > 0) {
      return (
        <span className="px-3.5 py-1.5 rounded-xl bg-slate-950 border border-amber-500/50 text-amber-300 font-mono font-black text-sm">
          ⏱ {game.timerRemaining}s
        </span>
      );
    }
    return (
      <span className="px-3 py-1 rounded-xl bg-slate-950 border border-slate-800 text-slate-400 text-xs font-semibold">
        Untimed
      </span>
    );
  };

  if (game.phase === 'slideshow') {
    const stage = game.deck.stages[game.stageIdx];
    if (stage.type !== 'board') return null;
    const board = stage.data;
    const cats = board.categories;
    const idx = Math.min(game.slideshowIndex, cats.length - 1);
    const allRevealed = game.slideshowIndex >= cats.length - 1;

    return (
      <div className="min-h-[75vh] flex flex-col justify-between bg-gradient-to-b from-slate-900 to-slate-950 border border-slate-800 rounded-3xl p-6 sm:p-10 animate-pop">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="px-3 py-1 rounded-full bg-blue-500/20 border border-blue-500/40 text-blue-300 text-xs font-black uppercase">
              {board.name} • Category Showcase
            </span>
            <h2 className="text-xl sm:text-2xl font-black text-white mt-2">
              Today's Categories ({idx + 1} of {cats.length})
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {!allRevealed && (
              <button
                onClick={() => {
                  SoundFX.reveal();
                  setGame((prev) => (prev ? { ...prev, slideshowIndex: cats.length - 1 } : prev));
                }}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold"
              >
                Reveal All
              </button>
            )}
            <button
              onClick={() => {
                SoundFX.click();
                setGame((prev) => (prev ? { ...prev, phase: 'board' } : prev));
              }}
              className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs sm:text-sm font-black shadow-lg"
            >
              ▶ Enter Game Board
            </button>
          </div>
        </div>

        <div className="my-8 flex-1 flex flex-col items-center justify-center">
          <div className="w-full max-w-2xl bg-gradient-to-br from-blue-950 via-slate-900 to-indigo-950 border-2 border-amber-400/70 rounded-3xl p-10 sm:p-14 text-center shadow-2xl animate-pop">
            <div className="text-xs font-black uppercase tracking-widest text-amber-400 mb-3">
              Category {idx + 1}
            </div>
            <div className="text-3xl sm:text-5xl font-black text-white tracking-tight leading-tight">
              {cats[idx].name}
            </div>
            <div className="text-xs text-slate-400 mt-4">
              {cats[idx].questions.length} Clues on the Board
            </div>
          </div>

          <div className="flex flex-wrap justify-center gap-2 mt-6 max-w-3xl">
            {cats.map((c, i) => (
              <button
                key={c.id}
                onClick={() =>
                  i <= idx && setGame((prev) => (prev ? { ...prev, slideshowIndex: i } : prev))
                }
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition ${
                  i <= idx
                    ? 'bg-slate-800 border-amber-500/40 text-amber-200'
                    : 'bg-slate-950 border-slate-800 text-slate-600'
                }`}
              >
                {i <= idx ? c.name : `Category ${i + 1} (?)`}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between pt-4 border-t border-slate-800/80">
          <span className="text-xs text-slate-400">
            Tip: Press Spacebar or click Next to introduce each category
          </span>
          {!allRevealed ? (
            <button
              onClick={() => {
                SoundFX.reveal();
                setGame((prev) =>
                  prev ? { ...prev, slideshowIndex: prev.slideshowIndex + 1 } : prev
                );
              }}
              className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-black text-sm shadow-lg transition"
            >
              Next Category ({idx + 2}/{cats.length}) →
            </button>
          ) : (
            <button
              onClick={() => {
                SoundFX.click();
                setGame((prev) => (prev ? { ...prev, phase: 'board' } : prev));
              }}
              className="px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm shadow-lg transition"
            >
              ✓ All Revealed — Start Round!
            </button>
          )}
        </div>
      </div>
    );
  }

  if (game.phase === 'final_wager_setup' && game.activeClue && game.turnState) {
    const q = game.activeClue;
    const zeroCap = game.config.finalZeroCap || 1000;
    return (
      <div className="min-h-[70vh] flex items-center justify-center animate-pop">
        <div className="w-full max-w-2xl bg-gradient-to-b from-purple-950/60 via-slate-900 to-slate-950 border-2 border-purple-400/70 rounded-3xl p-6 sm:p-8 space-y-6 shadow-2xl">
          <div className="text-center space-y-2">
            <div className="inline-block px-4 py-1.5 rounded-full bg-purple-500/20 border border-purple-400/50 text-purple-200 font-black text-xs uppercase tracking-widest">
              🏆 FINAL WAGER • CATEGORY REVEAL
            </div>
            <div className="text-xs uppercase tracking-wider text-slate-400 pt-1">
              Final Question Category
            </div>
            <h2 className="text-3xl sm:text-4xl font-black text-white tracking-tight">
              {q.categoryName}
            </h2>
            <p className="text-xs text-slate-400">
              Lock in each player's secret wager before revealing the Final Question!
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {game.players.map((p) => {
              const maxWager = p.score <= 0 ? zeroCap : p.score;
              const currentWager = game.turnState!.wagers[p.id] ?? 0;
              return (
                <div
                  key={p.id}
                  className="bg-slate-950/90 border border-slate-800 rounded-2xl p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-sm text-white">{p.name}</span>
                    <span className="text-xs text-slate-400">
                      Score: <strong className="text-amber-400">{p.score}</strong> • Max:{' '}
                      <strong className="text-purple-300">{maxWager}</strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      max={maxWager}
                      value={currentWager}
                      onChange={(e) => {
                        const clamped = Math.max(
                          0,
                          Math.min(maxWager, Number(e.target.value) || 0)
                        );
                        setGame((prev) =>
                          prev && prev.turnState
                            ? {
                                ...prev,
                                turnState: {
                                  ...prev.turnState,
                                  wagers: { ...prev.turnState.wagers, [p.id]: clamped }
                                }
                              }
                            : prev
                        );
                      }}
                      className="flex-1 bg-slate-900 border border-purple-500/50 rounded-xl px-3 py-2 text-center text-lg font-black text-amber-400 focus:outline-none"
                    />
                    <button
                      onClick={() =>
                        setGame((prev) =>
                          prev && prev.turnState
                            ? {
                                ...prev,
                                turnState: {
                                  ...prev.turnState,
                                  wagers: { ...prev.turnState.wagers, [p.id]: maxWager }
                                }
                              }
                            : prev
                        )
                      }
                      className="px-2.5 py-2 rounded-xl bg-purple-500/20 border border-purple-500/40 text-xs font-bold text-purple-200"
                    >
                      Max
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <button
            onClick={() => {
              SoundFX.reveal();
              setGame((prev) =>
                prev
                  ? {
                      ...prev,
                      phase: 'answering',
                      timerRemaining: prev.config.answeringTimerSec,
                      timerExpired: false
                    }
                  : prev
              );
            }}
            className="w-full py-3.5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-base shadow-lg transition"
          >
            Lock All Wagers & Reveal Final Question →
          </button>
        </div>
      </div>
    );
  }

  if (game.phase === 'dd_wager' && game.activeClue && game.turnState) {
    const q = game.activeClue;
    const isEveryoneMode = game.config.answeringMode === 'everyone';

    if (isEveryoneMode) {
      return (
        <div className="min-h-[70vh] flex items-center justify-center animate-pop">
          <div className="w-full max-w-2xl bg-gradient-to-b from-amber-950/60 via-slate-900 to-slate-950 border-2 border-amber-400 rounded-3xl p-6 sm:p-8 space-y-6 shadow-2xl">
            <div className="text-center space-y-2">
              <div className="inline-block px-4 py-1.5 rounded-full bg-amber-500 text-slate-950 font-black text-xs uppercase tracking-widest">
                🌟 DAILY DOUBLE • EVERYONE WAGERS & ANSWERS!
              </div>
              <div className="text-sm text-slate-300">
                Category: <strong className="text-white">{q.categoryName}</strong> (Tile Value:{' '}
                <strong className="text-amber-400">{q.points}</strong>)
              </div>
              <p className="text-xs text-slate-400">
                Powers are disabled. Players with ≤ 0 pts can wager up to {q.points} pts.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {game.players.map((p) => {
                const maxWager = p.score <= 0 ? q.points : Math.max(p.score, q.points);
                const currentWager = game.turnState!.wagers[p.id] ?? Math.min(q.points, maxWager);
                return (
                  <div
                    key={p.id}
                    className="bg-slate-950/90 border border-slate-800 rounded-2xl p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-sm text-white">{p.name}</span>
                      <span className="text-xs text-slate-400">
                        Score: <strong className="text-amber-400">{p.score}</strong> • Max:{' '}
                        <strong className="text-emerald-400">{maxWager}</strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        max={maxWager}
                        value={currentWager}
                        onChange={(e) => {
                          const clamped = Math.max(
                            0,
                            Math.min(maxWager, Number(e.target.value) || 0)
                          );
                          setGame((prev) =>
                            prev && prev.turnState
                              ? {
                                  ...prev,
                                  turnState: {
                                    ...prev.turnState,
                                    wagers: { ...prev.turnState.wagers, [p.id]: clamped }
                                  }
                                }
                              : prev
                          );
                        }}
                        className="flex-1 bg-slate-900 border border-amber-500/60 rounded-xl px-3 py-2 text-center text-lg font-black text-amber-400 focus:outline-none"
                      />
                      <button
                        onClick={() =>
                          setGame((prev) =>
                            prev && prev.turnState
                              ? {
                                  ...prev,
                                  turnState: {
                                    ...prev.turnState,
                                    wagers: { ...prev.turnState.wagers, [p.id]: maxWager }
                                  }
                                }
                              : prev
                          )
                        }
                        className="px-2.5 py-2 rounded-xl bg-amber-500/20 border border-amber-500/40 text-xs font-bold text-amber-300"
                      >
                        Max
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              onClick={() => {
                SoundFX.reveal();
                setGame((prev) =>
                  prev
                    ? {
                        ...prev,
                        phase: 'answering',
                        timerRemaining: prev.config.answeringTimerSec,
                        timerExpired: false
                      }
                    : prev
                );
              }}
              className="w-full py-3.5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-base shadow-lg transition"
            >
              Lock All Wagers & Show Clue →
            </button>
          </div>
        </div>
      );
    }

    const picker = game.players.find((p) => p.id === game.ddPickerId) || game.players[0];
    const maxWager = picker.score <= 0 ? q.points : Math.max(picker.score, q.points);
    const currentPickerWager = game.turnState.wagers[picker.id] ?? Math.min(q.points, maxWager);

    return (
      <div className="min-h-[70vh] flex items-center justify-center animate-pop">
        <div className="w-full max-w-xl bg-gradient-to-b from-amber-950/60 via-slate-900 to-slate-950 border-2 border-amber-400 rounded-3xl p-8 text-center space-y-6 shadow-2xl">
          <div className="inline-block px-4 py-1.5 rounded-full bg-amber-500 text-slate-950 font-black text-xs uppercase tracking-widest">
            🌟 DAILY DOUBLE! • POWERS DISABLED
          </div>
          <div>
            <div className="text-sm text-slate-300">
              Category: <strong className="text-white">{q.categoryName}</strong>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-white mt-2">
              {picker.name}'s Wager
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Current Score: <strong className="text-amber-400">{picker.score}</strong> • Max
              Allowed Wager: <strong className="text-emerald-400">{maxWager}</strong>
            </p>
          </div>

          <div className="space-y-3">
            <input
              type="number"
              min={0}
              max={maxWager}
              value={currentPickerWager}
              onChange={(e) => {
                const clamped = Math.max(0, Math.min(maxWager, Number(e.target.value) || 0));
                setGame((prev) =>
                  prev && prev.turnState
                    ? {
                        ...prev,
                        turnState: {
                          ...prev.turnState,
                          wagers: { ...prev.turnState.wagers, [picker.id]: clamped }
                        }
                      }
                    : prev
                );
              }}
              className="w-48 mx-auto block bg-slate-950 border-2 border-amber-500/70 rounded-2xl px-4 py-3 text-center text-2xl font-black text-amber-400 focus:outline-none"
            />
            <div className="flex justify-center gap-2">
              <button
                onClick={() =>
                  setGame((prev) =>
                    prev && prev.turnState
                      ? {
                          ...prev,
                          turnState: {
                            ...prev.turnState,
                            wagers: { ...prev.turnState.wagers, [picker.id]: 0 }
                          }
                        }
                      : prev
                  )
                }
                className="px-3 py-1 rounded-lg bg-slate-800 text-xs font-bold text-slate-300"
              >
                Min (0)
              </button>
              <button
                onClick={() =>
                  setGame((prev) =>
                    prev && prev.turnState
                      ? {
                          ...prev,
                          turnState: {
                            ...prev.turnState,
                            wagers: {
                              ...prev.turnState.wagers,
                              [picker.id]: Math.floor(maxWager / 2)
                            }
                          }
                        }
                      : prev
                  )
                }
                className="px-3 py-1 rounded-lg bg-slate-800 text-xs font-bold text-slate-300"
              >
                Half ({Math.floor(maxWager / 2)})
              </button>
              <button
                onClick={() =>
                  setGame((prev) =>
                    prev && prev.turnState
                      ? {
                          ...prev,
                          turnState: {
                            ...prev.turnState,
                            wagers: { ...prev.turnState.wagers, [picker.id]: maxWager }
                          }
                        }
                      : prev
                  )
                }
                className="px-3 py-1 rounded-lg bg-amber-500/20 border border-amber-500/40 text-xs font-bold text-amber-300"
              >
                True Daily Double ({maxWager})
              </button>
            </div>
          </div>

          <button
            onClick={() => {
              SoundFX.reveal();
              setGame((prev) =>
                prev && prev.activeClue
                  ? {
                      ...prev,
                      activeClue: { ...prev.activeClue, points: currentPickerWager },
                      phase: 'answering',
                      timerRemaining: prev.config.answeringTimerSec,
                      timerExpired: false
                    }
                  : prev
              );
            }}
            className="w-full py-3.5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-base shadow-lg transition"
          >
            Lock Wager & Show Clue →
          </button>
        </div>
      </div>
    );
  }

  if (game.phase === 'pre_answer' && game.activeClue && game.turnState) {
    const q = game.activeClue;
    const armedCount = game.turnState.armedPowers.length;
    return (
      <div className="min-h-[68vh] flex flex-col justify-between bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-10 animate-pop">
        <div className="flex items-center justify-between gap-3">
          <span className="px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-bold uppercase">
            ⚡ Pre-Question Powers • {q.categoryName}
          </span>
          <div className="flex items-center gap-2">
            {renderTimerBadge()}
            <button
              onClick={() => setHostSecretModalOpen(true)}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition"
            >
              Host Input
            </button>
          </div>
        </div>

        <div className="my-10 text-center max-w-xl mx-auto space-y-5">
          <div className="text-4xl">🕵️‍♂️</div>
          <h2 className="text-2xl sm:text-3xl font-black text-white">Arm Pre-Question Powers</h2>
          <p className="text-sm text-slate-400">
            Secretly lock in <strong className="text-amber-300">2x Multiplier</strong>,{' '}
            <strong className="text-cyan-300">Freeze</strong>, or{' '}
            <strong className="text-sky-300">Shield</strong> before the clue is shown.
          </p>

          <div className="inline-flex items-center gap-3 px-5 py-3 rounded-2xl bg-slate-950 border border-slate-800">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                armedCount > 0 ? 'bg-amber-400 animate-ping' : 'bg-slate-600'
              }`}
            />
            <span className="text-sm font-bold text-white">
              {armedCount === 0
                ? 'Waiting for secret powers...'
                : `${armedCount} Power${armedCount === 1 ? '' : 's'} Armed`}
            </span>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            onClick={() => {
              SoundFX.reveal();
              setGame((prev) =>
                prev
                  ? {
                      ...prev,
                      phase: 'answering',
                      timerRemaining: prev.config.answeringTimerSec,
                      timerExpired: false
                    }
                  : prev
              );
            }}
            className="px-7 py-3.5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm shadow-lg transition"
          >
            Continue to Question →
          </button>
        </div>
      </div>
    );
  }

  if (game.phase === 'answering' && game.activeClue && game.turnState) {
    const q = game.activeClue;
    const armedCount = game.turnState.armedPowers.length;
    const submittedCount = game.players.filter(
      (p) => game.turnState!.submissions[p.id] && game.turnState!.submissions[p.id].trim() !== ''
    ).length;

    return (
      <div className="min-h-[68vh] flex flex-col justify-between bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-10 animate-pop">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
            {q.categoryName} • {q.isFinalWager ? 'Final Wager' : `${q.points} pts`}
          </span>

          <div className="flex items-center gap-2">
            {renderTimerBadge()}
            <button
              onClick={() => setHostSecretModalOpen(true)}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition"
            >
              Host Input ({submittedCount}/{game.players.length})
            </button>
          </div>
        </div>

        <div className="my-10 text-center max-w-3xl mx-auto space-y-5">
          <div className="text-2xl sm:text-4xl font-extrabold text-white leading-snug tracking-tight">
            {q.clue}
          </div>
          <MediaRenderer type={q.mediaType} url={q.mediaUrl} />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-5 border-t border-slate-800/80">
          <div className="flex flex-wrap items-center gap-2">
            {game.players.map((p) => {
              const answered = !!(
                game.turnState!.submissions[p.id] && game.turnState!.submissions[p.id].trim() !== ''
              );
              return (
                <span
                  key={p.id}
                  className={`px-3 py-1 rounded-xl text-xs font-semibold border ${
                    answered
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                      : 'bg-slate-950 border-slate-800 text-slate-500'
                  }`}
                >
                  {answered ? '✓' : '•'} {p.name}
                </span>
              );
            })}
            {!q.isFinalWager && !q.isDailyDoubleActive && armedCount > 0 && (
              <span className="px-3 py-1 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-bold">
                🕵️ {armedCount} Power{armedCount === 1 ? '' : 's'} Armed
              </span>
            )}
          </div>

          <button
            onClick={startAnswerRevealPhase}
            className="px-7 py-3.5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm shadow-lg transition"
          >
            Lock & Reveal →
          </button>
        </div>
      </div>
    );
  }

  if (game.phase === 'reveal' && game.activeClue && game.turnState) {
    const q = game.activeClue;
    const ts = game.turnState;
    const totalPowers = ts.resolutionLog.length;
    const revealedCount = Math.min(ts.powerRevealCount || 0, totalPowers);
    const visibleLogs = ts.resolutionLog.slice(0, revealedCount);
    const syncedJudgments = getSyncedJudgments(game.players, ts);

    const activeFrozenTargetIds = new Set<string>();
    (ts.pendingFreezes || []).forEach((pf) => {
      if (syncedJudgments[pf.casterId]) {
        activeFrozenTargetIds.add(pf.targetId);
      }
    });

    if (ts.revealBeat === 'powers') {
      const allPowersRevealed = revealedCount >= totalPowers;
      return (
        <div className="min-h-[68vh] flex flex-col justify-between bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-10 animate-pop">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="px-3 py-1 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-black uppercase">
              ⚡ Power Clash & Shield Resolution ({revealedCount} of {totalPowers})
            </span>
            <span className="text-xs text-slate-400">{q.categoryName}</span>
          </div>

          <div className="my-6 max-w-2xl mx-auto w-full space-y-4">
            <div className="text-center">
              <h2 className="text-2xl sm:text-3xl font-black text-white">Power Reveal</h2>
              <p className="text-xs text-slate-400 mt-1">
                Powers are revealed one by one—with Shields unveiled last!
              </p>
            </div>

            <div className="space-y-2.5">
              {visibleLogs.map((item, idx) => {
                const isShield = item.type === 'shield' || item.type === 'blocked';
                const isLatest = idx === visibleLogs.length - 1;
                return (
                  <div
                    key={idx}
                    className={`flex items-center gap-3 p-3.5 rounded-2xl border ${
                      isShield
                        ? 'bg-sky-950/50 border-sky-500/50 text-sky-200 animate-shield'
                        : 'bg-slate-950 border-slate-800 text-slate-200'
                    } ${isLatest ? 'ring-2 ring-amber-400/50 animate-pop' : ''}`}
                  >
                    <span className="text-xl shrink-0">{item.icon}</span>
                    <span className="text-xs sm:text-sm font-bold">{item.text}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-800/80">
            {!allPowersRevealed ? (
              <button
                onClick={() => {
                  const nextCount = revealedCount + 1;
                  const latest = ts.resolutionLog[nextCount - 1];
                  if (latest && (latest.type === 'shield' || latest.type === 'blocked')) {
                    SoundFX.shieldBlock();
                  } else {
                    SoundFX.powerClash();
                  }
                  setGame((prev) =>
                    prev && prev.turnState
                      ? {
                          ...prev,
                          turnState: { ...prev.turnState, powerRevealCount: nextCount }
                        }
                      : prev
                  );
                }}
                className="px-6 py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-sm shadow-lg transition"
              >
                ⚡ Reveal Next Power ({revealedCount + 1}/{totalPowers}) →
              </button>
            ) : (
              <button
                onClick={() => {
                  SoundFX.reveal();
                  setGame((prev) =>
                    prev && prev.turnState
                      ? {
                          ...prev,
                          turnState: { ...prev.turnState, revealBeat: 'scoring' }
                        }
                      : prev
                  );
                }}
                className="px-7 py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm shadow-lg transition"
              >
                Reveal Official Answer & Score →
              </button>
            )}
          </div>
        </div>
      );
    }

    const failedSet = new Set(ts.failedCopyIds || []);
    const copyDeps = ts.copyDependencies || {};
    const isEveryoneMode = game.config.answeringMode === 'everyone';

    return (
      <div className="min-h-[68vh] flex flex-col justify-between bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-10 animate-pop">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
            {q.categoryName} • Official Answer & Scoring
          </span>
          {totalPowers > 0 && (
            <button
              onClick={() => setPowersUsedModalOpen(true)}
              className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-xs font-bold transition flex items-center gap-1.5"
            >
              ⚡ Powers Used ({totalPowers})
            </button>
          )}
        </div>

        <div className="my-5 space-y-6">
          <div className="bg-gradient-to-r from-emerald-950/90 via-slate-950 to-emerald-950/90 border-2 border-emerald-500/60 rounded-2xl p-6 text-center shadow-lg">
            <div className="text-xs font-black uppercase tracking-widest text-emerald-400 mb-1">
              ✓ Official Correct Answer
            </div>
            <div className="text-2xl sm:text-4xl font-black text-white">{q.answer}</div>
            <MediaRenderer type={q.answerMediaType} url={q.answerMediaUrl} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {game.players.map((p) => {
              const fa = ts.finalAnswers[p.id] || { text: '', badges: [], shielded: false };
              const isFrozen = activeFrozenTargetIds.has(p.id);
              const isRight = !!syncedJudgments[p.id];
              const isDoubled = (ts.doubledIds || []).includes(p.id);
              const isDDNonPicker =
                q.isDailyDoubleActive && !isEveryoneMode && p.id !== game.ddPickerId;
              const isBlockedCopy = failedSet.has(p.id);
              const copiedFromId = copyDeps[p.id];
              const copiedFromPlayer = copiedFromId
                ? game.players.find((x) => x.id === copiedFromId)
                : null;
              const isAutoCopyLocked = isBlockedCopy || !!copiedFromPlayer;

              if (isDDNonPicker) {
                return (
                  <div
                    key={p.id}
                    className="bg-slate-950/60 border border-slate-800/70 rounded-2xl p-4 opacity-50"
                  >
                    <div className="font-bold text-sm text-slate-400">{p.name}</div>
                    <div className="text-xs text-slate-500 mt-1">
                      Daily Double — Only picker answers
                    </div>
                  </div>
                );
              }

              const delta = computePlayerDelta(game, p.id, isRight, isFrozen, isDoubled);
              const deltaStr = delta > 0 ? `+${delta}` : `${delta}`;
              const rightPreview = computePlayerDelta(game, p.id, true, false, isDoubled);

              return (
                <div
                  key={p.id}
                  className={`bg-slate-950 border ${
                    isFrozen
                      ? 'border-cyan-500/60'
                      : isRight
                      ? 'border-emerald-500/60'
                      : 'border-slate-800'
                  } rounded-2xl p-4 space-y-3`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-sm text-white">{p.name}</span>
                      {(q.isFinalWager || (q.isDailyDoubleActive && isEveryoneMode)) && (
                        <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[11px] font-bold">
                          Wager: {ts.wagers[p.id] ?? 0}
                        </span>
                      )}
                    </div>
                    <span
                      className={`text-xs font-black ${
                        delta > 0
                          ? 'text-emerald-400'
                          : delta < 0
                          ? 'text-rose-400'
                          : 'text-slate-400'
                      }`}
                    >
                      {deltaStr} pts
                    </span>
                  </div>

                  {fa.badges.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {fa.badges.map((b, idx) => (
                        <span
                          key={idx}
                          className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 text-[11px] font-bold"
                        >
                          {b}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-300">
                    {fa.text || (
                      <span className="text-slate-500 italic">(No text answer / Whiteboard)</span>
                    )}
                  </div>

                  {isFrozen && (
                    <div className="px-3 py-1.5 rounded-xl bg-cyan-950/70 border border-cyan-500/40 text-cyan-300 text-[11px] font-bold text-center">
                      ❄️ FROZEN (0 pts)
                    </div>
                  )}

                  {isAutoCopyLocked ? (
                    <div
                      className={`px-3 py-2 rounded-xl border text-center text-xs font-black ${
                        isRight
                          ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                          : 'bg-rose-500/20 border-rose-500/40 text-rose-300'
                      }`}
                    >
                      {isBlockedCopy
                        ? '🚫 Copy Blocked by Shield — Auto-Wrong (0 pts)'
                        : `📋 Mirrored ${copiedFromPlayer!.name}: ${
                            isRight ? `✓ Right (${deltaStr})` : '✕ Auto-Wrong'
                          }`}
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() => {
                          SoundFX.click();
                          setGame((prev) =>
                            prev && prev.turnState
                              ? {
                                  ...prev,
                                  turnState: {
                                    ...prev.turnState,
                                    judgments: { ...prev.turnState.judgments, [p.id]: true }
                                  }
                                }
                              : prev
                          );
                        }}
                        className={`py-2 rounded-xl text-xs font-black border transition ${
                          isRight
                            ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                            : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        ✓ Right ({isFrozen ? '0 pts' : `+${rightPreview}`})
                      </button>
                      <button
                        onClick={() => {
                          SoundFX.click();
                          setGame((prev) =>
                            prev && prev.turnState
                              ? {
                                  ...prev,
                                  turnState: {
                                    ...prev.turnState,
                                    judgments: { ...prev.turnState.judgments, [p.id]: false }
                                  }
                                }
                              : prev
                          );
                        }}
                        className={`py-2 rounded-xl text-xs font-black border transition ${
                          !isRight
                            ? 'bg-rose-600 text-white border-rose-500'
                            : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        ✕ Wrong
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end pt-4 border-t border-slate-800/80">
          <button
            onClick={commitTurnScoresAndContinue}
            className="px-7 py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm shadow-lg transition"
          >
            ✓ Apply Scores & Continue →
          </button>
        </div>
      </div>
    );
  }

  if (game.phase === 'board_complete') {
    const stage = game.deck.stages[game.stageIdx];
    const boardName = stage.type === 'board' ? stage.data.name : 'Round';
    const ranked = [...game.players].sort((a, b) => b.score - a.score);
    const isLastStage = game.stageIdx >= game.deck.stages.length - 1;

    return (
      <div className="min-h-[70vh] flex items-center justify-center animate-pop">
        <div className="w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-3xl p-8 text-center space-y-6 shadow-2xl">
          <div className="inline-block px-3.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-black uppercase">
            ✓ Board Complete
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-white">{boardName} Finished!</h2>

          <div className="bg-slate-950/90 border border-slate-800 rounded-2xl p-4 space-y-2 text-left">
            <div className="text-xs font-bold uppercase text-slate-400 mb-2">
              Current Score Tally
            </div>
            {ranked.map((p, idx) => (
              <div
                key={p.id}
                className={`flex items-center justify-between py-2 px-3 rounded-xl ${
                  idx === 0 ? 'bg-amber-500/15 border border-amber-500/40' : 'bg-slate-900/70'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={`font-black text-sm ${
                      idx === 0 ? 'text-amber-400' : 'text-slate-400'
                    }`}
                  >
                    #{idx + 1}
                  </span>
                  <span className="font-bold text-sm text-white">{p.name}</span>
                </div>
                <span className="font-black text-base text-amber-400">{p.score} pts</span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              onClick={() => {
                SoundFX.click();
                setGame((prev) => (prev ? enterStage(prev, prev.stageIdx + 1, false) : prev));
              }}
              className="px-7 py-3.5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm shadow-lg transition"
            >
              {isLastStage ? '🏆 View Final Winner Podium →' : '▶ Proceed to Next Stage →'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (game.phase === 'podium') {
    const ranked = [...game.players].sort((a, b) => b.score - a.score);
    const topScore = ranked[0]?.score ?? 0;
    const coChampions = ranked.filter((p) => p.score === topScore);
    const isTie = coChampions.length > 1;

    const headline =
      coChampions.length === 0
        ? 'Game Complete!'
        : coChampions.length === 1
        ? `${coChampions[0].name} Wins!`
        : coChampions.length === 2
        ? `${coChampions[0].name} & ${coChampions[1].name} Tie for the Win!`
        : `${coChampions
            .slice(0, -1)
            .map((c) => c.name)
            .join(', ')} & ${coChampions[coChampions.length - 1].name} Tie for the Win!`;

    let currentRank = 1;
    const rankedWithPlace = ranked.map((p, idx) => {
      if (idx > 0 && p.score < ranked[idx - 1].score) currentRank = idx + 1;
      return { ...p, place: currentRank };
    });

    return (
      <div className="min-h-[75vh] flex items-center justify-center animate-pop">
        <div className="w-full max-w-2xl bg-gradient-to-b from-amber-950/40 via-slate-900 to-slate-950 border-2 border-amber-400/70 rounded-3xl p-8 sm:p-10 text-center space-y-6 shadow-2xl">
          <div className="text-5xl">{isTie ? '🤝🏆' : '🏆'}</div>
          <div>
            <div className="text-xs font-black uppercase tracking-widest text-amber-400">
              {isTie ? `Co-Champions (${coChampions.length}-Way Tie)` : 'Final Results & Rankings'}
            </div>
            <h2 className="text-3xl sm:text-4xl font-black text-white mt-1">{headline}</h2>
            <p className="text-sm text-amber-300 font-bold mt-1">{topScore} Points</p>
          </div>

          <div className="space-y-2.5 text-left">
            {rankedWithPlace.map((p) => {
              const isFirstPlace = p.place === 1;
              const medal =
                p.place === 1 ? '🥇' : p.place === 2 ? '🥈' : p.place === 3 ? '🥉' : `#${p.place}`;
              return (
                <div
                  key={p.id}
                  className={`flex items-center justify-between px-4 py-3 rounded-2xl border ${
                    isFirstPlace
                      ? 'bg-amber-500/20 border-amber-400/60'
                      : 'bg-slate-950/80 border-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-lg font-black w-8 text-center">{medal}</span>
                    <span className="font-extrabold text-base text-white">{p.name}</span>
                  </div>
                  <span
                    className={`font-black text-lg ${
                      p.score < 0 ? 'text-rose-400' : 'text-amber-400'
                    }`}
                  >
                    {p.score} pts
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap justify-center gap-3 pt-3">
            <button
              onClick={() => setGame(null)}
              className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm transition"
            >
              🔄 Back to Play Lobby
            </button>
          </div>
        </div>
      </div>
    );
  }

  const stage = game.deck.stages[game.stageIdx];
  if (stage.type !== 'board') return null;
  const board = stage.data;
  const numRows = board.categories[0]?.questions.length || 0;
  const activePicker = game.players.find((p) => p.id === game.activePickerId) || game.players[0];
  const isLastStage = game.stageIdx >= game.deck.stages.length - 1;

  return (
    <div className="space-y-6 animate-pop">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <span className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 text-xs font-bold shrink-0">
            {game.stageIdx + 1} / {game.deck.stages.length}
          </span>
          <h2 className="text-xl sm:text-2xl font-black text-white truncate">{board.name}</h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 relative">
          <div className="px-3.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs font-semibold text-slate-300 flex items-center gap-1.5">
            <span className="text-emerald-400">●</span>
            <span>
              Picker: <strong className="text-white">{activePicker?.name || 'Host'}</strong>
            </span>
          </div>

          {game.lastWinners && game.lastWinners.length > 1 && (
            <button
              onClick={() => {
                const cands = game.lastWinners
                  .map((id) => game.players.find((p) => p.id === id))
                  .filter((p): p is GamePlayer => !!p);
                runPlayerSlotMachine(cands, `Spinning among ${cands.length} tied players...`);
              }}
              className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black transition animate-glow"
            >
              🎲 Tie-Break
            </button>
          )}

          {game.allMissedLastTurn && (
            <>
              <button
                onClick={() =>
                  runPlayerSlotMachine(
                    game.players,
                    `Spinning among all ${game.players.length} players...`
                  )
                }
                className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black transition animate-glow"
              >
                🎲 Random Player
              </button>
              <button
                onClick={runRandomTileSlotMachine}
                className="px-3.5 py-1.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-black transition animate-glow"
              >
                🎰 Random Tile
              </button>
            </>
          )}

          <button
            onClick={() => {
              SoundFX.click();
              setGame((prev) => (prev ? { ...prev, phase: 'board_complete' } : prev));
            }}
            className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-bold transition"
          >
            {isLastStage ? '🏆 Final Tally →' : 'Next Round →'}
          </button>

          <button
            onClick={() => setBoardMenuOpen((prev) => !prev)}
            className="w-9 h-9 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 font-black text-base flex items-center justify-center transition"
            title="Stage Options"
          >
            ⋮
          </button>

          {boardMenuOpen && (
            <div className="absolute right-0 top-11 w-52 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl py-1.5 z-30 animate-pop">
              <button
                onClick={() => {
                  setBoardMenuOpen(false);
                  runPlayerSlotMachine(
                    game.players,
                    `Spinning among all ${game.players.length} players...`
                  );
                }}
                className="w-full px-4 py-2.5 text-left text-xs font-semibold text-slate-200 hover:bg-slate-800"
              >
                🎲 Pick Random Player
              </button>
              <button
                onClick={() => {
                  setBoardMenuOpen(false);
                  runRandomTileSlotMachine();
                }}
                className="w-full px-4 py-2.5 text-left text-xs font-semibold text-slate-200 hover:bg-slate-800"
              >
                🎰 Pick Random Tile
              </button>
              <button
                onClick={() => {
                  setBoardMenuOpen(false);
                  setGame((prev) =>
                    prev ? { ...prev, phase: 'slideshow', slideshowIndex: 0 } : prev
                  );
                }}
                className="w-full px-4 py-2.5 text-left text-xs font-semibold text-slate-200 hover:bg-slate-800"
              >
                🎬 Reveal Categories
              </button>
              <button
                onClick={() => {
                  setBoardMenuOpen(false);
                  setGame((prev) => (prev ? { ...prev, phase: 'board_complete' } : prev));
                }}
                className="w-full px-4 py-2.5 text-left text-xs font-semibold text-slate-200 hover:bg-slate-800"
              >
                ⏭️ End Current Board
              </button>
              <div className="my-1 border-t border-slate-800" />
              <button
                onClick={() => {
                  setBoardMenuOpen(false);
                  setGame(null);
                }}
                className="w-full px-4 py-2.5 text-left text-xs font-semibold text-rose-300 hover:bg-slate-800"
              >
                ↩ Exit to Lobby
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="overflow-x-auto pb-1">
        <div
          className="min-w-[660px] grid gap-3"
          style={{
            gridTemplateColumns: `repeat(${board.categories.length}, minmax(135px, 1fr))`
          }}
        >
          {board.categories.map((cat) => (
            <div
              key={cat.id}
              className="bg-gradient-to-b from-blue-900/90 to-blue-950 border border-blue-500/40 rounded-2xl p-3.5 text-center flex items-center justify-center min-h-[64px] shadow"
            >
              <span className="font-black text-xs sm:text-sm uppercase tracking-wide text-white leading-snug">
                {cat.name}
              </span>
            </div>
          ))}

          {Array.from({ length: numRows }).map((_, rIdx) =>
            board.categories.map((cat, cIdx) => {
              const q = cat.questions[rIdx];
              if (!q) return null;
              const tileKey = `${game.stageIdx}_${cIdx}_${rIdx}`;
              const isPlayed = !!game.playedTiles[tileKey];
              const isHighlighted = game.highlightedTileKey === tileKey;

              if (isPlayed) {
                return (
                  <div
                    key={q.id}
                    className="tile-played bg-slate-950/50 border border-slate-800/50 rounded-2xl h-20 sm:h-24 flex items-center justify-center"
                  >
                    <span className="text-slate-800 font-bold text-xs">—</span>
                  </div>
                );
              }

              return (
                <button
                  key={q.id}
                  onClick={() => selectBoardTile(cIdx, rIdx)}
                  className={`tile-card ${
                    isHighlighted ? 'tile-highlighted' : ''
                  } rounded-2xl h-20 sm:h-24 flex flex-col items-center justify-center cursor-pointer relative group`}
                >
                  <span className="text-xl sm:text-2xl font-black text-amber-400 group-hover:scale-110 transition-transform">
                    {q.points}
                  </span>
                  {isHighlighted && (
                    <span className="text-[10px] font-black uppercase text-amber-200 mt-0.5">
                      ★ Selected
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>

      <div className="bg-slate-900/95 border border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Live Scoreboard & Visible Power Inventories
          </span>
          <span className="text-[11px] text-slate-500">
            Click ± on any player for manual point adjustments
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {game.players.map((p) => {
            const isPicker = p.id === game.activePickerId;
            return (
              <div
                key={p.id}
                className={`bg-slate-950/90 border ${
                  isPicker ? 'border-emerald-500/60' : 'border-slate-800'
                } rounded-2xl p-3.5 flex flex-col justify-between gap-2.5`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {isPicker && <span className="text-xs">🎯</span>}
                    <span className="font-extrabold text-sm text-white truncate">{p.name}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`font-black text-base ${
                        p.score < 0 ? 'text-rose-400' : 'text-amber-400'
                      }`}
                    >
                      {p.score}
                    </span>
                    <button
                      onClick={() => setManualScorePlayerId(p.id)}
                      className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-bold"
                      title="Manual Score Override"
                    >
                      ±
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1">
                  {POWER_KEYS.map((k) => {
                    const count = p.powers[k] || 0;
                    const def = POWER_DEFS[k];
                    if (count <= 0) {
                      return (
                        <span
                          key={k}
                          className="px-2 py-0.5 rounded-md bg-slate-900 border border-slate-800/80 text-slate-600 text-[11px] line-through"
                        >
                          {def.icon} 0
                        </span>
                      );
                    }
                    return (
                      <span
                        key={k}
                        className={`px-2 py-0.5 rounded-md border ${def.badgeClass} text-[11px] font-bold`}
                      >
                        {def.icon} {count}
                      </span>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function ManualScoreModal({
  player,
  onUpdateScore,
  onClose
}: {
  player: GamePlayer | undefined;
  onUpdateScore: (pid: string, newScore: number) => void;
  onClose: () => void;
}) {
  const [exactScore, setExactScore] = useState(player?.score ?? 0);
  if (!player) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4 animate-pop">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 className="font-black text-lg text-white">
            ± Manual Score Override: {player.name}
          </h3>
          <button onClick={onClose} className="text-slate-400 hover:text-white font-bold">
            ✕
          </button>
        </div>
        <div className="text-xs text-slate-400">
          Current Score: <strong className="text-amber-400">{player.score}</strong>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {[-500, -200, 200, 500].map((delta) => (
            <button
              key={delta}
              onClick={() => onUpdateScore(player.id, player.score + delta)}
              className={`py-2 rounded-xl font-bold text-xs border ${
                delta > 0
                  ? 'bg-emerald-600/25 text-emerald-300 border-emerald-500/40'
                  : 'bg-rose-600/25 text-rose-300 border-rose-500/40'
              }`}
            >
              {delta > 0 ? `+${delta}` : delta}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 pt-2">
          <input
            type="number"
            value={exactScore}
            onChange={(e) => setExactScore(Number(e.target.value) || 0)}
            className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm font-bold text-white"
          />
          <button
            onClick={() => onUpdateScore(player.id, exactScore)}
            className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-black"
          >
            Set Exact Score
          </button>
        </div>
      </div>
    </div>
  );
}

export function HostSecretInputModal({
  game,
  setGame,
  armPlayerPower,
  disarmPlayerPower,
  onClose,
  addToast
}: {
  game: LiveGameState;
  setGame: React.Dispatch<React.SetStateAction<LiveGameState | null>>;
  armPlayerPower: (casterId: string, powerId: PowerId, targets?: string[]) => void;
  disarmPlayerPower: (casterId: string, powerId?: PowerId | null) => void;
  onClose: () => void;
  addToast: (msg: string, type?: ToastMessage['type']) => void;
}) {
  if (!game.activeClue || !game.turnState) return null;
  const isPre = game.phase === 'pre_answer';
  const isAnswering = game.phase === 'answering';
  const isFinal = game.activeClue.isFinalWager;
  const isDD = game.activeClue.isDailyDoubleActive;

  const handleValidateAndClose = () => {
    const invalidSwap = (game.turnState?.armedPowers || []).find(
      (ap) => ap.powerId === 'swap' && (!Array.isArray(ap.targets) || ap.targets.length !== 2)
    );
    if (invalidSwap) {
      const caster = game.players.find((p) => p.id === invalidSwap.casterId);
      SoundFX.timesUp();
      addToast(
        `⚠️ ${caster?.name || 'Player'}'s Answer Swap requires selecting 2 players!`,
        'error'
      );
      return;
    }
    onClose();
  };

  const togglePower = (casterId: string, powerId: PowerId) => {
    const alreadyArmed = game.turnState!.armedPowers.some(
      (ap) => ap.casterId === casterId && ap.powerId === powerId
    );
    if (alreadyArmed) {
      disarmPlayerPower(casterId, powerId);
      return;
    }
    const others = game.players.filter((p) => p.id !== casterId);
    let defaultTargets: string[] = [];
    if ((powerId === 'freeze' || powerId === 'copy') && others[0]) {
      defaultTargets = [others[0].id];
    } else if (powerId === 'swap' && game.players.length >= 2) {
      defaultTargets = [game.players[0].id, game.players[1].id];
    }
    armPlayerPower(casterId, powerId, defaultTargets);
  };

  const toggleTarget = (
    casterId: string,
    powerId: PowerId,
    targetId: string,
    maxTargets: number
  ) => {
    const armed = game.turnState!.armedPowers.find(
      (ap) => ap.casterId === casterId && ap.powerId === powerId
    );
    if (!armed) return;
    let t = [...(armed.targets || [])];
    if (t.includes(targetId)) {
      t = t.filter((id) => id !== targetId);
    } else {
      if (t.length >= maxTargets) t.shift();
      t.push(targetId);
    }
    armPlayerPower(casterId, powerId, t);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-4 animate-pop">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <h3 className="font-black text-lg text-white">
              🕵️ Host Secret Input & Phone Simulator
            </h3>
            <p className="text-xs text-slate-400">
              Enter answers, wagers, or stack multiple secret powers simultaneously.
            </p>
          </div>
          <button
            onClick={handleValidateAndClose}
            className="text-slate-400 hover:text-white font-bold text-lg"
          >
            ✕
          </button>
        </div>

        <div className="space-y-3 max-h-[65vh] overflow-y-auto pr-1">
          {game.players.map((p) => {
            const armedList = game.turnState!.armedPowers.filter((ap) => ap.casterId === p.id);
            const subVal = game.turnState!.submissions[p.id] || '';
            const maxFinalWager = p.score <= 0 ? game.config.finalZeroCap || 1000 : p.score;
            const wagerVal = game.turnState!.wagers[p.id] ?? 0;

            const allowedKeys: PowerId[] =
              isFinal || isDD
                ? []
                : POWER_KEYS.filter((k) => {
                    if ((p.powers[k] || 0) <= 0) return false;
                    if (isPre) return k === 'double' || k === 'freeze' || k === 'shield';
                    if (isAnswering) return k === 'copy' || k === 'swap' || k === 'shield';
                    return false;
                  });

            const freezeArmed = armedList.find((ap) => ap.powerId === 'freeze');
            const copyArmed = armedList.find((ap) => ap.powerId === 'copy');
            const swapArmed = armedList.find((ap) => ap.powerId === 'swap');

            return (
              <div
                key={p.id}
                className="bg-slate-950 border border-slate-800 rounded-2xl p-3.5 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-sm text-white">
                    {p.name} <span className="text-xs text-amber-400">({p.score} pts)</span>
                  </span>
                  {armedList.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {armedList.map((ap) => (
                        <span
                          key={ap.powerId}
                          className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[11px] font-bold"
                        >
                          {POWER_DEFS[ap.powerId].icon} {POWER_DEFS[ap.powerId].name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {isFinal && (
                  <div className="flex items-center gap-2">
                    <label className="text-xs text-purple-300 font-bold">
                      Secret Wager (0–{maxFinalWager}):
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={maxFinalWager}
                      value={wagerVal}
                      onChange={(e) => {
                        const clamped = Math.max(
                          0,
                          Math.min(maxFinalWager, Number(e.target.value) || 0)
                        );
                        setGame((prev) =>
                          prev && prev.turnState
                            ? {
                                ...prev,
                                turnState: {
                                  ...prev.turnState,
                                  wagers: { ...prev.turnState.wagers, [p.id]: clamped }
                                }
                              }
                            : prev
                        );
                      }}
                      className="w-32 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-xs font-bold text-amber-400"
                    />
                  </div>
                )}

                {isAnswering && (
                  <input
                    type="text"
                    value={subVal}
                    onChange={(e) => {
                      const val = e.target.value;
                      setGame((prev) =>
                        prev && prev.turnState
                          ? {
                              ...prev,
                              turnState: {
                                ...prev.turnState,
                                submissions: { ...prev.turnState.submissions, [p.id]: val }
                              }
                            }
                          : prev
                      );
                    }}
                    placeholder={`Type ${p.name}'s answer...`}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                  />
                )}

                {allowedKeys.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {allowedKeys.map((k) => {
                      const def = POWER_DEFS[k];
                      const isArmed = armedList.some((ap) => ap.powerId === k);
                      return (
                        <button
                          key={k}
                          onClick={() => togglePower(p.id, k)}
                          className={`px-2.5 py-1 rounded-lg border text-xs font-bold transition ${
                            isArmed
                              ? 'bg-amber-500 text-slate-950 border-amber-400'
                              : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          {def.icon} {def.name} {isArmed ? '✓' : ''}
                        </button>
                      );
                    })}
                    {armedList.length > 0 && (
                      <button
                        onClick={() => disarmPlayerPower(p.id)}
                        className="px-2 py-1 rounded-lg bg-rose-950 text-rose-300 text-xs font-bold"
                      >
                        Clear All
                      </button>
                    )}
                  </div>
                )}

                {[freezeArmed, copyArmed, swapArmed]
                  .filter((ap): ap is NonNullable<typeof ap> => !!ap)
                  .map((ap) => {
                    const maxT = ap.powerId === 'swap' ? 2 : 1;
                    const candidates =
                      ap.powerId === 'swap'
                        ? game.players
                        : game.players.filter((x) => x.id !== p.id);
                    const label =
                      ap.powerId === 'freeze'
                        ? '❄️ Freeze Target'
                        : ap.powerId === 'copy'
                        ? '📋 Copy Target'
                        : '🔄 Swap Pair (Pick 2)';
                    return (
                      <div
                        key={ap.powerId}
                        className="bg-slate-900/90 border border-slate-800 rounded-xl p-2.5 space-y-1.5"
                      >
                        <div className="text-[11px] font-bold text-slate-400">{label}:</div>
                        <div className="flex flex-wrap gap-1.5">
                          {candidates.map((cand) => {
                            const selected = (ap.targets || []).includes(cand.id);
                            return (
                              <button
                                key={cand.id}
                                onClick={() => toggleTarget(p.id, ap.powerId, cand.id, maxT)}
                                className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition ${
                                  selected
                                    ? 'bg-indigo-600 border-indigo-400 text-white'
                                    : 'bg-slate-950 border-slate-700 text-slate-300'
                                }`}
                              >
                                {selected ? '✓ ' : ''}
                                {cand.name}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
              </div>
            );
          })}
        </div>

        <div className="flex justify-end pt-2">
          <button
            onClick={handleValidateAndClose}
            className="px-5 py-2.5 rounded-xl bg-amber-500 text-slate-950 text-xs font-black"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

export function PowersUsedModal({
  logs,
  onClose
}: {
  logs: ResolutionLogEntry[];
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl w-full max-w-lg p-6 space-y-4 animate-pop">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 className="font-black text-lg text-white">⚡ Powers Used This Question</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-white font-bold">
            ✕
          </button>
        </div>
        <div className="space-y-2 max-h-[60vh] overflow-y-auto pr-1">
          {logs.map((item, idx) => {
            const isShield = item.type === 'shield' || item.type === 'blocked';
            return (
              <div
                key={idx}
                className={`flex items-center gap-3 p-3 rounded-xl border ${
                  isShield
                    ? 'bg-sky-950/50 border-sky-500/40 text-sky-200'
                    : 'bg-slate-950 border-slate-800 text-slate-200'
                }`}
              >
                <span className="text-lg shrink-0">{item.icon}</span>
                <span className="text-xs font-bold">{item.text}</span>
              </div>
            );
          })}
        </div>
        <div className="flex justify-end pt-2">
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-black"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
