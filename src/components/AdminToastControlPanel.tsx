import React, { useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  Layers,
  Moon,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import {
  DEFAULT_TOAST_POPUP_SETTINGS,
  TOAST_ACTIVITY_CATALOG,
  TOAST_CATEGORY_META,
  mergeToastPopupSettings,
  playToastPopupSound,
} from '../services/toastNotificationService';
import {
  ToastActivityCategory,
  ToastActivityKey,
  ToastPopupDurationSec,
  ToastPopupPosition,
  ToastPopupPriority,
  ToastPopupSettings,
  ToastThemeAppearance,
} from '../types';

const DURATION_OPTIONS: ToastPopupDurationSec[] = [2, 3, 5, 10];
const APPEARANCE_OPTIONS: Array<{ id: ToastThemeAppearance; label: string; desc: string }> = [
  { id: 'adaptive', label: 'Clean Adaptive', desc: 'Crisp surface matched to active theme' },
  { id: 'elevated_glass', label: 'Elevated Glass', desc: 'Frosted backdrop with gold accent border' },
  { id: 'high_contrast', label: 'High Contrast', desc: 'Maximum legibility & bold border contrast' },
];
const PRIORITY_OPTIONS: Array<{ id: ToastPopupPriority; label: string }> = [
  { id: 'normal', label: 'Normal' },
  { id: 'important', label: 'Important' },
  { id: 'critical', label: 'Critical' },
];

export const AdminToastControlPanel: React.FC = () => {
  const {
    toastPopupSettings,
    saveToastPopupSettings,
    pushToast,
    requestConfirmation,
    effectiveColorMode,
  } = usePlatform();

  const [draft, setDraft] = useState<ToastPopupSettings>(() =>
    mergeToastPopupSettings(toastPopupSettings)
  );
  const [saving, setSaving] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<ToastActivityCategory | 'ALL'>('ALL');
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  useEffect(() => {
    if (!hasUnsavedChanges) {
      setDraft(mergeToastPopupSettings(toastPopupSettings));
    }
  }, [toastPopupSettings, hasUnsavedChanges]);

  const isLight = effectiveColorMode === 'light';

  const totalCount = TOAST_ACTIVITY_CATALOG.length;
  const enabledCount = useMemo(
    () => TOAST_ACTIVITY_CATALOG.filter((item) => Boolean(draft.activities[item.key])).length,
    [draft.activities]
  );
  const allDisabled = enabledCount === 0;

  const filteredItemsByCategory = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const grouped: Record<ToastActivityCategory, typeof TOAST_ACTIVITY_CATALOG> = {
      account_profile: [],
      financial: [],
      music_video: [],
      calls_comm: [],
      security_admin: [],
    };
    for (const item of TOAST_ACTIVITY_CATALOG) {
      if (selectedCategory !== 'ALL' && item.category !== selectedCategory) continue;
      if (
        q &&
        !item.label.toLowerCase().includes(q) &&
        !item.description.toLowerCase().includes(q) &&
        !item.key.toLowerCase().includes(q)
      ) {
        continue;
      }
      grouped[item.category].push(item);
    }
    return grouped;
  }, [searchTerm, selectedCategory]);

  const updateActivityToggle = (key: ToastActivityKey, nextVal: boolean) => {
    setDraft((prev) => ({
      ...prev,
      activities: {
        ...prev.activities,
        [key]: nextVal,
      },
    }));
    setHasUnsavedChanges(true);
  };

  const handleEnableAll = () => {
    const allOn = { ...draft.activities };
    for (const item of TOAST_ACTIVITY_CATALOG) {
      allOn[item.key] = true;
    }
    setDraft((prev) => ({
      ...prev,
      activities: allOn,
    }));
    setHasUnsavedChanges(true);
  };

  const handleDisableAll = () => {
    const allOff = { ...draft.activities };
    for (const item of TOAST_ACTIVITY_CATALOG) {
      allOff[item.key] = false;
    }
    setDraft((prev) => ({
      ...prev,
      activities: allOff,
    }));
    setHasUnsavedChanges(true);
  };

  const handleCategoryBulkToggle = (category: ToastActivityCategory, enable: boolean) => {
    const nextActivities = { ...draft.activities };
    for (const item of TOAST_ACTIVITY_CATALOG) {
      if (item.category === category) {
        nextActivities[item.key] = enable;
      }
    }
    setDraft((prev) => ({
      ...prev,
      activities: nextActivities,
    }));
    setHasUnsavedChanges(true);
  };

  const handleRestoreDefaults = async () => {
    const ok = await requestConfirmation({
      title: 'Restore Default Toast Pop-up Controls?',
      message:
        'This resets all 47 Toast Pop-up activity switches and display settings to recommended Kamweflex defaults (essential financial, call, upload, and security popups ON; routine noise OFF). Click Save Changes afterwards to apply live.',
      confirmLabel: 'Restore Defaults',
      cancelLabel: 'Cancel',
      tone: 'warning',
    });
    if (!ok) return;
    setDraft(mergeToastPopupSettings(DEFAULT_TOAST_POPUP_SETTINGS));
    setHasUnsavedChanges(true);
  };

  const handlePreviewSample = (
    sampleMsg = 'Sample Toast Pop-up Preview: Wallet credited +250 K M Coins — tap X or wait to auto-dismiss.',
    sampleTone: 'success' | 'info' | 'warning' | 'error' = 'success'
  ) => {
    if (draft.soundEnabled) {
      playToastPopupSound(draft.defaultPriority, sampleTone);
    }
    pushToast(sampleMsg, sampleTone, {
      bypassAdminGate: true,
      priority: draft.defaultPriority,
    });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const ok = await saveToastPopupSettings(draft);
      if (ok) {
        setHasUnsavedChanges(false);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Strict Isolation Guarantee Banner */}
      <div
        className={`rounded-2xl border p-5 ${
          isLight
            ? 'bg-white border-zinc-200 text-zinc-900 shadow-sm'
            : 'bg-zinc-900/90 border-zinc-800 text-white'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
                <BellRing className="w-5 h-5" />
              </div>
              <h2 className="text-lg sm:text-xl font-black tracking-tight">
                Toast Pop-up Notification Control
              </h2>
              <span className="px-2.5 py-0.5 rounded-md text-[11px] font-extrabold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                {allDisabled ? 'All Popups Paused (0 Active)' : `${enabledCount} / ${totalCount} Enabled`}
              </span>
              {hasUnsavedChanges && (
                <span className="px-2.5 py-0.5 rounded-md text-[11px] font-extrabold bg-amber-500/20 text-amber-400 border border-amber-500/40">
                  Unsaved Changes
                </span>
              )}
            </div>
            <p className={`text-xs sm:text-sm ${isLight ? 'text-zinc-600' : 'text-zinc-400'}`}>
              Control temporary floating on-screen toast alerts across all Kamweflex user sessions in real time.
            </p>
          </div>

          {/* Primary Action Toolbar */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleEnableAll}
              className={`px-3 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                isLight
                  ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300'
                  : 'bg-emerald-950/60 hover:bg-emerald-900/70 text-emerald-300 border-emerald-500/30'
              }`}
            >
              Enable All
            </button>
            <button
              type="button"
              onClick={handleDisableAll}
              className={`px-3 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                isLight
                  ? 'bg-red-50 hover:bg-red-100 text-red-800 border-red-300'
                  : 'bg-red-950/60 hover:bg-red-900/70 text-red-300 border-red-500/30'
              }`}
            >
              Disable All
            </button>
            <button
              type="button"
              onClick={() => void handleRestoreDefaults()}
              className={`px-3 py-2 rounded-xl text-xs font-extrabold border flex items-center gap-1.5 transition cursor-pointer ${
                isLight
                  ? 'bg-zinc-100 hover:bg-zinc-200 text-zinc-800 border-zinc-300'
                  : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border-zinc-700'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restore Defaults</span>
            </button>
            <button
              type="button"
              onClick={() => handlePreviewSample()}
              className={`px-3 py-2 rounded-xl text-xs font-extrabold border flex items-center gap-1.5 transition cursor-pointer ${
                isLight
                  ? 'bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border-cyan-300'
                  : 'bg-cyan-950/60 hover:bg-cyan-900/70 text-cyan-300 border-cyan-500/30'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Preview Sample Popup</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="px-4 py-2 rounded-xl text-xs font-black bg-amber-500 hover:bg-amber-400 text-zinc-950 shadow-lg flex items-center gap-1.5 transition disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Syncing Live...' : 'Save Changes'}</span>
            </button>
          </div>
        </div>

        {/* Strict Separation Notice */}
        <div
          className={`mt-4 rounded-xl border px-3.5 py-2.5 flex items-start gap-2.5 text-xs ${
            isLight
              ? 'bg-blue-50 border-blue-200 text-blue-900'
              : 'bg-blue-950/40 border-blue-500/30 text-blue-200'
          }`}
        >
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-blue-400" />
          <div>
            <span className="font-extrabold">Strict Profile Notification Isolation Active:</span>{' '}
            These switches govern <span className="underline font-bold">only</span> temporary floating on-screen toast popups. User Profile Notifications (in-app notification history, unread badges, personal notification settings, and direct messages) remain 100% untouched.
          </div>
        </div>
      </div>

      {/* Popup Display Settings */}
      <div
        className={`rounded-2xl border p-5 space-y-5 ${
          isLight
            ? 'bg-white border-zinc-200 text-zinc-900 shadow-sm'
            : 'bg-zinc-900/90 border-zinc-800 text-white'
        }`}
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-amber-400" />
            <h3 className="text-sm sm:text-base font-extrabold">Popup Display & Appearance Settings</h3>
          </div>
          {draft.updatedAtIso && (
            <span className="text-[11px] text-zinc-500 font-semibold">
              Last synced by {draft.updatedByName || 'Admin'} •{' '}
              {new Date(draft.updatedAtIso).toLocaleString()}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {/* Duration */}
          <div
            className={`rounded-xl border p-3.5 space-y-2 ${
              isLight ? 'bg-zinc-50 border-zinc-200' : 'bg-zinc-950/60 border-zinc-800'
            }`}
          >
            <div className="text-xs font-extrabold uppercase tracking-wider text-amber-500">
              Popup Duration
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {DURATION_OPTIONS.map((sec) => {
                const active = draft.durationSec === sec;
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => {
                      setDraft((p) => ({ ...p, durationSec: sec }));
                      setHasUnsavedChanges(true);
                    }}
                    className={`py-2 rounded-lg text-xs font-black border transition cursor-pointer ${
                      active
                        ? 'bg-amber-500 text-zinc-950 border-amber-400'
                        : isLight
                        ? 'bg-white text-zinc-700 border-zinc-300 hover:bg-zinc-100'
                        : 'bg-zinc-900 text-zinc-300 border-zinc-700 hover:bg-zinc-800'
                    }`}
                  >
                    {sec}s
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-zinc-500">Auto-dismiss timer for floating popups.</p>
          </div>

          {/* Position */}
          <div
            className={`rounded-xl border p-3.5 space-y-2 ${
              isLight ? 'bg-zinc-50 border-zinc-200' : 'bg-zinc-950/60 border-zinc-800'
            }`}
          >
            <div className="text-xs font-extrabold uppercase tracking-wider text-amber-500">
              Screen Position
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(['top', 'bottom'] as ToastPopupPosition[]).map((pos) => {
                const active = draft.position === pos;
                return (
                  <button
                    key={pos}
                    type="button"
                    onClick={() => {
                      setDraft((p) => ({ ...p, position: pos }));
                      setHasUnsavedChanges(true);
                    }}
                    className={`py-2 rounded-lg text-xs font-black uppercase border transition cursor-pointer ${
                      active
                        ? 'bg-amber-500 text-zinc-950 border-amber-400'
                        : isLight
                        ? 'bg-white text-zinc-700 border-zinc-300 hover:bg-zinc-100'
                        : 'bg-zinc-900 text-zinc-300 border-zinc-700 hover:bg-zinc-800'
                    }`}
                  >
                    {pos === 'top' ? 'Top Right' : 'Bottom Safe'}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-zinc-500">
              Bottom Safe automatically clears the Music Player bar.
            </p>
          </div>

          {/* Sound & Animation */}
          <div
            className={`rounded-xl border p-3.5 space-y-2 ${
              isLight ? 'bg-zinc-50 border-zinc-200' : 'bg-zinc-950/60 border-zinc-800'
            }`}
          >
            <div className="text-xs font-extrabold uppercase tracking-wider text-amber-500">
              Sound & Motion
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  const nextSound = !draft.soundEnabled;
                  setDraft((p) => ({ ...p, soundEnabled: nextSound }));
                  setHasUnsavedChanges(true);
                  if (nextSound) playToastPopupSound(draft.defaultPriority, 'success');
                }}
                className={`py-2 px-2 rounded-lg text-xs font-black border flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  draft.soundEnabled
                    ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
                    : isLight
                    ? 'bg-white text-zinc-600 border-zinc-300'
                    : 'bg-zinc-900 text-zinc-400 border-zinc-700'
                }`}
              >
                {draft.soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                <span>Sound {draft.soundEnabled ? 'ON' : 'OFF'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraft((p) => ({ ...p, animationEnabled: !p.animationEnabled }));
                  setHasUnsavedChanges(true);
                }}
                className={`py-2 px-2 rounded-lg text-xs font-black border flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  draft.animationEnabled
                    ? 'bg-cyan-500/20 text-cyan-400 border-cyan-500/40'
                    : isLight
                    ? 'bg-white text-zinc-600 border-zinc-300'
                    : 'bg-zinc-900 text-zinc-400 border-zinc-700'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Anim {draft.animationEnabled ? 'ON' : 'OFF'}</span>
              </button>
            </div>
            <p className="text-[11px] text-zinc-500">Subtle chime & smooth transition control.</p>
          </div>

          {/* Priority Level */}
          <div
            className={`rounded-xl border p-3.5 space-y-2 ${
              isLight ? 'bg-zinc-50 border-zinc-200' : 'bg-zinc-950/60 border-zinc-800'
            }`}
          >
            <div className="text-xs font-extrabold uppercase tracking-wider text-amber-500">
              Default Priority
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {PRIORITY_OPTIONS.map((opt) => {
                const active = draft.defaultPriority === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setDraft((p) => ({ ...p, defaultPriority: opt.id }));
                      setHasUnsavedChanges(true);
                    }}
                    className={`py-2 rounded-lg text-[11px] font-black border transition cursor-pointer ${
                      active
                        ? 'bg-amber-500 text-zinc-950 border-amber-400'
                        : isLight
                        ? 'bg-white text-zinc-700 border-zinc-300 hover:bg-zinc-100'
                        : 'bg-zinc-900 text-zinc-300 border-zinc-700 hover:bg-zinc-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-zinc-500">Priority badge shown on important/critical alerts.</p>
          </div>
        </div>

        {/* Light Mode & Dark Mode Appearance + Side-by-Side Live Preview */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
          {/* Light Mode Style */}
          <div
            className={`rounded-xl border p-4 space-y-3 ${
              isLight ? 'bg-zinc-50 border-zinc-200' : 'bg-zinc-950/60 border-zinc-800'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold flex items-center gap-1.5">
                <Sun className="w-4 h-4 text-amber-500" />
                <span>Light Mode Appearance</span>
              </span>
              <span className="text-[11px] text-zinc-500 font-semibold">Live Light Preview</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {APPEARANCE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setDraft((p) => ({ ...p, lightModeAppearance: opt.id }));
                    setHasUnsavedChanges(true);
                  }}
                  className={`p-2 rounded-lg border text-left transition cursor-pointer ${
                    draft.lightModeAppearance === opt.id
                      ? 'bg-amber-500/20 border-amber-500 text-amber-500 font-black'
                      : isLight
                      ? 'bg-white border-zinc-300 text-zinc-700'
                      : 'bg-zinc-900 border-zinc-700 text-zinc-300'
                  }`}
                >
                  <div className="text-[11px] font-extrabold">{opt.label}</div>
                  <div className="text-[10px] opacity-75 line-clamp-1">{opt.desc}</div>
                </button>
              ))}
            </div>
            <div className="rounded-xl bg-zinc-100 p-3 border border-zinc-300">
              <div
                className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold flex items-center justify-between gap-2 ${
                  draft.lightModeAppearance === 'high_contrast'
                    ? 'bg-white border-zinc-900 text-zinc-950 shadow-md'
                    : draft.lightModeAppearance === 'adaptive'
                    ? 'bg-white/95 border-emerald-300 text-emerald-950'
                    : 'bg-white/90 border-amber-500/40 text-zinc-900 shadow-sm'
                }`}
              >
                <span>✓ Deposit confirmed: +500 K M Coins added to wallet.</span>
                <span className="text-[10px] text-zinc-500 font-bold">{draft.durationSec}s</span>
              </div>
            </div>
          </div>

          {/* Dark Mode Style */}
          <div
            className={`rounded-xl border p-4 space-y-3 ${
              isLight ? 'bg-zinc-50 border-zinc-200' : 'bg-zinc-950/60 border-zinc-800'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold flex items-center gap-1.5">
                <Moon className="w-4 h-4 text-cyan-400" />
                <span>Dark Mode Appearance</span>
              </span>
              <span className="text-[11px] text-zinc-500 font-semibold">Live Dark Preview</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {APPEARANCE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setDraft((p) => ({ ...p, darkModeAppearance: opt.id }));
                    setHasUnsavedChanges(true);
                  }}
                  className={`p-2 rounded-lg border text-left transition cursor-pointer ${
                    draft.darkModeAppearance === opt.id
                      ? 'bg-amber-500/20 border-amber-500 text-amber-400 font-black'
                      : isLight
                      ? 'bg-white border-zinc-300 text-zinc-700'
                      : 'bg-zinc-900 border-zinc-700 text-zinc-300'
                  }`}
                >
                  <div className="text-[11px] font-extrabold">{opt.label}</div>
                  <div className="text-[10px] opacity-75 line-clamp-1">{opt.desc}</div>
                </button>
              ))}
            </div>
            <div className="rounded-xl bg-zinc-950 p-3 border border-zinc-800">
              <div
                className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold flex items-center justify-between gap-2 ${
                  draft.darkModeAppearance === 'high_contrast'
                    ? 'bg-black border-amber-400 text-white shadow-md'
                    : draft.darkModeAppearance === 'adaptive'
                    ? 'bg-zinc-900 border-emerald-500/40 text-emerald-100'
                    : 'bg-zinc-950/95 border-amber-500/40 text-emerald-100 shadow-md'
                }`}
              >
                <span>✓ Deposit confirmed: +500 K M Coins added to wallet.</span>
                <span className="text-[10px] text-amber-400 font-bold">{draft.durationSec}s</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Search & Category Filter Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search any of the 47 toast popup activities (e.g., deposit, call, upload, sync room)..."
            className={`w-full pl-10 pr-4 py-2.5 rounded-xl border text-xs sm:text-sm font-medium focus:outline-none focus:border-amber-500 ${
              isLight
                ? 'bg-white border-zinc-300 text-zinc-900 placeholder:text-zinc-400'
                : 'bg-zinc-900 border-zinc-800 text-white placeholder:text-zinc-500'
            }`}
          />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          <button
            type="button"
            onClick={() => setSelectedCategory('ALL')}
            className={`px-3 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap border transition cursor-pointer ${
              selectedCategory === 'ALL'
                ? 'bg-amber-500 text-zinc-950 border-amber-400'
                : isLight
                ? 'bg-white text-zinc-700 border-zinc-300'
                : 'bg-zinc-900 text-zinc-300 border-zinc-800'
            }`}
          >
            All Categories ({totalCount})
          </button>
          {TOAST_CATEGORY_META.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap border transition cursor-pointer ${
                selectedCategory === cat.id
                  ? 'bg-amber-500 text-zinc-950 border-amber-400'
                  : isLight
                  ? 'bg-white text-zinc-700 border-zinc-300'
                  : 'bg-zinc-900 text-zinc-300 border-zinc-800'
              }`}
            >
              {cat.code}. {cat.title.split(' ')[0]}
            </button>
          ))}
        </div>
      </div>

      {/* Category A–F Cards with Individual Activity ON/OFF Switches */}
      <div className="space-y-4">
        {TOAST_CATEGORY_META.map((cat) => {
          const items = filteredItemsByCategory[cat.id] || [];
          if (items.length === 0) return null;

          const allCatItems = TOAST_ACTIVITY_CATALOG.filter((i) => i.category === cat.id);
          const catEnabledCount = allCatItems.filter((i) => Boolean(draft.activities[i.key])).length;
          const isCollapsed = Boolean(collapsedCategories[cat.id]);

          return (
            <div
              key={cat.id}
              className={`rounded-2xl border overflow-hidden ${
                isLight
                  ? 'bg-white border-zinc-200 text-zinc-900 shadow-sm'
                  : 'bg-zinc-900/90 border-zinc-800 text-white'
              }`}
            >
              {/* Category Header */}
              <div
                className={`px-4 sm:px-5 py-3.5 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  isLight ? 'bg-zinc-50 border-zinc-200' : 'bg-zinc-950/70 border-zinc-800'
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    setCollapsedCategories((prev) => ({ ...prev, [cat.id]: !prev[cat.id] }))
                  }
                  className="flex items-start sm:items-center gap-3 text-left cursor-pointer"
                >
                  <span className="w-7 h-7 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-400 font-black text-xs flex items-center justify-center shrink-0">
                    {cat.code}
                  </span>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-sm font-black">{cat.title}</h4>
                      <span
                        className={`text-[11px] font-extrabold px-2 py-0.5 rounded-md ${
                          catEnabledCount > 0
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : 'bg-zinc-500/15 text-zinc-400'
                        }`}
                      >
                        {catEnabledCount} / {allCatItems.length} ON
                      </span>
                    </div>
                    <p className="text-xs text-zinc-500">{cat.subtitle}</p>
                  </div>
                  {isCollapsed ? (
                    <ChevronDown className="w-4 h-4 text-zinc-400 ml-1 shrink-0" />
                  ) : (
                    <ChevronUp className="w-4 h-4 text-zinc-400 ml-1 shrink-0" />
                  )}
                </button>

                <div className="flex items-center gap-2 self-end sm:self-auto">
                  <button
                    type="button"
                    onClick={() => handleCategoryBulkToggle(cat.id, true)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold border transition cursor-pointer ${
                      isLight
                        ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300'
                        : 'bg-emerald-950/50 hover:bg-emerald-900/60 text-emerald-300 border-emerald-500/30'
                    }`}
                  >
                    All ON
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCategoryBulkToggle(cat.id, false)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold border transition cursor-pointer ${
                      isLight
                        ? 'bg-zinc-100 hover:bg-zinc-200 text-zinc-700 border-zinc-300'
                        : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border-zinc-700'
                    }`}
                  >
                    All OFF
                  </button>
                </div>
              </div>

              {/* Activity Rows */}
              {!isCollapsed && (
                <div className="divide-y divide-zinc-800/40">
                  {items.map((item) => {
                    const isEnabled = Boolean(draft.activities[item.key]);
                    return (
                      <div
                        key={item.key}
                        className={`px-4 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${
                          isLight ? 'hover:bg-zinc-50' : 'hover:bg-zinc-800/30'
                        }`}
                      >
                        <div className="space-y-0.5 min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs sm:text-sm font-extrabold">{item.label}</span>
                            {item.defaultEnabled ? (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30">
                                Essential Default
                              </span>
                            ) : (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-zinc-500/10 text-zinc-400">
                                Optional
                              </span>
                            )}
                          </div>
                          <p className={`text-xs ${isLight ? 'text-zinc-600' : 'text-zinc-400'}`}>
                            {item.description}
                          </p>
                        </div>

                        <div className="flex items-center gap-2.5 self-end sm:self-auto shrink-0">
                          <button
                            type="button"
                            onClick={() => handlePreviewSample(item.sampleMessage, item.sampleTone)}
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                              isLight
                                ? 'bg-zinc-100 hover:bg-zinc-200 text-zinc-700 border-zinc-300'
                                : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border-zinc-700'
                            }`}
                          >
                            Test
                          </button>

                          <button
                            type="button"
                            role="switch"
                            aria-checked={isEnabled}
                            onClick={() => updateActivityToggle(item.key, !isEnabled)}
                            className={`w-16 h-8 rounded-xl px-1.5 flex items-center justify-between font-black text-[10px] border transition cursor-pointer ${
                              isEnabled
                                ? 'bg-emerald-500 border-emerald-400 text-zinc-950'
                                : isLight
                                ? 'bg-zinc-200 border-zinc-300 text-zinc-600'
                                : 'bg-zinc-800 border-zinc-700 text-zinc-400'
                            }`}
                          >
                            {isEnabled ? (
                              <>
                                <span className="pl-1 flex items-center gap-0.5">
                                  <Check className="w-3 h-3" /> ON
                                </span>
                                <span className="w-5 h-5 rounded-lg bg-white shadow" />
                              </>
                            ) : (
                              <>
                                <span className="w-5 h-5 rounded-lg bg-zinc-500/60" />
                                <span className="pr-1">OFF</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
