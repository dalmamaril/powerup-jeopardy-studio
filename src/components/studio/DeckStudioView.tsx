import React, { useState } from 'react';
import { uid } from '../../constants/powers';
import { createBlankBoard } from '../../data/loadLibrary';
import { normalizeFolderQuestion } from '../../engine/importers';
import { SoundFX } from '../../engine/soundFX';
import type {
  CategoryFolder,
  GameConfig,
  GameDeck,
  SavedRoundTemplate,
  ToastMessage
} from '../../types/trivia';

export interface LibraryModalTarget {
  deckId: string;
  stageId?: string;
  catId?: string;
  initialTab: 'categories' | 'rounds' | 'randomize' | 'import';
}

export function DeckStudioView({
  decks,
  setDecks,
  questionFolders,
  setQuestionFolders,
  editingDeckId,
  setEditingDeckId,
  setConfig,
  savedRounds,
  setSavedRounds,
  setTileEditorTarget,
  setSingleEditorTarget,
  setLibraryModalTarget,
  requestConfirm,
  addToast
}: {
  decks: GameDeck[];
  setDecks: React.Dispatch<React.SetStateAction<GameDeck[]>>;
  questionFolders: CategoryFolder[];
  setQuestionFolders: React.Dispatch<React.SetStateAction<CategoryFolder[]>>;
  editingDeckId: string;
  setEditingDeckId: (id: string) => void;
  setConfig: React.Dispatch<React.SetStateAction<GameConfig>>;
  savedRounds: SavedRoundTemplate[];
  setSavedRounds: React.Dispatch<React.SetStateAction<SavedRoundTemplate[]>>;
  setTileEditorTarget: (target: {
    deckId: string;
    stageId: string;
    catId: string;
    qId: string;
  }) => void;
  setSingleEditorTarget: (target: { deckId: string; stageId: string }) => void;
  setLibraryModalTarget: (target: LibraryModalTarget) => void;
  requestConfirm: (dialog: {
    title: string;
    message: string;
    confirmLabel?: string;
    onConfirm: () => void;
  }) => void;
  addToast: (msg: string, type?: ToastMessage['type']) => void;
}) {
  const [studioMenuOpen, setStudioMenuOpen] = useState(false);
  const [addStageMenuOpen, setAddStageMenuOpen] = useState(false);
  const activeDeck = decks.find((d) => d.id === editingDeckId) || decks[0];

  const updateDeck = (deckId: string, updater: (d: GameDeck) => GameDeck) => {
    setDecks((prev) => prev.map((d) => (d.id === deckId ? updater(d) : d)));
  };

  return (
    <div className="space-y-6 animate-pop">
      <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-black text-white tracking-tight">Deck Studio</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Assemble decks from reusable Categories, Saved Rounds, or J! Archive / CSV / JSON imports.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 relative">
            <button
              onClick={() =>
                setLibraryModalTarget({ deckId: activeDeck.id, initialTab: 'categories' })
              }
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black shadow transition"
            >
              📚 Library ({questionFolders.length} Categories • {savedRounds.length} Rounds)
            </button>

            <button
              onClick={() => {
                SoundFX.click();
                const newDeck: GameDeck = {
                  id: uid('deck'),
                  name: `Custom Trivia Deck #${decks.length + 1}`,
                  updatedAt: new Date().toISOString(),
                  stages: [
                    {
                      id: uid('stage'),
                      type: 'board',
                      data: createBlankBoard('Round 1: Jeopardy!', 4, 4, 200)
                    }
                  ]
                };
                setDecks((prev) => [...prev, newDeck]);
                setEditingDeckId(newDeck.id);
                setConfig((prev) => ({ ...prev, selectedDeckId: newDeck.id }));
                addToast('Created new blank deck!', 'success');
              }}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold transition"
            >
              + New Deck
            </button>

            <button
              onClick={() => setStudioMenuOpen((prev) => !prev)}
              className="w-9 h-9 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-200 font-black flex items-center justify-center transition"
              title="Deck Options"
            >
              ⋮
            </button>

            {studioMenuOpen && (
              <div className="absolute right-0 top-11 w-52 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl py-1.5 z-30 animate-pop">
                <button
                  onClick={() => {
                    setStudioMenuOpen(false);
                    setLibraryModalTarget({ deckId: activeDeck.id, initialTab: 'rounds' });
                  }}
                  className="w-full px-4 py-2.5 text-left text-xs font-semibold text-slate-200 hover:bg-slate-800"
                >
                  🟦 Insert Saved Round ({savedRounds.length})
                </button>
                <button
                  onClick={() => {
                    setStudioMenuOpen(false);
                    const copy: GameDeck = JSON.parse(JSON.stringify(activeDeck));
                    copy.id = uid('deck');
                    copy.name = `${activeDeck.name} (Copy)`;
                    setDecks((prev) => [...prev, copy]);
                    setEditingDeckId(copy.id);
                    addToast('Deck duplicated!', 'success');
                  }}
                  className="w-full px-4 py-2.5 text-left text-xs font-semibold text-slate-200 hover:bg-slate-800"
                >
                  📋 Duplicate Deck
                </button>
                <button
                  onClick={() => {
                    setStudioMenuOpen(false);
                    const blob = new Blob([JSON.stringify(activeDeck, null, 2)], {
                      type: 'application/json'
                    });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `${activeDeck.name.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.json`;
                    a.click();
                    URL.revokeObjectURL(url);
                    addToast('Exported deck JSON!', 'success');
                  }}
                  className="w-full px-4 py-2.5 text-left text-xs font-semibold text-slate-200 hover:bg-slate-800"
                >
                  ⬇ Export Deck JSON
                </button>
                <label className="w-full px-4 py-2.5 text-left text-xs font-semibold text-slate-200 hover:bg-slate-800 block cursor-pointer">
                  ⬆ Import Deck JSON
                  <input
                    type="file"
                    accept=".json"
                    onChange={(e) => {
                      setStudioMenuOpen(false);
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = (ev) => {
                        try {
                          const parsed = JSON.parse(String(ev.target?.result || ''));
                          if (!Array.isArray(parsed.stages)) throw new Error('Invalid');
                          parsed.id = uid('deck');
                          parsed.name = parsed.name || 'Imported Deck';
                          setDecks((prev) => [...prev, parsed]);
                          setEditingDeckId(parsed.id);
                          setConfig((prev) => ({ ...prev, selectedDeckId: parsed.id }));
                          addToast(`Imported "${parsed.name}"!`, 'success');
                        } catch {
                          addToast('Invalid JSON deck file.', 'error');
                        }
                      };
                      reader.readAsText(file);
                    }}
                    className="hidden"
                  />
                </label>
                {decks.length > 1 && (
                  <>
                    <div className="my-1 border-t border-slate-800" />
                    <button
                      onClick={() => {
                        setStudioMenuOpen(false);
                        requestConfirm({
                          title: 'Delete Deck?',
                          message: `Are you sure you want to permanently delete "${activeDeck.name}" and all its rounds?`,
                          confirmLabel: 'Delete Deck',
                          onConfirm: () => {
                            const remaining = decks.filter((d) => d.id !== activeDeck.id);
                            setDecks(remaining);
                            setEditingDeckId(remaining[0].id);
                            setConfig((prev) =>
                              prev.selectedDeckId === activeDeck.id
                                ? { ...prev, selectedDeckId: remaining[0].id }
                                : prev
                            );
                            addToast('Deck deleted.', 'info');
                          }
                        });
                      }}
                      className="w-full px-4 py-2.5 text-left text-xs font-semibold text-rose-300 hover:bg-slate-800"
                    >
                      🗑 Delete Deck
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-3 border-t border-slate-800">
          <div className="relative sm:w-64">
            <select
              value={activeDeck.id}
              onChange={(e) => setEditingDeckId(e.target.value)}
              className="appearance-none w-full bg-slate-950 border border-slate-700 rounded-xl pl-3.5 pr-9 py-2.5 text-sm font-bold text-white cursor-pointer"
            >
              {decks.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.stages.length})
                </option>
              ))}
            </select>
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs">
              ▾
            </span>
          </div>

          <input
            type="text"
            value={activeDeck.name}
            onChange={(e) => updateDeck(activeDeck.id, (d) => ({ ...d, name: e.target.value }))}
            placeholder="Deck title..."
            className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm font-bold text-amber-300"
          />

          <div className="relative">
            <button
              onClick={() => setAddStageMenuOpen((prev) => !prev)}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black shadow transition flex items-center justify-center gap-1.5"
            >
              + Add Stage ▾
            </button>

            {addStageMenuOpen && (
              <div className="absolute right-0 top-11 w-60 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl py-1.5 z-30 animate-pop">
                <button
                  onClick={() => {
                    setAddStageMenuOpen(false);
                    SoundFX.click();
                    updateDeck(activeDeck.id, (d) => ({
                      ...d,
                      stages: [
                        ...d.stages,
                        {
                          id: uid('stage'),
                          type: 'board',
                          data: createBlankBoard(`Round ${d.stages.length + 1}: Jeopardy!`, 4, 4, 200)
                        }
                      ]
                    }));
                  }}
                  className="w-full px-4 py-2.5 text-left text-xs font-bold text-blue-200 hover:bg-slate-800"
                >
                  🟦 Blank Jeopardy Board
                </button>
                <button
                  onClick={() => {
                    setAddStageMenuOpen(false);
                    SoundFX.click();
                    updateDeck(activeDeck.id, (d) => ({
                      ...d,
                      stages: [
                        ...d.stages,
                        {
                          id: uid('stage'),
                          type: 'single',
                          data: {
                            id: uid('sq'),
                            title: `Bonus Question #${d.stages.length + 1}`,
                            clue: 'Enter your single question prompt here...',
                            answer: 'Enter the correct answer here...',
                            points: 500,
                            isFinalWager: false,
                            mediaType: 'none',
                            mediaUrl: '',
                            answerMediaType: 'none',
                            answerMediaUrl: ''
                          }
                        }
                      ]
                    }));
                  }}
                  className="w-full px-4 py-2.5 text-left text-xs font-bold text-amber-200 hover:bg-slate-800"
                >
                  🎯 Single Bonus Question
                </button>
                <button
                  onClick={() => {
                    setAddStageMenuOpen(false);
                    SoundFX.click();
                    updateDeck(activeDeck.id, (d) => ({
                      ...d,
                      stages: [
                        ...d.stages,
                        {
                          id: uid('stage'),
                          type: 'single',
                          data: {
                            id: uid('sq'),
                            title: 'Final Wager Round',
                            clue: 'Enter your final wager question prompt here...',
                            answer: 'Enter the correct answer here...',
                            points: 1000,
                            isFinalWager: true,
                            mediaType: 'none',
                            mediaUrl: '',
                            answerMediaType: 'none',
                            answerMediaUrl: ''
                          }
                        }
                      ]
                    }));
                  }}
                  className="w-full px-4 py-2.5 text-left text-xs font-bold text-purple-200 hover:bg-slate-800"
                >
                  🏆 Final Wager Round
                </button>
                <div className="my-1 border-t border-slate-800" />
                <button
                  onClick={() => {
                    setAddStageMenuOpen(false);
                    setLibraryModalTarget({ deckId: activeDeck.id, initialTab: 'rounds' });
                  }}
                  className="w-full px-4 py-2.5 text-left text-xs font-bold text-emerald-300 hover:bg-slate-800"
                >
                  📚 From Saved Rounds ({savedRounds.length})
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="space-y-5">
        {activeDeck.stages.map((stage, sIdx) => {
          const moveStage = (dir: number) => {
            const targetIdx = sIdx + dir;
            if (targetIdx < 0 || targetIdx >= activeDeck.stages.length) return;
            updateDeck(activeDeck.id, (d) => {
              const next = [...d.stages];
              const tmp = next[sIdx];
              next[sIdx] = next[targetIdx];
              next[targetIdx] = tmp;
              return { ...d, stages: next };
            });
          };

          const removeStage = (stageLabel: string) => {
            if (activeDeck.stages.length <= 1) return;
            requestConfirm({
              title: 'Remove Round from Deck?',
              message: `Are you sure you want to remove "${stageLabel}" from "${activeDeck.name}"?`,
              confirmLabel: 'Remove Round',
              onConfirm: () => {
                updateDeck(activeDeck.id, (d) => ({
                  ...d,
                  stages: d.stages.filter((s) => s.id !== stage.id)
                }));
                addToast(`Removed "${stageLabel}".`, 'info');
              }
            });
          };

          if (stage.type === 'board') {
            const board = stage.data;
            const numRows = board.categories[0]?.questions.length || 0;

            return (
              <div
                key={stage.id}
                className="bg-slate-900 border border-slate-800 rounded-3xl p-5 space-y-4 shadow-lg"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
                  <div className="flex items-center gap-2.5 flex-1 min-w-[220px]">
                    <span className="px-2.5 py-1 rounded-lg bg-blue-500/15 border border-blue-500/30 text-blue-300 text-xs font-black shrink-0">
                      Round {sIdx + 1}
                    </span>
                    <input
                      type="text"
                      value={board.name}
                      onChange={(e) =>
                        updateDeck(activeDeck.id, (d) => ({
                          ...d,
                          stages: d.stages.map((s) =>
                            s.id === stage.id && s.type === 'board'
                              ? { ...s, data: { ...s.data, name: e.target.value } }
                              : s
                          )
                        }))
                      }
                      className="bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-xl px-3 py-1.5 text-sm font-bold text-white flex-1 min-w-[180px]"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() =>
                        updateDeck(activeDeck.id, (d) => ({
                          ...d,
                          stages: d.stages.map((s) => {
                            if (s.id !== stage.id || s.type !== 'board') return s;
                            const rowCount = s.data.categories[0]?.questions.length || 4;
                            const newCat = {
                              id: uid('cat'),
                              name: `Category ${s.data.categories.length + 1}`,
                              questions: Array.from({ length: rowCount }).map((__, rIdx) => {
                                const pts =
                                  s.data.categories[0]?.questions[rIdx]?.points ?? (rIdx + 1) * 200;
                                return {
                                  id: uid('q'),
                                  points: pts,
                                  clue: `New clue (${pts} pts)`,
                                  answer: 'New answer',
                                  dailyDouble: false,
                                  mediaType: 'none' as const,
                                  mediaUrl: '',
                                  answerMediaType: 'none' as const,
                                  answerMediaUrl: ''
                                };
                              })
                            };
                            return {
                              ...s,
                              data: {
                                ...s.data,
                                categories: [...s.data.categories, newCat]
                              }
                            };
                          })
                        }))
                      }
                      className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 text-xs font-bold"
                    >
                      + Column
                    </button>
                    <button
                      onClick={() =>
                        setLibraryModalTarget({
                          deckId: activeDeck.id,
                          stageId: stage.id,
                          initialTab: 'randomize'
                        })
                      }
                      className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-xs font-bold"
                    >
                      🎲 Fill from Library
                    </button>
                    <button
                      onClick={() =>
                        updateDeck(activeDeck.id, (d) => ({
                          ...d,
                          stages: d.stages.map((s) => {
                            if (s.id !== stage.id || s.type !== 'board') return s;
                            const nextPts = (numRows + 1) * 200;
                            return {
                              ...s,
                              data: {
                                ...s.data,
                                categories: s.data.categories.map((c) => ({
                                  ...c,
                                  questions: [
                                    ...c.questions,
                                    {
                                      id: uid('q'),
                                      points: nextPts,
                                      clue: `New clue (${nextPts} pts)`,
                                      answer: 'New answer',
                                      dailyDouble: false,
                                      mediaType: 'none' as const,
                                      mediaUrl: '',
                                      answerMediaType: 'none' as const,
                                      answerMediaUrl: ''
                                    }
                                  ]
                                }))
                              }
                            };
                          })
                        }))
                      }
                      className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold"
                    >
                      + Row
                    </button>
                    <button
                      onClick={() => {
                        const clone = JSON.parse(JSON.stringify(board));
                        clone.id = uid('board');
                        setSavedRounds((prev) => [
                          ...prev,
                          { id: uid('round'), type: 'board', name: clone.name, data: clone }
                        ]);
                        addToast(`Saved "${clone.name}" to Library → Saved Rounds!`, 'success');
                      }}
                      className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold"
                      title="Save Round Template to Library"
                    >
                      💾 Save Round
                    </button>
                    {sIdx > 0 && (
                      <button
                        onClick={() => moveStage(-1)}
                        className="px-2 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs"
                        title="Move Up"
                      >
                        ↑
                      </button>
                    )}
                    {sIdx < activeDeck.stages.length - 1 && (
                      <button
                        onClick={() => moveStage(1)}
                        className="px-2 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs"
                        title="Move Down"
                      >
                        ↓
                      </button>
                    )}
                    {activeDeck.stages.length > 1 && (
                      <button
                        onClick={() => removeStage(board.name || `Round ${sIdx + 1}`)}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900 text-rose-300 text-xs font-bold"
                        title="Remove Stage"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>

                <div className="overflow-x-auto pb-1">
                  <div className="min-w-[700px] space-y-2">
                    <div
                      className="grid gap-2"
                      style={{
                        gridTemplateColumns: `76px repeat(${board.categories.length}, minmax(145px, 1fr))`
                      }}
                    >
                      <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-2 flex items-center justify-center text-[10px] font-bold uppercase text-slate-500">
                        Pts
                      </div>
                      {board.categories.map((cat) => (
                        <div
                          key={cat.id}
                          className="bg-blue-950/70 border border-blue-500/30 rounded-xl px-2.5 py-2 flex items-center gap-1"
                        >
                          <input
                            type="text"
                            value={cat.name}
                            onChange={(e) =>
                              updateDeck(activeDeck.id, (d) => ({
                                ...d,
                                stages: d.stages.map((s) =>
                                  s.id === stage.id && s.type === 'board'
                                    ? {
                                        ...s,
                                        data: {
                                          ...s.data,
                                          categories: s.data.categories.map((c) =>
                                            c.id === cat.id ? { ...c, name: e.target.value } : c
                                          )
                                        }
                                      }
                                    : s
                                )
                              }))
                            }
                            className="w-full bg-transparent text-xs font-black text-white text-center focus:outline-none focus:text-amber-300"
                          />
                          <button
                            onClick={() =>
                              setLibraryModalTarget({
                                deckId: activeDeck.id,
                                stageId: stage.id,
                                catId: cat.id,
                                initialTab: 'categories'
                              })
                            }
                            className="text-indigo-300 hover:text-amber-300 text-xs font-bold shrink-0 px-0.5"
                            title="Swap Column with Saved Category"
                          >
                            ⇄
                          </button>
                          <button
                            onClick={() => {
                              const catTitle = cat.name.trim() || 'Saved Category';
                              const existing = questionFolders.find(
                                (f) => f.name.toLowerCase() === catTitle.toLowerCase()
                              );
                              const clonedQs = cat.questions.map((q) =>
                                normalizeFolderQuestion(
                                  {
                                    category: catTitle,
                                    clue: q.clue,
                                    answer: q.answer,
                                    tags: [],
                                    clueMedia: { type: q.mediaType || 'none', url: q.mediaUrl || '' },
                                    answerMedia: {
                                      type: q.answerMediaType || 'none',
                                      url: q.answerMediaUrl || ''
                                    }
                                  },
                                  catTitle
                                )
                              );
                              if (existing) {
                                setQuestionFolders((prev) =>
                                  prev.map((f) =>
                                    f.id === existing.id
                                      ? { ...f, questions: [...f.questions, ...clonedQs] }
                                      : f
                                  )
                                );
                                addToast(`Saved ${clonedQs.length} Qs to "${existing.name}"!`, 'success');
                              } else {
                                setQuestionFolders((prev) => [
                                  ...prev,
                                  { id: uid('folder'), name: catTitle, questions: clonedQs }
                                ]);
                                addToast(`Saved "${catTitle}" to Library!`, 'success');
                              }
                            }}
                            className="text-slate-400 hover:text-amber-300 text-xs shrink-0"
                            title="Save Category to Library"
                          >
                            📁
                          </button>
                          {board.categories.length > 1 && (
                            <button
                              onClick={() =>
                                requestConfirm({
                                  title: 'Delete Category Column?',
                                  message: `Are you sure you want to delete the "${cat.name}" column and all its clues from this round?`,
                                  confirmLabel: 'Delete Column',
                                  onConfirm: () => {
                                    updateDeck(activeDeck.id, (d) => ({
                                      ...d,
                                      stages: d.stages.map((s) =>
                                        s.id === stage.id && s.type === 'board'
                                          ? {
                                              ...s,
                                              data: {
                                                ...s.data,
                                                categories: s.data.categories.filter(
                                                  (c) => c.id !== cat.id
                                                )
                                              }
                                            }
                                          : s
                                      )
                                    }));
                                    addToast(`Deleted column "${cat.name}".`, 'info');
                                  }
                                })
                              }
                              className="text-slate-600 hover:text-rose-400 text-xs shrink-0"
                              title="Delete Column"
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      ))}
                    </div>

                    {Array.from({ length: numRows }).map((_, rIdx) => {
                      const rowPts =
                        board.categories[0]?.questions[rIdx]?.points ?? (rIdx + 1) * 200;
                      return (
                        <div
                          key={rIdx}
                          className="grid gap-2"
                          style={{
                            gridTemplateColumns: `76px repeat(${board.categories.length}, minmax(145px, 1fr))`
                          }}
                        >
                          <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-1.5 flex flex-col items-center justify-center gap-1">
                            <input
                              type="number"
                              step={50}
                              value={rowPts}
                              onChange={(e) => {
                                const pts = Math.max(0, Number(e.target.value) || 0);
                                updateDeck(activeDeck.id, (d) => ({
                                  ...d,
                                  stages: d.stages.map((s) =>
                                    s.id === stage.id && s.type === 'board'
                                      ? {
                                          ...s,
                                          data: {
                                            ...s.data,
                                            categories: s.data.categories.map((c) => ({
                                              ...c,
                                              questions: c.questions.map((qItem, idx) =>
                                                idx === rIdx ? { ...qItem, points: pts } : qItem
                                              )
                                            }))
                                          }
                                        }
                                      : s
                                  )
                                }));
                              }}
                              className="w-full bg-slate-900 border border-slate-800 rounded-lg py-1 text-center text-xs font-black text-amber-400"
                            />
                            {numRows > 1 && (
                              <button
                                onClick={() =>
                                  requestConfirm({
                                    title: 'Delete Point Row?',
                                    message: `Remove the ${rowPts}-point row across all ${board.categories.length} categories in this round?`,
                                    confirmLabel: 'Delete Row',
                                    onConfirm: () => {
                                      updateDeck(activeDeck.id, (d) => ({
                                        ...d,
                                        stages: d.stages.map((s) =>
                                          s.id === stage.id && s.type === 'board'
                                            ? {
                                                ...s,
                                                data: {
                                                  ...s.data,
                                                  categories: s.data.categories.map((c) => ({
                                                    ...c,
                                                    questions: c.questions.filter(
                                                      (_, idx) => idx !== rIdx
                                                    )
                                                  }))
                                                }
                                              }
                                            : s
                                        )
                                      }));
                                      addToast(`Deleted ${rowPts}-point row.`, 'info');
                                    }
                                  })
                                }
                                className="text-[10px] text-slate-600 hover:text-rose-400"
                              >
                                × Row
                              </button>
                            )}
                          </div>

                          {board.categories.map((cat) => {
                            const q = cat.questions[rIdx];
                            if (!q) return null;
                            return (
                              <div
                                key={q.id}
                                onClick={() =>
                                  setTileEditorTarget({
                                    deckId: activeDeck.id,
                                    stageId: stage.id,
                                    catId: cat.id,
                                    qId: q.id
                                  })
                                }
                                className={`bg-slate-950/90 hover:bg-slate-900 border ${
                                  q.dailyDouble
                                    ? 'border-amber-500/60'
                                    : 'border-slate-800/90 hover:border-slate-700'
                                } rounded-xl p-2.5 flex flex-col justify-between gap-2 cursor-pointer transition group`}
                              >
                                <div className="flex items-center justify-between">
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      updateDeck(activeDeck.id, (d) => ({
                                        ...d,
                                        stages: d.stages.map((s) =>
                                          s.id === stage.id && s.type === 'board'
                                            ? {
                                                ...s,
                                                data: {
                                                  ...s.data,
                                                  categories: s.data.categories.map((c) =>
                                                    c.id === cat.id
                                                      ? {
                                                          ...c,
                                                          questions: c.questions.map((qItem) =>
                                                            qItem.id === q.id
                                                              ? {
                                                                  ...qItem,
                                                                  dailyDouble: !qItem.dailyDouble
                                                                }
                                                              : qItem
                                                          )
                                                        }
                                                      : c
                                                  )
                                                }
                                              }
                                            : s
                                        )
                                      }));
                                    }}
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-black border ${
                                      q.dailyDouble
                                        ? 'bg-amber-500 text-slate-950 border-amber-400'
                                        : 'bg-slate-900 text-slate-600 border-slate-800 hover:text-slate-300'
                                    }`}
                                    title="Toggle Daily Double"
                                  >
                                    DD
                                  </button>
                                  <span className="text-[11px] font-bold text-slate-500 group-hover:text-amber-400 transition">
                                    Edit
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-300 line-clamp-2 leading-snug">
                                  {q.clue}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          }

          const sq = stage.data;
          return (
            <div
              key={stage.id}
              className="bg-slate-900 border border-slate-800 rounded-3xl p-5 space-y-3 shadow-lg"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
                <div className="flex items-center gap-2.5 flex-1 min-w-[220px]">
                  <span
                    className={`px-2.5 py-1 rounded-lg border text-xs font-black shrink-0 ${
                      sq.isFinalWager
                        ? 'bg-purple-500/15 border-purple-500/30 text-purple-300'
                        : 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                    }`}
                  >
                    {sq.isFinalWager ? '🏆 Final Wager' : `Round ${sIdx + 1}`}
                  </span>
                  <input
                    type="text"
                    value={sq.title || ''}
                    onChange={(e) =>
                      updateDeck(activeDeck.id, (d) => ({
                        ...d,
                        stages: d.stages.map((s) =>
                          s.id === stage.id && s.type === 'single'
                            ? { ...s, data: { ...s.data, title: e.target.value } }
                            : s
                        )
                      }))
                    }
                    placeholder="Category / Title"
                    className="bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-xl px-3 py-1.5 text-sm font-bold text-white flex-1 min-w-[180px]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() =>
                      setLibraryModalTarget({
                        deckId: activeDeck.id,
                        stageId: stage.id,
                        initialTab: 'randomize'
                      })
                    }
                    className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-xs font-bold"
                  >
                    🎲 Pick from Library
                  </button>
                  <button
                    onClick={() =>
                      setSingleEditorTarget({ deckId: activeDeck.id, stageId: stage.id })
                    }
                    className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold"
                  >
                    ✏️ Edit
                  </button>
                  <button
                    onClick={() => {
                      const clone = JSON.parse(JSON.stringify(sq));
                      clone.id = uid('sq');
                      setSavedRounds((prev) => [
                        ...prev,
                        {
                          id: uid('round'),
                          type: 'single',
                          name: clone.title || 'Saved Question Round',
                          data: clone
                        }
                      ]);
                      addToast(`Saved "${clone.title}" to Library → Saved Rounds!`, 'success');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold"
                    title="Save Round Template to Library"
                  >
                    💾 Save Round
                  </button>
                  {sIdx > 0 && (
                    <button
                      onClick={() => moveStage(-1)}
                      className="px-2 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs"
                    >
                      ↑
                    </button>
                  )}
                  {sIdx < activeDeck.stages.length - 1 && (
                    <button
                      onClick={() => moveStage(1)}
                      className="px-2 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs"
                    >
                      ↓
                    </button>
                  )}
                  {activeDeck.stages.length > 1 && (
                    <button
                      onClick={() =>
                        removeStage(
                          sq.title || (sq.isFinalWager ? 'Final Wager' : `Round ${sIdx + 1}`)
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-rose-950/60 text-rose-300 text-xs font-bold"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-slate-950/70 border border-slate-800/80 rounded-2xl p-4">
                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-500 mb-1">Clue</div>
                  <p className="text-sm text-white">{sq.clue}</p>
                </div>
                <div>
                  <div className="text-[11px] font-bold uppercase text-emerald-500 mb-1">Answer</div>
                  <p className="text-sm text-emerald-300 font-semibold">{sq.answer}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
