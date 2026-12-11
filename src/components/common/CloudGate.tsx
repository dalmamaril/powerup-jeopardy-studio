import type { User } from 'firebase/auth';
import type { CloudAuthStatus } from '../../data/cloudAuth';

interface CloudGateScreenProps {
  status: CloudAuthStatus;
  libraryLoading: boolean;
  user: User | null;
  error: string;
  onSignIn: () => void;
  onSignOut: () => void;
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#090d16] text-slate-100 p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-950/80 p-8 text-center shadow-2xl">
        <div className="mx-auto mb-5 w-12 h-12 rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center text-slate-950 font-black text-2xl shadow-lg shadow-amber-500/20">
          ⚡
        </div>
        <h1 className="font-extrabold text-xl tracking-tight text-white">Power-Up Jeopardy</h1>
        {children}
      </div>
    </div>
  );
}

/** Full-screen gate shown on the stage display until the host is signed in and the shared library is loaded. */
export function CloudGateScreen({ status, libraryLoading, user, error, onSignIn, onSignOut }: CloudGateScreenProps) {
  if (status === 'signed_out') {
    return (
      <Shell>
        <p className="mt-2 text-sm text-slate-400">Sign in to open the shared deck library.</p>
        <button
          onClick={onSignIn}
          className="mt-6 w-full px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-semibold text-sm transition flex items-center justify-center gap-2"
        >
          <span className="font-black text-base text-blue-600">G</span> Sign in with Google
        </button>
        <p className="mt-4 text-[11px] text-slate-500">
          Players don't need to sign in: they join from their phones with the room code.
        </p>
        {error && <p className="mt-4 text-xs text-rose-400">{error}</p>}
      </Shell>
    );
  }

  if (status === 'denied') {
    return (
      <Shell>
        <p className="mt-3 text-sm text-slate-300">
          <strong className="text-white">{user?.email || 'This account'}</strong> doesn't have access to the shared library yet.
        </p>
        <p className="mt-2 text-xs text-slate-400">
          Ask the owner to add this email to the <code className="text-amber-300">allowedUsers</code> list in Firebase.
        </p>
        {error && <p className="mt-3 text-xs text-rose-400">{error}</p>}
        <button
          onClick={onSignOut}
          className="mt-6 w-full px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-semibold text-sm transition"
        >
          Use a different account
        </button>
      </Shell>
    );
  }

  return (
    <Shell>
      <p className="mt-3 text-sm text-slate-400 animate-pulse">
        {libraryLoading ? 'Loading shared library…' : 'Checking sign-in…'}
      </p>
    </Shell>
  );
}
