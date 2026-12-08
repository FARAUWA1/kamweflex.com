import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Bot,
  CheckCircle2,
  ChevronRight,
  Coins,
  Cpu,
  Eye,
  HelpCircle,
  Layers,
  Lock,
  Search,
  Shield,
  Wrench,
  X,
  ZoomIn,
} from 'lucide-react';
import { DOC_CATEGORIES, searchDocsClient } from '../data/kamweflexDocs';
import { usePlatform } from '../context/PlatformContext';
import { resolveApiUrl } from '../utils/apiUrl';
import { useRegisterBackOverlay } from '../utils/backNavigation';
import {
  ActivePageView,
  DocArticleRecord,
  DocScreenshotSpec,
  DocVerificationStatus,
} from '../types';

function formatVerifiedLabel(status: DocVerificationStatus): {
  label: string;
  toneClass: string;
} {
  switch (status) {
    case 'verified':
      return {
        label: 'Verified Working',
        toneClass:
          'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-700/50',
      };
    case 'partial':
      return {
        label: 'Environment Configured',
        toneClass:
          'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-700/50',
      };
    case 'conditional':
      return {
        label: 'Environment / Conditional',
        toneClass:
          'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-700/50',
      };
    default:
      return {
        label: 'Needs Review',
        toneClass:
          'bg-zinc-100 text-zinc-700 border-zinc-300 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700',
      };
  }
}

export const HelpDocumentationCentre: React.FC = () => {
  const {
    docArticles,
    docSlug,
    setDocSlug,
    docSearchQuery,
    setDocSearchQuery,
    setActivePage,
    askAiWithPrompt,
    isAdmin,
    coinEconomy,
    liveBroadcasts,
    masterControls,
    firebaseUser,
  } = usePlatform();

  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [lightboxShot, setLightboxShot] = useState<DocScreenshotSpec | null>(null);
  const [backendMatches, setBackendMatches] = useState<string[] | null>(null);
  const [searchingServer, setSearchingServer] = useState(false);

  // Instant client search
  const clientResults = useMemo(() => {
    const q = docSearchQuery.trim();
    const base =
      selectedCategory === 'All'
        ? docArticles
        : docArticles.filter((d) => d.category === selectedCategory);
    if (!q) return base;
    return searchDocsClient(base, q, isAdmin ? 'admin' : 'visitor').map((r) => r.article);
  }, [docArticles, docSearchQuery, selectedCategory, isAdmin]);

  // Debounced server-side semantic/BM25 enrichment when user types a search query
  useEffect(() => {
    const q = docSearchQuery.trim();
    if (q.length < 2) {
      setBackendMatches(null);
      setSearchingServer(false);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearchingServer(true);
      try {
        const headers: Record<string, string> = {};
        if (firebaseUser) {
          try {
            const tok = await firebaseUser.getIdToken();
            if (tok) headers.Authorization = `Bearer ${tok}`;
          } catch {
            // ignore
          }
        }
        const res = await fetch(resolveApiUrl(`/api/docs/search?q=${encodeURIComponent(q)}`), { headers });
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && Array.isArray(data?.results)) {
          setBackendMatches(
            data.results
              .map((r: { slug?: string }) => String(r?.slug || ''))
              .filter(Boolean)
          );
        }
      } catch {
        // Silent graceful fallback to instant clientResults
      } finally {
        if (!cancelled) setSearchingServer(false);
      }
    }, 240);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [docSearchQuery, firebaseUser]);

  const displayedArticles = useMemo(() => {
    if (!docSearchQuery.trim() || !backendMatches || backendMatches.length === 0) {
      return clientResults;
    }
    const orderMap = new Map(backendMatches.map((slug, idx) => [slug, idx]));
    const bySlug = new Map(docArticles.map((d) => [d.slug, d]));
    const merged: DocArticleRecord[] = [];
    const seen = new Set<string>();
    for (const r of clientResults) {
      merged.push(r);
      seen.add(r.slug);
    }
    for (const slug of backendMatches) {
      if (!seen.has(slug)) {
        const art = bySlug.get(slug);
        if (art && (selectedCategory === 'All' || art.category === selectedCategory)) {
          merged.push(art);
          seen.add(slug);
        }
      }
    }
    merged.sort((a, b) => {
      const ia = orderMap.get(a.slug);
      const ib = orderMap.get(b.slug);
      if (ia !== undefined && ib !== undefined) return ia - ib;
      if (ia !== undefined) return -1;
      if (ib !== undefined) return 1;
      return a.order - b.order;
    });
    return merged;
  }, [clientResults, backendMatches, docSearchQuery, docArticles, selectedCategory]);

  const activeArticle = useMemo(() => {
    return (
      docArticles.find((d) => d.slug === docSlug) ||
      displayedArticles[0] ||
      docArticles[0] ||
      null
    );
  }, [docArticles, docSlug, displayedArticles]);

  const relatedArticles = useMemo(() => {
    if (!activeArticle) return [];
    const bySlug = new Map(docArticles.map((d) => [d.slug, d]));
    const list: DocArticleRecord[] = [];
    for (const rel of activeArticle.relatedSlugs || []) {
      const item = bySlug.get(rel);
      if (item && item.slug !== activeArticle.slug) list.push(item);
    }
    if (list.length < 3) {
      for (const item of docArticles) {
        if (
          item.slug !== activeArticle.slug &&
          item.category === activeArticle.category &&
          !list.some((x) => x.slug === item.slug)
        ) {
          list.push(item);
        }
        if (list.length >= 3) break;
      }
    }
    return list;
  }, [activeArticle, docArticles]);

  const availableCategories = useMemo(() => {
    const present = new Set(docArticles.map((d) => d.category));
    return ['All', ...DOC_CATEGORIES.filter((c) => present.has(c))];
  }, [docArticles]);

  const selectArticle = (slug: string) => {
    setDocSlug(slug);
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useRegisterBackOverlay(
    'docs_mobile_nav',
    mobileNavOpen,
    () => setMobileNavOpen(false),
    54
  );
  useRegisterBackOverlay(
    'docs_lightbox',
    Boolean(lightboxShot),
    () => setLightboxShot(null),
    78
  );

  const nairaPerCoin = Math.max(1, Number(coinEconomy?.nairaPerCoin || 100));

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Top Documentation Header Banner */}
      <section className="rounded-2xl border border-zinc-200 dark:border-[#282828] bg-white dark:bg-[#181818] p-5 sm:p-7 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActivePage(ActivePageView.HOME)}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-600 dark:text-zinc-300 hover:text-[#15803D] dark:hover:text-[#1DB954] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Music Home</span>
              </button>
              <span className="text-zinc-300 dark:text-zinc-700">/</span>
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#15803D] dark:text-[#1DB954]">
                Official Knowledge Base
              </span>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#1DB954] to-[#1ED760] text-[#050505] flex items-center justify-center shrink-0 shadow-md">
                <BookOpen className="w-5 h-5" />
              </div>
              <div>
                <h1 className="font-display text-xl sm:text-3xl font-black tracking-tight text-zinc-900 dark:text-white">
                  KAMWEFLEX HELP &amp; DOCUMENTATION
                </h1>
                <p className="text-xs sm:text-sm text-zinc-600 dark:text-[#B3B3B3]">
                  Verified tutorials, annotated screenshots, live KM Coin figures, and troubleshooting for every Kamweflex workflow.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() =>
                askAiWithPrompt(
                  activeArticle
                    ? `Explain "${activeArticle.title}" step by step with any relevant visual guides.`
                    : 'How do I get started on Kamweflex?'
                )
              }
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full kfx-neon-btn bg-gradient-to-r from-[#1DB954] to-[#1ED760] hover:brightness-105 text-[#050505] text-xs sm:text-sm font-extrabold shadow-md cursor-pointer transition"
            >
              <Bot className="w-4 h-4" />
              <span>Ask Kamweflex AI</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              className="lg:hidden inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full border border-zinc-300 dark:border-[#282828] bg-zinc-50 dark:bg-[#242424] text-xs font-bold text-zinc-800 dark:text-zinc-100 cursor-pointer"
            >
              <Layers className="w-4 h-4 text-[#15803D] dark:text-[#1DB954]" />
              <span>{mobileNavOpen ? 'Hide Guide List' : `All Guides (${displayedArticles.length})`}</span>
            </button>
          </div>
        </div>

        {/* Live Platform Reference Strip */}
        <div className="mt-5 pt-4 border-t border-zinc-200/80 dark:border-[#282828] grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828] px-3.5 py-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-[#B3B3B3]">
              Published Guides
            </div>
            <div className="font-mono-num text-base font-black text-zinc-900 dark:text-white mt-0.5">
              {docArticles.length} Sections
            </div>
          </div>
          <div className="rounded-xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828] px-3.5 py-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-[#B3B3B3]">
              Live KM Coin Rate
            </div>
            <div className="font-mono-num text-base font-black text-[#D97706] dark:text-[#FFD000] mt-0.5">
              ₦{nairaPerCoin.toLocaleString()} / Coin
            </div>
          </div>
          <div className="rounded-xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828] px-3.5 py-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-[#B3B3B3]">
              Min Withdrawal
            </div>
            <div className="font-mono-num text-base font-black text-zinc-900 dark:text-white mt-0.5">
              {Number(coinEconomy?.minWithdrawalCoins || 50).toLocaleString()} KM Coins
            </div>
          </div>
          <div className="rounded-xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828] px-3.5 py-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-[#B3B3B3]">
              Live Broadcasts
            </div>
            <div className="font-mono-num text-base font-black text-zinc-900 dark:text-white mt-0.5">
              {liveBroadcasts.filter((b) => b.status === 'live').length > 0
                ? `${liveBroadcasts.filter((b) => b.status === 'live').length} Live Now`
                : 'Portrait Feed'}
            </div>
          </div>
        </div>

        {/* Search + Category Controls */}
        <div className="mt-4 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={docSearchQuery}
              onChange={(e) => setDocSearchQuery(e.target.value)}
              placeholder="Search any Kamweflex guide, symptom, Paystack, Karaoke, upload progress, wallet, or troubleshooting..."
              aria-label="Search Kamweflex Documentation"
              className="w-full pl-10 pr-24 py-3 rounded-xl border border-zinc-300 dark:border-[#282828] bg-zinc-50 dark:bg-[#121212] text-sm text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#1DB954]"
            />
            {docSearchQuery ? (
              <button
                type="button"
                onClick={() => setDocSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-full bg-zinc-200 dark:bg-[#242424] text-xs font-bold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-300 dark:hover:bg-[#282828] cursor-pointer"
              >
                Clear
              </button>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {availableCategories.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                    active
                      ? 'kfx-neon-btn bg-gradient-to-r from-[#1DB954] to-[#1ED760] border-[#1DB954] text-[#050505]'
                      : 'bg-zinc-100 dark:bg-[#242424] border-zinc-200 dark:border-[#282828] text-zinc-700 dark:text-zinc-300 hover:border-[#1DB954]/60'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
            {searchingServer ? (
              <span className="text-[11px] font-semibold text-zinc-500 dark:text-[#B3B3B3] ml-2">
                Refining matches...
              </span>
            ) : docSearchQuery.trim() ? (
              <span className="text-[11px] font-semibold text-zinc-500 dark:text-[#B3B3B3] ml-2">
                {displayedArticles.length} matching {displayedArticles.length === 1 ? 'guide' : 'guides'}
              </span>
            ) : null}
          </div>
        </div>
      </section>

      {/* Main Split Workspace: Left Table of Contents + Right Active Article */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Sidebar Table of Contents */}
        <aside
          className={`lg:col-span-4 xl:col-span-3 rounded-2xl border border-zinc-200 dark:border-[#282828] bg-white dark:bg-[#181818] p-3.5 space-y-1.5 lg:sticky lg:top-4 max-h-[75vh] overflow-y-auto ${
            mobileNavOpen ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="px-2 py-1.5 flex items-center justify-between border-b border-zinc-200 dark:border-[#282828] mb-1">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Documentation Sections
            </span>
            <span className="text-[11px] font-mono-num font-bold text-zinc-400">
              {displayedArticles.length}
            </span>
          </div>

          {displayedArticles.length === 0 ? (
            <div className="p-4 text-center space-y-2">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                No guides matched "{docSearchQuery}".
              </p>
              <button
                type="button"
                onClick={() =>
                  askAiWithPrompt(`Help me with: ${docSearchQuery.trim() || 'Kamweflex guide'}`)
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full kfx-neon-btn bg-gradient-to-r from-[#1DB954] to-[#1ED760] text-[#050505] text-xs font-bold cursor-pointer"
              >
                <Bot className="w-3.5 h-3.5" />
                <span>Ask AI Instead</span>
              </button>
            </div>
          ) : (
            displayedArticles.map((item) => {
              const isSelected = activeArticle?.slug === item.slug;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectArticle(item.slug)}
                  className={`w-full text-left px-3 py-2.5 rounded-xl border transition flex items-start justify-between gap-2 cursor-pointer ${
                    isSelected
                      ? 'bg-[#1DB954]/15 border-[#1DB954]/50 text-[#15803D] dark:text-[#1DB954]'
                      : 'border-transparent hover:bg-zinc-100 dark:hover:bg-[#242424] text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono-num text-[11px] font-extrabold text-[#15803D] dark:text-[#1DB954]">
                        {String(item.order).padStart(2, '0')}
                      </span>
                      <span className="text-xs font-bold leading-snug truncate">
                        {item.title}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="text-[10px] text-zinc-500 dark:text-[#B3B3B3]">
                        {item.category}
                      </span>
                      {item.audience === 'admin' && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-red-600 dark:text-red-400">
                          <Lock className="w-2.5 h-2.5" />
                          Admin
                        </span>
                      )}
                      {item.reviewFlagged && isAdmin && (
                        <span className="text-[10px] font-bold text-[#D97706] dark:text-[#FFD000]">
                          Needs Review
                        </span>
                      )}
                    </div>
                  </div>
                  <ChevronRight
                    className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                      isSelected ? 'text-[#15803D] dark:text-[#1DB954]' : 'text-zinc-400'
                    }`}
                  />
                </button>
              );
            })
          )}
        </aside>

        {/* Active Documentation Article */}
        <article className="lg:col-span-8 xl:col-span-9 space-y-6">
          {!activeArticle ? (
            <div className="rounded-2xl border border-zinc-200 dark:border-[#282828] bg-white dark:bg-[#181818] p-8 text-center space-y-3">
              <HelpCircle className="w-10 h-10 text-zinc-400 mx-auto" />
              <h2 className="text-lg font-extrabold">Select a Documentation Section</h2>
              <p className="text-sm text-zinc-500 dark:text-[#B3B3B3]">
                Choose any topic from the directory or search above.
              </p>
            </div>
          ) : (
            <>
              {/* Article Title & Status Metadata Card */}
              <div className="rounded-2xl border border-zinc-200 dark:border-[#282828] bg-white dark:bg-[#181818] p-5 sm:p-7 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="px-2.5 py-1 rounded-md bg-[#1DB954]/15 text-[#15803D] dark:text-[#1DB954] font-extrabold border border-[#1DB954]/35">
                      Section {activeArticle.order} • {activeArticle.category}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-bold border ${
                        formatVerifiedLabel(activeArticle.verifiedStatus).toneClass
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {formatVerifiedLabel(activeArticle.verifiedStatus).label}
                    </span>
                    <span className="px-2.5 py-1 rounded-md bg-zinc-100 dark:bg-[#242424] text-zinc-600 dark:text-zinc-300 font-semibold border border-zinc-200 dark:border-[#282828]">
                      v{activeArticle.version || 1}
                    </span>
                    {activeArticle.audience === 'admin' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 font-bold border border-red-200 dark:border-red-800/50">
                        <Shield className="w-3.5 h-3.5" />
                        Authorized Administrators Only
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      askAiWithPrompt(
                        `Help me with "${activeArticle.title}". Give me exact clicks and explain what to expect.`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-zinc-900 dark:bg-[#242424] border border-[#282828] hover:border-[#1DB954] text-white text-xs font-bold cursor-pointer transition"
                  >
                    <Bot className="w-3.5 h-3.5 text-[#1DB954]" />
                    <span>Ask AI About This Guide</span>
                  </button>
                </div>

                <h2 className="font-display text-2xl sm:text-3xl font-black text-zinc-900 dark:text-white leading-tight">
                  {activeArticle.title}
                </h2>
                <p className="text-sm sm:text-base text-zinc-700 dark:text-zinc-300 leading-relaxed">
                  {activeArticle.summary}
                </p>

                {!masterControls.allowArtistMusicUpload &&
                  activeArticle.slug === 'uploading-music' && (
                    <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700/50 text-xs text-amber-900 dark:text-amber-200 font-semibold">
                      Live Status Notice: Public creator uploads are currently paused on Kamweflex.
                    </div>
                  )}

                {/* 3 Structured Overview Grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-2">
                  <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828] space-y-1">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-[#B3B3B3]">
                      What It Does
                    </div>
                    <p className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-200 leading-relaxed">
                      {activeArticle.whatItDoes}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828] space-y-1">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-[#B3B3B3]">
                      Who Can Access
                    </div>
                    <p className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-200 leading-relaxed">
                      {activeArticle.whoCanAccess}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828] space-y-1">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-[#B3B3B3]">
                      Where to Find It
                    </div>
                    <p className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-200 leading-relaxed">
                      {activeArticle.locationInUi}
                    </p>
                  </div>
                </div>
              </div>

              {/* Annotated Visual Screenshots */}
              {activeArticle.screenshots.length > 0 && (
                <section className="rounded-2xl border border-zinc-200 dark:border-[#282828] bg-white dark:bg-[#181818] p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Eye className="w-4 h-4 text-[#15803D] dark:text-[#1DB954]" />
                      <h3 className="font-display text-base sm:text-lg font-extrabold text-zinc-900 dark:text-white">
                        Annotated Visual Walkthrough
                      </h3>
                    </div>
                    <span className="text-xs text-zinc-500 dark:text-[#B3B3B3]">
                      Click any image to zoom full-size
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-5">
                    {activeArticle.screenshots.map((shot) => (
                      <div
                        key={shot.id}
                        className="rounded-xl border border-zinc-200 dark:border-[#282828] overflow-hidden bg-zinc-50 dark:bg-[#242424]"
                      >
                        <div className="relative group bg-[#121212]">
                          <picture>
                            <source
                              srcSet={shot.src.replace(/\.png$/i, '.webp')}
                              type="image/webp"
                            />
                            <img
                              src={shot.src}
                              alt={shot.alt}
                              loading="lazy"
                              decoding="async"
                              onClick={() => setLightboxShot(shot)}
                              className={`w-full object-contain cursor-zoom-in transition duration-200 group-hover:brightness-95 ${
                                shot.viewport === 'mobile'
                                  ? 'max-h-[480px] mx-auto bg-[#121212]'
                                  : 'max-h-[520px]'
                              }`}
                            />
                          </picture>
                          <button
                            type="button"
                            onClick={() => setLightboxShot(shot)}
                            className="absolute top-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#121212]/90 text-white text-xs font-bold border border-white/15 shadow-lg cursor-pointer hover:bg-[#1DB954] hover:text-[#050505]"
                          >
                            <ZoomIn className="w-3.5 h-3.5" />
                            <span>Zoom</span>
                          </button>
                        </div>

                        <div className="p-4 space-y-3">
                          <p className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-white">
                            {shot.caption}
                          </p>
                          {shot.callouts.length > 0 && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              {shot.callouts.map((callout) => (
                                <div
                                  key={callout.num}
                                  className="flex items-start gap-2.5 p-2.5 rounded-lg bg-white dark:bg-[#121212] border border-zinc-200 dark:border-[#282828]"
                                >
                                  <span className="w-6 h-6 rounded-full kfx-neon-btn bg-[#1DB954] text-[#050505] text-xs font-black flex items-center justify-center shrink-0">
                                    {callout.num}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="text-xs font-extrabold text-zinc-900 dark:text-white">
                                      {callout.title}
                                    </div>
                                    <div className="text-xs text-zinc-600 dark:text-zinc-400 leading-snug">
                                      {callout.detail}
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Step-by-Step User Instructions */}
              <section className="rounded-2xl border border-zinc-200 dark:border-[#282828] bg-white dark:bg-[#181818] p-5 sm:p-6 space-y-4">
                <div className="flex items-center gap-2">
                  <Coins className="w-4 h-4 text-[#D97706] dark:text-[#FFD000]" />
                  <h3 className="font-display text-base sm:text-lg font-extrabold text-zinc-900 dark:text-white">
                    Step-by-Step Instructions
                  </h3>
                </div>

                <div className="space-y-3">
                  {activeArticle.steps.map((step) => (
                    <div
                      key={step.stepNumber}
                      className="p-4 rounded-xl border border-zinc-200 dark:border-[#282828] bg-zinc-50/70 dark:bg-[#242424] space-y-2"
                    >
                      <div className="flex items-start gap-3">
                        <span className="w-7 h-7 rounded-lg kfx-neon-btn bg-[#1DB954] text-[#050505] font-mono-num text-xs font-black flex items-center justify-center shrink-0 mt-0.5">
                          {step.stepNumber}
                        </span>
                        <div className="space-y-1.5 min-w-0 flex-1">
                          <h4 className="text-sm sm:text-base font-extrabold text-zinc-900 dark:text-white">
                            {step.title}
                          </h4>
                          <p className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                            {step.instruction}
                          </p>
                          {(step.clickTarget || step.expectedOutcome) && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs">
                              {step.clickTarget && (
                                <div className="px-3 py-2 rounded-lg bg-white dark:bg-[#121212] border border-zinc-200 dark:border-[#282828]">
                                  <span className="font-extrabold text-[#15803D] dark:text-[#1DB954]">
                                    Where to click:{' '}
                                  </span>
                                  <span className="text-zinc-700 dark:text-zinc-300">
                                    {step.clickTarget}
                                  </span>
                                </div>
                              )}
                              {step.expectedOutcome && (
                                <div className="px-3 py-2 rounded-lg bg-white dark:bg-[#121212] border border-zinc-200 dark:border-[#282828]">
                                  <span className="font-extrabold text-[#15803D] dark:text-[#1DB954]">
                                    What happens:{' '}
                                  </span>
                                  <span className="text-zinc-700 dark:text-zinc-300">
                                    {step.expectedOutcome}
                                  </span>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Behind the Scenes Architecture & Permissions (Admins Only) */}
              {isAdmin && (
                <section className="rounded-2xl border border-zinc-200 dark:border-[#282828] bg-white dark:bg-[#181818] p-5 sm:p-6 space-y-3">
                  <div className="flex items-center gap-2">
                    <Cpu className="w-4 h-4 text-[#15803D] dark:text-[#1DB954]" />
                    <h3 className="font-display text-base sm:text-lg font-extrabold text-zinc-900 dark:text-white">
                      How It Works &amp; Required Permissions
                    </h3>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs sm:text-sm">
                    <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828]">
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-[#B3B3B3] mb-1">
                        Platform Modules Used
                      </div>
                      <ul className="space-y-1 text-zinc-700 dark:text-zinc-300">
                        {activeArticle.behindTheScenes.services.map((s) => (
                          <li key={s}>• {s}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828]">
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-[#B3B3B3] mb-1">
                        Data Records Updated
                      </div>
                      <ul className="space-y-1 text-zinc-700 dark:text-zinc-300">
                        {activeArticle.behindTheScenes.collections.map((c) => (
                          <li key={c}>• {c}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828]">
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-[#B3B3B3] mb-1">
                        Permissions &amp; Security
                      </div>
                      <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed">
                        {activeArticle.behindTheScenes.permissions}
                      </p>
                    </div>
                  </div>
                </section>
              )}

              {/* Troubleshooting Guide */}
              {activeArticle.troubleshooting.length > 0 && (
                <section className="rounded-2xl border border-zinc-200 dark:border-[#282828] bg-white dark:bg-[#181818] p-5 sm:p-6 space-y-3">
                  <div className="flex items-center gap-2">
                    <Wrench className="w-4 h-4 text-[#D97706] dark:text-[#FFD000]" />
                    <h3 className="font-display text-base sm:text-lg font-extrabold text-zinc-900 dark:text-white">
                      Troubleshooting Common Issues
                    </h3>
                  </div>
                  <div className="space-y-3">
                    {activeArticle.troubleshooting.map((issue) => (
                      <div
                        key={issue.id}
                        className="p-4 rounded-xl border border-amber-200 dark:border-[#FFD000]/30 bg-amber-50/50 dark:bg-[#FFD000]/5 space-y-2"
                      >
                        <div className="flex items-start gap-2">
                          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-[#FFD000] shrink-0 mt-0.5" />
                          <div className="font-extrabold text-sm text-zinc-900 dark:text-white">
                            {issue.symptom}
                          </div>
                        </div>
                        <p className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-300">
                          <span className="font-bold">Why this happens: </span>
                          {issue.cause}
                        </p>
                        <div className="text-xs sm:text-sm text-zinc-800 dark:text-zinc-200 space-y-1">
                          <div className="font-bold">How to fix it:</div>
                          <ol className="list-decimal list-inside space-y-1">
                            {issue.fixSteps.map((fix, idx) => (
                              <li key={idx}>{fix}</li>
                            ))}
                          </ol>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Section FAQs */}
              {activeArticle.faqs.length > 0 && (
                <section className="rounded-2xl border border-zinc-200 dark:border-[#282828] bg-white dark:bg-[#181818] p-5 sm:p-6 space-y-3">
                  <div className="flex items-center gap-2">
                    <HelpCircle className="w-4 h-4 text-[#15803D] dark:text-[#1DB954]" />
                    <h3 className="font-display text-base sm:text-lg font-extrabold text-zinc-900 dark:text-white">
                      Frequently Asked Questions
                    </h3>
                  </div>
                  <div className="space-y-2.5">
                    {activeArticle.faqs.map((faq, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 rounded-xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828] space-y-1"
                      >
                        <div className="text-xs sm:text-sm font-extrabold text-zinc-900 dark:text-white">
                          {faq.question}
                        </div>
                        <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                          {faq.answer}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Related Articles & Recommended Tutorials */}
              {relatedArticles.length > 0 && (
                <section className="rounded-2xl border border-zinc-200 dark:border-[#282828] bg-white dark:bg-[#181818] p-5 sm:p-6 space-y-3">
                  <h3 className="font-display text-base font-extrabold text-zinc-900 dark:text-white">
                    Related Articles &amp; Recommended Tutorials
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {relatedArticles.map((rel) => (
                      <button
                        key={rel.id}
                        type="button"
                        onClick={() => selectArticle(rel.slug)}
                        className="text-left p-3.5 rounded-xl border border-zinc-200 dark:border-[#282828] bg-zinc-50 dark:bg-[#242424] hover:border-[#1DB954] transition flex flex-col justify-between gap-2 cursor-pointer"
                      >
                        <div>
                          <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#15803D] dark:text-[#1DB954]">
                            {rel.category}
                          </div>
                          <div className="text-xs sm:text-sm font-extrabold text-zinc-900 dark:text-white mt-0.5">
                            {rel.title}
                          </div>
                          <p className="text-[11px] text-zinc-500 dark:text-[#B3B3B3] mt-1 line-clamp-2">
                            {rel.summary}
                          </p>
                        </div>
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#15803D] dark:text-[#1DB954]">
                          <span>Read Guide</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </article>
      </div>

      {/* Screenshot Lightbox Modal */}
      {lightboxShot && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightboxShot.caption}
          onClick={() => setLightboxShot(null)}
          className="fixed inset-0 z-[150] bg-black/90 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-5xl w-full rounded-2xl bg-zinc-950 border border-zinc-800 overflow-hidden shadow-2xl"
          >
            <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between gap-3">
              <div className="text-xs sm:text-sm font-bold text-white truncate">
                {lightboxShot.caption}
              </div>
              <button
                type="button"
                onClick={() => setLightboxShot(null)}
                aria-label="Close zoomed screenshot"
                className="p-1.5 rounded-lg bg-zinc-800 text-zinc-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-2 sm:p-4 max-h-[82vh] overflow-auto flex justify-center bg-black">
              <picture>
                <source
                  srcSet={lightboxShot.src.replace(/\.png$/i, '.webp')}
                  type="image/webp"
                />
                <img
                  src={lightboxShot.src}
                  alt={lightboxShot.alt}
                  decoding="async"
                  className="max-w-full h-auto rounded-lg object-contain"
                />
              </picture>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
