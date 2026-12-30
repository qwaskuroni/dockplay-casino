import { useEffect, useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import {
  bumpPublicDataVersion,
  deleteCloudDoc,
  loadCloudContent,
  saveCloudBanner,
  saveCloudMission,
  saveCloudPaymentMethod,
  saveCloudPromotion,
  saveCloudVipLevel,
} from '../../lib/firebaseAdmin';
import type {
  BannerItem,
  MissionItem,
  PaymentMethodItem,
  PromotionItem,
  SiteSettings,
  SupportLinks,
  VipLevelItem,
} from '../../types';

interface ContentData {
  settings: SiteSettings;
  announcement: string;
  supportLinks: SupportLinks;
  banners: BannerItem[];
  promotions: PromotionItem[];
  missions: MissionItem[];
  vipLevels: VipLevelItem[];
  paymentMethods: PaymentMethodItem[];
}

interface AdminContentSectionProps {
  token: string;
  mode: 'content' | 'payments' | 'settings';
  isCloudMode?: boolean;
  onRefreshParent: () => void;
}

export function AdminContentSection({ token, mode, isCloudMode = false, onRefreshParent }: AdminContentSectionProps) {
  const [data, setData] = useState<ContentData | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Announcement & Settings
  const [announcement, setAnnouncement] = useState('');
  const [siteName, setSiteName] = useState('dockplay');
  const [currencySymbol, setCurrencySymbol] = useState('৳');
  const [registrationOpen, setRegistrationOpen] = useState(true);
  const [maintenanceMode, setMaintenanceMode] = useState(false);

  // Support Links
  const [whatsapp, setWhatsapp] = useState('');
  const [facebook, setFacebook] = useState('');
  const [telegram, setTelegram] = useState('');
  const [liveChat, setLiveChat] = useState('');

  // Admin password
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  // Forms for CRUD lists
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerImage, setBannerImage] = useState('');
  const [bannerTarget, setBannerTarget] = useState('');

  const [promoTitle, setPromoTitle] = useState('');
  const [promoBonus, setPromoBonus] = useState('');
  const [promoDesc, setPromoDesc] = useState('');
  const [promoImg, setPromoImg] = useState('');

  const [missionTitle, setMissionTitle] = useState('');
  const [missionReq, setMissionReq] = useState('');
  const [missionReward, setMissionReward] = useState('');

  const [vipName, setVipName] = useState('');
  const [vipTurnover, setVipTurnover] = useState('');
  const [vipRebate, setVipRebate] = useState('');
  const [vipBonus, setVipBonus] = useState('');

  const [pmName, setPmName] = useState('');
  const [pmType, setPmType] = useState<PaymentMethodItem['type']>('bkash');
  const [pmNumber, setPmNumber] = useState('');
  const [pmAccountName, setPmAccountName] = useState('');
  const [pmMin, setPmMin] = useState('100');
  const [pmMax, setPmMax] = useState('50000');
  const [pmInstructions, setPmInstructions] = useState('');

  async function loadContent() {
    const res = isCloudMode
      ? await loadCloudContent()
      : await apiRequest<ContentData>('/api/admin/content', { token });
    setData(res);
    setAnnouncement(res.announcement);
    setSiteName(res.settings.siteName);
    setCurrencySymbol(res.settings.currencySymbol);
    setRegistrationOpen(res.settings.registrationOpen);
    setMaintenanceMode(res.settings.maintenanceMode);
    setWhatsapp(res.supportLinks.whatsapp);
    setFacebook(res.supportLinks.facebook);
    setTelegram(res.supportLinks.telegram);
    setLiveChat(res.supportLinks.liveChat);
  }

  useEffect(() => {
    loadContent().catch((err) => {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to load data.',
      });
    });
  }, [token, isCloudMode]);

  async function runAction(fn: () => Promise<unknown>, okText: string) {
    setNotice(null);
    try {
      await fn();
      await loadContent();
      onRefreshParent();
      setNotice({ kind: 'ok', text: okText });
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'Action failed.' });
    }
  }

  if (mode === 'payments') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-xl font-bold text-white">Deposit Payment Methods</h2>
          <p className="text-sm text-slate-400">
            Configure the real bKash, Nagad, Rocket, Bank, or USDT numbers shown to players on Deposit.
          </p>
        </div>

        {notice && (
          <p className={`rounded-lg border px-4 py-2.5 text-sm ${notice.kind === 'ok' ? 'border-emerald-500/40 bg-emerald-950/50 text-emerald-200' : 'border-rose-500/40 bg-rose-950/50 text-rose-200'}`}>
            {notice.text}
          </p>
        )}

        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            runAction(async () => {
              if (isCloudMode) {
                await saveCloudPaymentMethod({
                  name: pmName,
                  type: pmType,
                  accountNumber: pmNumber,
                  accountName: pmAccountName,
                  minAmount: Number(pmMin) || 100,
                  maxAmount: Number(pmMax) || 50000,
                  instructions: pmInstructions,
                  active: true,
                });
              } else {
                await apiRequest('/api/admin/payment-methods', {
                  method: 'POST',
                  token,
                  body: {
                    name: pmName,
                    type: pmType,
                    accountNumber: pmNumber,
                    accountName: pmAccountName,
                    minAmount: Number(pmMin) || 100,
                    maxAmount: Number(pmMax) || 50000,
                    instructions: pmInstructions,
                  },
                });
              }
              setPmName('');
              setPmNumber('');
              setPmAccountName('');
              setPmInstructions('');
            }, 'Payment method added.');
          }}
          className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3"
        >
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input
              required
              placeholder="Label (e.g. bKash Personal)"
              value={pmName}
              onChange={(e) => setPmName(e.target.value)}
              className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white"
            />
            <select
              value={pmType}
              onChange={(e) => setPmType(e.target.value as PaymentMethodItem['type'])}
              className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white"
            >
              <option value="bkash">bKash</option>
              <option value="nagad">Nagad</option>
              <option value="rocket">Rocket</option>
              <option value="bank">Bank</option>
              <option value="usdt">USDT</option>
              <option value="other">Other</option>
            </select>
            <input
              required
              placeholder="Account Number"
              value={pmNumber}
              onChange={(e) => setPmNumber(e.target.value)}
              className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white font-mono-num"
            />
            <input
              placeholder="Account Name (Optional)"
              value={pmAccountName}
              onChange={(e) => setPmAccountName(e.target.value)}
              className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white"
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input
              type="number"
              placeholder="Min Amount"
              value={pmMin}
              onChange={(e) => setPmMin(e.target.value)}
              className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white font-mono-num"
            />
            <input
              type="number"
              placeholder="Max Amount"
              value={pmMax}
              onChange={(e) => setPmMax(e.target.value)}
              className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white font-mono-num"
            />
            <input
              placeholder="Instructions (Optional)"
              value={pmInstructions}
              onChange={(e) => setPmInstructions(e.target.value)}
              className="md:col-span-2 h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white"
            />
          </div>
          <button type="submit" className="h-9 rounded-lg bg-amber-400 px-5 text-xs font-bold text-slate-950 cursor-pointer">
            Add Payment Method
          </button>
        </form>

        <div className="space-y-2.5">
          {(data?.paymentMethods || []).length === 0 ? (
            <p className="text-sm text-slate-400">No payment methods configured yet.</p>
          ) : (
            data?.paymentMethods.map((pm) => (
              <div key={pm.id} className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-3">
                <div>
                  <p className="font-semibold text-white text-sm">{pm.name}</p>
                  <p className="font-mono-num text-xs text-cyan-400">{pm.accountNumber}</p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    runAction(
                      () =>
                        isCloudMode
                          ? deleteCloudDoc('paymentMethods', pm.id)
                          : apiRequest(`/api/admin/payment-methods/${pm.id}`, { method: 'DELETE', token }),
                      'Removed payment method.'
                    )
                  }
                  className="text-slate-400 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  if (mode === 'settings') {
    return (
      <div className="space-y-6">
        <h2 className="font-display text-xl font-bold text-white">Site & Support Settings</h2>

        {notice && (
          <p className={`rounded-lg border px-4 py-2.5 text-sm ${notice.kind === 'ok' ? 'border-emerald-500/40 bg-emerald-950/50 text-emerald-200' : 'border-rose-500/40 bg-rose-950/50 text-rose-200'}`}>
            {notice.text}
          </p>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runAction(
              () =>
                isCloudMode
                  ? bumpPublicDataVersion({
                      settings: { siteName, currencySymbol, registrationOpen, maintenanceMode },
                    })
                  : apiRequest('/api/admin/settings', {
                      method: 'PUT',
                      token,
                      body: { siteName, currencySymbol, registrationOpen, maintenanceMode },
                    }),
              'Site settings updated.'
            );
          }}
          className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-4"
        >
          <h3 className="text-sm font-semibold text-white">General</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs text-slate-400">Site Name</label>
              <input
                value={siteName}
                onChange={(e) => setSiteName(e.target.value)}
                className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-slate-400">Currency Symbol</label>
              <input
                value={currencySymbol}
                onChange={(e) => setCurrencySymbol(e.target.value)}
                className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white font-mono-num"
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-6 text-sm text-slate-200">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={registrationOpen}
                onChange={(e) => setRegistrationOpen(e.target.checked)}
                className="accent-cyan-400"
              />
              Allow New Registrations
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={maintenanceMode}
                onChange={(e) => setMaintenanceMode(e.target.checked)}
                className="accent-amber-400"
              />
              Maintenance Mode
            </label>
          </div>
          <button type="submit" className="h-9 rounded-lg bg-cyan-500 px-5 text-xs font-bold text-slate-950 cursor-pointer">
            Save General Settings
          </button>
        </form>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runAction(
              () =>
                isCloudMode
                  ? bumpPublicDataVersion({ supportLinks: { whatsapp, facebook, telegram, liveChat } })
                  : apiRequest('/api/admin/support', {
                      method: 'PUT',
                      token,
                      body: { whatsapp, facebook, telegram, liveChat },
                    }),
              'Support links saved.'
            );
          }}
          className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-4"
        >
          <h3 className="text-sm font-semibold text-white">Floating Support Channels</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              placeholder="WhatsApp URL (https://wa.me/...)"
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white"
            />
            <input
              placeholder="Telegram URL (https://t.me/...)"
              value={telegram}
              onChange={(e) => setTelegram(e.target.value)}
              className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white"
            />
            <input
              placeholder="Facebook URL (https://facebook.com/...)"
              value={facebook}
              onChange={(e) => setFacebook(e.target.value)}
              className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white"
            />
            <input
              placeholder="Live Chat URL (https://...)"
              value={liveChat}
              onChange={(e) => setLiveChat(e.target.value)}
              className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white"
            />
          </div>
          <button type="submit" className="h-9 rounded-lg bg-cyan-500 px-5 text-xs font-bold text-slate-950 cursor-pointer">
            Save Support Links
          </button>
        </form>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (isCloudMode) {
              setNotice({
                kind: 'err',
                text: 'Password change applies only to backend server logins. In Netlify cloud mode, admin login uses Google Sign-In.',
              });
              return;
            }
            runAction(async () => {
              await apiRequest('/api/admin/password', {
                method: 'POST',
                token,
                body: { currentPassword, newPassword },
              });
              setCurrentPassword('');
              setNewPassword('');
            }, 'Admin password updated.');
          }}
          className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-4 max-w-lg"
        >
          <h3 className="text-sm font-semibold text-white">Change Admin Password</h3>
          <input
            type="password"
            required
            placeholder="Current Password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white"
          />
          <input
            type="password"
            required
            placeholder="New Password (min 6 chars)"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white"
          />
          <button type="submit" className="h-9 rounded-lg bg-amber-400 px-5 text-xs font-bold text-slate-950 cursor-pointer">
            Update Password
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h2 className="font-display text-xl font-bold text-white">Lobby Content Manager</h2>

      {notice && (
        <p className={`rounded-lg border px-4 py-2.5 text-sm ${notice.kind === 'ok' ? 'border-emerald-500/40 bg-emerald-950/50 text-emerald-200' : 'border-rose-500/40 bg-rose-950/50 text-rose-200'}`}>
          {notice.text}
        </p>
      )}

      {/* Announcement */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          runAction(
            () =>
              isCloudMode
                ? bumpPublicDataVersion({ announcement })
                : apiRequest('/api/admin/announcement', { method: 'PUT', token, body: { announcement } }),
            'Announcement saved.'
          );
        }}
        className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3"
      >
        <h3 className="text-sm font-semibold text-white">Announcement Marquee</h3>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            value={announcement}
            onChange={(e) => setAnnouncement(e.target.value)}
            placeholder="Enter announcement text shown at top of lobby"
            className="flex-1 h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white"
          />
          <button type="submit" className="h-10 rounded-lg bg-cyan-500 px-5 text-xs font-bold text-slate-950 cursor-pointer">
            Publish
          </button>
        </div>
      </form>

      {/* Banners */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
        <h3 className="text-sm font-semibold text-white">Home Banners</h3>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runAction(async () => {
              if (isCloudMode) {
                await saveCloudBanner({
                  title: bannerTitle || 'Banner',
                  imageUrl: bannerImage,
                  targetUrl: bannerTarget,
                  order: (data?.banners.length || 0) + 1,
                  active: true,
                });
              } else {
                await apiRequest('/api/admin/banners', {
                  method: 'POST',
                  token,
                  body: { title: bannerTitle, imageUrl: bannerImage, targetUrl: bannerTarget },
                });
              }
              setBannerTitle('');
              setBannerImage('');
              setBannerTarget('');
            }, 'Banner added.');
          }}
          className="grid grid-cols-1 md:grid-cols-4 gap-2.5"
        >
          <input placeholder="Banner Title" value={bannerTitle} onChange={(e) => setBannerTitle(e.target.value)} className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white" />
          <input required type="url" placeholder="Image URL (https://...)" value={bannerImage} onChange={(e) => setBannerImage(e.target.value)} className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white" />
          <input placeholder="Link URL (Optional)" value={bannerTarget} onChange={(e) => setBannerTarget(e.target.value)} className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white" />
          <button type="submit" className="h-10 rounded-lg bg-amber-400 px-4 text-xs font-bold text-slate-950 cursor-pointer">Add Banner</button>
        </form>
        <div className="space-y-2">
          {data?.banners.map((b) => (
            <div key={b.id} className="flex items-center justify-between rounded-lg bg-slate-950/70 px-3 py-2 text-sm">
              <span className="truncate text-white">{b.title}</span>
              <button type="button" onClick={() => runAction(() => isCloudMode ? deleteCloudDoc('banners', b.id) : apiRequest(`/api/admin/banners/${b.id}`, { method: 'DELETE', token }), 'Banner deleted.')} className="text-slate-400 hover:text-rose-400 cursor-pointer">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Promotions */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
        <h3 className="text-sm font-semibold text-white">Promotions</h3>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runAction(async () => {
              if (isCloudMode) {
                await saveCloudPromotion({
                  title: promoTitle,
                  bonusLabel: promoBonus,
                  description: promoDesc,
                  imageUrl: promoImg,
                  active: true,
                });
              } else {
                await apiRequest('/api/admin/promotions', {
                  method: 'POST',
                  token,
                  body: { title: promoTitle, bonusLabel: promoBonus, description: promoDesc, imageUrl: promoImg },
                });
              }
              setPromoTitle('');
              setPromoBonus('');
              setPromoDesc('');
              setPromoImg('');
            }, 'Promotion added.');
          }}
          className="grid grid-cols-1 md:grid-cols-2 gap-2.5"
        >
          <input required placeholder="Promotion Title" value={promoTitle} onChange={(e) => setPromoTitle(e.target.value)} className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white" />
          <input placeholder="Bonus Label (e.g. 100%)" value={promoBonus} onChange={(e) => setPromoBonus(e.target.value)} className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white" />
          <input placeholder="Description" value={promoDesc} onChange={(e) => setPromoDesc(e.target.value)} className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white" />
          <input placeholder="Image URL (Optional)" value={promoImg} onChange={(e) => setPromoImg(e.target.value)} className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white" />
          <button type="submit" className="h-10 w-fit rounded-lg bg-amber-400 px-5 text-xs font-bold text-slate-950 cursor-pointer">Add Promotion</button>
        </form>
        <div className="space-y-2">
          {data?.promotions.map((p) => (
            <div key={p.id} className="flex items-center justify-between rounded-lg bg-slate-950/70 px-3 py-2 text-sm">
              <span className="truncate text-white">{p.title} {p.bonusLabel && <span className="text-amber-300 ml-2 text-xs">{p.bonusLabel}</span>}</span>
              <button type="button" onClick={() => runAction(() => isCloudMode ? deleteCloudDoc('promotions', p.id) : apiRequest(`/api/admin/promotions/${p.id}`, { method: 'DELETE', token }), 'Promotion deleted.')} className="text-slate-400 hover:text-rose-400 cursor-pointer">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Missions & VIP side by side */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
          <h3 className="text-sm font-semibold text-white">Missions</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runAction(async () => {
                if (isCloudMode) {
                  await saveCloudMission({
                    title: missionTitle,
                    requirement: missionReq,
                    description: missionReq,
                    rewardAmount: Number(missionReward) || 0,
                    active: true,
                  });
                } else {
                  await apiRequest('/api/admin/missions', {
                    method: 'POST',
                    token,
                    body: { title: missionTitle, requirement: missionReq, rewardAmount: Number(missionReward) || 0 },
                  });
                }
                setMissionTitle('');
                setMissionReq('');
                setMissionReward('');
              }, 'Mission added.');
            }}
            className="space-y-2.5"
          >
            <input required placeholder="Mission Title" value={missionTitle} onChange={(e) => setMissionTitle(e.target.value)} className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white" />
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="Requirement" value={missionReq} onChange={(e) => setMissionReq(e.target.value)} className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white" />
              <input type="number" placeholder="Reward" value={missionReward} onChange={(e) => setMissionReward(e.target.value)} className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white font-mono-num" />
            </div>
            <button type="submit" className="h-9 rounded-lg bg-amber-400 px-4 text-xs font-bold text-slate-950 cursor-pointer">Add Mission</button>
          </form>
          <div className="space-y-1.5">
            {data?.missions.map((m) => (
              <div key={m.id} className="flex items-center justify-between rounded-lg bg-slate-950/70 px-3 py-2 text-xs">
                <span className="text-white">{m.title}</span>
                <button type="button" onClick={() => runAction(() => isCloudMode ? deleteCloudDoc('missions', m.id) : apiRequest(`/api/admin/missions/${m.id}`, { method: 'DELETE', token }), 'Mission deleted.')} className="text-slate-400 hover:text-rose-400 cursor-pointer"><Trash2 className="h-3.5 w-3.5" /></button>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
          <h3 className="text-sm font-semibold text-white">VIP Levels</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runAction(async () => {
                if (isCloudMode) {
                  await saveCloudVipLevel({
                    levelName: vipName,
                    minTurnover: Number(vipTurnover) || 0,
                    rebatePercent: Number(vipRebate) || 0,
                    upgradeBonus: Number(vipBonus) || 0,
                  });
                } else {
                  await apiRequest('/api/admin/vip', {
                    method: 'POST',
                    token,
                    body: {
                      levelName: vipName,
                      minTurnover: Number(vipTurnover) || 0,
                      rebatePercent: Number(vipRebate) || 0,
                      upgradeBonus: Number(vipBonus) || 0,
                    },
                  });
                }
                setVipName('');
                setVipTurnover('');
                setVipRebate('');
                setVipBonus('');
              }, 'VIP level added.');
            }}
            className="space-y-2.5"
          >
            <input required placeholder="Level Name (e.g. VIP 1)" value={vipName} onChange={(e) => setVipName(e.target.value)} className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white" />
            <div className="grid grid-cols-3 gap-2">
              <input type="number" placeholder="Min Turnover" value={vipTurnover} onChange={(e) => setVipTurnover(e.target.value)} className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-white font-mono-num" />
              <input type="number" step="0.1" placeholder="Rebate %" value={vipRebate} onChange={(e) => setVipRebate(e.target.value)} className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-white font-mono-num" />
              <input type="number" placeholder="Bonus" value={vipBonus} onChange={(e) => setVipBonus(e.target.value)} className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-white font-mono-num" />
            </div>
            <button type="submit" className="h-9 rounded-lg bg-amber-400 px-4 text-xs font-bold text-slate-950 cursor-pointer">Add VIP Tier</button>
          </form>
          <div className="space-y-1.5">
            {data?.vipLevels.map((v) => (
              <div key={v.id} className="flex items-center justify-between rounded-lg bg-slate-950/70 px-3 py-2 text-xs">
                <span className="text-white">{v.levelName} · {v.rebatePercent}% rebate</span>
                <button type="button" onClick={() => runAction(() => isCloudMode ? deleteCloudDoc('vipLevels', v.id) : apiRequest(`/api/admin/vip/${v.id}`, { method: 'DELETE', token }), 'VIP tier deleted.')} className="text-slate-400 hover:text-rose-400 cursor-pointer"><Trash2 className="h-3.5 w-3.5" /></button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
