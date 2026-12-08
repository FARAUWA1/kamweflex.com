import React, { useEffect, useState } from 'react';
import {
  Activity,
  Check,
  Clock,
  Code2,
  Copy,
  Disc3,
  Download,
  Flame,
  Heart,
  Layers,
  Layout,
  Megaphone,
  Monitor,
  Moon,
  Palette,
  Play,
  RotateCcw,
  Save,
  Sliders,
  Sun,
  Type,
  X,
} from 'lucide-react';
import { BRAND_LOGO_URL, testFirestoreConnection } from '../firebase';
import { ResilientImage } from './ResilientImage';
import { DEFAULT_THEME_SETTINGS } from '../constants/seedData';
import { usePlatform } from '../context/PlatformContext';
import { ThemeSettings, AdminSectionTab } from '../types';

const ACCENT_PRESETS: Array<{
  name: string;
  primary: string;
  secondary: string;
  highlight?: string;
  warm?: string;
  darkBg?: string;
  darkSurface?: string;
  borderColor?: string;
  paletteId?: string;
}> = [
  {
    name: 'Spotify Obsidian — Default',
    primary: '#1DB954',
    secondary: '#1ED760',
    highlight: '#FFD000',
    warm: '#FFA42B',
    darkBg: '#121212',
    darkSurface: '#181818',
    borderColor: '#282828',
    paletteId: 'spotify_obsidian',
  },
  { name: 'Kamweflex Amber', primary: '#ea580c', secondary: '#06b6d4' },
  { name: 'Lagos Cyan', primary: '#06b6d4', secondary: '#f97316' },
  { name: 'Naija Emerald', primary: '#10b981', secondary: '#fbbf24' },
  { name: 'Afro Sunset', primary: '#f43f5e', secondary: '#f59e0b' },
  { name: 'Royal Violet', primary: '#8b5cf6', secondary: '#22d3ee' },
  { name: 'Crimson Studio', primary: '#ef4444', secondary: '#38bdf8' },
  { name: 'Sahara Gold', primary: '#d97706', secondary: '#14b8a6' },
];

const CURATED_BG_PALETTES: Array<{
  id: string;
  label: string;
  darkBg: string;
  darkSurface: string;
  lightBg: string;
  lightSurface: string;
  borderColor?: string;
}> = [
  {
    id: 'spotify_obsidian',
    label: 'Spotify Obsidian (Default)',
    darkBg: '#121212',
    darkSurface: '#181818',
    lightBg: '#F5F6F5',
    lightSurface: '#FFFFFF',
    borderColor: '#282828',
  },
  {
    id: 'obsidian_studio',
    label: 'Obsidian Studio',
    darkBg: '#09090b',
    darkSurface: '#141418',
    lightBg: '#f8f8fa',
    lightSurface: '#ffffff',
  },
  {
    id: 'midnight_indigo',
    label: 'Midnight Indigo',
    darkBg: '#090d16',
    darkSurface: '#111827',
    lightBg: '#f1f5f9',
    lightSurface: '#ffffff',
  },
  {
    id: 'warm_espresso',
    label: 'Warm Espresso',
    darkBg: '#100c0a',
    darkSurface: '#1c1512',
    lightBg: '#faf7f5',
    lightSurface: '#ffffff',
  },
  {
    id: 'deep_emerald',
    label: 'Deep Forest Studio',
    darkBg: '#07110e',
    darkSurface: '#0f1f1a',
    lightBg: '#f2fbf7',
    lightSurface: '#ffffff',
  },
];

const QUICK_BG_SWATCHES = [
  '#121212',
  '#181818',
  '#000000',
  '#09090b',
  '#0b1120',
  '#F5F6F5',
  '#FFFFFF',
  '#fffbf5',
];

export const AdminThemeBrandingPanel: React.FC = () => {
  const { themeSettings, settingsLoaded, saveThemeSettings, pushToast, setAdminTab } =
    usePlatform();

  const [draft, setDraft] = useState<ThemeSettings>(themeSettings);
  const [saving, setSaving] = useState(false);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [pingLatency, setPingLatency] = useState<number | null>(null);
  const [pinging, setPinging] = useState(false);
  const [previewTab, setPreviewTab] = useState<'card' | 'hero' | 'player' | 'json'>('card');
  const [showCodeModal, setShowCodeModal] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    setDraft(themeSettings);
  }, [themeSettings]);

  const updateField = <K extends keyof ThemeSettings>(key: K, value: ThemeSettings[K]) => {
    const next = { ...draft, [key]: value };
    setDraft(next);
    // Live local preview on platform DOM immediately
    void saveThemeSettings(next, false);
  };

  const handleTestPing = async () => {
    setPinging(true);
    const t0 = performance.now();
    try {
      const firestoreOk = await testFirestoreConnection();
      if (firestoreOk) {
        const ms = Math.max(1, Math.round(performance.now() - t0));
        setPingLatency(ms);
        pushToast(`Kamweflex Sync Ping OK (${ms}ms) • Live Cloud Appearance Active`, 'success');
      } else {
        pushToast('Kamweflex connection check failed — verify internet connectivity.', 'warning');
      }
    } catch {
      pushToast('Network ping failed', 'error');
    } finally {
      setPinging(false);
    }
  };

  const handleResetDefaults = async () => {
    if (!confirmingReset) {
      setConfirmingReset(true);
      pushToast('Click "Confirm Reset?" again within 5 seconds to reset cloud theme defaults.', 'warning');
      window.setTimeout(() => setConfirmingReset(false), 5000);
      return;
    }
    setConfirmingReset(false);
    const darkDefault: ThemeSettings = { ...DEFAULT_THEME_SETTINGS, colorMode: 'dark' };
    setDraft(darkDefault);
    await saveThemeSettings(darkDefault, true);
    pushToast('Theme & Branding reset to Kamweflex defaults and synced live.', 'info');
  };

  const handleSaveAndSync = async () => {
    setSaving(true);
    try {
      await saveThemeSettings(draft, true);
    } finally {
      setSaving(false);
    }
  };

  const generatedSnippet = `/* Kamweflex Live Theme Sync (settings/global-settings) */
:root {
  --kf-accent: ${draft.primaryAccent};
  --kf-accent-secondary: ${draft.secondaryAccent};
  --kf-bg-dark: ${draft.darkBgColor};
  --kf-surface-dark: ${draft.darkCardSurface};
  --kf-bg-light: ${draft.lightBgColor};
  --kf-surface-light: ${draft.lightCardSurface};
  --kf-font-primary: '${draft.primaryFontFamily}', sans-serif;
}`;

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(generatedSnippet);
      setCopiedCode(true);
      pushToast('Theme CSS variables copied to clipboard', 'success');
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      pushToast('Unable to copy automatically', 'warning');
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Sync Control Header Card */}
      <div className="rounded-3xl bg-gradient-to-br from-[#000000] via-[#121212] to-[#181818] text-white p-5 sm:p-6 border border-[#282828] shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#1DB954]/15 border border-[#1DB954]/35 text-[#1DB954] text-xs font-bold mb-2">
              <Palette className="w-3.5 h-3.5" />
              <span>REAL-TIME CLOUD APPEARANCE ENGINE • settings/global-settings</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              Platform Theme, Appearance &amp; Real-Time Sync
            </h2>
            <p className="text-xs sm:text-sm text-[#B3B3B3] mt-1 max-w-3xl">
              Customize Spotify green accents, obsidian surfaces, highlights, borders, fonts, and player glow. Every saved update broadcasts immediately to all connected listeners and artists in real time without modifying your logo or favicon assets.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleTestPing}
              disabled={pinging}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#242424] hover:bg-[#282828] border border-[#383838] text-xs font-bold text-[#1DB954] transition cursor-pointer"
            >
              <Activity className="w-3.5 h-3.5" />
              <span>{pinging ? 'Pinging...' : pingLatency !== null ? `Ping ${pingLatency}ms` : 'Test Ping'}</span>
            </button>

            <button
              type="button"
              onClick={handleResetDefaults}
              disabled={!settingsLoaded || saving}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs font-bold transition cursor-pointer disabled:opacity-50 ${
                confirmingReset
                  ? 'bg-red-600 hover:bg-red-500 border-red-400 text-white'
                  : 'bg-[#242424] hover:bg-[#282828] border-[#383838] text-[#B3B3B3]'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{confirmingReset ? 'Confirm Reset?' : 'Reset Defaults'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowCodeModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#FFD000]/15 hover:bg-[#FFD000]/25 border border-[#FFD000]/35 text-xs font-bold text-[#FFD000] transition cursor-pointer"
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>Main Website Code</span>
            </button>

            <button
              type="button"
              onClick={handleSaveAndSync}
              disabled={saving || !settingsLoaded}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-xs sm:text-sm font-extrabold text-[#000000] shadow-lg shadow-[#1DB954]/20 transition cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              <span>
                {!settingsLoaded
                  ? 'Loading Cloud Theme...'
                  : saving
                  ? 'Syncing...'
                  : 'Save & Sync to Kamweflex'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* 11 Numbered Theme Sections Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* 1. Color Mode & Atmosphere */}
        <section className="kf-surface rounded-2xl p-5 border border-zinc-200 dark:border-zinc-800 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-sm sm:text-base flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-orange-600 text-white text-xs flex items-center justify-center font-black">1</span>
              <span>Color Mode &amp; Atmosphere</span>
            </h3>
            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Global Default</span>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            {([
              { id: 'dark', label: 'Dark Studio', sub: 'Deep Onyx', icon: <Moon className="w-4 h-4" /> },
              { id: 'light', label: 'Light Clean', sub: 'Daylight Crisp', icon: <Sun className="w-4 h-4" /> },
              { id: 'system', label: 'System Auto', sub: 'Device Sync', icon: <Monitor className="w-4 h-4" /> },
            ] as const).map((m) => {
              const active = draft.colorMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => updateField('colorMode', m.id)}
                  className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                    active
                      ? 'border-orange-500 bg-orange-500/10 ring-2 ring-orange-500/20'
                      : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-700'
                  }`}
                >
                  <div className={`mb-1.5 ${active ? 'text-orange-500' : 'text-zinc-500'}`}>{m.icon}</div>
                  <div className="text-xs font-extrabold">{m.label}</div>
                  <div className="text-[11px] text-zinc-500">{m.sub}</div>
                </button>
              );
            })}
          </div>

          {/* Automatic Day/Night Theme Scheduling (6:00 AM Light / 6:00 PM Dark) */}
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900/70 p-4 space-y-2.5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold">
                  <Clock className="w-4 h-4 text-orange-500 shrink-0" />
                  <span>Automatic Theme Scheduling (6:00 AM / 6:00 PM)</span>
                </div>
                <p className="text-[11px] text-zinc-500 leading-relaxed">
                  Automatically switches Kamweflex to <strong>Light Theme at 6:00 AM</strong> and{' '}
                  <strong>Dark Theme at 6:00 PM</strong> local time without reloading the page. Users can still manually toggle anytime via the floating corner button.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(draft.autoScheduleEnabled)}
                onClick={() => updateField('autoScheduleEnabled', !draft.autoScheduleEnabled)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition shrink-0 cursor-pointer ${
                  draft.autoScheduleEnabled
                    ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
                    : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                }`}
              >
                {draft.autoScheduleEnabled ? 'Schedule Active' : 'Enable Schedule'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-[11px]">
              <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between font-bold">
                <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
                  <Sun className="w-3.5 h-3.5" />
                  <span>6:00 AM – 5:59 PM</span>
                </span>
                <span className="text-zinc-800 dark:text-white font-extrabold">Light Theme</span>
              </div>
              <div className="px-3 py-2 rounded-xl bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-between font-bold">
                <span className="inline-flex items-center gap-1.5 text-indigo-700 dark:text-indigo-300">
                  <Moon className="w-3.5 h-3.5" />
                  <span>6:00 PM – 5:59 AM</span>
                </span>
                <span className="text-zinc-800 dark:text-white font-extrabold">Dark Theme</span>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Primary & Secondary Accent Colors */}
        <section className="kf-surface rounded-2xl p-5 border border-zinc-200 dark:border-zinc-800 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-sm sm:text-base flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-orange-600 text-white text-xs flex items-center justify-center font-black">2</span>
              <span>Primary &amp; Secondary Accent Colors</span>
            </h3>
            <span className="text-[11px] font-semibold text-orange-500">{draft.presetName}</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {ACCENT_PRESETS.map((preset) => {
              const selected = draft.presetName === preset.name;
              return (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => {
                    const next: ThemeSettings = {
                      ...draft,
                      presetName: preset.name,
                      primaryAccent: preset.primary,
                      secondaryAccent: preset.secondary,
                      highlightAccent: preset.highlight || draft.highlightAccent || '#FFD000',
                      warmAccent: preset.warm || draft.warmAccent || '#FFA42B',
                      ...(preset.darkBg ? { darkBgColor: preset.darkBg } : {}),
                      ...(preset.darkSurface ? { darkCardSurface: preset.darkSurface } : {}),
                      ...(preset.borderColor ? { borderColor: preset.borderColor } : {}),
                      ...(preset.paletteId ? { curatedBgPalette: preset.paletteId } : {}),
                    };
                    setDraft(next);
                    void saveThemeSettings(next, false);
                  }}
                  className={`px-2.5 py-2 rounded-xl border text-left transition flex items-center gap-2 cursor-pointer ${
                    selected
                      ? 'border-[#1DB954] bg-[#1DB954]/12'
                      : 'border-zinc-200 dark:border-[#282828] hover:border-[#1DB954]/50'
                  }`}
                >
                  <span className="flex -space-x-1 shrink-0">
                    <span className="w-3.5 h-3.5 rounded-full border border-white/40" style={{ backgroundColor: preset.primary }} />
                    <span className="w-3.5 h-3.5 rounded-full border border-white/40" style={{ backgroundColor: preset.secondary }} />
                  </span>
                  <span className="text-[11px] font-bold truncate">{preset.name}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-[11px] font-bold text-zinc-500 mb-1">Primary Accent</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={draft.primaryAccent}
                  onChange={(e) => updateField('primaryAccent', e.target.value)}
                  className="w-9 h-9 rounded-lg border border-zinc-300 dark:border-[#282828] cursor-pointer bg-transparent"
                />
                <input
                  type="text"
                  value={draft.primaryAccent}
                  onChange={(e) => updateField('primaryAccent', e.target.value)}
                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-[#282828] bg-transparent text-xs font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-zinc-500 mb-1">Secondary Accent</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={draft.secondaryAccent}
                  onChange={(e) => updateField('secondaryAccent', e.target.value)}
                  className="w-9 h-9 rounded-lg border border-zinc-300 dark:border-[#282828] cursor-pointer bg-transparent"
                />
                <input
                  type="text"
                  value={draft.secondaryAccent}
                  onChange={(e) => updateField('secondaryAccent', e.target.value)}
                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-[#282828] bg-transparent text-xs font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-zinc-500 mb-1">Highlight Yellow / Promo</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={draft.highlightAccent || '#FFD000'}
                  onChange={(e) => updateField('highlightAccent', e.target.value)}
                  className="w-9 h-9 rounded-lg border border-zinc-300 dark:border-[#282828] cursor-pointer bg-transparent"
                />
                <input
                  type="text"
                  value={draft.highlightAccent || '#FFD000'}
                  onChange={(e) => updateField('highlightAccent', e.target.value)}
                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-[#282828] bg-transparent text-xs font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-zinc-500 mb-1">Surface Border Accent</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={draft.borderColor || '#282828'}
                  onChange={(e) => updateField('borderColor', e.target.value)}
                  className="w-9 h-9 rounded-lg border border-zinc-300 dark:border-[#282828] cursor-pointer bg-transparent"
                />
                <input
                  type="text"
                  value={draft.borderColor || '#282828'}
                  onChange={(e) => updateField('borderColor', e.target.value)}
                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-[#282828] bg-transparent text-xs font-mono"
                />
              </div>
            </div>
          </div>
        </section>

        {/* 3. Website Background Color & Card Surfaces */}
        <section className="kf-surface rounded-2xl p-5 border border-zinc-200 dark:border-zinc-800 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-sm sm:text-base flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-orange-600 text-white text-xs flex items-center justify-center font-black">3</span>
              <span>Website Background Color &amp; Card Surfaces</span>
            </h3>
          </div>

          <div className="space-y-2">
            <label className="block text-[11px] font-bold text-zinc-500">Curated Surface Palette</label>
            <select
              value={draft.curatedBgPalette}
              onChange={(e) => {
                const found = CURATED_BG_PALETTES.find((p) => p.id === e.target.value);
                if (found) {
                  const next: ThemeSettings = {
                    ...draft,
                    curatedBgPalette: found.id,
                    darkBgColor: found.darkBg,
                    darkCardSurface: found.darkSurface,
                    lightBgColor: found.lightBg,
                    lightCardSurface: found.lightSurface,
                  };
                  setDraft(next);
                  void saveThemeSettings(next, false);
                }
              }}
              className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-bold"
            >
              {CURATED_BG_PALETTES.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] font-bold text-zinc-500">Quick Background Swatches (Optional Override)</span>
              {draft.customBgColor && (
                <button
                  type="button"
                  onClick={() => updateField('customBgColor', '')}
                  className="text-[11px] text-orange-500 font-bold hover:underline cursor-pointer"
                >
                  Clear Override
                </button>
              )}
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {QUICK_BG_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => updateField('customBgColor', hex)}
                  className={`w-7 h-7 rounded-lg border-2 transition cursor-pointer ${
                    draft.customBgColor === hex ? 'border-orange-500 scale-110' : 'border-zinc-300 dark:border-zinc-700'
                  }`}
                  style={{ backgroundColor: hex }}
                  title={hex}
                />
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {([
              { key: 'darkBgColor', label: 'Dark BG' },
              { key: 'darkCardSurface', label: 'Dark Card' },
              { key: 'lightBgColor', label: 'Light BG' },
              { key: 'lightCardSurface', label: 'Light Card' },
            ] as const).map((item) => (
              <div key={item.key}>
                <label className="block text-[10px] font-bold text-zinc-500 mb-1">{item.label}</label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    value={draft[item.key]}
                    onChange={(e) => updateField(item.key, e.target.value)}
                    className="w-7 h-7 rounded border border-zinc-300 dark:border-zinc-700 cursor-pointer"
                  />
                  <span className="text-[11px] font-mono text-zinc-500">{draft[item.key]}</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 4. Buttons & Action Styling */}
        <section className="kf-surface rounded-2xl p-5 border border-zinc-200 dark:border-zinc-800 space-y-4">
          <h3 className="font-extrabold text-sm sm:text-base flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg bg-orange-600 text-white text-xs flex items-center justify-center font-black">4</span>
            <span>Buttons &amp; Action Styling</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-zinc-500 mb-1">Corner Radius</label>
              <select
                value={draft.buttonCornerRadius}
                onChange={(e) => updateField('buttonCornerRadius', e.target.value as ThemeSettings['buttonCornerRadius'])}
                className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-bold"
              >
                <option value="rounded-full">Pill (Full Round)</option>
                <option value="rounded-2xl">Soft 2XL</option>
                <option value="rounded-xl">Studio XL</option>
                <option value="rounded-lg">Clean Large</option>
                <option value="rounded-md">Sharp Medium</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-zinc-500 mb-1">Visual Fill Style</label>
              <select
                value={draft.buttonVisualStyle}
                onChange={(e) => updateField('buttonVisualStyle', e.target.value as ThemeSettings['buttonVisualStyle'])}
                className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-bold"
              >
                <option value="solid">Solid Vibrant</option>
                <option value="gradient">Dual-Accent Gradient</option>
                <option value="outline">Crisp Border Glow</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-zinc-500 mb-1">Button Font Weight</label>
              <select
                value={draft.buttonFontWeight}
                onChange={(e) => updateField('buttonFontWeight', e.target.value as ThemeSettings['buttonFontWeight'])}
                className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-bold"
              >
                <option value="600">Semi-Bold (600)</option>
                <option value="700">Bold (700)</option>
                <option value="800">Extra-Bold (800)</option>
              </select>
            </div>
          </div>

          <div className="pt-1 flex flex-wrap items-center gap-2.5">
            <span className="text-[11px] text-zinc-500 font-semibold">Live Sample:</span>
            <button
              type="button"
              className={`px-4 py-2 ${draft.buttonCornerRadius} text-xs text-white transition`}
              style={{
                fontWeight: Number(draft.buttonFontWeight),
                background:
                  draft.buttonVisualStyle === 'gradient'
                    ? `linear-gradient(135deg, ${draft.primaryAccent}, ${draft.secondaryAccent})`
                    : draft.buttonVisualStyle === 'outline'
                    ? 'transparent'
                    : draft.primaryAccent,
                border: draft.buttonVisualStyle === 'outline' ? `2px solid ${draft.primaryAccent}` : 'none',
                color: draft.buttonVisualStyle === 'outline' ? draft.primaryAccent : '#ffffff',
              }}
            >
              Download MP3 (320kbps)
            </button>
          </div>
        </section>

        {/* 5. Platform Branding & Hero Titles */}
        <section className="kf-surface rounded-2xl p-5 border border-zinc-200 dark:border-zinc-800 space-y-3.5">
          <h3 className="font-extrabold text-sm sm:text-base flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg bg-orange-600 text-white text-xs flex items-center justify-center font-black">5</span>
            <span>Platform Branding &amp; Hero Titles</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-zinc-500 mb-1">Website Brand Name</label>
              <input
                type="text"
                value={draft.brandTitle}
                onChange={(e) => updateField('brandTitle', e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-zinc-500 mb-1">Logo Display Text</label>
              <input
                type="text"
                value={draft.logoDisplayText}
                onChange={(e) => updateField('logoDisplayText', e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-zinc-500 mb-1">Top Announcement Strip</label>
              <input
                type="text"
                value={draft.brandTagline}
                onChange={(e) => updateField('brandTagline', e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-zinc-500 mb-1">Logo Quality Badge</label>
              <input
                type="text"
                value={draft.logoQualityBadge}
                onChange={(e) => updateField('logoQualityBadge', e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-bold"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-zinc-500 mb-1">Hero Eyebrow Heading</label>
            <input
              type="text"
              value={draft.heroBannerHeading}
              onChange={(e) => updateField('heroBannerHeading', e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-bold"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-zinc-500 mb-1">Hero Subtitle Copy</label>
            <input
              type="text"
              value={draft.heroBannerSubtitle}
              onChange={(e) => updateField('heroBannerSubtitle', e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs"
            />
          </div>

          {/* Top Header Announcement Ticker (Sliding Right-to-Left) */}
          <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                <Megaphone className="w-4 h-4 text-orange-500" />
                <span>Top Header Announcement Ticker (Sliding Right-to-Left)</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-zinc-500">
                <input
                  type="checkbox"
                  checked={draft.announcementEnabled !== false}
                  onChange={(e) => updateField('announcementEnabled', e.target.checked)}
                  className="rounded text-orange-600 focus:ring-orange-500"
                />
                <span>Active</span>
              </label>
            </div>
            <textarea
              rows={2}
              value={draft.announcementText || ''}
              onChange={(e) => updateField('announcementText', e.target.value)}
              placeholder="e.g. Download Naija & African MP3s (320kbps) & HD Videos • Live Sync Room & Official Releases • Stream Free on KAMWEFLEX.COM"
              className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs leading-relaxed"
            />
            <div className="flex items-center justify-between flex-wrap gap-2 pt-1">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-zinc-500">Sliding Speed:</span>
                {(['slow', 'normal', 'fast'] as const).map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => updateField('announcementSpeed', spd)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-extrabold capitalize cursor-pointer border transition ${
                      (draft.announcementSpeed || 'normal') === spd
                        ? 'bg-orange-500 text-white border-orange-600 shadow-sm'
                        : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                    }`}
                  >
                    {spd}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setAdminTab(AdminSectionTab.TOP_ANNOUNCEMENT_BANNER)}
                className="text-[11px] font-extrabold text-orange-500 hover:text-orange-400 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Open Dedicated Announcement Panel →</span>
              </button>
            </div>
          </div>
        </section>

        {/* 6. Layout, Density & Containers */}
        <section className="kf-surface rounded-2xl p-5 border border-zinc-200 dark:border-zinc-800 space-y-4">
          <h3 className="font-extrabold text-sm sm:text-base flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg bg-orange-600 text-white text-xs flex items-center justify-center font-black">6</span>
            <Layout className="w-4 h-4 text-orange-500" />
            <span>Layout, Density &amp; Containers</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-zinc-500 mb-1">Card Corner Radius</label>
              <select
                value={draft.cardCornerRadius}
                onChange={(e) => updateField('cardCornerRadius', e.target.value as ThemeSettings['cardCornerRadius'])}
                className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-bold"
              >
                <option value="rounded-3xl">Luxury 3XL</option>
                <option value="rounded-2xl">Modern 2XL</option>
                <option value="rounded-xl">Compact XL</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-zinc-500 mb-1">Hero Banner Layout</label>
              <select
                value={draft.heroBannerStyle}
                onChange={(e) => updateField('heroBannerStyle', e.target.value as ThemeSettings['heroBannerStyle'])}
                className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-bold"
              >
                <option value="vibrant_glow">Vibrant Glow</option>
                <option value="minimal_dark">Minimal Dark</option>
                <option value="split_showcase">Split Showcase</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-zinc-500 mb-1">Music Player Dock</label>
              <select
                value={draft.musicPlayerStyle}
                onChange={(e) => updateField('musicPlayerStyle', e.target.value as ThemeSettings['musicPlayerStyle'])}
                className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-bold"
              >
                <option value="bottom_docked">Bottom Docked</option>
                <option value="floating_glass">Floating Glass Pill</option>
                <option value="compact_mini">Compact Mini Bar</option>
              </select>
            </div>
          </div>
        </section>

        {/* 7. Typography & Font Families */}
        <section className="kf-surface rounded-2xl p-5 border border-zinc-200 dark:border-zinc-800 space-y-4">
          <h3 className="font-extrabold text-sm sm:text-base flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg bg-orange-600 text-white text-xs flex items-center justify-center font-black">7</span>
            <Type className="w-4 h-4 text-orange-500" />
            <span>Typography &amp; Font Families</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-zinc-500 mb-1">Primary UI Font Family</label>
              <select
                value={draft.primaryFontFamily}
                onChange={(e) => updateField('primaryFontFamily', e.target.value as ThemeSettings['primaryFontFamily'])}
                className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-bold"
              >
                <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                <option value="Outfit">Outfit Geometric</option>
                <option value="Manrope">Manrope Studio</option>
                <option value="DM Sans">DM Sans Editorial</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-zinc-500 mb-1">Global Text Scale</label>
              <div className="grid grid-cols-3 gap-1.5">
                {(['compact', 'normal', 'large'] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => updateField('globalTextScale', sz)}
                    className={`py-2 rounded-xl border text-xs font-bold capitalize cursor-pointer ${
                      draft.globalTextScale === sz
                        ? 'border-orange-500 bg-orange-500/10 text-orange-500'
                        : 'border-zinc-200 dark:border-zinc-800'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 8. Audio Player Visual Theme & Glow */}
        <section className="kf-surface rounded-2xl p-5 border border-zinc-200 dark:border-zinc-800 space-y-4">
          <h3 className="font-extrabold text-sm sm:text-base flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg bg-orange-600 text-white text-xs flex items-center justify-center font-black">8</span>
            <Disc3 className="w-4 h-4 text-orange-500" />
            <span>Audio Player Visual Theme &amp; Glow</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-zinc-500 mb-1">Player Surface Theme</label>
              <select
                value={draft.playerAppearanceTheme}
                onChange={(e) =>
                  updateField('playerAppearanceTheme', e.target.value as ThemeSettings['playerAppearanceTheme'])
                }
                className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-bold"
              >
                <option value="glass_dark">Frosted Dark Glass</option>
                <option value="obsidian_gold">Obsidian &amp; Warm Amber</option>
                <option value="pure_minimal">Pure Minimal Contrast</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-zinc-500 mb-1">Ambient Glow Intensity</label>
              <select
                value={draft.playerGlowIntensity}
                onChange={(e) =>
                  updateField('playerGlowIntensity', e.target.value as ThemeSettings['playerGlowIntensity'])
                }
                className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-bold"
              >
                <option value="none">None</option>
                <option value="subtle">Subtle Studio</option>
                <option value="medium">Medium Halo</option>
                <option value="high">High Concert Glow</option>
              </select>
            </div>
          </div>
        </section>

        {/* 9. Song Cards & Badge Visuals */}
        <section className="kf-surface rounded-2xl p-5 border border-zinc-200 dark:border-zinc-800 space-y-4">
          <h3 className="font-extrabold text-sm sm:text-base flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg bg-orange-600 text-white text-xs flex items-center justify-center font-black">9</span>
            <Layers className="w-4 h-4 text-orange-500" />
            <span>Song Cards &amp; Badge Visuals</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-zinc-500 mb-1">Song Card Elevation</label>
              <select
                value={draft.songCardStyle}
                onChange={(e) => updateField('songCardStyle', e.target.value as ThemeSettings['songCardStyle'])}
                className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-bold"
              >
                <option value="classic">Classic Bordered</option>
                <option value="elevated">Elevated Studio Shadow</option>
                <option value="minimal">Minimal Flat</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-zinc-500 mb-1">Featured Badge Style</label>
              <select
                value={draft.badgeStyle}
                onChange={(e) => updateField('badgeStyle', e.target.value as ThemeSettings['badgeStyle'])}
                className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-bold"
              >
                <option value="pill_glow">Glowing Featured Tag</option>
                <option value="solid_tag">Solid Contrast Tag</option>
                <option value="clean_text">Clean Minimal Label</option>
              </select>
            </div>
          </div>
        </section>

        {/* 10. Hero Atmosphere & Ambient Lighting */}
        <section className="kf-surface rounded-2xl p-5 border border-zinc-200 dark:border-zinc-800 space-y-4">
          <h3 className="font-extrabold text-sm sm:text-base flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg bg-orange-600 text-white text-xs flex items-center justify-center font-black">10</span>
            <Sun className="w-4 h-4 text-orange-500" />
            <span>Hero Atmosphere &amp; Ambient Lighting</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-zinc-500 mb-1">Primary Hero Stream Button Text</label>
              <input
                type="text"
                value={draft.heroCtaLabel}
                onChange={(e) => updateField('heroCtaLabel', e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-bold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-zinc-500 mb-1">Geometric Texture Overlay</label>
              <select
                value={draft.geometricPatternOverlay}
                onChange={(e) =>
                  updateField('geometricPatternOverlay', e.target.value as ThemeSettings['geometricPatternOverlay'])
                }
                className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-bold"
              >
                <option value="afro_grid">Subtle Afro-Studio Grid</option>
                <option value="acoustic_dots">Acoustic Matrix Dots</option>
                <option value="none">Clean Solid Backdrop</option>
              </select>
            </div>
          </div>

          <label className="flex items-center justify-between p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 cursor-pointer">
            <div>
              <div className="text-xs font-extrabold">Ambient Radial Spotlight</div>
              <div className="text-[11px] text-zinc-500">Soft warm/cyan radial glow behind Single of the Week</div>
            </div>
            <input
              type="checkbox"
              checked={draft.ambientRadialGlow}
              onChange={(e) => updateField('ambientRadialGlow', e.target.checked)}
              className="w-4 h-4 accent-orange-600"
            />
          </label>
        </section>

        {/* 11. Footer, Heritage Badge & Custom CSS */}
        <section className="kf-surface rounded-2xl p-5 border border-zinc-200 dark:border-zinc-800 space-y-4 lg:col-span-2">
          <h3 className="font-extrabold text-sm sm:text-base flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg bg-orange-600 text-white text-xs flex items-center justify-center font-black">11</span>
            <Sliders className="w-4 h-4 text-orange-500" />
            <span>Footer, Heritage Badge &amp; Custom CSS</span>
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-[11px] font-bold text-zinc-500 mb-1">Footer Surface Theme</label>
              <select
                value={draft.footerStyle}
                onChange={(e) => updateField('footerStyle', e.target.value as ThemeSettings['footerStyle'])}
                className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-bold"
              >
                <option value="deep_onyx">Deep Onyx Dark</option>
                <option value="warm_obsidian">Warm Obsidian Bronze</option>
                <option value="clean_adaptive">Adaptive Light/Dark</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-zinc-500 mb-1">Footer Tagline Copy</label>
              <input
                type="text"
                value={draft.customFooterTagline}
                onChange={(e) => updateField('customFooterTagline', e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-bold"
              />
            </div>

            <label className="flex items-center justify-between p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 cursor-pointer">
              <div>
                <div className="text-xs font-extrabold">Michika Heritage Highlight</div>
                <div className="text-[11px] text-zinc-500">Highlight Michika Traditional Music in footer</div>
              </div>
              <input
                type="checkbox"
                checked={draft.michikaHeritageBadge}
                onChange={(e) => updateField('michikaHeritageBadge', e.target.checked)}
                className="w-4 h-4 accent-orange-600"
              />
            </label>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-zinc-500 mb-1">
              Custom CSS Rules (Applied Live Across Website)
            </label>
            <textarea
              rows={3}
              value={draft.customCssRules}
              onChange={(e) => updateField('customCssRules', e.target.value)}
              placeholder="/* Optional custom CSS overrides, e.g. .kf-hero-card { border-width: 2px; } */"
              className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-mono"
            />
          </div>
        </section>
      </div>

      {/* Bottom Live Interactive Website Preview */}
      <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 shadow-lg space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold">Live Interactive Website Preview</h3>
            <p className="text-xs text-zinc-500">
              Inspect how your active branding, colors, typography, and radii render before pushing to all live sessions.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {([
              { id: 'card', label: 'Song Card' },
              { id: 'hero', label: 'Hero Banner' },
              { id: 'player', label: 'Audio Player' },
              { id: 'json', label: 'Cloud JSON' },
            ] as const).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setPreviewTab(t.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  previewTab === t.id
                    ? 'bg-orange-600 text-white'
                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Preview Stage */}
        <div
          className="rounded-2xl p-5 border border-zinc-200 dark:border-zinc-800 transition-all"
          style={{
            backgroundColor: draft.colorMode === 'light' ? draft.lightBgColor : draft.darkBgColor,
            color: draft.colorMode === 'light' ? '#09090b' : '#fafafa',
            fontFamily: `'${draft.primaryFontFamily}', sans-serif`,
          }}
        >
          {previewTab === 'card' && (
            <div className="max-w-xs mx-auto">
              <div
                className={`${draft.cardCornerRadius} p-3.5 border border-white/10 shadow-xl`}
                style={{
                  backgroundColor: draft.colorMode === 'light' ? draft.lightCardSurface : draft.darkCardSurface,
                }}
              >
                <div className="relative h-40 rounded-xl overflow-hidden bg-gradient-to-br from-orange-600/40 via-zinc-900 to-cyan-500/30 flex items-center justify-center mb-3">
                  <ResilientImage src={BRAND_LOGO_URL} kind="logo" alt="Preview Cover" className="w-16 h-16 rounded-2xl object-cover shadow-lg" />
                  <span
                    className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-md text-[10px] font-extrabold text-white"
                    style={{ backgroundColor: draft.primaryAccent }}
                  >
                    FEATURED
                  </span>
                  <span className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-black/50 text-white flex items-center justify-center">
                    <Heart className="w-3.5 h-3.5" />
                  </span>
                </div>
                <div className="font-extrabold text-sm truncate">Unavailable (Lagos Club Mix)</div>
                <div className="text-xs opacity-70 truncate mb-3">Davido feat. Musa Keys • Afrobeats</div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    className={`w-9 h-9 ${draft.buttonCornerRadius} flex items-center justify-center text-white`}
                    style={{ backgroundColor: draft.secondaryAccent }}
                  >
                    <Play className="w-4 h-4 fill-current" />
                  </button>
                  <button
                    type="button"
                    className={`flex-1 py-2 px-3 ${draft.buttonCornerRadius} text-xs text-white flex items-center justify-center gap-1.5`}
                    style={{
                      backgroundColor: draft.primaryAccent,
                      fontWeight: Number(draft.buttonFontWeight),
                    }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {previewTab === 'hero' && (
            <div className={`${draft.cardCornerRadius} p-5 bg-zinc-950 text-white border border-white/10 relative overflow-hidden`}>
              {draft.ambientRadialGlow && (
                <div
                  className="absolute -top-20 -right-20 w-64 h-64 rounded-full blur-3xl opacity-30 pointer-events-none"
                  style={{ backgroundColor: draft.primaryAccent }}
                />
              )}
              <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider mb-2" style={{ color: draft.primaryAccent }}>
                <Flame className="w-3.5 h-3.5" />
                <span>{draft.heroBannerHeading}</span>
              </div>
              <h4 className="text-xl font-black mb-1">{draft.logoDisplayText} — Featured Premiere</h4>
              <p className="text-xs text-zinc-300 mb-4 max-w-xl">{draft.heroBannerSubtitle}</p>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  className={`px-4 py-2 ${draft.buttonCornerRadius} text-xs font-extrabold text-zinc-950`}
                  style={{ backgroundColor: draft.secondaryAccent }}
                >
                  {draft.heroCtaLabel}
                </button>
                <button
                  type="button"
                  className={`px-4 py-2 ${draft.buttonCornerRadius} text-xs font-extrabold text-white`}
                  style={{ backgroundColor: draft.primaryAccent }}
                >
                  Download MP3 (Free)
                </button>
              </div>
            </div>
          )}

          {previewTab === 'player' && (
            <div
              className="rounded-2xl p-4 bg-zinc-950/95 text-white border border-white/15 flex items-center justify-between gap-4"
              style={{
                boxShadow:
                  draft.playerGlowIntensity === 'none'
                    ? 'none'
                    : `0 0 28px ${draft.primaryAccent}44`,
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <ResilientImage src={BRAND_LOGO_URL} kind="logo" alt="Track" className="w-11 h-11 rounded-xl object-cover" />
                <div className="min-w-0">
                  <div className="text-xs font-extrabold truncate">Michika Flute &amp; Drum Anthem</div>
                  <div className="text-[11px] text-zinc-400 truncate">Bazza Heritage Ensemble • +1 KM Coin Active</div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className="w-9 h-9 rounded-full flex items-center justify-center text-white"
                  style={{ backgroundColor: draft.primaryAccent }}
                >
                  <Play className="w-4 h-4 fill-current" />
                </span>
              </div>
            </div>
          )}

          {previewTab === 'json' && (
            <pre className="text-[11px] font-mono overflow-x-auto max-h-64 p-3 rounded-xl bg-black/60 text-emerald-300">
              {JSON.stringify(draft, null, 2)}
            </pre>
          )}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
          <div className="text-xs text-zinc-500">
            Target Kamweflex Config: <code className="font-mono text-orange-500">settings/global-settings</code>
          </div>
          <button
            type="button"
            onClick={handleSaveAndSync}
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs sm:text-sm font-extrabold shadow-lg shadow-orange-600/25 transition cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Pushing Live...' : 'Save & Push Live to Both Websites'}</span>
          </button>
        </div>
      </div>

      {/* Main Website Code Modal */}
      {showCodeModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-3xl bg-zinc-950 text-white border border-zinc-800 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Code2 className="w-5 h-5 text-cyan-400" />
                <h4 className="font-extrabold text-base">Main Website Theme Sync Code</h4>
              </div>
              <button
                type="button"
                onClick={() => setShowCodeModal(false)}
                className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-zinc-400">
              This CSS variable sheet mirrors your live <code className="text-orange-400">settings/global-settings</code> cloud configuration.
            </p>
            <pre className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 text-xs font-mono text-cyan-300 overflow-x-auto">
              {generatedSnippet}
            </pre>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={handleCopySnippet}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-xs font-extrabold text-white cursor-pointer"
              >
                {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copiedCode ? 'Copied!' : 'Copy CSS Tokens'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
