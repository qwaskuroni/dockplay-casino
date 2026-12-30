import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  CheckCircle2,
  Cloud,
  CloudUpload,
  Copy,
  Database,
  Globe,
  LogOut,
  RefreshCw,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import {
  auth,
  FIREBASE_AUTH_DOMAIN,
  FIREBASE_DATABASE_ID,
  FIREBASE_PROJECT_ID,
  testConnection,
} from '../../lib/firebase';
import {
  publishFullSiteToFirestore,
  signInWithGoogleFirebase,
  signOutFirebase,
  type CloudPublishBundle,
} from '../../lib/firebaseStore';
import { getCloudCounts } from '../../lib/firebaseAdmin';
import { ApiError } from '../../lib/api';

interface AdminCloudSectionProps {
  token: string;
  isCloudMode?: boolean;
  onRefreshParent: () => void;
}

export function AdminCloudSection({ token, isCloudMode = false, onRefreshParent }: AdminCloudSectionProps) {
  const [fbUser, setFbUser] = useState<User | null>(auth.currentUser);
  const [connected, setConnected] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [lastSync, setLastSync] = useState<{
    gamesCount: number;
    bannersCount: number;
    promotionsCount: number;
    missionsCount: number;
    vipCount: number;
    paymentCount: number;
    at: string;
  } | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => setFbUser(u));
    testConnection().then(setConnected);
    return () => unsub();
  }, []);

  async function handleConnectGoogle() {
    setError('');
    setMessage('');
    setBusy(true);
    try {
      const user = await signInWithGoogleFirebase();
      setFbUser(user);
      setMessage(`Connected as ${user.email || user.uid}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDisconnectGoogle() {
    await signOutFirebase();
    setMessage('Disconnected Firebase Google session.');
  }

  async function handleSyncToFirebase() {
    setError('');
    setMessage('');
    if (!auth.currentUser) {
      setError('Connect your admin Google account first to publish to Firebase.');
      return;
    }
    setBusy(true);
    try {
      if (!isCloudMode) {
        try {
          const bundle = await apiRequest<CloudPublishBundle>('/api/admin/cloud-export', { token });
          const res = await publishFullSiteToFirestore(bundle);
          setLastSync({ ...res, at: new Date().toLocaleTimeString() });
          setMessage('All server data, games, banners, VIP levels, payment methods, and rewards rules are now synced to Firebase Firestore.');
          onRefreshParent();
          return;
        } catch (apiErr) {
          if (!(apiErr instanceof ApiError && apiErr.status === 404)) {
            throw apiErr;
          }
        }
      }
      // Cloud/Netlify direct mode: bump live dataVersion and verify all collections in Firestore
      const counts = await getCloudCounts();
      setLastSync({ ...counts, at: new Date().toLocaleTimeString() });
      setMessage('Live Firebase database is already synced and published to all Netlify visitors! Every change you make in Admin Panel saves directly to Firebase.');
      onRefreshParent();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish data to Firebase.');
    } finally {
      setBusy(false);
    }
  }

  async function copyText(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // ignore
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-white">Firebase & Netlify Publishing</h2>
        <p className="text-sm text-slate-400 mt-1">
          Sync your site data to Firebase Firestore so customers visiting your Netlify site receive live games, banners, rewards, VIP levels, and settings directly from Firebase.
        </p>
      </div>

      {/* Status Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-1">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Database className="h-4 w-4 text-cyan-400" />
            Firebase Project
          </div>
          <p className="font-mono-num text-sm font-semibold text-white truncate">{FIREBASE_PROJECT_ID}</p>
          <p className={`text-xs font-medium ${connected ? 'text-emerald-400' : connected === false ? 'text-rose-400' : 'text-slate-400'}`}>
            {connected === null ? 'Checking connection...' : connected ? 'Connected' : 'Offline / Check config'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-1">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Cloud className="h-4 w-4 text-amber-400" />
            Firestore Database ID
          </div>
          <p className="font-mono-num text-xs font-semibold text-white break-all">{FIREBASE_DATABASE_ID}</p>
          <button
            type="button"
            onClick={() => copyText('db', FIREBASE_DATABASE_ID)}
            className="inline-flex items-center gap-1 text-[11px] text-cyan-400 hover:underline cursor-pointer"
          >
            <Copy className="h-3 w-3" />
            {copiedKey === 'db' ? 'Copied' : 'Copy Database ID'}
          </button>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-1">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Globe className="h-4 w-4 text-emerald-400" />
            Firebase Auth Domain
          </div>
          <p className="font-mono-num text-xs font-semibold text-white break-all">{FIREBASE_AUTH_DOMAIN}</p>
          <p className="text-[11px] text-slate-400">Add your Netlify domain under Authorized Domains in Firebase Auth.</p>
        </div>
      </div>

      {/* Sync Action Card */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-base font-bold text-white">Cloud Publish to Firebase</h3>
            <p className="text-xs text-slate-400">
              {fbUser
                ? `Authenticated in Firebase as ${fbUser.email || fbUser.uid}`
                : 'Sign in with your authorized Admin Google account to publish updates to Firestore.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {!fbUser ? (
              <button
                type="button"
                disabled={busy}
                onClick={handleConnectGoogle}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-white px-4 text-xs font-bold text-slate-900 hover:bg-slate-100 disabled:opacity-60 cursor-pointer"
              >
                Connect Google Account
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSyncToFirebase}
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-amber-400 px-4 text-xs font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-60 cursor-pointer"
                >
                  {busy ? <RefreshCw className="h-4 w-4 animate-spin" /> : <CloudUpload className="h-4 w-4" />}
                  Sync All Data to Firebase
                </button>
                <button
                  type="button"
                  onClick={handleDisconnectGoogle}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-slate-300 hover:text-white cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Disconnect
                </button>
              </>
            )}
          </div>
        </div>

        {message && (
          <div className="flex items-start gap-2 rounded-lg border border-emerald-500/35 bg-emerald-950/35 px-4 py-3 text-xs text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-400" />
            <span>{message}</span>
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        {lastSync && (
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 pt-2">
            {[
              { label: 'Games', val: lastSync.gamesCount },
              { label: 'Banners', val: lastSync.bannersCount },
              { label: 'Promos', val: lastSync.promotionsCount },
              { label: 'Missions', val: lastSync.missionsCount },
              { label: 'VIP Tiers', val: lastSync.vipCount },
              { label: 'Payments', val: lastSync.paymentCount },
            ].map((item) => (
              <div key={item.label} className="rounded-lg bg-slate-950/70 border border-slate-800 px-3 py-2 text-center">
                <p className="font-mono-num text-lg font-bold text-amber-300">{item.val}</p>
                <p className="text-[10px] text-slate-400">{item.label}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Netlify Deployment Guide */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
        <h3 className="text-base font-bold text-white">Netlify Deployment Settings</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="rounded-lg bg-slate-950 border border-slate-800 p-3 space-y-1">
            <p className="text-slate-400">Build Command</p>
            <div className="flex items-center justify-between gap-2">
              <code className="font-mono-num text-cyan-300">npm run build</code>
              <button
                type="button"
                onClick={() => copyText('build', 'npm run build')}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <div className="rounded-lg bg-slate-950 border border-slate-800 p-3 space-y-1">
            <p className="text-slate-400">Publish Directory</p>
            <div className="flex items-center justify-between gap-2">
              <code className="font-mono-num text-cyan-300">dist</code>
              <button
                type="button"
                onClick={() => copyText('dist', 'dist')}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
        <p className="text-xs text-slate-400 leading-relaxed">
          SPA routing (<code className="text-slate-200">netlify.toml</code> and <code className="text-slate-200">_redirects</code>) is already configured. For live phone/password accounts and server-to-server game wallet callbacks from Netlify, optionally set the environment variable <code className="text-cyan-300">VITE_API_BASE_URL</code> in Netlify to your hosted backend URL.
        </p>
      </div>
    </div>
  );
}
