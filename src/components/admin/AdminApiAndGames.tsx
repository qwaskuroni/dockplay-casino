import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Flame,
  Gamepad2,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Unplug,
  Wifi,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import {
  deleteCloudGame,
  loadCloudGameApiConfig,
  loadCloudGames,
  quickImportCloudGames,
  saveCloudGame,
  saveCloudGameApiConfig,
  setupDemoSlotInCloud,
  testCloudGameApiConnection,
} from '../../lib/firebaseAdmin';
import type { GameApiConfigPublic, GameItem } from '../../types';

interface AdminApiSectionProps {
  token: string;
  isCloudMode?: boolean;
  onRefreshParent: () => void;
}

export function AdminApiSection({ token, isCloudMode = false, onRefreshParent }: AdminApiSectionProps) {
  const [config, setConfig] = useState<GameApiConfigPublic | null>(null);
  const [providerName, setProviderName] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [embedInput, setEmbedInput] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Advanced REST aggregator fields
  const [baseUrl, setBaseUrl] = useState('');
  const [agentCode, setAgentCode] = useState('');
  const [secretKey, setSecretKey] = useState('');
  const [gameListEndpoint, setGameListEndpoint] = useState('/games');
  const [launchEndpoint, setLaunchEndpoint] = useState('/games/launch');
  const [currency, setCurrency] = useState('BDT');
  const [language, setLanguage] = useState('en');

  // Quick game-code importer
  const [quickCodes, setQuickCodes] = useState('');
  const [quickProvider, setQuickProvider] = useState('');
  const [quickCategory, setQuickCategory] = useState<GameItem['category']>('slots');

  const [busy, setBusy] = useState<'save' | 'test' | 'sync' | 'import' | 'demoslot' | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [copiedCallback, setCopiedCallback] = useState(false);

  const callbackUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/api/wallet/callback` : '/api/wallet/callback';

  async function copyCallbackUrl() {
    try {
      await navigator.clipboard.writeText(callbackUrl);
      setCopiedCallback(true);
      window.setTimeout(() => setCopiedCallback(false), 2000);
    } catch {
      // Fallback not needed; input is selectable
    }
  }

  useEffect(() => {
    const loader = isCloudMode
      ? loadCloudGameApiConfig().then((config) => ({ config }))
      : apiRequest<{ config: GameApiConfigPublic }>('/api/admin/game-api', { token });
    loader
      .then((res) => {
        setConfig(res.config);
        setProviderName(res.config.providerName);
        setBaseUrl(res.config.baseUrl);
        setAgentCode(res.config.agentCode);
        setGameListEndpoint(res.config.gameListEndpoint || '/games');
        setLaunchEndpoint(res.config.launchEndpoint || '/games/launch');
        setCurrency(res.config.currency || 'BDT');
        setLanguage(res.config.language || 'en');
      })
      .catch((err) => {
        setNotice({
          kind: 'err',
          text: err instanceof Error ? err.message : 'Failed to load Game API config.',
        });
      });
  }, [token, isCloudMode]);

  async function saveConfig(e: FormEvent) {
    e.preventDefault();
    setBusy('save');
    setNotice(null);
    try {
      const payload = {
        providerName,
        apiKey: apiKey || undefined,
        embedInput: embedInput.trim() || undefined,
        ...(showAdvanced
          ? {
              baseUrl,
              agentCode,
              secretKey: secretKey || undefined,
              gameListEndpoint,
              launchEndpoint,
              currency,
              language,
            }
          : {}),
      };
      const nextConfig = isCloudMode
        ? await saveCloudGameApiConfig(payload)
        : (
            await apiRequest<{ config: GameApiConfigPublic }>('/api/admin/game-api', {
              method: 'PUT',
              token,
              body: payload,
            })
          ).config;
      setConfig(nextConfig);
      setApiKey('');
      setEmbedInput('');
      setSecretKey('');
      setNotice({
        kind: 'ok',
        text: isCloudMode
          ? 'Game API & embed URL saved securely in Firebase (admin-only).'
          : 'Game API saved securely on server.',
      });
      onRefreshParent();
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'Failed to save config.' });
    } finally {
      setBusy(null);
    }
  }

  async function clearField(field: 'apiKey' | 'secretKey' | 'embed') {
    setBusy('save');
    setNotice(null);
    try {
      const payload = {
        clearApiKey: field === 'apiKey',
        clearSecretKey: field === 'secretKey',
        clearEmbed: field === 'embed',
      };
      const nextConfig = isCloudMode
        ? await saveCloudGameApiConfig(payload)
        : (
            await apiRequest<{ config: GameApiConfigPublic }>('/api/admin/game-api', {
              method: 'PUT',
              token,
              body: payload,
            })
          ).config;
      setConfig(nextConfig);
      setNotice({
        kind: 'ok',
        text: field === 'apiKey' ? 'API Key removed.' : field === 'embed' ? 'Embed URL cleared.' : 'Secret Key removed.',
      });
      onRefreshParent();
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'Action failed.' });
    } finally {
      setBusy(null);
    }
  }

  async function testConnection() {
    setBusy('test');
    setNotice(null);
    try {
      const res = isCloudMode
        ? await testCloudGameApiConnection()
        : await apiRequest<{ ok: boolean; message: string }>('/api/admin/game-api/test', {
            method: 'POST',
            token,
          });
      setNotice({ kind: 'ok', text: res.message });
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'Connection test failed.' });
    } finally {
      setBusy(null);
    }
  }

  async function syncGames() {
    setBusy('sync');
    setNotice(null);
    try {
      if (isCloudMode) {
        setNotice({
          kind: 'err',
          text: 'Direct REST sync requires a backend server (VITE_API_BASE_URL). On Netlify, use "Quick Import Games" below or "Games → Add Game".',
        });
        return;
      }
      const res = await apiRequest<{
        added: number;
        updated: number;
        total: number;
        config: GameApiConfigPublic;
      }>('/api/admin/game-api/sync', {
        method: 'POST',
        token,
      });
      setConfig(res.config);
      setNotice({
        kind: 'ok',
        text: `Synced successfully: ${res.added} added, ${res.updated} updated (${res.total} total games).`,
      });
      onRefreshParent();
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'Sync failed.' });
    } finally {
      setBusy(null);
    }
  }

  async function handleQuickImport(e: FormEvent) {
    e.preventDefault();
    if (!quickCodes.trim()) return;
    setBusy('import');
    setNotice(null);
    try {
      const res = isCloudMode
        ? await quickImportCloudGames({
            gameCodes: quickCodes,
            providerName: quickProvider || providerName || 'Provider',
            category: quickCategory,
          })
        : await apiRequest<{
            added: number;
            skipped: number;
            total: number;
            config: GameApiConfigPublic;
          }>('/api/admin/game-api/quick-import', {
            method: 'POST',
            token,
            body: {
              gameCodes: quickCodes,
              providerName: quickProvider || providerName || 'Provider',
              category: quickCategory,
            },
          });
      setConfig(res.config);
      setQuickCodes('');
      setNotice({
        kind: 'ok',
        text: `Imported ${res.added} game(s) (${res.skipped} already existed · ${res.total} total in lobby).`,
      });
      onRefreshParent();
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'Import failed.' });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-white">Game API Setup</h2>
          <p className="text-sm text-slate-400">
            Paste only your API Key and provider iframe code — everything else is optional.
          </p>
        </div>
        <button
          type="button"
          disabled={busy !== null}
          onClick={testConnection}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-4 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
        >
          <Wifi className="h-4 w-4 text-cyan-400" />
          {busy === 'test' ? 'Testing...' : 'Test Connection'}
        </button>
      </div>

      {notice && (
        <p
          className={`rounded-xl border px-4 py-3 text-sm ${
            notice.kind === 'ok'
              ? 'border-emerald-500/40 bg-emerald-950/50 text-emerald-200'
              : 'border-rose-500/40 bg-rose-950/50 text-rose-200'
          }`}
        >
          {notice.text}
        </p>
      )}

      {/* Status strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <p className="text-xs text-slate-400">API Key</p>
          <p className={`mt-1 text-sm font-semibold ${config?.apiKeyConfigured ? 'text-emerald-400' : 'text-amber-300'}`}>
            {config?.apiKeyConfigured ? `Connected · ••••${config.apiKeyLast4}` : 'Not Connected'}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <p className="text-xs text-slate-400">Embed URL</p>
          <p className="mt-1 truncate font-mono-num text-sm text-white">
            {config?.embedConfigured ? config.embedBaseOrigin || 'Configured' : 'Not set'}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <p className="text-xs text-slate-400">Last Sync</p>
          <p className="mt-1 font-mono-num text-sm text-white">
            {config?.lastSyncedAt ? `${config.lastSyncCount} games` : 'Never'}
          </p>
        </div>
      </div>

      {/* DemoSlot Free Test Preset */}
      {isCloudMode && (
        <div className="rounded-xl border border-cyan-500/35 bg-cyan-950/20 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-sm font-bold text-cyan-200">DemoSlot Free Test Preset</p>
            <p className="text-xs text-slate-300">
              Paste your <span className="font-mono-num text-cyan-300">dsk_...</span> Partner Key in the API Key box below (or keep your saved key), then click to configure DemoSlot and load 8 verified games with thumbnails.
            </p>
          </div>
          <button
            type="button"
            disabled={busy !== null}
            onClick={async () => {
              setBusy('demoslot');
              setNotice(null);
              try {
                const res = await setupDemoSlotInCloud(apiKey.trim() || undefined);
                setConfig(res.config);
                setProviderName('DemoSlot');
                setBaseUrl('https://www.demoslot.com/api/v1');
                setApiKey('');
                setNotice({
                  kind: 'ok',
                  text: `DemoSlot connected! ${res.added} added, ${res.updated} updated (${res.total} total games). Games load live on your registered domain (d222.netlify.app).`,
                });
                onRefreshParent();
              } catch (err) {
                setNotice({
                  kind: 'err',
                  text: err instanceof Error ? err.message : 'DemoSlot setup failed.',
                });
              } finally {
                setBusy(null);
              }
            }}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-cyan-400 px-4 text-xs font-bold text-slate-950 hover:bg-cyan-300 disabled:opacity-60 cursor-pointer"
          >
            <Gamepad2 className="h-4 w-4" />
            {busy === 'demoslot' ? 'Loading Games...' : 'Setup DemoSlot & Load 8 Games'}
          </button>
        </div>
      )}

      {/* Simple Mode Form */}
      <form onSubmit={saveConfig} className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-slate-300">API Key</label>
            {config?.apiKeyConfigured && (
              <button
                type="button"
                onClick={() => clearField('apiKey')}
                className="inline-flex items-center gap-1 text-[11px] text-rose-400 hover:text-rose-300 cursor-pointer"
              >
                <Unplug className="h-3 w-3" />
                Clear Key
              </button>
            )}
          </div>
          <div className="relative">
            <KeyRound className="absolute left-3 top-3 h-4 w-4 text-slate-500" />
            <input
              type="password"
              autoComplete="new-password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={
                config?.apiKeyConfigured
                  ? 'Leave blank to keep saved API key'
                  : 'Paste provider API key (e.g. pk_live_...)'
              }
              className="w-full h-11 rounded-lg border border-slate-700 bg-slate-950 pl-9 pr-3 text-sm text-white font-mono-num focus:border-cyan-400 focus:outline-none"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-slate-300">
              Provider &lt;iframe&gt; Embed Code or Launch URL (Optional)
            </label>
            {config?.embedConfigured && (
              <button
                type="button"
                onClick={() => clearField('embed')}
                className="inline-flex items-center gap-1 text-[11px] text-rose-400 hover:text-rose-300 cursor-pointer"
              >
                <Unplug className="h-3 w-3" />
                Clear Embed
              </button>
            )}
          </div>
          <textarea
            rows={3}
            value={embedInput}
            onChange={(e) => setEmbedInput(e.target.value)}
            placeholder={
              config?.embedConfigured
                ? 'Leave blank to keep saved embed URL, or paste a new <iframe> code to replace it'
                : '<iframe src="https://provider-domain/..." ...></iframe>'
            }
            className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3 text-xs text-white font-mono-num focus:border-cyan-400 focus:outline-none resize-none"
          />
          <p className="text-[11px] text-slate-400">
            You can paste the full HTML <span className="font-mono-num text-slate-300">&lt;iframe&gt;</span> snippet directly — the URL is extracted automatically on the server.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="submit"
            disabled={busy !== null}
            className="h-10 rounded-lg bg-amber-400 px-6 text-sm font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-50 cursor-pointer"
          >
            {busy === 'save' ? 'Saving...' : 'Save & Connect'}
          </button>

          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="text-xs font-medium text-cyan-400 hover:underline cursor-pointer"
          >
            {showAdvanced ? 'Hide Advanced REST Settings' : 'Advanced REST Aggregator Settings'}
          </button>
        </div>

        {showAdvanced && (
          <div className="mt-4 pt-4 border-t border-slate-800 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Provider Name</label>
                <input
                  type="text"
                  value={providerName}
                  onChange={(e) => setProviderName(e.target.value)}
                  placeholder="Optional label"
                  className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">API Base URL (REST Sync)</label>
                <input
                  type="url"
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="https://api.provider.com/v1"
                  className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white font-mono-num focus:border-cyan-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Agent Code (Optional)</label>
                <input
                  type="text"
                  value={agentCode}
                  onChange={(e) => setAgentCode(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white font-mono-num focus:border-cyan-400 focus:outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-300">Secret Key (Optional)</label>
                  {config?.secretKeyConfigured && (
                    <button
                      type="button"
                      onClick={() => clearField('secretKey')}
                      className="text-[11px] text-rose-400 cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={secretKey}
                  onChange={(e) => setSecretKey(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white font-mono-num focus:border-cyan-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Game List Endpoint (GET)</label>
                <input
                  type="text"
                  value={gameListEndpoint}
                  onChange={(e) => setGameListEndpoint(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white font-mono-num focus:border-cyan-400 focus:outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Game Launch Endpoint (POST)</label>
                <input
                  type="text"
                  value={launchEndpoint}
                  onChange={(e) => setLaunchEndpoint(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white font-mono-num focus:border-cyan-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="grid grid-cols-2 gap-3 max-w-xs">
                <div className="space-y-1">
                  <label className="text-xs text-slate-300">Currency</label>
                  <input
                    type="text"
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                    className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white font-mono-num"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-slate-300">Language</label>
                  <input
                    type="text"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white font-mono-num"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={busy !== null}
                onClick={syncGames}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-cyan-500 px-4 text-xs font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`h-4 w-4 ${busy === 'sync' ? 'animate-spin' : ''}`} />
                {busy === 'sync' ? 'Syncing...' : 'Sync from REST API'}
              </button>
            </div>
          </div>
        )}
      </form>

      {/* Quick Import Games by slug/code */}
      <form onSubmit={handleQuickImport} className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
        <div>
          <h3 className="text-sm font-semibold text-white">Quick Import Games by Code</h3>
          <p className="text-xs text-slate-400 mt-0.5">
            If your provider only gives game slugs (for example: <span className="font-mono-num text-slate-300">super-ace, outlaw-bounty, temple-cascade</span>), paste them separated by commas to publish them instantly to the dockplay lobby.
          </p>
        </div>

        <input
          type="text"
          value={quickCodes}
          onChange={(e) => setQuickCodes(e.target.value)}
          placeholder="super-ace, outlaw-bounty, temple-cascade"
          className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white font-mono-num focus:border-cyan-400 focus:outline-none"
        />

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="text"
            value={quickProvider}
            onChange={(e) => setQuickProvider(e.target.value)}
            placeholder="Provider name (optional)"
            className="h-9 rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-white focus:border-cyan-400 focus:outline-none"
          />
          <select
            value={quickCategory}
            onChange={(e) => setQuickCategory(e.target.value as GameItem['category'])}
            className="h-9 rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-white focus:border-cyan-400 focus:outline-none"
          >
            <option value="slots">Slots</option>
            <option value="live">Live Casino</option>
            <option value="sports">Sports</option>
            <option value="esports">E-sports</option>
            <option value="poker">Poker</option>
            <option value="fish">Fish</option>
            <option value="lottery">Lottery</option>
          </select>
          <button
            type="submit"
            disabled={busy !== null || !quickCodes.trim()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-cyan-500 px-4 text-xs font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            {busy === 'import' ? 'Importing...' : 'Import Games'}
          </button>
        </div>
      </form>

      {/* Real Balance Wallet Callback URL */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
        <div>
          <h3 className="text-sm font-semibold text-white">Real Wallet Callback URL</h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Share this webhook URL with your game provider so <span className="text-slate-200 font-medium">Play</span> mode can read, deduct bets, and credit wins directly against each player&apos;s dockplay balance.
          </p>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
          <input
            type="text"
            readOnly
            value={callbackUrl}
            onFocus={(e) => e.currentTarget.select()}
            className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-cyan-300 font-mono-num focus:border-cyan-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={copyCallbackUrl}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3.5 text-xs font-semibold text-white hover:bg-slate-700 cursor-pointer"
          >
            {copiedCallback ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-cyan-400" />
                Copy
              </>
            )}
          </button>
        </div>

        <p className="text-[11px] text-slate-400 leading-relaxed">
          Accepts <span className="font-mono-num text-slate-300">POST</span> JSON actions:{' '}
          <span className="font-mono-num text-slate-300">balance</span>,{' '}
          <span className="font-mono-num text-slate-300">bet</span>/<span className="font-mono-num text-slate-300">debit</span>,{' '}
          <span className="font-mono-num text-slate-300">win</span>/<span className="font-mono-num text-slate-300">credit</span>,{' '}
          <span className="font-mono-num text-slate-300">refund</span>,{' '}
          <span className="font-mono-num text-slate-300">settle</span> — authenticated via{' '}
          <span className="font-mono-num text-slate-300">X-API-Key</span> or{' '}
          <span className="font-mono-num text-slate-300">Authorization: Bearer</span> using your saved API Key / Secret Key.
        </p>
      </div>
    </div>
  );
}

interface AdminGamesSectionProps {
  token: string;
  isCloudMode?: boolean;
  onRefreshParent: () => void;
}

export function AdminGamesSection({ token, isCloudMode = false, onRefreshParent }: AdminGamesSectionProps) {
  const [games, setGames] = useState<GameItem[]>([]);
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState('');
  const [gameCode, setGameCode] = useState('');
  const [provider, setProvider] = useState('');
  const [category, setCategory] = useState<GameItem['category']>('slots');
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [directLaunchUrl, setDirectLaunchUrl] = useState('');
  const [isHot, setIsHot] = useState(true);
  const [notice, setNotice] = useState('');

  async function loadGames() {
    if (isCloudMode) {
      setGames(await loadCloudGames());
      return;
    }
    const res = await apiRequest<{ games: GameItem[] }>('/api/admin/games', { token });
    setGames(res.games);
  }

  useEffect(() => {
    loadGames().catch(() => {});
  }, [token, isCloudMode]);

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    setNotice('');
    try {
      if (isCloudMode) {
        await saveCloudGame({
          title,
          gameCode,
          provider: provider || 'Provider',
          category,
          thumbnailUrl,
          directLaunchUrl,
          isHot,
          active: true,
          source: 'manual',
        });
      } else {
        await apiRequest('/api/admin/games', {
          method: 'POST',
          token,
          body: { title, gameCode, provider, category, thumbnailUrl, directLaunchUrl, isHot },
        });
      }
      setTitle('');
      setGameCode('');
      setProvider('');
      setThumbnailUrl('');
      setDirectLaunchUrl('');
      setShowAdd(false);
      await loadGames();
      onRefreshParent();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Failed to add game.');
    }
  }

  async function toggleFlag(game: GameItem, field: 'active' | 'isHot') {
    if (isCloudMode) {
      await saveCloudGame({ ...game, [field]: !game[field] });
    } else {
      await apiRequest(`/api/admin/games/${game.id}`, {
        method: 'PATCH',
        token,
        body: { [field]: !game[field] },
      });
    }
    await loadGames();
    onRefreshParent();
  }

  async function deleteGame(id: string) {
    if (isCloudMode) {
      await deleteCloudGame(id);
    } else {
      await apiRequest(`/api/admin/games/${id}`, { method: 'DELETE', token });
    }
    await loadGames();
    onRefreshParent();
  }

  const filtered = games.filter((g) => {
    const q = search.toLowerCase().trim();
    if (!q) return true;
    return (
      g.title.toLowerCase().includes(q) ||
      g.provider.toLowerCase().includes(q) ||
      g.gameCode.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-white">Games Catalog</h2>
          <p className="text-sm text-slate-400">
            {games.length} total games · Manage synced or manually added games.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-amber-400 px-4 text-xs font-bold text-slate-950 hover:bg-amber-300 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Add Game
        </button>
      </div>

      {notice && (
        <p className="rounded-lg border border-rose-500/40 bg-rose-950/50 px-4 py-2.5 text-sm text-rose-200">
          {notice}
        </p>
      )}

      {showAdd && (
        <form onSubmit={handleAdd} className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              type="text"
              required
              placeholder="Game Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white focus:border-cyan-400 focus:outline-none"
            />
            <input
              type="text"
              required
              placeholder="Game Code (e.g. super_ace)"
              value={gameCode}
              onChange={(e) => setGameCode(e.target.value)}
              className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white font-mono-num focus:border-cyan-400 focus:outline-none"
            />
            <input
              type="text"
              placeholder="Provider (e.g. JILI)"
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white focus:border-cyan-400 focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as GameItem['category'])}
              className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white focus:border-cyan-400 focus:outline-none"
            >
              <option value="slots">Slots</option>
              <option value="live">Live Casino</option>
              <option value="sports">Sports</option>
              <option value="esports">E-sports</option>
              <option value="poker">Poker</option>
              <option value="fish">Fish</option>
              <option value="lottery">Lottery</option>
            </select>
            <input
              type="url"
              placeholder="Thumbnail Image URL (https://...)"
              value={thumbnailUrl}
              onChange={(e) => setThumbnailUrl(e.target.value)}
              className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white focus:border-cyan-400 focus:outline-none"
            />
            <input
              type="url"
              placeholder="Direct Launch URL (Optional)"
              value={directLaunchUrl}
              onChange={(e) => setDirectLaunchUrl(e.target.value)}
              className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white focus:border-cyan-400 focus:outline-none"
            />
          </div>
          <div className="flex items-center justify-between pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={isHot}
                onChange={(e) => setIsHot(e.target.checked)}
                className="accent-amber-400"
              />
              Show in Hot Games
            </label>
            <button
              type="submit"
              className="h-9 rounded-lg bg-cyan-500 px-5 text-xs font-bold text-slate-950 hover:bg-cyan-400 cursor-pointer"
            >
              Save Game
            </button>
          </div>
        </form>
      )}

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search games or provider"
          className="w-full h-9 rounded-lg border border-slate-800 bg-slate-900 pl-9 pr-3 text-sm text-white focus:border-cyan-400 focus:outline-none"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-10 text-center">
          <Gamepad2 className="mx-auto h-9 w-9 text-slate-600 mb-2" />
          <p className="text-sm text-slate-400">No games in catalog yet. Sync from your Game API or add manually.</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/70">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-800 text-xs text-slate-400">
              <tr>
                <th className="px-4 py-3 text-left font-medium">Game</th>
                <th className="px-4 py-3 text-left font-medium">Provider</th>
                <th className="px-4 py-3 text-left font-medium">Category</th>
                <th className="px-4 py-3 text-left font-medium">Source</th>
                <th className="px-4 py-3 text-center font-medium">Hot</th>
                <th className="px-4 py-3 text-center font-medium">Active</th>
                <th className="px-4 py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filtered.map((g) => (
                <tr key={g.id} className="hover:bg-slate-800/40">
                  <td className="px-4 py-2.5">
                    <p className="font-semibold text-white">{g.title}</p>
                    <p className="font-mono-num text-[11px] text-slate-500">{g.gameCode}</p>
                  </td>
                  <td className="px-4 py-2.5 text-slate-300">{g.provider}</td>
                  <td className="px-4 py-2.5 capitalize text-slate-300">{g.category}</td>
                  <td className="px-4 py-2.5 uppercase text-[11px] text-slate-400">{g.source}</td>
                  <td className="px-4 py-2.5 text-center">
                    <button
                      type="button"
                      onClick={() => toggleFlag(g, 'isHot')}
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border cursor-pointer ${
                        g.isHot
                          ? 'border-amber-400/50 bg-amber-400/15 text-amber-300'
                          : 'border-slate-700 text-slate-500'
                      }`}
                    >
                      <Flame className="h-4 w-4" />
                    </button>
                  </td>
                  <td className="px-4 py-2.5 text-center">
                    <button
                      type="button"
                      onClick={() => toggleFlag(g, 'active')}
                      className={`text-xs font-semibold cursor-pointer ${
                        g.active ? 'text-emerald-400' : 'text-slate-500'
                      }`}
                    >
                      {g.active ? 'On' : 'Off'}
                    </button>
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => deleteGame(g.id)}
                      aria-label={`Delete ${g.title}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-950/60 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
