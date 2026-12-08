import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Cpu,
  ExternalLink,
  Flag,
  History,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { uploadFileToStorageBucket } from '../firebase';
import { usePlatform } from '../context/PlatformContext';
import { DocArticleRecord, DocScreenshotSpec, DocTutorialStep, DocTroubleshootingItem } from '../types';

export const AdminDocsManagerPanel: React.FC = () => {
  const {
    allDocArticlesRaw,
    docVersions,
    docIndexStatus,
    loadAdminDocsData,
    saveDocArticle,
    publishDocArticle,
    toggleDocReviewFlag,
    restoreDocVersion,
    rebuildAiKnowledgeIndex,
    openHelpDoc,
    pushToast,
  } = usePlatform();

  const [filterText, setFilterText] = useState('');
  const [selectedId, setSelectedId] = useState<string>(() => allDocArticlesRaw[0]?.id || 'getting-started');
  const [draft, setDraft] = useState<DocArticleRecord | null>(null);
  const [changeNote, setChangeNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [rebuilding, setRebuilding] = useState(false);
  const [uploadingShotIdx, setUploadingShotIdx] = useState<number | null>(null);
  const shotUploadInputRef = useRef<HTMLInputElement | null>(null);
  const targetShotIndexRef = useRef<number>(0);

  useEffect(() => {
    void loadAdminDocsData();
  }, [loadAdminDocsData]);

  const filteredArticles = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return allDocArticlesRaw;
    return allDocArticlesRaw.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        a.slug.toLowerCase().includes(q)
    );
  }, [allDocArticlesRaw, filterText]);

  const selectedSource = useMemo(() => {
    return (
      allDocArticlesRaw.find((a) => a.id === selectedId) ||
      filteredArticles[0] ||
      allDocArticlesRaw[0] ||
      null
    );
  }, [allDocArticlesRaw, filteredArticles, selectedId]);

  useEffect(() => {
    if (selectedSource) {
      setDraft(JSON.parse(JSON.stringify(selectedSource)) as DocArticleRecord);
      setChangeNote('');
    }
  }, [selectedSource]);

  const selectedVersions = useMemo(() => {
    if (!draft) return [];
    return docVersions.filter((v) => v.articleId === draft.id || v.slug === draft.slug);
  }, [docVersions, draft]);

  const flaggedCount = useMemo(
    () => allDocArticlesRaw.filter((d) => Boolean(d.reviewFlagged)).length,
    [allDocArticlesRaw]
  );

  const handleSave = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      await saveDocArticle(draft, changeNote.trim() || 'Admin documentation update');
      setChangeNote('');
    } finally {
      setSaving(false);
    }
  };

  const handleRebuildIndex = async () => {
    setRebuilding(true);
    try {
      await rebuildAiKnowledgeIndex();
    } finally {
      setRebuilding(false);
    }
  };

  const handleUploadScreenshot = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    if (!file || !draft) return;
    const idx = targetShotIndexRef.current;
    setUploadingShotIdx(idx);
    try {
      const res = await uploadFileToStorageBucket(file, 'covers');
      setDraft((prev) => {
        if (!prev) return prev;
        const shots = [...prev.screenshots];
        if (shots[idx]) {
          shots[idx] = { ...shots[idx], src: res.url };
        }
        return { ...prev, screenshots: shots };
      });
      pushToast('Screenshot uploaded. Click Save & Sync AI Index to persist.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Screenshot upload failed.', 'error');
    } finally {
      setUploadingShotIdx(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Hidden File Uploader for Screenshot Replacement */}
      <input
        ref={shotUploadInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={handleUploadScreenshot}
        className="hidden"
      />

      {/* Top AI Knowledge Index & Sync Status Card */}
      <div className="rounded-3xl bg-gradient-to-r from-[#121212] via-[#181818] to-[#242424] text-white p-5 sm:p-6 border border-[#282828] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-[#1DB954] text-xs font-extrabold uppercase tracking-wider">
            <Cpu className="w-4 h-4" />
            <span>Kamweflex Documentation &amp; AI RAG Index</span>
          </div>
          <h2 className="text-xl font-black">
            {allDocArticlesRaw.length} Total Guides • {flaggedCount} Flagged for Review
          </h2>
          <div className="flex flex-wrap items-center gap-3 text-xs text-[#B3B3B3] font-mono-num">
            <span>
              Indexed Chunks: <strong className="text-white">{docIndexStatus?.totalChunks ?? '—'}</strong>
            </span>
            <span>•</span>
            <span>
              Embedded Vectors: <strong className="text-[#1DB954]">{docIndexStatus?.embeddingsReadyCount ?? '—'}</strong>
            </span>
            <span>•</span>
            <span>
              Cached Queries: <strong className="text-[#FFD000]">{docIndexStatus?.cachedQueriesCount ?? 0}</strong>
            </span>
            <span>•</span>
            <span>
              Last Rebuilt:{' '}
              <strong className="text-white">
                {docIndexStatus?.lastRebuiltIso
                  ? new Date(docIndexStatus.lastRebuiltIso).toLocaleString()
                  : 'Boot-indexed'}
              </strong>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => draft && openHelpDoc(draft.slug)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full bg-[#242424] hover:bg-[#282828] text-white text-xs font-bold border border-[#282828] cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>View Live Help Centre</span>
          </button>
          <button
            type="button"
            disabled={rebuilding}
            onClick={handleRebuildIndex}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full kfx-neon-btn text-[#050505] text-xs font-extrabold shadow-lg cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${rebuilding ? 'animate-spin' : ''}`} />
            <span>{rebuilding ? 'Rebuilding Embeddings...' : 'Rebuild AI Knowledge Index'}</span>
          </button>
        </div>
      </div>

      {/* Main Split: Left Guide Selector + Right Editor & Version History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left List */}
        <div className="lg:col-span-4 rounded-2xl border border-zinc-200 dark:border-[#282828] bg-white dark:bg-[#181818] p-3.5 space-y-3 max-h-[720px] overflow-y-auto">
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter 29 doc guides..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-zinc-200 dark:border-[#282828] bg-zinc-50 dark:bg-[#121212] text-xs text-zinc-900 dark:text-white"
            />
          </div>

          <div className="space-y-1.5">
            {filteredArticles.map((item) => {
              const active = selectedSource?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`w-full text-left px-3 py-2.5 rounded-xl border transition cursor-pointer ${
                    active
                      ? 'bg-[#1DB954]/10 border-[#1DB954]/45 text-[#15803D] dark:text-[#1DB954]'
                      : 'border-transparent hover:bg-zinc-100 dark:hover:bg-[#242424] text-zinc-800 dark:text-zinc-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold truncate">
                      {item.order}. {item.title}
                    </span>
                    <span className="font-mono-num text-[10px] font-bold text-zinc-500">
                      v{item.version || 1}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[10px]">
                    <span className="text-zinc-500 dark:text-[#B3B3B3]">{item.category}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded font-bold ${
                        item.status === 'published'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-[#1DB954]'
                          : 'bg-zinc-500/15 text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      {item.status}
                    </span>
                    {item.reviewFlagged && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 font-bold">
                        Review Flag
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Editor */}
        <div className="lg:col-span-8 space-y-5">
          {draft ? (
            <>
              <div className="rounded-2xl border border-zinc-200 dark:border-[#282828] bg-white dark:bg-[#181818] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 dark:border-[#282828] pb-3">
                  <div>
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#15803D] dark:text-[#1DB954]">
                      Editing Section {draft.order} ({draft.slug})
                    </div>
                    <h3 className="text-lg font-black text-zinc-900 dark:text-white">
                      {draft.title}
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void publishDocArticle(
                          draft.id,
                          draft.status === 'published' ? 'draft' : 'published'
                        )
                      }
                      className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${
                        draft.status === 'published'
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                          : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      {draft.status === 'published' ? 'Published (Click to Unpublish)' : 'Draft (Click to Publish)'}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        void toggleDocReviewFlag(
                          draft.id,
                          !draft.reviewFlagged,
                          draft.reviewNote || 'Marked by Admin for screenshot/text verification'
                        )
                      }
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${
                        draft.reviewFlagged
                          ? 'bg-amber-500/20 border-amber-500 text-amber-800 dark:text-amber-300'
                          : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      <Flag className="w-3.5 h-3.5" />
                      <span>{draft.reviewFlagged ? 'Flagged (Clear)' : 'Flag Outdated'}</span>
                    </button>
                  </div>
                </div>

                {/* Metadata Inputs */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400">Title</span>
                    <input
                      type="text"
                      value={draft.title}
                      onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs sm:text-sm"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400">Where to Find It (UI Path)</span>
                    <input
                      type="text"
                      value={draft.locationInUi}
                      onChange={(e) => setDraft({ ...draft, locationInUi: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs sm:text-sm"
                    />
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400">Summary</span>
                  <textarea
                    rows={2}
                    value={draft.summary}
                    onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs sm:text-sm"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400">What It Does</span>
                    <textarea
                      rows={2}
                      value={draft.whatItDoes}
                      onChange={(e) => setDraft({ ...draft, whatItDoes: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400">Who Can Access</span>
                    <textarea
                      rows={2}
                      value={draft.whoCanAccess}
                      onChange={(e) => setDraft({ ...draft, whoCanAccess: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs"
                    />
                  </label>
                </div>

                {/* Step Instructions */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-zinc-500">
                      Tutorial Steps ({draft.steps.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const nextStep: DocTutorialStep = {
                          stepNumber: draft.steps.length + 1,
                          title: 'New Step',
                          instruction: 'Describe the exact user action.',
                          clickTarget: 'Target button or menu',
                          expectedOutcome: 'Resulting UI state or confirmation.',
                        };
                        setDraft({ ...draft, steps: [...draft.steps, nextStep] });
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-900 text-xs font-bold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Step</span>
                    </button>
                  </div>
                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    {draft.steps.map((step, sIdx) => (
                      <div
                        key={step.stepNumber}
                        className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <input
                            type="text"
                            value={step.title}
                            onChange={(e) => {
                              const next = [...draft.steps];
                              next[sIdx] = { ...next[sIdx], title: e.target.value };
                              setDraft({ ...draft, steps: next });
                            }}
                            className="flex-1 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-xs font-bold"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const next = draft.steps
                                .filter((_, i) => i !== sIdx)
                                .map((st, i) => ({ ...st, stepNumber: i + 1 }));
                              setDraft({ ...draft, steps: next });
                            }}
                            aria-label="Remove step"
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <textarea
                          rows={2}
                          value={step.instruction}
                          onChange={(e) => {
                            const next = [...draft.steps];
                            next[sIdx] = { ...next[sIdx], instruction: e.target.value };
                            setDraft({ ...draft, steps: next });
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-xs"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Screenshots Management */}
                <div className="space-y-2">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-zinc-500">
                    Screenshots &amp; Visuals ({draft.screenshots.length})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {draft.screenshots.map((shot: DocScreenshotSpec, idx: number) => (
                      <div
                        key={shot.id}
                        className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 space-y-2"
                      >
                        <div className="flex items-center gap-2">
                          <img
                            src={shot.src}
                            alt={shot.alt}
                            className="w-16 h-11 rounded object-cover bg-zinc-950 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-[11px] font-bold truncate">{shot.caption}</div>
                            <button
                              type="button"
                              disabled={uploadingShotIdx === idx}
                              onClick={() => {
                                targetShotIndexRef.current = idx;
                                shotUploadInputRef.current?.click();
                              }}
                              className="mt-1 inline-flex items-center gap-1 px-2.5 py-1 rounded-full kfx-neon-btn text-[#050505] text-[11px] font-bold cursor-pointer"
                            >
                              <Upload className="w-3 h-3" />
                              <span>
                                {uploadingShotIdx === idx ? 'Uploading...' : 'Replace Screenshot'}
                              </span>
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Troubleshooting Quick Edit */}
                {draft.troubleshooting.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-extrabold uppercase tracking-wider text-zinc-500">
                      Troubleshooting Items ({draft.troubleshooting.length})
                    </div>
                    {draft.troubleshooting.map((tr: DocTroubleshootingItem, idx: number) => (
                      <div
                        key={tr.id}
                        className="p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 space-y-1.5"
                      >
                        <input
                          type="text"
                          value={tr.symptom}
                          onChange={(e) => {
                            const next = [...draft.troubleshooting];
                            next[idx] = { ...next[idx], symptom: e.target.value };
                            setDraft({ ...draft, troubleshooting: next });
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-xs font-bold"
                        />
                        <input
                          type="text"
                          value={tr.cause}
                          onChange={(e) => {
                            const next = [...draft.troubleshooting];
                            next[idx] = { ...next[idx], cause: e.target.value };
                            setDraft({ ...draft, troubleshooting: next });
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-xs"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {/* Save Footer */}
                <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <input
                    type="text"
                    value={changeNote}
                    onChange={(e) => setChangeNote(e.target.value)}
                    placeholder="Version note (e.g. Updated Paystack deposit limit notes)..."
                    className="flex-1 px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs"
                  />
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSave}
                    className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shadow-md cursor-pointer disabled:opacity-60"
                  >
                    <Save className="w-4 h-4" />
                    <span>{saving ? 'Saving & Indexing...' : 'Save Revision & Sync AI Index'}</span>
                  </button>
                </div>
              </div>

              {/* Version History Card */}
              <div className="rounded-2xl border border-zinc-200 dark:border-[#282828] bg-white dark:bg-[#181818] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <History className="w-4 h-4 text-[#15803D] dark:text-[#1DB954]" />
                    <h4 className="text-sm font-extrabold text-zinc-900 dark:text-white">
                      Revision History ({selectedVersions.length} Saved Cloud Snapshots)
                    </h4>
                  </div>
                </div>
                {selectedVersions.length === 0 ? (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    No edited cloud revisions saved yet for this section — baseline v{draft.version || 1} is active.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {selectedVersions.map((ver) => (
                      <div
                        key={ver.id}
                        className="p-3 rounded-xl border border-zinc-200 dark:border-[#282828] bg-zinc-50 dark:bg-[#242424] flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-zinc-900 dark:text-white">
                            v{ver.versionNumber} • {ver.changeSummary || 'Updated documentation'}
                          </div>
                          <div className="text-[11px] text-zinc-500 dark:text-[#B3B3B3]">
                            Saved by {ver.actorName} • {new Date(ver.createdAtIso).toLocaleString()}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void restoreDocVersion(ver)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-zinc-900 dark:bg-[#121212] hover:bg-[#1DB954] hover:text-[#050505] text-white text-xs font-bold shrink-0 cursor-pointer transition-colors"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Restore</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="rounded-2xl border border-zinc-200 dark:border-[#282828] bg-white dark:bg-[#181818] p-8 text-center">
              <BookOpen className="w-8 h-8 text-zinc-400 mx-auto mb-2" />
              <p className="text-sm font-bold">Select a guide from the left list to edit.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
