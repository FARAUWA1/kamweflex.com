import fs from 'fs';
import path from 'path';
import type { GoogleGenAI } from '@google/genai';
import {
  KAMWEFLEX_DOCS,
  DocViewerRole,
  filterDocsForRole,
  mergeDocArticlesWithOverrides,
  searchDocsClient,
} from '../data/kamweflexDocs.js';
import {
  DocAiScreenshotRef,
  DocAiSourceRef,
  DocArticleRecord,
  DocIndexStatusRecord,
} from '../types.js';
import { getWritableUploadsDir } from './runtimePaths.js';

export interface DocRagChunk {
  chunkId: string;
  articleId: string;
  slug: string;
  title: string;
  category: string;
  audience: DocArticleRecord['audience'];
  status: DocArticleRecord['status'];
  chunkType: 'overview' | 'steps' | 'architecture' | 'troubleshooting' | 'faq';
  text: string;
  tokens: string[];
  tokenSet: Set<string>;
  embedding?: number[];
  screenshots: DocAiScreenshotRef[];
}

export interface DocRagRetrievalResult {
  chunks: DocRagChunk[];
  sources: DocAiSourceRef[];
  screenshots: DocAiScreenshotRef[];
  compactContext: string;
  retrievalMs: number;
  usedEmbeddings: boolean;
}

interface CachedAiAnswer {
  key: string;
  reply: string;
  sources: DocAiSourceRef[];
  screenshots: DocAiScreenshotRef[];
  createdAtMs: number;
}

const EMBEDDING_MODEL = 'gemini-embedding-2';
const QUERY_CACHE_TTL_MS = 5 * 60_000;
const QUERY_CACHE_MAX = 200;

function tokenize(raw: string): string[] {
  return String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

function hashText(text: string): string {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (!na || !nb) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

function buildChunksFromArticles(articles: DocArticleRecord[]): DocRagChunk[] {
  const chunks: DocRagChunk[] = [];
  for (const art of articles) {
    const screenshots: DocAiScreenshotRef[] = (art.screenshots || []).map((s) => ({
      id: s.id,
      src: s.src,
      alt: s.alt,
      caption: s.caption,
      articleSlug: art.slug,
      articleTitle: art.title,
      requiresAdmin: Boolean(s.requiresAdmin || art.audience === 'admin'),
    }));

    const pushChunk = (
      chunkType: DocRagChunk['chunkType'],
      suffix: string,
      body: string
    ) => {
      const clean = body.trim();
      if (!clean) return;
      const tokens = tokenize(`${art.title} ${art.category} ${(art.keywords || []).join(' ')} ${clean}`);
      chunks.push({
        chunkId: `${art.id}__${suffix}`,
        articleId: art.id,
        slug: art.slug,
        title: art.title,
        category: art.category,
        audience: art.audience,
        status: art.status,
        chunkType,
        text: clean,
        tokens,
        tokenSet: new Set(tokens),
        screenshots,
      });
    };

    pushChunk(
      'overview',
      'overview',
      `Section ${art.order}: ${art.title} (${art.category}). Summary: ${art.summary}. What it does: ${art.whatItDoes}. Who can access: ${art.whoCanAccess}. UI Location: ${art.locationInUi}.`
    );

    if (art.steps?.length) {
      const stepsText = art.steps
        .map(
          (st) =>
            `Step ${st.stepNumber} (${st.title}): ${st.instruction}${
              st.clickTarget ? ` Click: ${st.clickTarget}.` : ''
            }${st.expectedOutcome ? ` Outcome: ${st.expectedOutcome}.` : ''}`
        )
        .join(' ');
      pushChunk('steps', 'steps', `${art.title} — How to operate: ${stepsText}`);
    }

    if (art.behindTheScenes) {
      pushChunk(
        'architecture',
        'arch',
        `${art.title} — Behind the scenes: Services (${art.behindTheScenes.services.join(
          ', '
        )}); Records (${art.behindTheScenes.collections.join(', ')}); Permissions: ${
          art.behindTheScenes.permissions
        }.`
      );
    }

    if (art.troubleshooting?.length) {
      const trText = art.troubleshooting
        .map(
          (t) =>
            `Issue: ${t.symptom} Cause: ${t.cause} Fix: ${t.fixSteps.join(' ')}`
        )
        .join(' | ');
      pushChunk('troubleshooting', 'troubleshoot', `${art.title} — Troubleshooting: ${trText}`);
    }

    if (art.faqs?.length) {
      const faqText = art.faqs.map((f) => `Q: ${f.question} A: ${f.answer}`).join(' | ');
      pushChunk('faq', 'faq', `${art.title} — FAQs: ${faqText}`);
    }
  }
  return chunks;
}

class DocRagIndexManager {
  private articles: DocArticleRecord[] = [...KAMWEFLEX_DOCS];
  private chunks: DocRagChunk[] = [];
  private embeddingsByHash = new Map<string, number[]>();
  private queryCache = new Map<string, CachedAiAnswer>();
  private lastRebuiltIso = new Date().toISOString();
  private lastRebuiltBy = 'System Boot';
  private rebuildingPromise: Promise<DocIndexStatusRecord> | null = null;
  private diskCachePath: string;

  constructor() {
    this.diskCachePath = path.join(getWritableUploadsDir(), 'doc_rag_embeddings_cache.json');
    this.loadEmbeddingsCacheFromDisk();
    this.chunks = buildChunksFromArticles(this.articles);
    this.attachCachedEmbeddings();
  }

  private loadEmbeddingsCacheFromDisk(): void {
    try {
      if (!fs.existsSync(this.diskCachePath)) return;
      const raw = fs.readFileSync(this.diskCachePath, 'utf8');
      const parsed = JSON.parse(raw) as { vectors?: Record<string, number[]> };
      if (parsed?.vectors && typeof parsed.vectors === 'object') {
        for (const [k, vec] of Object.entries(parsed.vectors)) {
          if (Array.isArray(vec) && vec.length > 0) {
            this.embeddingsByHash.set(k, vec);
          }
        }
      }
    } catch {
      // Ignore corrupt cache cleanly
    }
  }

  private saveEmbeddingsCacheToDisk(): void {
    try {
      const vectors: Record<string, number[]> = {};
      for (const [k, vec] of this.embeddingsByHash.entries()) {
        vectors[k] = vec;
      }
      fs.writeFileSync(
        this.diskCachePath,
        JSON.stringify({ updatedAtIso: new Date().toISOString(), vectors }),
        'utf8'
      );
    } catch {
      // Non-fatal in read-only runtimes
    }
  }

  private attachCachedEmbeddings(): void {
    for (const chunk of this.chunks) {
      const h = hashText(chunk.text);
      const cachedVec = this.embeddingsByHash.get(h);
      if (cachedVec) {
        chunk.embedding = cachedVec;
      }
    }
  }

  public getAllArticles(): DocArticleRecord[] {
    return this.articles;
  }

  public getArticlesForRole(role: DocViewerRole): DocArticleRecord[] {
    return filterDocsForRole(this.articles, role, {
      includeUnpublishedForAdmin: role === 'admin',
    });
  }

  public searchArticlesForRole(role: DocViewerRole, query: string): DocArticleRecord[] {
    const visible = this.getArticlesForRole(role);
    return searchDocsClient(visible, query, role).map((r) => r.article);
  }

  public getStatus(): DocIndexStatusRecord {
    const embeddedChunks = this.chunks.filter((c) => Array.isArray(c.embedding) && c.embedding.length > 0).length;
    return {
      id: 'global',
      totalArticles: this.articles.length,
      totalChunks: this.chunks.length,
      embeddingsReadyCount: embeddedChunks,
      embeddingModel: EMBEDDING_MODEL,
      cachedQueriesCount: this.queryCache.size,
      lastRebuiltIso: this.lastRebuiltIso,
      rebuiltByUid: 'system',
      rebuiltByName: this.lastRebuiltBy,
    };
  }

  public getCachedAnswer(role: DocViewerRole, question: string): CachedAiAnswer | null {
    const norm = `${role === 'admin' ? 'admin' : 'user'}::${String(question || '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ')}`;
    const hit = this.queryCache.get(norm);
    if (!hit) return null;
    if (Date.now() - hit.createdAtMs > QUERY_CACHE_TTL_MS) {
      this.queryCache.delete(norm);
      return null;
    }
    return hit;
  }

  public setCachedAnswer(
    role: DocViewerRole,
    question: string,
    reply: string,
    sources: DocAiSourceRef[],
    screenshots: DocAiScreenshotRef[]
  ): void {
    if (!reply || reply.trim().toLowerCase() === 'not allowed.') return;
    const norm = `${role === 'admin' ? 'admin' : 'user'}::${String(question || '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ')}`;
    if (this.queryCache.size >= QUERY_CACHE_MAX) {
      const oldestKey = this.queryCache.keys().next().value;
      if (oldestKey) this.queryCache.delete(oldestKey);
    }
    this.queryCache.set(norm, {
      key: norm,
      reply,
      sources,
      screenshots,
      createdAtMs: Date.now(),
    });
  }

  public async rebuildIndex(options: {
    aiInstance?: GoogleGenAI | null;
    overrides?: DocArticleRecord[];
    rebuiltBy?: string;
    waitForEmbeddings?: boolean;
  }): Promise<DocIndexStatusRecord> {
    if (this.rebuildingPromise && !options.overrides) {
      return this.rebuildingPromise;
    }
    const run = async (): Promise<DocIndexStatusRecord> => {
      if (Array.isArray(options.overrides)) {
        this.articles = mergeDocArticlesWithOverrides(KAMWEFLEX_DOCS, options.overrides);
      }
      this.chunks = buildChunksFromArticles(this.articles);
      this.attachCachedEmbeddings();
      this.queryCache.clear();
      this.lastRebuiltIso = new Date().toISOString();
      this.lastRebuiltBy = options.rebuiltBy || 'Administrator';

      if (options.aiInstance) {
        const missing = this.chunks.filter((c) => !c.embedding || c.embedding.length === 0);
        if (missing.length > 0) {
          const embedTask = this.computeMissingEmbeddings(options.aiInstance, missing);
          if (options.waitForEmbeddings) {
            await Promise.race([
              embedTask,
              new Promise<void>((resolve) => setTimeout(resolve, 8000)),
            ]);
          } else {
            void embedTask;
          }
        }
      }
      return this.getStatus();
    };

    this.rebuildingPromise = run().finally(() => {
      this.rebuildingPromise = null;
    });
    return this.rebuildingPromise;
  }

  private async computeMissingEmbeddings(
    aiInstance: GoogleGenAI,
    chunks: DocRagChunk[]
  ): Promise<void> {
    try {
      const batchSize = 20;
      for (let i = 0; i < chunks.length; i += batchSize) {
        const slice = chunks.slice(i, i + batchSize);
        const res = await Promise.allSettled(
          slice.map(async (chunk) => {
            const out = await aiInstance.models.embedContent({
              model: EMBEDDING_MODEL,
              contents: chunk.text.slice(0, 1800),
            });
            const vals = out?.embeddings?.[0]?.values || (out as any)?.embedding?.values;
            if (Array.isArray(vals) && vals.length > 0) {
              chunk.embedding = vals;
              this.embeddingsByHash.set(hashText(chunk.text), vals);
            }
          })
        );
        // Stop early if API key / endpoint rejects embedding calls cleanly
        const anySucceeded = res.some((r) => r.status === 'fulfilled');
        if (!anySucceeded && i === 0) break;
      }
      this.saveEmbeddingsCacheToDisk();
    } catch {
      // Non-fatal; BM25 hybrid retrieval keeps working at <10ms
    }
  }

  public async retrieveForQuestion(params: {
    question: string;
    role: DocViewerRole;
    aiInstance?: GoogleGenAI | null;
    maxChunks?: number;
  }): Promise<DocRagRetrievalResult> {
    const started = Date.now();
    const isAdminViewer = params.role === 'admin';
    const eligibleChunks = this.chunks.filter((c) => {
      if (!isAdminViewer && c.status !== 'published') return false;
      if (!isAdminViewer && c.audience === 'admin') return false;
      return true;
    });

    const qTokens = tokenize(params.question);
    const qLower = String(params.question || '').toLowerCase();

    // Fast embedding lookup ONLY if chunks already carry embeddings & timeout <= 700ms so AI latency stays 1–3s
    let queryVector: number[] | null = null;
    const hasEmbeddedChunks = eligibleChunks.some((c) => Array.isArray(c.embedding) && c.embedding.length > 0);
    if (hasEmbeddedChunks && params.aiInstance && qTokens.length > 0) {
      try {
        const vecPromise = params.aiInstance.models
          .embedContent({
            model: EMBEDDING_MODEL,
            contents: params.question.slice(0, 500),
          })
          .then((r) => r?.embeddings?.[0]?.values || (r as any)?.embedding?.values || null);
        queryVector = await Promise.race([
          vecPromise,
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 650)),
        ]);
      } catch {
        queryVector = null;
      }
    }

    const scored = eligibleChunks
      .map((chunk) => {
        let kwScore = 0;
        if (chunk.title.toLowerCase().includes(qLower) && qLower.length > 2) kwScore += 18;
        for (const tok of qTokens) {
          if (chunk.title.toLowerCase().includes(tok)) kwScore += 5;
          if (chunk.tokenSet.has(tok)) kwScore += 2.5;
        }
        // Slight boost to overview & troubleshooting for actionable steps
        if (chunk.chunkType === 'overview') kwScore += 0.6;
        if (chunk.chunkType === 'steps') kwScore += 0.5;
        if (chunk.chunkType === 'troubleshooting' && /\b(error|fail|stuck|not|broken|fix|issue|cannot|can't)\b/.test(qLower)) {
          kwScore += 3.5;
        }

        let vecScore = 0;
        if (queryVector && chunk.embedding) {
          vecScore = Math.max(0, cosineSimilarity(queryVector, chunk.embedding)) * 18;
        }

        return { chunk, score: kwScore + vecScore };
      })
      .filter((item) => item.score > 1.2)
      .sort((a, b) => b.score - a.score);

    const topN = Math.max(1, params.maxChunks ?? 4);
    const chosen = scored.slice(0, topN).map((s) => s.chunk);

    // Fallback to Getting Started if ultra-short greeting
    const finalChunks =
      chosen.length > 0
        ? chosen
        : eligibleChunks.filter((c) => c.articleId === 'getting-started').slice(0, 2);

    const sourceMap = new Map<string, DocAiSourceRef>();
    const shotMap = new Map<string, DocAiScreenshotRef>();

    for (const ch of finalChunks) {
      if (!sourceMap.has(ch.slug) && sourceMap.size < 3) {
        const art = this.articles.find((a) => a.slug === ch.slug);
        sourceMap.set(ch.slug, {
          slug: ch.slug,
          title: ch.title,
          category: ch.category,
          summary: art?.summary || ch.text.slice(0, 140),
        });
      }
      for (const s of ch.screenshots) {
        if (!isAdminViewer && s.requiresAdmin) continue;
        if (!shotMap.has(s.src) && shotMap.size < 2) {
          shotMap.set(s.src, s);
        }
      }
    }

    const compactContext = finalChunks
      .map((c) => `[Guide: ${c.title} (${c.category})]\n${c.text}`)
      .join('\n\n');

    return {
      chunks: finalChunks,
      sources: Array.from(sourceMap.values()),
      screenshots: Array.from(shotMap.values()),
      compactContext,
      retrievalMs: Math.max(1, Date.now() - started),
      usedEmbeddings: Boolean(queryVector),
    };
  }
}

export const docRagService = new DocRagIndexManager();
