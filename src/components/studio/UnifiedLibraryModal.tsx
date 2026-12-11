import React, { useEffect, useState } from 'react';
import { uid } from '../../constants/powers';
import {
  normalizeFolderQuestion,
  parseCSVQuestions,
  parseJArchiveText
} from '../../engine/importers';
import { SoundFX } from '../../engine/soundFX';
import type {
  CategoryFolder,
  GameDeck,
  MediaAttachment,
  QuestionItem,
  SavedRoundTemplate,
  ToastMessage
} from '../../types/trivia';
import type { LibraryModalTarget } from './DeckStudioView';
import { MediaField } from './MediaField';

const NO_MEDIA: MediaAttachment = { type: 'none', url: '' };

export function UnifiedLibraryModal({
  decks,
  setDecks,
  questionFolders,
  setQuestionFolders,
  savedRounds,
  setSavedRounds,
  target,
  requestConfirm,
  onClose,
  addToast
}: {
  decks: GameDeck[];
  setDecks: React.Dispatch<React.SetStateAction<GameDeck[]>>;
  questionFolders: CategoryFolder[];
  setQuestionFolders: React.Dispatch<React.SetStateAction<CategoryFolder[]>>;
  savedRounds: SavedRoundTemplate[];
  setSavedRounds: React.Dispatch<React.SetStateAction<SavedRoundTemplate[]>>;
  target: LibraryModalTarget;
  requestConfirm: (dialog: {
    title: string;
    message: string;
    confirmLabel?: string;
    onConfirm: () => void;
  }) => void;
  onClose: () => void;
  addToast: (msg: string, type?: ToastMessage['type']) => void;
}) {
  const [modalTab, setModalTab] = useState<'categories' | 'rounds' | 'randomize' | 'import'>(
    () => target.initialTab || 'categories'
  );
  const [activeFolderId, setActiveFolderId] = useState(() => questionFolders[0]?.id || '');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newClue, setNewClue] = useState('');
  const [newAnswer, setNewAnswer] = useState('');
  const [newTags, setNewTags] = useState('');
  const [newClueMedia, setNewClueMedia] = useState<MediaAttachment>(NO_MEDIA);
  const [newAnswerMedia, setNewAnswerMedia] = useState<MediaAttachment>(NO_MEDIA);
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [formUploading, setFormUploading] = useState({ clue: false, answer: false });

  const [selectedRandomFolderIds, setSelectedRandomFolderIds] = useState<string[]>(() =>
    questionFolders.map((f) => f.id)
  );
  const [importTab, setImportTab] = useState<'jarchive' | 'csv' | 'json'>('jarchive');
  const [importRawText, setImportRawText] = useState('');
  const [importTargetMode, setImportTargetMode] = useState<'auto_category' | 'active_folder'>(
    'auto_category'
  );

  const activeFolder = questionFolders.find((f) => f.id === activeFolderId) || questionFolders[0];
  const targetStage = target.stageId
    ? decks.find((d) => d.id === target.deckId)?.stages.find((s) => s.id === target.stageId)
    : null;

  const filteredQuestions = (activeFolder?.questions || []).filter((q) => {
    if (!searchQuery.trim()) return true;
    const needle = searchQuery.toLowerCase();
    return (
      q.clue.toLowerCase().includes(needle) ||
      q.answer.toLowerCase().includes(needle) ||
      (q.tags || []).some((t) => t.toLowerCase().includes(needle))
    );
  });

  const mergeImportedQuestions = (parsedQuestions: QuestionItem[]) => {
    if (!parsedQuestions.length) {
      addToast('No valid questions detected. Check format and try again.', 'error');
      return;
    }

    setQuestionFolders((prev) => {
      const next = prev.map((f) => ({ ...f, questions: [...f.questions] }));

      if (importTargetMode === 'active_folder' && activeFolder) {
        const dest = next.find((f) => f.id === activeFolder.id);
        if (dest) {
          parsedQuestions.forEach((pq) => {
            dest.questions.push({ ...pq, id: uid('fq'), category: dest.name });
          });
        }
        return next;
      }

      parsedQuestions.forEach((pq) => {
        const catName = (pq.category || 'Imported Trivia').trim();
        let folder = next.find((f) => f.name.toLowerCase() === catName.toLowerCase());
        if (!folder) {
          folder = { id: uid('folder'), name: catName, questions: [] };
          next.push(folder);
        }
        folder.questions.push({ ...pq, id: uid('fq'), category: folder.name });
      });
      return next;
    });

    SoundFX.correct();
    addToast(`Imported ${parsedQuestions.length} question(s)!`, 'success');
    setImportRawText('');
    setModalTab('categories');
  };

  const handleRunTextImport = () => {
    const raw = importRawText.trim();
    if (!raw) {
      addToast('Paste J! Archive text, CSV rows, or JSON first.', 'warning');
      return;
    }
    const fallbackCat = activeFolder?.name || 'Imported Trivia';

    if (importTab === 'json') {
      try {
        const parsed = JSON.parse(raw);
        let list: QuestionItem[] = [];
        if (Array.isArray(parsed)) {
          parsed.forEach((item) => {
            if (Array.isArray(item.questions)) {
              item.questions.forEach((q: any) =>
                list.push(normalizeFolderQuestion(q, item.name || item.category || fallbackCat))
              );
            } else if (item.clue && item.answer) {
              list.push(normalizeFolderQuestion(item, item.category || fallbackCat));
            }
          });
        } else if (Array.isArray(parsed.questions)) {
          list = parsed.questions.map((q: any) =>
            normalizeFolderQuestion(q, parsed.name || parsed.category || fallbackCat)
          );
        } else if (parsed.clue && parsed.answer) {
          list = [normalizeFolderQuestion(parsed, parsed.category || fallbackCat)];
        }
        mergeImportedQuestions(list);
      } catch {
        addToast('Invalid JSON syntax.', 'error');
      }
      return;
    }

    if (importTab === 'csv') {
      mergeImportedQuestions(parseCSVQuestions(raw, fallbackCat));
      return;
    }

    mergeImportedQuestions(parseJArchiveText(raw, fallbackCat));
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = String(ev.target?.result || '');
      if (file.name.toLowerCase().endsWith('.csv')) {
        mergeImportedQuestions(parseCSVQuestions(content, activeFolder?.name || 'CSV Import'));
      } else {
        try {
          const parsed = JSON.parse(content);
          let list: QuestionItem[] = [];
          if (Array.isArray(parsed)) {
            parsed.forEach((item) => {
              if (Array.isArray(item.questions)) {
                item.questions.forEach((q: any) =>
                  list.push(normalizeFolderQuestion(q, item.name || item.category || 'Imported'))
                );
              } else if (item.clue && item.answer) {
                list.push(normalizeFolderQuestion(item, item.category || 'Imported'));
              }
            });
          } else if (Array.isArray(parsed.questions)) {
            list = parsed.questions.map((q: any) =>
              normalizeFolderQuestion(q, parsed.name || parsed.category || 'Imported')
            );
          }
          mergeImportedQuestions(list);
        } catch {
          addToast('Could not parse uploaded file.', 'error');
        }
      }
    };
    reader.readAsText(file);
  };

  const handleExportFoldersJSON = () => {
    const payload = questionFolders.map((f) => ({
      name: f.name,
      questions: f.questions.map((q) => normalizeFolderQuestion(q, f.name))
    }));
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'jeopardy_category_library.json';
    a.click();
    URL.revokeObjectURL(url);
    addToast('Exported Category Library JSON!', 'success');
  };

  const handleDownloadCSVTemplate = () => {
    const sampleCSV = [
      'category,clue,answer,tags',
      '"Survivor Reality TV","In Survivor: Pearl Islands, who lied about his grandmother passing away?","Johnny Fairplay","survivor;classic"',
      '"World Flags & Capitals","What is the capital city of Australia?","Canberra","capitals;geography"'
    ].join('\n');
    const blob = new Blob([sampleCSV], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'category_library_template.csv';
    a.click();
    URL.revokeObjectURL(url);
    addToast('Downloaded CSV template!', 'success');
  };

  const handleCreateFolder = () => {
    const clean = newFolderName.trim();
    if (!clean) return;
    const created: CategoryFolder = { id: uid('folder'), name: clean, questions: [] };
    setQuestionFolders((prev) => [...prev, created]);
    setActiveFolderId(created.id);
    setSelectedRandomFolderIds((prev) => [...prev, created.id]);
    setNewFolderName('');
    addToast(`Created "${clean}"!`, 'success');
  };

  const resetQuestionForm = () => {
    setNewClue('');
    setNewAnswer('');
    setNewTags('');
    setNewClueMedia(NO_MEDIA);
    setNewAnswerMedia(NO_MEDIA);
    setEditingQuestionId(null);
  };

  // An edit belongs to the category it was opened in; switching categories closes it.
  useEffect(() => {
    if (!editingQuestionId) return;
    resetQuestionForm();
    setShowAddForm(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFolderId]);

  const startEditingQuestion = (fq: QuestionItem) => {
    setNewClue(fq.clue);
    setNewAnswer(fq.answer);
    setNewTags((fq.tags || []).join(', '));
    setNewClueMedia(fq.clueMedia || NO_MEDIA);
    setNewAnswerMedia(fq.answerMedia || NO_MEDIA);
    setEditingQuestionId(fq.id);
    setShowAddForm(true);
  };

  const handleAddQuestionToFolder = () => {
    if (!activeFolder || !newClue.trim() || !newAnswer.trim()) {
      addToast('Enter both a question and an answer.', 'warning');
      return;
    }
    const qEntry = normalizeFolderQuestion(
      {
        id: editingQuestionId || undefined,
        category: activeFolder.name,
        clue: newClue.trim(),
        answer: newAnswer.trim(),
        tags: newTags,
        clueMedia: newClueMedia.url ? newClueMedia : NO_MEDIA,
        answerMedia: newAnswerMedia.url ? newAnswerMedia : NO_MEDIA
      },
      activeFolder.name
    );
    const isEdit = !!editingQuestionId;
    setQuestionFolders((prev) =>
      prev.map((f) =>
        f.id !== activeFolder.id
          ? f
          : {
              ...f,
              questions: isEdit
                ? f.questions.map((x) => (x.id === qEntry.id ? qEntry : x))
                : [...f.questions, qEntry]
            }
      )
    );
    resetQuestionForm();
    setShowAddForm(false);
    addToast(isEdit ? 'Question updated!' : `Added question to "${activeFolder.name}"!`, 'success');
  };

  const applyFolderToBoard = (folder: CategoryFolder, replaceCatId: string | null = null) => {
    if (!target.stageId) return;
    if (!folder.questions.length) {
      addToast('This category folder has no questions yet!', 'warning');
      return;
    }
    setDecks((prev) =>
      prev.map((d) =>
        d.id === target.deckId
          ? {
              ...d,
              stages: d.stages.map((s) => {
                if (s.id !== target.stageId || s.type !== 'board') return s;
                const numRows = s.data.categories[0]?.questions.length || 4;
                const basePtsList = Array.from({ length: numRows }).map(
                  (_, rIdx) => s.data.categories[0]?.questions[rIdx]?.points || (rIdx + 1) * 200
                );
                const chosenQs = Array.from({ length: numRows }).map((_, rIdx) => {
                  const src = folder.questions[rIdx % folder.questions.length];
                  return {
                    id: uid('q'),
                    points: basePtsList[rIdx],
                    clue: src.clue,
                    answer: src.answer,
                    dailyDouble: false,
                    mediaType: src.clueMedia?.type || 'none',
                    mediaUrl: src.clueMedia?.url || '',
                    answerMediaType: src.answerMedia?.type || 'none',
                    answerMediaUrl: src.answerMedia?.url || ''
                  };
                });
                const builtCat = {
                  id: replaceCatId || uid('cat'),
                  name: folder.name.replace(/^[^\w\s]+\s*/, ''),
                  questions: chosenQs
                };
                return {
                  ...s,
                  data: {
                    ...s.data,
                    categories: replaceCatId
                      ? s.data.categories.map((c) => (c.id === replaceCatId ? builtCat : c))
                      : [...s.data.categories, builtCat]
                  }
                };
              })
            }
          : d
      )
    );
    SoundFX.reveal();
    addToast(
      replaceCatId ? `Swapped column with "${folder.name}"!` : `Added "${folder.name}" to board!`,
      'success'
    );
    if (replaceCatId) onClose();
  };

  const insertSavedRoundToDeck = (roundItem: SavedRoundTemplate) => {
    const clone = JSON.parse(JSON.stringify(roundItem.data));
    clone.id = uid(roundItem.type === 'board' ? 'board' : 'sq');
    setDecks((prev) =>
      prev.map((d) =>
        d.id === target.deckId
          ? {
              ...d,
              stages: [
                ...d.stages,
                { id: uid('stage'), type: roundItem.type, data: clone } as any
              ]
            }
          : d
      )
    );
    SoundFX.reveal();
    addToast(`Added "${roundItem.name}" to deck!`, 'success');
    onClose();
  };

  const generateRandomBoardFromFolders = (mixMode: 'by_category' | 'grab_bag' = 'by_category') => {
    if (!target.stageId) return;
    const chosenFolders = questionFolders.filter(
      (f) => selectedRandomFolderIds.includes(f.id) && f.questions.length > 0
    );
    if (!chosenFolders.length) {
      addToast('Select at least one non-empty category folder first!', 'warning');
      return;
    }

    setDecks((prev) =>
      prev.map((d) =>
        d.id === target.deckId
          ? {
              ...d,
              stages: d.stages.map((s) => {
                if (s.id !== target.stageId || s.type !== 'board') return s;
                const numCats = s.data.categories.length || 4;
                const numRows = s.data.categories[0]?.questions.length || 4;
                const basePtsList = Array.from({ length: numRows }).map(
                  (_, rIdx) => s.data.categories[0]?.questions[rIdx]?.points || (rIdx + 1) * 200
                );

                const mapSrcToTile = (src: QuestionItem, pts: number) => ({
                  id: uid('q'),
                  points: pts,
                  clue: src.clue,
                  answer: src.answer,
                  dailyDouble: false,
                  mediaType: src.clueMedia?.type || 'none',
                  mediaUrl: src.clueMedia?.url || '',
                  answerMediaType: src.answerMedia?.type || 'none',
                  answerMediaUrl: src.answerMedia?.url || ''
                });

                if (mixMode === 'by_category') {
                  const shuffledFolders = [...chosenFolders].sort(() => Math.random() - 0.5);
                  const newCats = Array.from({ length: numCats }).map((_, cIdx) => {
                    const folder = shuffledFolders[cIdx % shuffledFolders.length];
                    const shuffledQs = [...folder.questions].sort(() => Math.random() - 0.5);
                    return {
                      id: uid('cat'),
                      name: folder.name.replace(/^[^\w\s]+\s*/, ''),
                      questions: Array.from({ length: numRows }).map((__, rIdx) =>
                        mapSrcToTile(shuffledQs[rIdx % shuffledQs.length], basePtsList[rIdx])
                      )
                    };
                  });
                  return { ...s, data: { ...s.data, categories: newCats } };
                } else {
                  const allPool = chosenFolders.flatMap((f) => f.questions);
                  const shuffledAll = [...allPool].sort(() => Math.random() - 0.5);
                  let cursor = 0;
                  const newCats = Array.from({ length: numCats }).map((_, cIdx) => ({
                    id: uid('cat'),
                    name: `Mystery Mix #${cIdx + 1}`,
                    questions: Array.from({ length: numRows }).map((__, rIdx) => {
                      const src = shuffledAll[cursor % shuffledAll.length];
                      cursor++;
                      return mapSrcToTile(src, basePtsList[rIdx]);
                    })
                  }));
                  return { ...s, data: { ...s.data, categories: newCats } };
                }
              })
            }
          : d
      )
    );
    SoundFX.powerClash();
    addToast('🎲 Board randomized from library!', 'success');
    onClose();
  };

  const applyRandomSingleQuestion = () => {
    if (!target.stageId) return;
    const pool = questionFolders
      .filter((f) => selectedRandomFolderIds.includes(f.id))
      .flatMap((f) => f.questions.map((q) => ({ ...q, folderName: f.name })));
    if (!pool.length) {
      addToast('Select at least one category with questions!', 'warning');
      return;
    }
    const pick = pool[Math.floor(Math.random() * pool.length)];
    setDecks((prev) =>
      prev.map((d) =>
        d.id === target.deckId
          ? {
              ...d,
              stages: d.stages.map((s) =>
                s.id === target.stageId && s.type === 'single'
                  ? {
                      ...s,
                      data: {
                        ...s.data,
                        title: pick.folderName.replace(/^[^\w\s]+\s*/, ''),
                        clue: pick.clue,
                        answer: pick.answer,
                        mediaType: pick.clueMedia?.type || 'none',
                        mediaUrl: pick.clueMedia?.url || '',
                        answerMediaType: pick.answerMedia?.type || 'none',
                        answerMediaUrl: pick.answerMedia?.url || ''
                      }
                    }
                  : s
              )
            }
          : d
      )
    );
    SoundFX.reveal();
    addToast(`Loaded random question from "${pick.folderName}"!`, 'success');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-700/80 rounded-3xl shadow-2xl w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden animate-pop">
        <div className="px-6 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="font-black text-lg text-white">
              {target.catId ? '⇄ Swap Column Category' : '📚 Trivia Library'}
            </h3>
            <div className="flex flex-wrap items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
              <button
                onClick={() => setModalTab('categories')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                  modalTab === 'categories'
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                📁 Categories ({questionFolders.length})
              </button>
              <button
                onClick={() => setModalTab('rounds')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                  modalTab === 'rounds'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                🟦 Saved Rounds ({savedRounds.length})
              </button>
              {targetStage && (
                <button
                  onClick={() => setModalTab('randomize')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                    modalTab === 'randomize'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  🎲 Randomize
                </button>
              )}
              <button
                onClick={() => setModalTab('import')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                  modalTab === 'import'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                ⬆ Import / Export
              </button>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold flex items-center justify-center"
          >
            ✕
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1">
          {modalTab === 'categories' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="space-y-3">
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleCreateFolder()}
                    placeholder="New category..."
                    className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                  />
                  <button
                    onClick={handleCreateFolder}
                    className="px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black"
                  >
                    +
                  </button>
                </div>

                <div className="space-y-1.5 max-h-[52vh] overflow-y-auto pr-1">
                  {questionFolders.map((f) => {
                    const isSelected = activeFolder?.id === f.id;
                    return (
                      <div
                        key={f.id}
                        onClick={() => {
                          setActiveFolderId(f.id);
                          setSearchQuery('');
                        }}
                        className={`px-3.5 py-2.5 rounded-xl border cursor-pointer flex items-center justify-between gap-2 transition ${
                          isSelected
                            ? 'bg-amber-500/15 border-amber-400/60 text-white'
                            : 'bg-slate-950/80 border-slate-800/90 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold truncate">{f.name}</div>
                          <div className="text-[11px] text-slate-500">{f.questions.length} Qs</div>
                        </div>
                        {questionFolders.length > 1 && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              requestConfirm({
                                title: 'Delete Saved Category?',
                                message: `Delete "${f.name}" and its ${f.questions.length} question(s) from your Trivia Library?`,
                                confirmLabel: 'Delete Category',
                                onConfirm: () => {
                                  setQuestionFolders((prev) => prev.filter((x) => x.id !== f.id));
                                  addToast(`Deleted category "${f.name}".`, 'info');
                                }
                              });
                            }}
                            className="text-slate-600 hover:text-rose-400 text-xs px-1"
                            title="Delete Category"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="md:col-span-2 space-y-3">
                {activeFolder ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <input
                        type="text"
                        value={activeFolder.name}
                        onChange={(e) =>
                          setQuestionFolders((prev) =>
                            prev.map((f) =>
                              f.id === activeFolder.id
                                ? {
                                    ...f,
                                    name: e.target.value,
                                    questions: f.questions.map((q) => ({
                                      ...q,
                                      category: e.target.value
                                    }))
                                  }
                                : f
                            )
                          )
                        }
                        className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-sm font-black text-amber-300 flex-1 min-w-[160px]"
                      />

                      <div className="flex items-center gap-2">
                        {targetStage?.type === 'board' && (
                          <button
                            onClick={() => applyFolderToBoard(activeFolder, target.catId || null)}
                            className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold"
                          >
                            {target.catId ? '⇄ Swap Into Column' : '+ Add as Column'}
                          </button>
                        )}
                        <button
                          onClick={() => {
                            resetQuestionForm();
                            setShowAddForm((prev) => !prev);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black"
                        >
                          {showAddForm ? 'Cancel' : '+ Add Question'}
                        </button>
                      </div>
                    </div>

                    {showAddForm && (
                      <div className="bg-slate-950 border border-emerald-500/40 rounded-2xl p-3.5 space-y-2.5 animate-pop">
                        {editingQuestionId && (
                          <div className="text-[11px] font-bold text-emerald-300">✏️ Editing question</div>
                        )}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={newClue}
                            onChange={(e) => setNewClue(e.target.value)}
                            placeholder="Clue / Question..."
                            className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                          />
                          <input
                            type="text"
                            value={newAnswer}
                            onChange={(e) => setNewAnswer(e.target.value)}
                            placeholder="Answer..."
                            className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-emerald-300"
                          />
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          <MediaField
                            compact
                            label="Question Media"
                            type={newClueMedia.type}
                            url={newClueMedia.url}
                            onChange={(type, url) => setNewClueMedia({ type, url })}
                            onUploadingChange={(busy) => setFormUploading((prev) => ({ ...prev, clue: busy }))}
                            addToast={addToast}
                          />
                          <MediaField
                            compact
                            label="Answer Media"
                            accent="text-emerald-400"
                            type={newAnswerMedia.type}
                            url={newAnswerMedia.url}
                            onChange={(type, url) => setNewAnswerMedia({ type, url })}
                            onUploadingChange={(busy) => setFormUploading((prev) => ({ ...prev, answer: busy }))}
                            addToast={addToast}
                          />
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={newTags}
                            onChange={(e) => setNewTags(e.target.value)}
                            placeholder="Optional tags (comma-separated)..."
                            className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-slate-300"
                          />
                          <button
                            onClick={handleAddQuestionToFolder}
                            disabled={formUploading.clue || formUploading.answer}
                            className="px-4 py-1.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-black disabled:opacity-50 disabled:cursor-wait"
                          >
                            {formUploading.clue || formUploading.answer
                              ? 'Uploading…'
                              : editingQuestionId
                              ? 'Save Changes'
                              : 'Save'}
                          </button>
                        </div>
                      </div>
                    )}

                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={`Search ${activeFolder.questions.length} questions in "${activeFolder.name}"...`}
                      className="w-full bg-slate-950/70 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-slate-600"
                    />

                    <div className="space-y-2 max-h-[44vh] overflow-y-auto pr-1">
                      {filteredQuestions.length === 0 ? (
                        <p className="text-xs text-slate-500 text-center py-8">
                          No questions found. Click "+ Add Question" or use the Import tab.
                        </p>
                      ) : (
                        filteredQuestions.map((fq, idx) => (
                          <div
                            key={fq.id}
                            className="bg-slate-950/90 border border-slate-800/90 rounded-xl px-3.5 py-2.5 flex items-start justify-between gap-3"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="text-xs font-bold text-white leading-snug">
                                <span className="text-slate-500 mr-1.5">{idx + 1}.</span>
                                {fq.clue}
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[11px] text-emerald-400 font-semibold">
                                  ✓ {fq.answer}
                                </span>
                                {fq.clueMedia?.type && fq.clueMedia.type !== 'none' && fq.clueMedia.url && (
                                  <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300 text-[10px]">
                                    {fq.clueMedia.type === 'image' ? '🖼️' : fq.clueMedia.type === 'audio' ? '🔊' : '🎬'} clue
                                  </span>
                                )}
                                {fq.answerMedia?.type && fq.answerMedia.type !== 'none' && fq.answerMedia.url && (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px]">
                                    {fq.answerMedia.type === 'image' ? '🖼️' : fq.answerMedia.type === 'audio' ? '🔊' : '🎬'} answer
                                  </span>
                                )}
                                {(fq.tags || []).map((tag, tIdx) => (
                                  <span
                                    key={tIdx}
                                    className="px-1.5 py-0.5 rounded bg-slate-900 text-slate-400 text-[10px]"
                                  >
                                    #{tag}
                                  </span>
                                ))}
                              </div>
                            </div>
                            <button
                              onClick={() => startEditingQuestion(fq)}
                              className="text-slate-500 hover:text-amber-300 text-xs shrink-0 ml-auto"
                              title="Edit question & media"
                            >
                              ✏️
                            </button>
                            <button
                              onClick={() =>
                                requestConfirm({
                                  title: 'Delete Question?',
                                  message: `Remove "${fq.clue}" from "${activeFolder.name}"?`,
                                  confirmLabel: 'Delete Question',
                                  onConfirm: () => {
                                    setQuestionFolders((prev) =>
                                      prev.map((f) =>
                                        f.id === activeFolder.id
                                          ? {
                                              ...f,
                                              questions: f.questions.filter((x) => x.id !== fq.id)
                                            }
                                          : f
                                      )
                                    );
                                    addToast('Question removed from category.', 'info');
                                  }
                                })
                              }
                              className="text-slate-600 hover:text-rose-400 text-xs shrink-0"
                            >
                              ✕
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-slate-500">
                    Create a category on the left to get started.
                  </p>
                )}
              </div>
            </div>
          )}

          {modalTab === 'rounds' && (
            <div className="max-w-2xl mx-auto space-y-3">
              {savedRounds.length === 0 ? (
                <div className="text-center py-12 space-y-2">
                  <div className="text-3xl">🟦</div>
                  <p className="text-sm font-bold text-slate-300">No Saved Rounds Yet</p>
                  <p className="text-xs text-slate-500">
                    Click <strong>💾 Save Round</strong> on any round in Deck Studio to store reusable boards or Final Wager stages here.
                  </p>
                </div>
              ) : (
                savedRounds.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 bg-slate-950 border border-slate-800 rounded-2xl p-4"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                            item.type === 'board'
                              ? 'bg-blue-500/20 text-blue-300'
                              : (item.data as any)?.isFinalWager
                              ? 'bg-purple-500/20 text-purple-300'
                              : 'bg-amber-500/20 text-amber-300'
                          }`}
                        >
                          {item.type === 'board'
                            ? 'Board'
                            : (item.data as any)?.isFinalWager
                            ? 'Final Wager'
                            : 'Single Q'}
                        </span>
                        <span className="text-sm font-bold text-white truncate">{item.name}</span>
                      </div>
                      <p className="text-xs text-slate-400 mt-1 truncate">
                        {item.type === 'board'
                          ? `${(item.data as any).categories.length} Categories • ${
                              (item.data as any).categories[0]?.questions.length || 0
                            } Rows`
                          : (item.data as any).clue}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => insertSavedRoundToDeck(item)}
                        className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black"
                      >
                        + Add to Deck
                      </button>
                      <button
                        onClick={() =>
                          requestConfirm({
                            title: 'Delete Saved Round?',
                            message: `Remove "${item.name}" from your Saved Rounds library?`,
                            confirmLabel: 'Delete Saved Round',
                            onConfirm: () => {
                              setSavedRounds((prev) => prev.filter((x) => x.id !== item.id));
                              addToast(`Deleted "${item.name}".`, 'info');
                            }
                          })
                        }
                        className="px-2.5 py-2 rounded-xl bg-slate-900 hover:bg-rose-950 text-slate-400 hover:text-rose-300 text-xs font-bold"
                        title="Delete Saved Round"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {modalTab === 'randomize' && targetStage && (
            <div className="max-w-xl mx-auto space-y-5 py-2">
              <div className="text-center space-y-1">
                <h4 className="text-lg font-black text-white">🎲 Populate Stage from Library</h4>
                <p className="text-xs text-slate-400">
                  Choose which categories to pull from, then generate your round.
                </p>
              </div>

              <div className="flex flex-wrap justify-center gap-2">
                {questionFolders.map((f) => {
                  const checked = selectedRandomFolderIds.includes(f.id);
                  return (
                    <button
                      key={f.id}
                      onClick={() =>
                        setSelectedRandomFolderIds((prev) =>
                          prev.includes(f.id) ? prev.filter((id) => id !== f.id) : [...prev, f.id]
                        )
                      }
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                        checked
                          ? 'bg-indigo-600 border-indigo-400 text-white'
                          : 'bg-slate-950 border-slate-800 text-slate-400'
                      }`}
                    >
                      {checked ? '✓ ' : ''}
                      {f.name} ({f.questions.length})
                    </button>
                  );
                })}
              </div>

              {targetStage.type === 'board' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  <button
                    onClick={() => generateRandomBoardFromFolders('by_category')}
                    className="p-4 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-left space-y-1 transition shadow"
                  >
                    <div className="text-sm font-black">🗂️ By Category Folders</div>
                    <div className="text-[11px] font-semibold opacity-80">
                      Each column keeps its category title & questions.
                    </div>
                  </button>
                  <button
                    onClick={() => generateRandomBoardFromFolders('grab_bag')}
                    className="p-4 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white text-left space-y-1 transition shadow"
                  >
                    <div className="text-sm font-black">🎲 Random Grab-Bag</div>
                    <div className="text-[11px] opacity-85">
                      Mixes random questions across all selected categories.
                    </div>
                  </button>
                </div>
              ) : (
                <button
                  onClick={applyRandomSingleQuestion}
                  className="w-full py-3.5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-black shadow"
                >
                  🎲 Pick 1 Random Question & Category
                </button>
              )}
            </div>
          )}

          {modalTab === 'import' && (
            <div className="max-w-2xl mx-auto space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {[
                    { id: 'jarchive' as const, label: '📋 J! Archive' },
                    { id: 'csv' as const, label: '📊 CSV' },
                    { id: 'json' as const, label: '{ } JSON' }
                  ].map((t) => (
                    <button
                      key={t.id}
                      onClick={() => setImportTab(t.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                        importTab === t.id
                          ? 'bg-indigo-600 border-indigo-400 text-white'
                          : 'bg-slate-950 border-slate-800 text-slate-400'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <label className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer">
                    ⬆ Upload File
                    <input
                      type="file"
                      accept=".csv,.json,.txt"
                      onChange={handleImportFile}
                      className="hidden"
                    />
                  </label>
                  <button
                    onClick={handleDownloadCSVTemplate}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold"
                  >
                    ⬇ CSV Template
                  </button>
                  <button
                    onClick={handleExportFoldersJSON}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold"
                  >
                    ⬇ Export JSON
                  </button>
                </div>
              </div>

              <div className="relative">
                <select
                  value={importTargetMode}
                  onChange={(e) => setImportTargetMode(e.target.value as any)}
                  className="appearance-none w-full bg-slate-950 border border-slate-800 rounded-xl pl-3 pr-9 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  <option value="auto_category">Group Automatically by Category</option>
                  <option value="active_folder">
                    Put All Into "{activeFolder?.name || 'Selected Category'}"
                  </option>
                </select>
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs">
                  ▾
                </span>
              </div>

              <textarea
                rows={6}
                value={importRawText}
                onChange={(e) => setImportRawText(e.target.value)}
                placeholder={
                  importTab === 'jarchive'
                    ? 'Paste J! Archive game text (Ctrl+A, Ctrl+C) or Category | Clue | Answer lines...'
                    : importTab === 'csv'
                    ? 'category,clue,answer,tags\n"World Capitals","What is the capital of Canada?","Ottawa","geography"'
                    : '[{"category": "Survivor", "clue": "...", "answer": "...", "tags": []}]'
                }
                className="w-full bg-slate-950 border border-slate-800 rounded-2xl p-3.5 text-xs font-mono text-white focus:outline-none focus:border-indigo-400"
              />

              <button
                onClick={handleRunTextImport}
                className="w-full py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black shadow"
              >
                ✓ Import Questions into Library
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
