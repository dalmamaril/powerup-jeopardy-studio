import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { auth, storage } from '../firebase';
import { uid } from '../constants/powers';
import type { MediaType } from '../types/trivia';

/** Uploads go to Firebase Storage under media/; storage.rules only allow signed-in, allowlisted hosts. */
export const mediaUploadEnabled = Boolean(storage);

export const MAX_MEDIA_BYTES = 100 * 1024 * 1024;

export function mediaTypeFromMime(mime: string): MediaType {
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('audio/')) return 'audio';
  if (mime.startsWith('video/')) return 'video';
  return 'none';
}

function safeFileName(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned.slice(-80) || 'file';
}

export async function uploadMediaFile(
  file: File,
  onProgress?: (percent: number) => void
): Promise<{ url: string; type: MediaType }> {
  const type = mediaTypeFromMime(file.type);
  if (type === 'none') throw new Error('Only image, audio or video files can be uploaded.');
  if (file.size > MAX_MEDIA_BYTES) throw new Error('File is larger than 100 MB.');
  if (!storage) throw new Error('Firebase Storage is not configured.');
  if (!auth?.currentUser) throw new Error('Sign in to upload media.');

  // Unique prefix so two files with the same name never overwrite each other.
  const objectRef = ref(storage, `media/${uid('m')}_${safeFileName(file.name)}`);
  const task = uploadBytesResumable(objectRef, file, {
    contentType: file.type,
    cacheControl: 'public, max-age=31536000, immutable'
  });

  await new Promise<void>((resolve, reject) => {
    task.on(
      'state_changed',
      (snap) => onProgress?.(snap.totalBytes ? (snap.bytesTransferred / snap.totalBytes) * 100 : 0),
      (err) =>
        reject(
          err.code === 'storage/unauthorized'
            ? new Error('Your account is not allowed to upload media (check storage.rules and allowedUsers).')
            : err
        ),
      () => resolve()
    );
  });

  return { url: await getDownloadURL(objectRef), type };
}
