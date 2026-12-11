import React, { useState } from 'react';
import { uid } from '../../constants/powers';
import { normalizeFolderQuestion } from '../../engine/importers';
import { SoundFX } from '../../engine/soundFX';
import { MediaField } from './MediaField';
import type { CategoryFolder, GameDeck, ToastMessage } from '../../types/trivia';

export function TileEditorModal({
  decks,
  setDecks,
  questionFolders,
  setQuestionFolders,
  target,
  onClose,
  addToast
}: {
  decks: GameDeck[];
  setDecks: React.Dispatch<React.SetStateAction<GameDeck[]>>;
  questionFolders: CategoryFolder[];
  setQuestionFolders: React.Dispatch<React.SetStateAction<CategoryFolder[]>>;
  target: { deckId: string; stageId: string; catId: string; qId: string };
  onClose: () => void;
  addToast: (msg: string, type?: ToastMessage['type']) => void;
}) {
  const stage = decks
    .find((d) => d.id === target.deckId)
    ?.stages.find((s) => s.id === target.stageId);
  const catObj =
    stage?.type === 'board' ? stage.data.categories.find((c) => c.id === target.catId) : null;
  const q = catObj?.questions.find((x) => x.id === target.qId);

  const [form, setForm] = useState(() => (q ? { ...q } : null));
  const [selectedFolderId, setSelectedFolderId] = useState(() => questionFolders[0]?.id || '');
  const [uploading, setUploading] = useState({ clue: false, answer: false });
  if (!q || !form) return null;

  const pullRandomFromFolder = (folderId: string) => {
    const pool =
      folderId === 'ALL'
        ? questionFolders.flatMap((f) => f.questions)
        : questionFolders.find((f) => f.id === folderId)?.questions || [];
    if (!pool.length) {
      addToast('No questions in that folder yet!', 'warning');
      return;
    }
    const pick = pool[Math.floor(Math.random() * pool.length)];
    SoundFX.spin();
    setForm((prev) =>
      prev
        ? {
            ...prev,
            clue: pick.clue,
            answer: pick.answer,
            mediaType: pick.clueMedia?.type || 'none',
            mediaUrl: pick.clueMedia?.url || '',
            answerMediaType: pick.answerMedia?.type || 'none',
            answerMediaUrl: pick.answerMedia?.url || ''
          }
        : null
    );
    addToast('Pulled random question from folder!', 'success');
  };

  const saveQuestionToFolder = () => {
    const folderName = catObj?.name?.trim() || 'General Trivia';
    const existing = questionFolders.find((f) => f.name.toLowerCase() === folderName.toLowerCase());
    const entry = normalizeFolderQuestion(
      {
        category: folderName,
        clue: form.clue,
        answer: form.answer,
        tags: [],
        clueMedia: { type: form.mediaType || 'none', url: form.mediaUrl || '' },
        answerMedia: { type: form.answerMediaType || 'none', url: form.answerMediaUrl || '' }
      },
      folderName
    );
    if (existing) {
      setQuestionFolders((prev) =>
        prev.map((f) =>
          f.id === existing.id ? { ...f, questions: [...f.questions, entry] } : f
        )
      );
      addToast(`Saved question to "${existing.name}" folder!`, 'success');
    } else {
      setQuestionFolders((prev) => [
        ...prev,
        { id: uid('folder'), name: folderName, questions: [entry] }
      ]);
      addToast(`Created "${folderName}" folder & saved question!`, 'success');
    }
  };

  const handleSave = () => {
    setDecks((prev) =>
      prev.map((d) =>
        d.id === target.deckId
          ? {
              ...d,
              stages: d.stages.map((s) =>
                s.id === target.stageId && s.type === 'board'
                  ? {
                      ...s,
                      data: {
                        ...s.data,
                        categories: s.data.categories.map((c) =>
                          c.id === target.catId
                            ? {
                                ...c,
                                questions: c.questions.map((x) =>
                                  x.id === target.qId ? { ...form } : x
                                )
                              }
                            : c
                        )
                      }
                    }
                  : s
              )
            }
          : d
      )
    );
    addToast('Clue updated!', 'success');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-4 animate-pop">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 className="font-black text-lg text-white">✏️ Edit Clue & Multimedia</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-white font-bold">
            ✕
          </button>
        </div>

        <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <span className="text-xs font-bold text-amber-300 shrink-0">📁 Folder Pull:</span>
            <div className="relative flex-1 min-w-0">
              <select
                value={selectedFolderId}
                onChange={(e) => setSelectedFolderId(e.target.value)}
                className="appearance-none w-full min-w-0 bg-slate-950 border border-slate-700 rounded-lg pl-2.5 pr-8 py-1.5 text-xs font-semibold text-white truncate cursor-pointer"
              >
                <option value="ALL">🎲 All Folders (Random Mix)</option>
                {questionFolders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({f.questions.length})
                  </option>
                ))}
              </select>
              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-[11px]">
                ▾
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              onClick={() => pullRandomFromFolder(selectedFolderId)}
              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black whitespace-nowrap"
            >
              🎲 Pull Random Q
            </button>
            <button
              onClick={saveQuestionToFolder}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-bold whitespace-nowrap"
              title="Save this question into its category folder"
            >
              💾 Save to Folder
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-bold text-slate-400 block mb-1">Point Value</label>
            <input
              type="number"
              step={50}
              value={form.points}
              onChange={(e) => setForm({ ...form, points: Number(e.target.value) || 0 })}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm font-bold text-amber-400"
            />
          </div>
          <div className="flex items-end">
            <label className="flex items-center gap-2 bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 w-full cursor-pointer">
              <input
                type="checkbox"
                checked={!!form.dailyDouble}
                onChange={(e) => setForm({ ...form, dailyDouble: e.target.checked })}
                className="accent-amber-500 w-4 h-4"
              />
              <span className="text-xs font-bold text-amber-300">Daily Double Tile</span>
            </label>
          </div>
        </div>

        <div>
          <label className="text-xs font-bold text-slate-400 block mb-1">Question Prompt</label>
          <textarea
            rows={3}
            value={form.clue}
            onChange={(e) => setForm({ ...form, clue: e.target.value })}
            className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
          />
        </div>

        <MediaField
          label="Question Media (shown with the clue)"
          type={form.mediaType || 'none'}
          url={form.mediaUrl || ''}
          onChange={(mediaType, mediaUrl) => setForm((prev) => (prev ? { ...prev, mediaType, mediaUrl } : prev))}
          onUploadingChange={(busy) => setUploading((prev) => ({ ...prev, clue: busy }))}
          addToast={addToast}
        />

        <div>
          <label className="text-xs font-bold text-emerald-400 block mb-1">Correct Answer</label>
          <input
            type="text"
            value={form.answer}
            onChange={(e) => setForm({ ...form, answer: e.target.value })}
            className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm font-semibold text-emerald-300"
          />
        </div>

        <MediaField
          label="Answer Media (shown on reveal)"
          accent="text-emerald-400"
          type={form.answerMediaType || 'none'}
          url={form.answerMediaUrl || ''}
          onChange={(answerMediaType, answerMediaUrl) =>
            setForm((prev) => (prev ? { ...prev, answerMediaType, answerMediaUrl } : prev))
          }
          onUploadingChange={(busy) => setUploading((prev) => ({ ...prev, answer: busy }))}
          addToast={addToast}
        />

        <div className="flex justify-end gap-2 pt-2">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={uploading.clue || uploading.answer}
            className="px-5 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-black disabled:opacity-50 disabled:cursor-wait"
          >
            {uploading.clue || uploading.answer ? 'Uploading…' : 'Save Clue'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function SingleEditorModal({
  decks,
  setDecks,
  questionFolders,
  setQuestionFolders,
  target,
  onClose,
  addToast
}: {
  decks: GameDeck[];
  setDecks: React.Dispatch<React.SetStateAction<GameDeck[]>>;
  questionFolders: CategoryFolder[];
  setQuestionFolders: React.Dispatch<React.SetStateAction<CategoryFolder[]>>;
  target: { deckId: string; stageId: string };
  onClose: () => void;
  addToast: (msg: string, type?: ToastMessage['type']) => void;
}) {
  const stage = decks
    .find((d) => d.id === target.deckId)
    ?.stages.find((s) => s.id === target.stageId);
  const sq = stage?.type === 'single' ? stage.data : null;
  const [form, setForm] = useState(() => (sq ? { ...sq } : null));
  const [selectedFolderId, setSelectedFolderId] = useState(() => questionFolders[0]?.id || '');
  const [uploading, setUploading] = useState({ clue: false, answer: false });

  if (!sq || !form) return null;

  const pullRandomFromLibrary = (folderId: string) => {
    const pool =
      folderId === 'ALL'
        ? questionFolders.flatMap((f) => f.questions.map((q) => ({ ...q, folderName: f.name })))
        : (questionFolders.find((f) => f.id === folderId)?.questions || []).map((q) => ({
            ...q,
            folderName: questionFolders.find((f) => f.id === folderId)?.name || form.title
          }));
    if (!pool.length) {
      addToast('No questions in that category yet!', 'warning');
      return;
    }
    const pick = pool[Math.floor(Math.random() * pool.length)];
    SoundFX.spin();
    setForm((prev) =>
      prev
        ? {
            ...prev,
            title: pick.folderName.replace(/^[^\w\s]+\s*/, ''),
            clue: pick.clue,
            answer: pick.answer,
            mediaType: pick.clueMedia?.type || 'none',
            mediaUrl: pick.clueMedia?.url || '',
            answerMediaType: pick.answerMedia?.type || 'none',
            answerMediaUrl: pick.answerMedia?.url || ''
          }
        : null
    );
    addToast('Pulled random question from Library!', 'success');
  };

  const saveToLibrary = () => {
    const catName = form.title?.trim() || 'Bonus Questions';
    const existing = questionFolders.find((f) => f.name.toLowerCase() === catName.toLowerCase());
    const entry = normalizeFolderQuestion(
      {
        category: catName,
        clue: form.clue,
        answer: form.answer,
        tags: [],
        clueMedia: { type: form.mediaType || 'none', url: form.mediaUrl || '' },
        answerMedia: { type: form.answerMediaType || 'none', url: form.answerMediaUrl || '' }
      },
      catName
    );
    if (existing) {
      setQuestionFolders((prev) =>
        prev.map((f) =>
          f.id === existing.id ? { ...f, questions: [...f.questions, entry] } : f
        )
      );
      addToast(`Saved question to "${existing.name}"!`, 'success');
    } else {
      setQuestionFolders((prev) => [
        ...prev,
        { id: uid('folder'), name: catName, questions: [entry] }
      ]);
      addToast(`Created "${catName}" & saved question!`, 'success');
    }
  };

  const handleSave = () => {
    setDecks((prev) =>
      prev.map((d) =>
        d.id === target.deckId
          ? {
              ...d,
              stages: d.stages.map((s) =>
                s.id === target.stageId && s.type === 'single' ? { ...s, data: { ...form } } : s
              )
            }
          : d
      )
    );
    addToast('Stage updated!', 'success');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-4 animate-pop">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 className="font-black text-lg text-white">✏️ Edit Question Stage</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-white font-bold">
            ✕
          </button>
        </div>

        <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <span className="text-xs font-bold text-amber-300 shrink-0">📚 Library:</span>
            <div className="relative flex-1 min-w-0">
              <select
                value={selectedFolderId}
                onChange={(e) => setSelectedFolderId(e.target.value)}
                className="appearance-none w-full min-w-0 bg-slate-950 border border-slate-700 rounded-lg pl-2.5 pr-8 py-1.5 text-xs font-semibold text-white truncate cursor-pointer"
              >
                <option value="ALL">🎲 All Categories</option>
                {questionFolders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({f.questions.length})
                  </option>
                ))}
              </select>
              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-[11px]">
                ▾
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              onClick={() => pullRandomFromLibrary(selectedFolderId)}
              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black whitespace-nowrap"
            >
              🎲 Pull Random Q
            </button>
            <button
              onClick={saveToLibrary}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-bold whitespace-nowrap"
            >
              💾 Save to Library
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="text-xs font-bold text-slate-400 block mb-1">Category / Title</label>
            <input
              type="text"
              value={form.title || ''}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm font-bold text-white"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-400 block mb-1">Points</label>
            <input
              type="number"
              step={100}
              disabled={!!form.isFinalWager}
              value={form.points}
              onChange={(e) => setForm({ ...form, points: Number(e.target.value) || 0 })}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm font-bold text-amber-400 disabled:opacity-40"
            />
          </div>
          <div className="flex items-end">
            <label className="flex items-center gap-2 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 w-full cursor-pointer">
              <input
                type="checkbox"
                checked={!!form.isFinalWager}
                onChange={(e) => setForm({ ...form, isFinalWager: e.target.checked })}
                className="accent-purple-500 w-4 h-4"
              />
              <span className="text-xs font-bold text-purple-300">🏆 Final Wager</span>
            </label>
          </div>
        </div>

        <div>
          <label className="text-xs font-bold text-slate-400 block mb-1">Question Prompt</label>
          <textarea
            rows={3}
            value={form.clue}
            onChange={(e) => setForm({ ...form, clue: e.target.value })}
            className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
          />
        </div>

        <MediaField
          label="Question Media (shown with the clue)"
          type={form.mediaType || 'none'}
          url={form.mediaUrl || ''}
          onChange={(mediaType, mediaUrl) => setForm((prev) => (prev ? { ...prev, mediaType, mediaUrl } : prev))}
          onUploadingChange={(busy) => setUploading((prev) => ({ ...prev, clue: busy }))}
          addToast={addToast}
        />

        <div>
          <label className="text-xs font-bold text-emerald-400 block mb-1">Correct Answer</label>
          <input
            type="text"
            value={form.answer}
            onChange={(e) => setForm({ ...form, answer: e.target.value })}
            className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm font-semibold text-emerald-300"
          />
        </div>

        <MediaField
          label="Answer Media (shown on reveal)"
          accent="text-emerald-400"
          type={form.answerMediaType || 'none'}
          url={form.answerMediaUrl || ''}
          onChange={(answerMediaType, answerMediaUrl) =>
            setForm((prev) => (prev ? { ...prev, answerMediaType, answerMediaUrl } : prev))
          }
          onUploadingChange={(busy) => setUploading((prev) => ({ ...prev, answer: busy }))}
          addToast={addToast}
        />

        <div className="flex justify-end gap-2 pt-2">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={uploading.clue || uploading.answer}
            className="px-5 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-black disabled:opacity-50 disabled:cursor-wait"
          >
            {uploading.clue || uploading.answer ? 'Uploading…' : 'Save Question'}
          </button>
        </div>
      </div>
    </div>
  );
}
