import React, { useEffect, useRef, useState } from 'react';
import { MediaRenderer } from '../common/CommonUI';
import { mediaTypeFromMime, mediaUploadEnabled, uploadMediaFile } from '../../data/mediaUpload';
import type { MediaType, ToastMessage } from '../../types/trivia';

const TYPE_OPTIONS: Array<{ id: MediaType; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'image', label: '🖼️ Image' },
  { id: 'audio', label: '🔊 Audio' },
  { id: 'video', label: '🎬 Video' }
];

const URL_HINTS: Record<MediaType, string> = {
  none: '',
  image: 'https://… or /media/… image URL',
  audio: 'https://… or /media/… audio URL (mp3, m4a, wav)',
  video: 'YouTube link, or https://… / /media/… video URL'
};

/**
 * Media picker for a clue or answer: choose a type, paste a URL, or upload a file (Vercel Blob),
 * with a live preview. Reports in-flight uploads through onUploadingChange so editors can block saving.
 */
export function MediaField({
  label,
  accent = 'text-slate-400',
  type,
  url,
  onChange,
  onUploadingChange,
  addToast,
  compact = false
}: {
  label: string;
  accent?: string;
  type: MediaType;
  url: string;
  onChange: (type: MediaType, url: string) => void;
  onUploadingChange?: (uploading: boolean) => void;
  addToast: (msg: string, type?: ToastMessage['type']) => void;
  compact?: boolean;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [showPreview, setShowPreview] = useState(!compact);
  const uploading = progress !== null;

  const onUploadingRef = useRef(onUploadingChange);
  onUploadingRef.current = onUploadingChange;
  useEffect(() => () => onUploadingRef.current?.(false), []);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    const detected = mediaTypeFromMime(file.type);
    if (detected === 'none') {
      addToast('Choose an image, audio or video file.', 'warning');
      return;
    }
    setProgress(0);
    onUploadingChange?.(true);
    try {
      const result = await uploadMediaFile(file, (p) => setProgress(Math.round(p)));
      onChange(result.type, result.url);
      setShowPreview(true);
      addToast(`Uploaded ${file.name}`, 'success');
    } catch (err: any) {
      addToast(`Upload failed: ${err?.message || err}`, 'error');
    } finally {
      setProgress(null);
      onUploadingChange?.(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const accept =
    type === 'image' ? 'image/*' : type === 'audio' ? 'audio/*' : type === 'video' ? 'video/*' : 'image/*,audio/*,video/*';

  return (
    <div
      className="bg-slate-950/60 border border-slate-800 rounded-xl p-3 space-y-2"
      onDragOver={(e) => {
        if (mediaUploadEnabled && !uploading) e.preventDefault();
      }}
      onDrop={(e) => {
        if (!mediaUploadEnabled || uploading) return;
        e.preventDefault();
        handleFile(e.dataTransfer.files?.[0]);
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={`text-xs font-bold ${accent}`}>{label}</span>
        <div className="flex flex-wrap gap-1">
          {TYPE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              disabled={uploading}
              onClick={() => onChange(opt.id, opt.id === 'none' ? '' : url)}
              className={`px-2 py-1 rounded-lg text-[11px] font-semibold border transition disabled:opacity-50 ${
                type === opt.id
                  ? 'bg-amber-500 text-slate-950 border-amber-400'
                  : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {(type !== 'none' || mediaUploadEnabled) && (
        <div className="flex items-center gap-2">
          {type !== 'none' && (
            <input
              type="text"
              value={url}
              disabled={uploading}
              onChange={(e) => onChange(type, e.target.value.trim())}
              placeholder={URL_HINTS[type]}
              className="flex-1 min-w-0 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white disabled:opacity-50"
            />
          )}
          {mediaUploadEnabled && (
            <>
              <input
                ref={fileRef}
                type="file"
                accept={accept}
                className="hidden"
                onChange={(e) => handleFile(e.target.files?.[0])}
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
                className={`${type === 'none' ? 'flex-1' : ''} px-3 py-1.5 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/40 text-indigo-200 text-xs font-bold whitespace-nowrap disabled:opacity-60`}
                title="Upload an image, audio or video file (or drop one here)"
              >
                {uploading ? `Uploading… ${progress}%` : '⬆ Upload file'}
              </button>
            </>
          )}
          {type !== 'none' && url && !uploading && (
            <button
              type="button"
              onClick={() => onChange('none', '')}
              className="px-2 py-1.5 rounded-lg bg-slate-900 hover:bg-rose-500/20 border border-slate-700 text-slate-400 hover:text-rose-300 text-xs"
              title="Remove media"
            >
              ✕
            </button>
          )}
        </div>
      )}

      {uploading && (
        <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
          <div className="h-full bg-indigo-400 transition-all" style={{ width: `${progress}%` }} />
        </div>
      )}

      {type !== 'none' && url && !uploading && (
        <div>
          <button
            type="button"
            onClick={() => setShowPreview((v) => !v)}
            className="text-[11px] text-slate-400 hover:text-slate-200"
          >
            {showPreview ? '▾ Hide preview' : '▸ Show preview'}
          </button>
          {showPreview && (
            <div className="[&>div]:my-2">
              <MediaRenderer type={type} url={url} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
