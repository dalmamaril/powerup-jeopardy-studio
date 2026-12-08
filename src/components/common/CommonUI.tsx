import React from 'react';
import { SoundFX } from '../../engine/soundFX';
import type { MediaType, ToastMessage } from '../../types/trivia';

export function ToastList({ toasts }: { toasts: ToastMessage[] }) {
  if (!toasts.length) return null;
  const colors: Record<ToastMessage['type'], string> = {
    info: 'bg-slate-900 border-slate-700 text-slate-100',
    success: 'bg-emerald-950/95 border-emerald-500/60 text-emerald-200',
    warning: 'bg-amber-950/95 border-amber-500/60 text-amber-200',
    error: 'bg-rose-950/95 border-rose-500/60 text-rose-200'
  };
  return (
    <div className="fixed top-4 right-4 z-[100] flex flex-col gap-2 max-w-sm pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto px-4 py-3 rounded-2xl border shadow-xl text-xs font-bold animate-pop ${
            colors[t.type] || colors.info
          }`}
        >
          {t.message}
        </div>
      ))}
    </div>
  );
}

function extractYouTubeId(url: string): string | null {
  if (!url) return null;
  const match = url.match(
    /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([a-zA-Z0-9_-]{11})/
  );
  return match ? match[1] : null;
}

export function MediaRenderer({ type, url }: { type: MediaType; url: string }) {
  if (!type || type === 'none' || !url) return null;

  if (type === 'image') {
    return (
      <div className="my-4 flex justify-center">
        <img
          src={url}
          alt="Clue Media"
          onError={(e) => {
            e.currentTarget.src = 'https://placehold.co/600x340/1e293b/94a3b8?text=Image+Preview';
          }}
          className="max-h-72 w-auto rounded-xl border border-slate-700 shadow-lg object-contain"
        />
      </div>
    );
  }

  if (type === 'video') {
    const ytId = extractYouTubeId(url);
    if (ytId) {
      return (
        <div className="my-4 aspect-video max-w-xl mx-auto rounded-xl overflow-hidden border border-slate-700 shadow-lg">
          <iframe
            className="w-full h-full"
            src={`https://www.youtube.com/embed/${ytId}`}
            title="Video Clue"
            frameBorder="0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>
      );
    }
    return (
      <div className="my-4 flex justify-center">
        <video
          src={url}
          controls
          className="max-h-72 w-full max-w-xl rounded-xl border border-slate-700 shadow-lg"
        />
      </div>
    );
  }

  if (type === 'audio') {
    return (
      <div className="my-4 max-w-md mx-auto bg-slate-800/90 p-3 rounded-xl border border-slate-700 flex items-center gap-3">
        <span className="text-2xl">🎵</span>
        <audio src={url} controls className="w-full h-9" />
      </div>
    );
  }

  return null;
}

export function ConfirmDeleteModal({
  title,
  message,
  confirmLabel = 'Delete',
  onConfirm,
  onCancel
}: {
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-4">
      <div className="bg-slate-900 border border-rose-500/40 rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4 animate-pop">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 className="font-black text-base text-white flex items-center gap-2">
            <span className="text-rose-400">⚠️</span>
            <span>{title || 'Confirm Deletion'}</span>
          </h3>
          <button onClick={onCancel} className="text-slate-400 hover:text-white font-bold">
            ✕
          </button>
        </div>
        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{message}</p>
        <div className="flex justify-end gap-2 pt-2">
          <button
            onClick={onCancel}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition"
          >
            Cancel
          </button>
          <button
            onClick={() => {
              SoundFX.click();
              onConfirm();
            }}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black shadow transition"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
