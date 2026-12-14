import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Disc3,
  Edit3,
  ExternalLink,
  Flame,
  Headphones,
  Heart,
  Link2,
  ListMusic,
  MessageCircle,
  Music,
  Pause,
  Play,
  Radio,
  Search,
  Send,
  ThumbsUp,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import {
  Timestamp,
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  db,
  ensureAuthReadyForFirestore,
  logFirestoreListenerWarning,
} from '../firebase';
import {
  dedupeInFlight,
  isFirestoreQuotaCooldownActive,
  isQuotaExceededError,
  registerFirestoreListener,
  trackFirestoreRead,
  tripFirestoreQuotaCooldown,
} from '../utils/firestoreDiagnostics';
import { ResilientImage } from './ResilientImage';
import { KamweflexSaveIcon } from './KamweflexSaveIcon';
import { usePlatform } from '../context/PlatformContext';
import { resolveApiUrl } from '../utils/apiUrl';
import {
  ActivePageView,
  OperationType,
  SocialPostCommentRecord,
  SocialPostRecord,
  SocialPostType,
  SocialReactionType,
  SpotifyPlaylist,
  Track,
  UserPublicProfile,
} from '../types';

interface ComposerSpotifyChoice {
  id: string;
  name: string;
  description?: string;
  imageUrl?: string;
  externalUrl: string;
  embedUrl: string;
  tracksTotal?: number;
}

const DEFAULT_PUBLIC_SPOTIFY_PLAYLISTS: ComposerSpotifyChoice[] = [
  {
    id: '37i9dQZF1DWYkaDif7Ztbp',
    name: 'African Heat — Afrobeats & Continental Hits',
    description: 'Hottest Naija & pan-African anthems streaming right now',
    externalUrl: 'https://open.spotify.com/playlist/37i9dQZF1DWYkaDif7Ztbp',
    embedUrl:
      'https://open.spotify.com/embed/playlist/37i9dQZF1DWYkaDif7Ztbp?utm_source=generator&theme=0',
  },
  {
    id: '4DPKub7yw21lNy1B6FTBx4',
    name: 'Top 100 Nigeria Afrobeats & Gospel Hits',
    description: 'Chart-topping Nigerian Afrobeats, street-hop & praise fusion',
    externalUrl: 'https://open.spotify.com/playlist/4DPKub7yw21lNy1B6FTBx4',
    embedUrl:
      'https://open.spotify.com/embed/playlist/4DPKub7yw21lNy1B6FTBx4?utm_source=generator&theme=0',
  },
  {
    id: '46sDnZqzV6XQxJYoNH8R6I',
    name: 'Amapiano & Afrobeats Grooves',
    description: 'Deep log drums, Pretoria-to-Lagos club shakers & uplifting rhythms',
    externalUrl: 'https://open.spotify.com/playlist/46sDnZqzV6XQxJYoNH8R6I',
    embedUrl:
      'https://open.spotify.com/embed/playlist/46sDnZqzV6XQxJYoNH8R6I?utm_source=generator&theme=0',
  },
  {
    id: '5R0Qah0gy7AGkubagUZe7f',
    name: 'AfroGospel — Naija, Ghana & South Africa',
    description: 'High-energy African gospel, praise & contemporary worship',
    externalUrl: 'https://open.spotify.com/playlist/5R0Qah0gy7AGkubagUZe7f',
    embedUrl:
      'https://open.spotify.com/embed/playlist/5R0Qah0gy7AGkubagUZe7f?utm_source=generator&theme=0',
  },
];

const SESSION_SPOTIFY_KEY = 'kfx_spotify_session_v1';

function formatPlaybackClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const whole = Math.floor(seconds);
  const mins = Math.floor(whole / 60);
  const secs = String(whole % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

function formatRelativeTime(createdAtMs?: number): string {
  if (!createdAtMs || !Number.isFinite(createdAtMs)) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - createdAtMs) / 1000));
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  try {
    return new Date(createdAtMs).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return 'Recently';
  }
}

function describePostType(postType: SocialPostType): string {
  if (postType === 'favorite_track') return 'Shared a favorite track';
  if (postType === 'spotify_playlist') return 'Shared a public Spotify playlist';
  return 'Listening activity';
}

const REACTION_OPTIONS: Array<{
  key: SocialReactionType;
  label: string;
  symbol: string;
}> = [
  { key: 'heart', label: 'Love', symbol: '❤️' },
  { key: 'fire', label: 'Fire', symbol: '🔥' },
  { key: 'clap', label: 'Vibe', symbol: '👏' },
  { key: 'like', label: 'Like', symbol: '👍' },
];

interface SocialPostCardProps {
  post: SocialPostRecord;
  catalogTrack?: Track;
  isCurrentAudioTrack: boolean;
  isAudioPlaying: boolean;
  isCurrentVideoTrack: boolean;
  isFavorited: boolean;
  isFollowingAuthor: boolean;
  isOwnPost: boolean;
  canModerate: boolean;
  currentUid?: string;
  authorProfile?: UserPublicProfile;
  onOpenProfile: (authorId: string, fallbackName: string, fallbackAvatar?: string, fallbackRole?: 'listener' | 'artist' | 'admin', fallbackVerified?: boolean) => void;
  onToggleFollow: (target: { uid: string; displayName: string; avatarUrl?: string }) => Promise<boolean>;
  onPlayOrToggleTrack: (track: Track) => void;
  onToggleFavoriteTrack: (track: Track) => void | Promise<void>;
  onOpenSpotifyPlaylist: (post: SocialPostRecord) => void;
  onReact: (postId: string, reaction: SocialReactionType) => Promise<boolean>;
  onAddComment: (postId: string, body: string) => Promise<boolean>;
  onDeleteComment: (postId: string, commentId: string) => Promise<boolean>;
  onUpdateCaption: (postId: string, caption: string) => Promise<boolean>;
  onDeletePost: (postId: string) => Promise<boolean>;
}

const SocialPostCard: React.FC<SocialPostCardProps> = ({
  post,
  catalogTrack,
  isCurrentAudioTrack,
  isAudioPlaying,
  isCurrentVideoTrack,
  isFavorited,
  isFollowingAuthor,
  isOwnPost,
  canModerate,
  currentUid,
  onOpenProfile,
  onToggleFollow,
  onPlayOrToggleTrack,
  onToggleFavoriteTrack,
  onOpenSpotifyPlaylist,
  onReact,
  onAddComment,
  onDeleteComment,
  onUpdateCaption,
  onDeletePost,
}) => {
  const [myReaction, setMyReaction] = useState<SocialReactionType | undefined>(undefined);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comments, setComments] = useState<SocialPostCommentRecord[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentDraft, setCommentDraft] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [reactingBusy, setReactingBusy] = useState(false);

  const [editingCaption, setEditingCaption] = useState(false);
  const [captionEditValue, setCaptionEditValue] = useState(post.caption);
  const [savingCaption, setSavingCaption] = useState(false);
  const [spotifyPreviewOpen, setSpotifyPreviewOpen] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);

  // Single targeted lookup (no per-card real-time listener!) for the signed-in user's own reaction
  useEffect(() => {
    if (!currentUid || isFirestoreQuotaCooldownActive()) {
      if (!currentUid) setMyReaction(undefined);
      return;
    }
    let cancelled = false;
    void dedupeInFlight(`socialLike:${post.id}:${currentUid}`, async () => {
      await ensureAuthReadyForFirestore();
      trackFirestoreRead('socialPost:myReaction', 1);
      return getDoc(doc(db, 'socialPosts', post.id, 'likes', currentUid));
    })
      .then((snap) => {
        if (cancelled || !snap) return;
        if (snap.exists() && snap.data()?.status === 'active') {
          const r = snap.data()?.reaction;
          setMyReaction(r === 'heart' || r === 'fire' || r === 'clap' ? r : 'like');
        } else {
          setMyReaction(undefined);
        }
      })
      .catch((err) => {
        if (isQuotaExceededError(err)) {
          tripFirestoreQuotaCooldown(`socialPosts/${post.id}/likes`, String(err));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [post.id, currentUid]);

  // Bounded real-time listener for comments ONLY when the comments drawer is expanded
  useEffect(() => {
    if (!commentsOpen || isFirestoreQuotaCooldownActive()) return;
    let cancelled = false;
    let unsubscribe: (() => void) | null = null;
    setLoadingComments(true);

    void (async () => {
      await ensureAuthReadyForFirestore();
      if (cancelled) return;
      const commentsQuery = query(
        collection(db, 'socialPosts', post.id, 'comments'),
        where('status', '==', 'active'),
        limit(50)
      );
      const releaseDiag = registerFirestoreListener(`socialPosts/${post.id}/comments`);
      const unsub = onSnapshot(
        commentsQuery,
        (snap) => {
          trackFirestoreRead(`socialPosts/comments`, snap.docChanges().length || 1);
          const list: SocialPostCommentRecord[] = snap.docs.map((dSnap) => {
            const d = dSnap.data() as Record<string, unknown>;
            const ts = d.createdAt as Timestamp | undefined;
            const createdAtMs =
              ts && typeof ts.toMillis === 'function' ? ts.toMillis() : Date.now();
            return {
              id: String(d.id || dSnap.id),
              postId: String(d.postId || post.id),
              authorId: String(d.authorId || ''),
              authorName: String(d.authorName || 'Listener'),
              ...(typeof d.authorAvatarUrl === 'string' && d.authorAvatarUrl
                ? { authorAvatarUrl: d.authorAvatarUrl }
                : {}),
              authorRole:
                d.authorRole === 'artist' || d.authorRole === 'admin'
                  ? d.authorRole
                  : 'listener',
              body: String(d.body || ''),
              status: 'active',
              createdAt: d.createdAt,
              createdAtMs,
            };
          });
          list.sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));
          setComments(list);
          setLoadingComments(false);
        },
        (err) => {
          setLoadingComments(false);
          logFirestoreListenerWarning(err, OperationType.LIST, `socialPosts/${post.id}/comments`);
        }
      );
      unsubscribe = () => {
        unsub();
        releaseDiag();
      };
    })();

    return () => {
      cancelled = true;
      if (unsubscribe) unsubscribe();
    };
  }, [commentsOpen, post.id]);

  const reactionCounts = useMemo(() => {
    const counts: Record<SocialReactionType, number> = {
      heart: 0,
      fire: 0,
      clap: 0,
      like: 0,
    };
    if (myReaction) {
      counts[myReaction] = 1;
    }
    return counts;
  }, [myReaction]);

  const totalDisplayedLikes = Math.max(post.likesCount, myReaction ? 1 : 0);
  const totalDisplayedComments = commentsOpen
    ? Math.max(post.commentsCount, comments.length)
    : post.commentsCount;

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentDraft.trim() || submittingComment) return;
    setSubmittingComment(true);
    try {
      const ok = await onAddComment(post.id, commentDraft);
      if (ok) {
        setCommentDraft('');
      }
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleSaveCaption = async () => {
    if (savingCaption) return;
    setSavingCaption(true);
    try {
      const ok = await onUpdateCaption(post.id, captionEditValue);
      if (ok) {
        setEditingCaption(false);
      }
    } finally {
      setSavingCaption(false);
    }
  };

  const playableTrack: Track | undefined = useMemo(() => {
    if (catalogTrack) return catalogTrack;
    return undefined;
  }, [catalogTrack]);

  return (
    <article
      id={`kamweflex-social-post-${post.id}`}
      className="rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200/80 dark:border-[#282828] p-4 sm:p-5 space-y-3.5 transition-colors"
    >
      {/* Author Header Row */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() =>
              onOpenProfile(
                post.authorId,
                post.authorName,
                post.authorAvatarUrl,
                post.authorRole,
                post.authorVerified
              )
            }
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-full overflow-hidden border border-zinc-200 dark:border-[#282828] bg-[#242424] shrink-0 cursor-pointer hover:opacity-90 transition-opacity"
          >
            {post.authorAvatarUrl ? (
              <ResilientImage
                src={post.authorAvatarUrl}
                kind="avatar"
                alt={post.authorName}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-[#242424] text-[#1ED760] font-bold text-sm">
                {post.authorName.charAt(0).toUpperCase()}
              </div>
            )}
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() =>
                  onOpenProfile(
                    post.authorId,
                    post.authorName,
                    post.authorAvatarUrl,
                    post.authorRole,
                    post.authorVerified
                  )
                }
                className="font-display font-bold text-sm sm:text-base text-zinc-900 dark:text-white hover:underline truncate cursor-pointer"
              >
                {post.authorName}
              </button>
              {post.authorVerified && (
                <CheckCircle2
                  aria-label="Verified"
                  className="w-4 h-4 text-[#1DB954] shrink-0"
                />
              )}
            </div>

            {/* Clean unboxed metadata with typographic separators */}
            <div className="flex items-center flex-wrap gap-1.5 text-xs text-zinc-500 dark:text-[#B3B3B3] mt-0.5">
              <span>
                {post.authorRole === 'admin'
                  ? 'Admin'
                  : post.authorRole === 'artist'
                  ? 'Artist'
                  : 'Listener'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{describePostType(post.postType)}</span>
              <span aria-hidden="true">·</span>
              <span>{formatRelativeTime(post.createdAtMs)}</span>
            </div>
          </div>
        </div>

        {/* Right Actions: Follow / Author Edit / Delete */}
        <div className="flex items-center gap-1.5 shrink-0">
          {!isOwnPost && post.authorId && (
            <button
              type="button"
              disabled={followBusy}
              onClick={async () => {
                setFollowBusy(true);
                try {
                  await onToggleFollow({
                    uid: post.authorId,
                    displayName: post.authorName,
                    avatarUrl: post.authorAvatarUrl,
                  });
                } finally {
                  setFollowBusy(false);
                }
              }}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 ${
                isFollowingAuthor
                  ? 'bg-zinc-100 dark:bg-[#242424] border border-transparent dark:border-[#282828] text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-[#2E2E2E]'
                  : 'bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] font-extrabold'
              }`}
            >
              {isFollowingAuthor ? (
                <>
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Following</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Follow</span>
                </>
              )}
            </button>
          )}

          {isOwnPost && (
            <button
              type="button"
              onClick={() => {
                setCaptionEditValue(post.caption);
                setEditingCaption((prev) => !prev);
              }}
              title="Edit caption"
              aria-label="Edit caption"
              className="p-2 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-[#242424] transition-colors cursor-pointer"
            >
              <Edit3 className="w-4 h-4" />
            </button>
          )}

          {(isOwnPost || canModerate) && (
            <button
              type="button"
              onClick={() => void onDeletePost(post.id)}
              title="Delete post"
              aria-label="Delete post"
              className="p-2 rounded-lg text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Caption / Edit Caption */}
      {editingCaption ? (
        <div className="space-y-2">
          <textarea
            rows={2}
            maxLength={600}
            value={captionEditValue}
            onChange={(e) => setCaptionEditValue(e.target.value)}
            placeholder="Update your post caption..."
            className="w-full rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-300 dark:border-[#282828] px-3 py-2 text-sm text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1DB954]/40"
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingCaption(false)}
              className="px-3 py-1.5 rounded-full text-xs font-semibold bg-zinc-100 dark:bg-[#242424] text-zinc-700 dark:text-zinc-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={savingCaption}
              onClick={() => void handleSaveCaption()}
              className="px-3.5 py-1.5 rounded-full text-xs font-extrabold bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] cursor-pointer disabled:opacity-60"
            >
              {savingCaption ? 'Saving...' : 'Save'}
            </button>
          </div>
        </div>
      ) : post.caption ? (
        <p className="text-sm sm:text-[15px] text-zinc-800 dark:text-zinc-200 leading-relaxed whitespace-pre-wrap break-words">
          {post.caption}
        </p>
      ) : null}

      {/* Attached KamweFlex Track / Video Card */}
      {post.trackId && post.trackTitle && (
        <div className="rounded-xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200/80 dark:border-[#282828] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative w-14 h-14 rounded-lg overflow-hidden bg-[#121212] border border-zinc-200 dark:border-[#282828] shrink-0">
              <ResilientImage
                src={post.trackCoverUrl || playableTrack?.coverUrl}
                fallbackSrc={playableTrack?.originalCoverUrl}
                storagePath={playableTrack?.coverStoragePath}
                kind={post.trackMediaType === 'video' ? 'video' : 'cover'}
                alt={post.trackTitle}
                className="w-full h-full object-cover"
              />
            </div>

            <div className="min-w-0">
              <div className="text-xs text-zinc-500 dark:text-[#B3B3B3] flex items-center flex-wrap gap-1.5">
                <span>
                  {post.postType === 'favorite_track'
                    ? 'Favorite Track'
                    : post.trackMediaType === 'video'
                    ? 'Watching Video'
                    : 'Listening on Kamweflex'}
                </span>
                {post.trackGenre && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{post.trackGenre}</span>
                  </>
                )}
                {post.listeningPositionLabel && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{post.listeningPositionLabel}</span>
                  </>
                )}
              </div>
              <div className="font-bold text-sm sm:text-base text-zinc-900 dark:text-white truncate mt-0.5">
                {post.trackTitle}
              </div>
              <div className="text-xs text-zinc-600 dark:text-zinc-300 truncate">
                {post.trackArtist || 'Kamweflex Artist'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {playableTrack ? (
              <>
                <button
                  type="button"
                  onClick={() => void onToggleFavoriteTrack(playableTrack)}
                  title={isFavorited ? 'Remove from Saved' : 'Save Track'}
                  aria-label={isFavorited ? 'Remove from Saved' : 'Save Track'}
                  className={`p-2.5 rounded-full border transition-colors cursor-pointer ${
                    isFavorited
                      ? 'bg-[#1DB954]/15 border-[#1DB954]/40 text-[#15803D] dark:text-[#1ED760]'
                      : 'bg-white dark:bg-[#181818] border-zinc-200 dark:border-[#282828] text-zinc-600 dark:text-zinc-300 hover:text-[#1ED760]'
                  }`}
                >
                  <KamweflexSaveIcon saved={isFavorited} className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => onPlayOrToggleTrack(playableTrack)}
                  className="px-4 py-2 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] font-extrabold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {playableTrack.mediaType === 'video' ? (
                    <>
                      <Video className="w-3.5 h-3.5" />
                      <span>{isCurrentVideoTrack ? 'Watching' : 'Watch Video'}</span>
                    </>
                  ) : isCurrentAudioTrack && isAudioPlaying ? (
                    <>
                      <Pause className="w-3.5 h-3.5 fill-current" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Listen</span>
                    </>
                  )}
                </button>
              </>
            ) : (
              <span className="text-xs text-zinc-500">Track unavailable</span>
            )}
          </div>
        </div>
      )}

      {/* Attached Public Spotify Playlist Card */}
      {post.spotifyPlaylistId && post.spotifyPlaylistName && (
        <div className="rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 p-3.5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-14 h-14 rounded-lg overflow-hidden bg-zinc-900 border border-zinc-200 dark:border-zinc-700 shrink-0 flex items-center justify-center">
                {post.spotifyPlaylistImageUrl ? (
                  <ResilientImage
                    src={post.spotifyPlaylistImageUrl}
                    kind="cover"
                    alt={post.spotifyPlaylistName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <ListMusic className="w-6 h-6 text-[#16A34A]" />
                )}
              </div>

              <div className="min-w-0">
                <div className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center flex-wrap gap-1.5">
                  <span>Public Spotify Playlist</span>
                  {typeof post.spotifyTracksTotal === 'number' && post.spotifyTracksTotal > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {post.spotifyTracksTotal} tracks
                      </span>
                    </>
                  )}
                </div>
                <div className="font-bold text-sm sm:text-base text-zinc-900 dark:text-white truncate mt-0.5">
                  {post.spotifyPlaylistName}
                </div>
                {post.spotifyPlaylistDescription && (
                  <div className="text-xs text-zinc-600 dark:text-zinc-400 line-clamp-1">
                    {post.spotifyPlaylistDescription}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center flex-wrap gap-2 shrink-0">
              {post.spotifyEmbedUrl && (
                <button
                  type="button"
                  onClick={() => setSpotifyPreviewOpen((prev) => !prev)}
                  className="px-3.5 py-2 rounded-lg bg-zinc-200/80 dark:bg-zinc-800 hover:bg-zinc-300/80 dark:hover:bg-zinc-700 text-zinc-900 dark:text-white font-semibold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{spotifyPreviewOpen ? 'Hide Preview' : 'Preview Inline'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onOpenSpotifyPlaylist(post)}
                className="px-3.5 py-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <ListMusic className="w-3.5 h-3.5" />
                <span>Open in Spotify Sync</span>
              </button>

              {post.spotifyExternalUrl && (
                <a
                  href={post.spotifyExternalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="View on Spotify"
                  aria-label="View on Spotify"
                  className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white transition-colors"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
              )}
            </div>
          </div>

          {spotifyPreviewOpen && post.spotifyEmbedUrl && (
            <div className="pt-1">
              <iframe
                title={`Spotify Playlist: ${post.spotifyPlaylistName}`}
                src={post.spotifyEmbedUrl}
                width="100%"
                height="152"
                allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                loading="lazy"
                className="rounded-xl border-0 w-full"
              />
            </div>
          )}
        </div>
      )}

      {/* Follower Interaction Bar: Reactions + Comments Toggle */}
      <div className="pt-2 border-t border-zinc-200/70 dark:border-zinc-800/80 flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center flex-wrap gap-1.5">
          {REACTION_OPTIONS.map((opt) => {
            const active = myReaction === opt.key;
            const count = reactionCounts[opt.key] || 0;
            return (
              <button
                key={opt.key}
                type="button"
                disabled={reactingBusy}
                onClick={async () => {
                  setReactingBusy(true);
                  const prevReaction = myReaction;
                  setMyReaction(prevReaction === opt.key ? undefined : opt.key);
                  try {
                    const ok = await onReact(post.id, opt.key);
                    if (!ok) {
                      setMyReaction(prevReaction);
                    }
                  } catch {
                    setMyReaction(prevReaction);
                  } finally {
                    setReactingBusy(false);
                  }
                }}
                aria-label={`${opt.label} (${count})`}
                className={`px-2.5 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 ${
                  active
                    ? 'bg-[#1DB954]/15 text-[#15803D] dark:text-[#1ED760] border border-[#1DB954]/40'
                    : 'bg-zinc-100/80 dark:bg-[#242424] text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-[#2E2E2E] border border-transparent'
                }`}
              >
                <span>{opt.symbol}</span>
                {count > 0 && <span className="font-mono tabular-nums">{count}</span>}
              </button>
            );
          })}
          {totalDisplayedLikes > 0 && (
            <span className="text-xs text-zinc-500 dark:text-zinc-400 ml-1 font-mono tabular-nums">
              {totalDisplayedLikes} {totalDisplayedLikes === 1 ? 'reaction' : 'reactions'}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setCommentsOpen((prev) => !prev)}
          className="px-3 py-1.5 rounded-full text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-[#242424] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <MessageCircle className="w-4 h-4" />
          <span className="font-mono tabular-nums">
            {totalDisplayedComments} {totalDisplayedComments === 1 ? 'Comment' : 'Comments'}
          </span>
        </button>
      </div>

      {/* Expandable Comments Thread */}
      {commentsOpen && (
        <div className="pt-3 border-t border-zinc-200/70 dark:border-zinc-800/80 space-y-3">
          {loadingComments ? (
            <div className="text-xs text-zinc-500 py-2">Loading comments...</div>
          ) : comments.length === 0 ? (
            <div className="text-xs text-zinc-500 py-1">
              No comments yet. Start the conversation with {post.authorName}.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
              {comments.map((cmt) => {
                const canDeleteCmt =
                  Boolean(currentUid && cmt.authorId === currentUid) ||
                  isOwnPost ||
                  canModerate;
                return (
                  <div
                    key={cmt.id}
                    className="flex items-start justify-between gap-2.5 text-xs sm:text-sm py-1.5"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenProfile(
                            cmt.authorId,
                            cmt.authorName,
                            cmt.authorAvatarUrl,
                            cmt.authorRole,
                            false
                          )
                        }
                        className="w-7 h-7 rounded-full overflow-hidden bg-zinc-800 border border-zinc-200 dark:border-zinc-700 shrink-0 mt-0.5 cursor-pointer"
                      >
                        {cmt.authorAvatarUrl ? (
                          <ResilientImage
                            src={cmt.authorAvatarUrl}
                            kind="avatar"
                            alt={cmt.authorName}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[11px] font-bold text-[#1ED760]">
                            {cmt.authorName.charAt(0).toUpperCase()}
                          </div>
                        )}
                      </button>

                      <div className="min-w-0">
                        <div className="flex items-center flex-wrap gap-1.5 text-xs">
                          <span className="font-bold text-zinc-900 dark:text-white">
                            {cmt.authorName}
                          </span>
                          <span aria-hidden="true" className="text-zinc-400">
                            ·
                          </span>
                          <span className="text-zinc-500">
                            {formatRelativeTime(cmt.createdAtMs)}
                          </span>
                        </div>
                        <p className="text-zinc-700 dark:text-zinc-200 mt-0.5 break-words">
                          {cmt.body}
                        </p>
                      </div>
                    </div>

                    {canDeleteCmt && (
                      <button
                        type="button"
                        onClick={() => void onDeleteComment(post.id, cmt.id)}
                        title="Delete comment"
                        aria-label="Delete comment"
                        className="p-1 text-zinc-400 hover:text-rose-500 shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <form onSubmit={handleSubmitComment} className="flex items-center gap-2">
            <input
              type="text"
              maxLength={500}
              value={commentDraft}
              onChange={(e) => setCommentDraft(e.target.value)}
              placeholder="Write a reply..."
              className="flex-1 rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] px-3.5 py-2 text-xs sm:text-sm text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1DB954]/40"
            />
            <button
              type="submit"
              disabled={!commentDraft.trim() || submittingComment}
              className="px-3.5 py-2 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Reply</span>
            </button>
          </form>
        </div>
      )}
    </article>
  );
};

export const SocialFeedView: React.FC = () => {
  const {
    firebaseUser,
    currentProfile,
    isAdmin,
    tracks,
    users,
    onlineUsers,
    favoriteIds,
    toggleFavorite,
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    currentVideo,
    playTrack,
    togglePlayPause,
    playVideo,
    setActivePage,
    setShowAuthModal,
    setPublicArtistModalProfile,
    socialPosts,
    socialFeedLoading,
    hasMoreSocialPosts,
    loadingMoreSocialPosts,
    loadMoreSocialPosts,
    followingIds,
    followerIds,
    followingRecords,
    followerRecords,
    openSpotifyPlaylistInView,
    toggleFollowUser,
    createSocialPost,
    updateSocialPostCaption,
    deleteSocialPost,
    toggleSocialPostReaction,
    addSocialPostComment,
    deleteSocialPostComment,
    pushToast,
  } = usePlatform();

  // Composer State
  const [composerTab, setComposerTab] = useState<SocialPostType>('listening_activity');
  const [captionInput, setCaptionInput] = useState('');
  const [publishing, setPublishing] = useState(false);

  // Listening Activity Selection
  const [selectedActivityTrackId, setSelectedActivityTrackId] = useState<string>('');
  const [activityTrackQuery, setActivityTrackQuery] = useState('');

  // Favorite Track Selection
  const [selectedFavoriteTrackId, setSelectedFavoriteTrackId] = useState<string>('');
  const [favoriteSearchQuery, setFavoriteSearchQuery] = useState('');

  // Public Spotify Playlist Selection
  const [connectedSpotifyPlaylists, setConnectedSpotifyPlaylists] = useState<
    ComposerSpotifyChoice[]
  >([]);
  const [curatedSpotifyPlaylists, setCuratedSpotifyPlaylists] = useState<
    ComposerSpotifyChoice[]
  >(DEFAULT_PUBLIC_SPOTIFY_PLAYLISTS);
  const [selectedSpotifyPlaylist, setSelectedSpotifyPlaylist] =
    useState<ComposerSpotifyChoice | null>(DEFAULT_PUBLIC_SPOTIFY_PLAYLISTS[0]);
  const [customSpotifyUrl, setCustomSpotifyUrl] = useState('');
  const [resolvingSpotifyUrl, setResolvingSpotifyUrl] = useState(false);

  // Feed Filters & Discovery State
  const [feedScope, setFeedScope] = useState<'discover' | 'following'>('discover');
  const [typeFilter, setTypeFilter] = useState<'all' | SocialPostType>('all');
  const [feedSearch, setFeedSearch] = useState('');
  const [networkTab, setNetworkTab] = useState<'suggested' | 'following' | 'followers'>(
    'suggested'
  );
  const sharedPostId = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('post')?.trim() || '';
  }, []);
  const [sharedPostPageAttempts, setSharedPostPageAttempts] = useState(0);

  useEffect(() => {
    if (!sharedPostId) return;
    setFeedScope('discover');
    setTypeFilter('all');
    setFeedSearch('');
  }, [sharedPostId]);

  const approvedTracks = useMemo(
    () => tracks.filter((t) => t.status === 'approved'),
    [tracks]
  );

  const favoriteTracks = useMemo(
    () => approvedTracks.filter((t) => favoriteIds.has(t.id)),
    [approvedTracks, favoriteIds]
  );

  // Auto-select currently playing audio or video track for Listening Activity composer
  useEffect(() => {
    if (currentTrack) {
      setSelectedActivityTrackId(currentTrack.id);
    } else if (currentVideo) {
      setSelectedActivityTrackId(currentVideo.id);
    } else if (!selectedActivityTrackId && approvedTracks[0]) {
      setSelectedActivityTrackId(approvedTracks[0].id);
    }
  }, [currentTrack, currentVideo, approvedTracks, selectedActivityTrackId]);

  useEffect(() => {
    if (!selectedFavoriteTrackId && favoriteTracks[0]) {
      setSelectedFavoriteTrackId(favoriteTracks[0].id);
    }
  }, [favoriteTracks, selectedFavoriteTrackId]);

  // Load personal connected Spotify playlists (from Spotify Sync session) & curated playlists
  useEffect(() => {
    try {
      const rawSession = sessionStorage.getItem(SESSION_SPOTIFY_KEY);
      if (rawSession) {
        const parsed = JSON.parse(rawSession) as { playlists?: SpotifyPlaylist[] };
        if (Array.isArray(parsed.playlists) && parsed.playlists.length > 0) {
          const mapped: ComposerSpotifyChoice[] = parsed.playlists.map((pl) => ({
            id: pl.id,
            name: pl.name,
            description: pl.description,
            imageUrl: pl.imageUrl,
            externalUrl: pl.externalUrl || `https://open.spotify.com/playlist/${pl.id}`,
            embedUrl:
              pl.embedUrl ||
              `https://open.spotify.com/embed/playlist/${pl.id}?utm_source=generator&theme=0`,
            tracksTotal: pl.tracksTotal,
          }));
          setConnectedSpotifyPlaylists(mapped);
          setSelectedSpotifyPlaylist(mapped[0]);
        }
      }
    } catch {
      // ignore session parse errors
    }

    fetch(resolveApiUrl('/api/spotify/curated'))
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.items) && d.items.length > 0) {
          const mapped: ComposerSpotifyChoice[] = d.items.map(
            (it: {
              id: string;
              title: string;
              subtitle?: string;
              thumbnailUrl?: string;
              canonicalUrl?: string;
              embedUrl?: string;
            }) => ({
              id: it.id,
              name: it.title,
              description: it.subtitle,
              imageUrl: it.thumbnailUrl,
              externalUrl:
                it.canonicalUrl || `https://open.spotify.com/playlist/${it.id}`,
              embedUrl:
                it.embedUrl ||
                `https://open.spotify.com/embed/playlist/${it.id}?utm_source=generator&theme=0`,
            })
          );
          setCuratedSpotifyPlaylists(mapped);
          setSelectedSpotifyPlaylist((prev) => prev || mapped[0]);
        }
      })
      .catch(() => {});
  }, []);

  const handleResolveCustomSpotifyPlaylist = async () => {
    const raw = customSpotifyUrl.trim();
    if (!raw) {
      pushToast('Paste a public Spotify playlist URL first.', 'info');
      return;
    }
    setResolvingSpotifyUrl(true);
    try {
      const resp = await fetch(resolveApiUrl(`/api/spotify/oembed?url=${encodeURIComponent(raw)}`));
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.ok || !data?.embedUrl) {
        pushToast(
          data?.error ||
            'Invalid Spotify URL. Paste a public link such as https://open.spotify.com/playlist/...',
          'error'
        );
        return;
      }
      const resolved: ComposerSpotifyChoice = {
        id: String(data.spotifyId || `sp_${Date.now()}`),
        name: String(data.title || 'Public Spotify Playlist'),
        description: `Spotify ${String(data.spotifyType || 'playlist')}`,
        imageUrl: typeof data.thumbnailUrl === 'string' ? data.thumbnailUrl : undefined,
        externalUrl: String(data.canonicalUrl || raw),
        embedUrl: String(data.embedUrl),
      };
      setSelectedSpotifyPlaylist(resolved);
      setCustomSpotifyUrl('');
      pushToast(`Attached "${resolved.name}" to your post.`, 'success');
    } catch {
      pushToast('Could not resolve Spotify playlist URL. Check the link and try again.', 'error');
    } finally {
      setResolvingSpotifyUrl(false);
    }
  };

  const selectedActivityTrack = useMemo(
    () => approvedTracks.find((t) => t.id === selectedActivityTrackId) || null,
    [approvedTracks, selectedActivityTrackId]
  );

  const selectedFavoriteTrack = useMemo(
    () => approvedTracks.find((t) => t.id === selectedFavoriteTrackId) || null,
    [approvedTracks, selectedFavoriteTrackId]
  );

  const livePositionLabel = useMemo(() => {
    if (!selectedActivityTrack) return undefined;
    if (currentTrack?.id === selectedActivityTrack.id && duration > 0) {
      return `${formatPlaybackClock(currentTime)} / ${formatPlaybackClock(duration)}`;
    }
    return selectedActivityTrack.duration || undefined;
  }, [selectedActivityTrack, currentTrack?.id, currentTime, duration]);

  const handlePublishPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !currentProfile) {
      setShowAuthModal(true);
      return;
    }
    if (publishing) return;

    setPublishing(true);
    try {
      let ok = false;
      if (composerTab === 'listening_activity') {
        ok = await createSocialPost({
          postType: 'listening_activity',
          caption: captionInput,
          track: selectedActivityTrack || undefined,
          listeningPositionLabel: livePositionLabel,
        });
      } else if (composerTab === 'favorite_track') {
        ok = await createSocialPost({
          postType: 'favorite_track',
          caption: captionInput,
          track: selectedFavoriteTrack || undefined,
        });
      } else if (composerTab === 'spotify_playlist') {
        ok = await createSocialPost({
          postType: 'spotify_playlist',
          caption: captionInput,
          spotifyPlaylist: selectedSpotifyPlaylist || undefined,
        });
      }
      if (ok) {
        setCaptionInput('');
      }
    } finally {
      setPublishing(false);
    }
  };

  const filteredActivityPickerTracks = useMemo(() => {
    const q = activityTrackQuery.trim().toLowerCase();
    const list = q
      ? approvedTracks.filter(
          (t) =>
            t.title.toLowerCase().includes(q) ||
            t.artistName.toLowerCase().includes(q) ||
            t.genre.toLowerCase().includes(q)
        )
      : approvedTracks;
    return list.slice(0, 8);
  }, [approvedTracks, activityTrackQuery]);

  const filteredCatalogForFavorites = useMemo(() => {
    const q = favoriteSearchQuery.trim().toLowerCase();
    const list = q
      ? approvedTracks.filter(
          (t) =>
            t.title.toLowerCase().includes(q) ||
            t.artistName.toLowerCase().includes(q)
        )
      : approvedTracks;
    return list.slice(0, 6);
  }, [approvedTracks, favoriteSearchQuery]);

  // Filtered Feed Posts
  const visiblePosts = useMemo(() => {
    const q = feedSearch.trim().toLowerCase();
    return socialPosts.filter((p) => {
      if (
        feedScope === 'following' &&
        firebaseUser &&
        p.authorId !== firebaseUser.uid &&
        !followingIds.has(p.authorId)
      ) {
        return false;
      }
      if (typeFilter !== 'all' && p.postType !== typeFilter) {
        return false;
      }
      if (q) {
        const hay = [
          p.authorName,
          p.caption,
          p.trackTitle,
          p.trackArtist,
          p.spotifyPlaylistName,
          p.spotifyPlaylistDescription,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [socialPosts, feedScope, firebaseUser, followingIds, typeFilter, feedSearch]);

  // Open the exact post from a shared public link, paging through the feed if needed.
  useEffect(() => {
    if (!sharedPostId || socialFeedLoading) return;
    if (visiblePosts.some((post) => post.id === sharedPostId)) {
      const target = document.getElementById(`kamweflex-social-post-${sharedPostId}`);
      target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (
      hasMoreSocialPosts &&
      !loadingMoreSocialPosts &&
      sharedPostPageAttempts < 12
    ) {
      setSharedPostPageAttempts((attempts) => attempts + 1);
      void loadMoreSocialPosts();
    }
  }, [
    sharedPostId,
    sharedPostPageAttempts,
    visiblePosts,
    socialFeedLoading,
    hasMoreSocialPosts,
    loadingMoreSocialPosts,
    loadMoreSocialPosts,
  ]);

  // Suggested community members to follow (combining active profiles + online listeners)
  const suggestedUsers = useMemo(() => {
    const activeUsers = users.filter(
      (u) => u.status === 'active' && u.uid !== firebaseUser?.uid
    );
    return activeUsers.slice(0, 12);
  }, [users, firebaseUser?.uid]);

  const onlineListeningByUid = useMemo(() => {
    const map = new Map<string, { title: string; artist?: string }>();
    for (const ou of onlineUsers) {
      if (ou.userId && ou.listeningTrackTitle) {
        map.set(ou.userId, {
          title: ou.listeningTrackTitle,
          artist: ou.listeningArtistName,
        });
      }
    }
    return map;
  }, [onlineUsers]);

  const handleOpenProfile = useCallback(
    (
      authorId: string,
      fallbackName: string,
      fallbackAvatar?: string,
      fallbackRole: 'listener' | 'artist' | 'admin' = 'listener',
      fallbackVerified = false
    ) => {
      const existingUser = users.find((u) => u.uid === authorId);
      if (existingUser) {
        setPublicArtistModalProfile(existingUser);
        return;
      }
      setPublicArtistModalProfile({
        uid: authorId,
        displayName: fallbackName,
        avatarUrl: fallbackAvatar,
        role: fallbackRole,
        status: 'active',
        artistVerified: fallbackVerified,
        kmCoins: 0,
      });
    },
    [users, setPublicArtistModalProfile]
  );

  const handlePlayOrToggleTrack = useCallback(
    (track: Track) => {
      if (track.mediaType === 'video') {
        playVideo(track);
        return;
      }
      if (currentTrack?.id === track.id) {
        togglePlayPause();
      } else {
        playTrack(track);
      }
    },
    [currentTrack?.id, playTrack, playVideo, togglePlayPause]
  );

  const handleOpenSpotifyPlaylistFromPost = useCallback(
    (post: SocialPostRecord) => {
      if (!post.spotifyPlaylistId || !post.spotifyPlaylistName) return;
      openSpotifyPlaylistInView({
        id: post.spotifyPlaylistId,
        spotifyType: 'playlist',
        title: post.spotifyPlaylistName,
        subtitle: post.spotifyPlaylistDescription || `Shared by ${post.authorName}`,
        embedUrl:
          post.spotifyEmbedUrl ||
          `https://open.spotify.com/embed/playlist/${post.spotifyPlaylistId}?utm_source=generator&theme=0`,
        canonicalUrl:
          post.spotifyExternalUrl ||
          `https://open.spotify.com/playlist/${post.spotifyPlaylistId}`,
        thumbnailUrl: post.spotifyPlaylistImageUrl,
      });
    },
    [openSpotifyPlaylistInView]
  );

  return (
    <div className="max-w-7xl mx-auto px-3.5 sm:px-6 py-6 sm:py-8">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-zinc-200/80 dark:border-zinc-800/80">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-zinc-900 dark:text-white tracking-tight">
            Social Feed
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 max-w-2xl">
            Share what you are listening to right now, highlight your favorite Kamweflex
            releases, and post public Spotify playlists for your followers to play and discuss.
          </p>
        </div>

        {/* Segmented Feed Scope Control */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] self-start md:self-auto">
          <button
            type="button"
            onClick={() => setFeedScope('discover')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
              feedScope === 'discover'
                ? 'bg-[#1DB954] text-[#050505]'
                : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            Discover ({socialPosts.length})
          </button>
          <button
            type="button"
            onClick={() => {
              if (!firebaseUser) {
                setShowAuthModal(true);
                return;
              }
              setFeedScope('following');
            }}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
              feedScope === 'following'
                ? 'bg-[#1DB954] text-[#050505]'
                : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            Following ({followingIds.size})
          </button>
        </div>
      </div>

      {/* Main 12-Column Responsive Layout */}
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left/Center Primary Column: Composer + Feed Stream */}
        <div className="lg:col-span-8 space-y-6">
          {/* Post Composer */}
          <section
            aria-label="Create a Social Feed post"
            className="rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200/80 dark:border-[#282828] p-4 sm:p-5 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="font-display font-bold text-base text-zinc-900 dark:text-white">
                Share with Listeners &amp; Followers
              </div>

              {/* 3-Mode Composer Segmented Tabs */}
              <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828] kfx-carousel-scroll">
                <button
                  type="button"
                  onClick={() => setComposerTab('listening_activity')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                    composerTab === 'listening_activity'
                      ? 'bg-white dark:bg-[#2E2E2E] text-zinc-900 dark:text-white shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  <Headphones className="w-3.5 h-3.5 text-[#1DB954]" />
                  <span>Listening Activity</span>
                </button>

                <button
                  type="button"
                  onClick={() => setComposerTab('favorite_track')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                    composerTab === 'favorite_track'
                      ? 'bg-white dark:bg-[#2E2E2E] text-zinc-900 dark:text-white shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  <Heart className="w-3.5 h-3.5 text-rose-500" />
                  <span>Favorite Track</span>
                </button>

                <button
                  type="button"
                  onClick={() => setComposerTab('spotify_playlist')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                    composerTab === 'spotify_playlist'
                      ? 'bg-white dark:bg-[#2E2E2E] text-zinc-900 dark:text-white shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  <ListMusic className="w-3.5 h-3.5 text-[#1DB954]" />
                  <span>Spotify Playlist</span>
                </button>
              </div>
            </div>

            {!firebaseUser ? (
              <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-zinc-200/70 dark:border-[#282828]">
                <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
                  Sign in to post your current listening status, share favorite songs, and publish
                  Spotify playlists to your followers.
                </p>
                <button
                  type="button"
                  onClick={() => setShowAuthModal(true)}
                  className="px-4 py-2 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] font-extrabold text-xs shrink-0 cursor-pointer"
                >
                  Sign In to Post
                </button>
              </div>
            ) : (
              <form onSubmit={handlePublishPost} className="space-y-4">
                {/* Tab 1: Current Listening Activity */}
                {composerTab === 'listening_activity' && (
                  <div className="space-y-3">
                    {(currentTrack || currentVideo) && (
                      <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#1DB954]/10 border border-[#1DB954]/30">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Headphones className="w-4 h-4 text-[#1DB954] shrink-0" />
                          <div className="min-w-0 text-xs">
                            <span className="text-zinc-500 dark:text-[#B3B3B3]">Active player: </span>
                            <strong className="text-zinc-900 dark:text-white">
                              {(currentTrack || currentVideo)?.title}
                            </strong>{' '}
                            <span className="text-zinc-500">
                              by {(currentTrack || currentVideo)?.artistName}
                            </span>
                            {livePositionLabel && (
                              <span className="ml-1.5 font-mono tabular-nums text-[#15803D] dark:text-[#1ED760]">
                                ({livePositionLabel})
                              </span>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const active = currentTrack || currentVideo;
                            if (active) setSelectedActivityTrackId(active.id);
                          }}
                          className="px-3 py-1 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold shrink-0 cursor-pointer"
                        >
                          Use Active
                        </button>
                      </div>
                    )}

                    <div className="space-y-2">
                      <div className="relative">
                        <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={activityTrackQuery}
                          onChange={(e) => setActivityTrackQuery(e.target.value)}
                          placeholder="Or choose any track you are listening to..."
                          className="w-full pl-9 pr-3 py-2 rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-xs sm:text-sm text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1DB954]/40"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-1">
                        {filteredActivityPickerTracks.map((tr) => {
                          const chosen = selectedActivityTrackId === tr.id;
                          return (
                            <button
                              key={tr.id}
                              type="button"
                              onClick={() => setSelectedActivityTrackId(tr.id)}
                              className={`p-2 rounded-xl border text-left flex items-center gap-2.5 transition-colors cursor-pointer ${
                                chosen
                                  ? 'bg-[#1DB954]/15 border-[#1DB954] text-zinc-900 dark:text-white'
                                  : 'bg-zinc-50 dark:bg-[#242424] border-zinc-200/80 dark:border-[#282828] text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-[#2E2E2E]'
                              }`}
                            >
                              <ResilientImage
                                src={tr.coverUrl}
                                fallbackSrc={tr.originalCoverUrl}
                                storagePath={tr.coverStoragePath}
                                kind={tr.mediaType === 'video' ? 'video' : 'cover'}
                                alt={tr.title}
                                className="w-9 h-9 rounded-lg object-cover shrink-0 bg-[#121212]"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-bold truncate">{tr.title}</div>
                                <div className="text-[11px] text-zinc-500 truncate">
                                  {tr.artistName}
                                </div>
                              </div>
                              {chosen && <Check className="w-4 h-4 text-[#1DB954] shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* Tab 2: Favorite Track */}
                {composerTab === 'favorite_track' && (
                  <div className="space-y-3">
                    {favoriteTracks.length > 0 ? (
                      <div className="space-y-1.5">
                        <div className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                          Your Saved Favorite Tracks ({favoriteTracks.length})
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                          {favoriteTracks.map((tr) => {
                            const chosen = selectedFavoriteTrackId === tr.id;
                            return (
                              <button
                                key={tr.id}
                                type="button"
                                onClick={() => setSelectedFavoriteTrackId(tr.id)}
                                className={`p-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-colors cursor-pointer ${
                                  chosen
                                    ? 'bg-rose-500/15 border-rose-500 text-zinc-900 dark:text-white'
                                    : 'bg-zinc-50 dark:bg-zinc-900/60 border-zinc-200/80 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                                }`}
                              >
                                <ResilientImage
                                  src={tr.coverUrl}
                                  fallbackSrc={tr.originalCoverUrl}
                                  storagePath={tr.coverStoragePath}
                                  kind={tr.mediaType === 'video' ? 'video' : 'cover'}
                                  alt={tr.title}
                                  className="w-10 h-10 rounded-lg object-cover shrink-0 bg-zinc-900"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="text-xs font-bold truncate">{tr.title}</div>
                                  <div className="text-[11px] text-zinc-500 truncate">
                                    {tr.artistName}
                                  </div>
                                </div>
                                <Heart className="w-4 h-4 text-rose-500 fill-current shrink-0" />
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        <p className="text-xs text-zinc-600 dark:text-zinc-400">
                          You have not hearted any tracks yet. Search and favorite a song below to
                          share it:
                        </p>
                        <input
                          type="text"
                          value={favoriteSearchQuery}
                          onChange={(e) => setFavoriteSearchQuery(e.target.value)}
                          placeholder="Search songs to favorite and share..."
                          className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs sm:text-sm"
                        />
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {filteredCatalogForFavorites.map((tr) => (
                            <div
                              key={tr.id}
                              className="p-2 rounded-xl border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-bold truncate">{tr.title}</div>
                                <div className="text-[11px] text-zinc-500 truncate">
                                  {tr.artistName}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  void toggleFavorite(tr);
                                  setSelectedFavoriteTrackId(tr.id);
                                }}
                                className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-600 dark:text-rose-400 text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                              >
                                <Heart className="w-3.5 h-3.5" />
                                <span>Favorite</span>
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Tab 3: Public Spotify Playlist */}
                {composerTab === 'spotify_playlist' && (
                  <div className="space-y-3">
                    {/* Paste any public Spotify Playlist URL */}
                    <div className="flex flex-col sm:flex-row gap-2">
                      <div className="relative flex-1">
                        <Link2 className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="url"
                          value={customSpotifyUrl}
                          onChange={(e) => setCustomSpotifyUrl(e.target.value)}
                          placeholder="Paste any public Spotify playlist link (https://open.spotify.com/playlist/...)"
                          className="w-full pl-9 pr-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs sm:text-sm text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={resolvingSpotifyUrl}
                        onClick={() => void handleResolveCustomSpotifyPlaylist()}
                        className="px-3.5 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-xs shrink-0 cursor-pointer disabled:opacity-60"
                      >
                        {resolvingSpotifyUrl ? 'Loading...' : 'Attach Link'}
                      </button>
                    </div>

                    {/* Connected Personal Public Playlists or Curated Public Playlists */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
                        <span>
                          {connectedSpotifyPlaylists.length > 0
                            ? 'Your Connected Public Spotify Playlists'
                            : 'Featured Public Spotify Playlists'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setActivePage(ActivePageView.SPOTIFY)}
                          className="text-[#16A34A] hover:underline font-semibold cursor-pointer"
                        >
                          {connectedSpotifyPlaylists.length > 0
                            ? 'Manage in Spotify Sync'
                            : 'Connect Personal Spotify'}
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-1">
                        {(connectedSpotifyPlaylists.length > 0
                          ? connectedSpotifyPlaylists
                          : curatedSpotifyPlaylists
                        ).map((pl) => {
                          const chosen = selectedSpotifyPlaylist?.id === pl.id;
                          return (
                            <button
                              key={pl.id}
                              type="button"
                              onClick={() => setSelectedSpotifyPlaylist(pl)}
                              className={`p-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-colors cursor-pointer ${
                                chosen
                                  ? 'bg-emerald-500/15 border-[#16A34A] text-zinc-900 dark:text-white'
                                  : 'bg-zinc-50 dark:bg-zinc-900/60 border-zinc-200/80 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                              }`}
                            >
                              <div className="w-9 h-9 rounded-lg overflow-hidden bg-zinc-900 shrink-0 flex items-center justify-center">
                                {pl.imageUrl ? (
                                  <ResilientImage
                                    src={pl.imageUrl}
                                    kind="cover"
                                    alt={pl.name}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <ListMusic className="w-4 h-4 text-[#16A34A]" />
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-bold truncate">{pl.name}</div>
                                <div className="text-[11px] text-zinc-500 truncate">
                                  {typeof pl.tracksTotal === 'number' && pl.tracksTotal > 0
                                    ? `${pl.tracksTotal} tracks`
                                    : pl.description || 'Public playlist'}
                                </div>
                              </div>
                              {chosen && <Check className="w-4 h-4 text-[#16A34A] shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {selectedSpotifyPlaylist && (
                      <div className="text-xs text-zinc-600 dark:text-zinc-300 flex items-center justify-between gap-2 pt-1">
                        <span className="truncate">
                          Selected playlist: <strong>{selectedSpotifyPlaylist.name}</strong>
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* Caption Textarea + Submit Row */}
                <div className="space-y-2.5 pt-2 border-t border-zinc-200/70 dark:border-[#282828]">
                  <textarea
                    rows={2}
                    maxLength={600}
                    value={captionInput}
                    onChange={(e) => setCaptionInput(e.target.value)}
                    placeholder={
                      composerTab === 'listening_activity'
                        ? 'What stands out about this track right now?'
                        : composerTab === 'favorite_track'
                        ? 'Tell your followers why this song is on repeat...'
                        : 'Share the mood or story behind this public Spotify playlist...'
                    }
                    className="w-full rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] px-3.5 py-2.5 text-sm text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1DB954]/40"
                  />

                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs text-zinc-400 font-mono tabular-nums">
                      {captionInput.length}/600
                    </span>
                    <button
                      type="submit"
                      disabled={publishing}
                      className="px-5 py-2.5 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] font-extrabold text-xs sm:text-sm inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <Send className="w-4 h-4" />
                      <span>{publishing ? 'Posting...' : 'Post to Feed'}</span>
                    </button>
                  </div>
                </div>
              </form>
            )}
          </section>

          {/* Feed Filter & Search Controls */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] kfx-carousel-scroll">
              {[
                { id: 'all', label: 'All Posts' },
                { id: 'listening_activity', label: 'Listening' },
                { id: 'favorite_track', label: 'Favorites' },
                { id: 'spotify_playlist', label: 'Spotify Playlists' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTypeFilter(tab.id as 'all' | SocialPostType)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    typeFilter === tab.id
                      ? 'bg-white dark:bg-[#242424] text-zinc-900 dark:text-[#1ED760] shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative sm:w-64">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={feedSearch}
                onChange={(e) => setFeedSearch(e.target.value)}
                placeholder="Search posts or playlists..."
                className="w-full pl-9 pr-8 py-1.5 rounded-xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] text-xs sm:text-sm text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1DB954]/40"
              />
              {feedSearch && (
                <button
                  type="button"
                  onClick={() => setFeedSearch('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Posts Stream */}
          {socialFeedLoading ? (
            <div className="rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-8 text-center text-sm text-zinc-500">
              Loading Social Feed...
            </div>
          ) : visiblePosts.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-8 text-center space-y-3">
              <div className="font-display font-bold text-base text-zinc-900 dark:text-white">
                {feedScope === 'following'
                  ? 'No posts from people you follow yet'
                  : 'No matching posts in the Social Feed yet'}
              </div>
              <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
                {feedScope === 'following'
                  ? 'Follow artists and listeners in the Community panel or switch to Discover to explore everyone’s activity.'
                  : 'Be the first to share what you are listening to, highlight a favorite release, or post a public Spotify playlist.'}
              </p>
              {feedScope === 'following' && (
                <button
                  type="button"
                  onClick={() => setFeedScope('discover')}
                  className="px-4 py-2 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] font-extrabold text-xs cursor-pointer"
                >
                  Explore Discover Feed
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {visiblePosts.map((post) => {
                const matchedTrack = post.trackId
                  ? tracks.find((t) => t.id === post.trackId)
                  : undefined;
                return (
                  <SocialPostCard
                    key={post.id}
                    post={post}
                    catalogTrack={matchedTrack}
                    isCurrentAudioTrack={Boolean(
                      post.trackId && currentTrack?.id === post.trackId
                    )}
                    isAudioPlaying={isPlaying}
                    isCurrentVideoTrack={Boolean(
                      post.trackId && currentVideo?.id === post.trackId
                    )}
                    isFavorited={Boolean(post.trackId && favoriteIds.has(post.trackId))}
                    isFollowingAuthor={followingIds.has(post.authorId)}
                    isOwnPost={Boolean(firebaseUser && post.authorId === firebaseUser.uid)}
                    canModerate={isAdmin}
                    currentUid={firebaseUser?.uid}
                    authorProfile={users.find((u) => u.uid === post.authorId)}
                    onOpenProfile={handleOpenProfile}
                    onToggleFollow={toggleFollowUser}
                    onPlayOrToggleTrack={handlePlayOrToggleTrack}
                    onToggleFavoriteTrack={toggleFavorite}
                    onOpenSpotifyPlaylist={handleOpenSpotifyPlaylistFromPost}
                    onReact={toggleSocialPostReaction}
                    onAddComment={addSocialPostComment}
                    onDeleteComment={deleteSocialPostComment}
                    onUpdateCaption={updateSocialPostCaption}
                    onDeletePost={deleteSocialPost}
                  />
                );
              })}
              {hasMoreSocialPosts && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    disabled={loadingMoreSocialPosts}
                    onClick={() => void loadMoreSocialPosts()}
                    className="px-5 py-2.5 rounded-full bg-zinc-900 dark:bg-[#242424] hover:bg-[#1DB954] dark:hover:bg-[#1DB954] text-white hover:text-[#050505] text-xs font-extrabold border border-zinc-200 dark:border-[#282828] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {loadingMoreSocialPosts ? 'Loading older posts...' : 'Load More Posts'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Column: Follower Network & Live Community Discovery */}
        <aside className="lg:col-span-4 space-y-5">
          <div className="rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200/80 dark:border-[#282828] p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display font-bold text-base text-zinc-900 dark:text-white">
                Listeners &amp; Followers
              </h2>
              {firebaseUser && (
                <div className="text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                  {followerIds.size} followers · {followingIds.size} following
                </div>
              )}
            </div>

            {/* Segmented Network Selector */}
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828]">
              <button
                type="button"
                onClick={() => setNetworkTab('suggested')}
                className={`py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  networkTab === 'suggested'
                    ? 'bg-white dark:bg-[#2E2E2E] text-zinc-900 dark:text-white shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                Discover
              </button>
              <button
                type="button"
                onClick={() => setNetworkTab('following')}
                className={`py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  networkTab === 'following'
                    ? 'bg-white dark:bg-[#2E2E2E] text-zinc-900 dark:text-white shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                Following
              </button>
              <button
                type="button"
                onClick={() => setNetworkTab('followers')}
                className={`py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  networkTab === 'followers'
                    ? 'bg-white dark:bg-[#2E2E2E] text-zinc-900 dark:text-white shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                Followers
              </button>
            </div>

            {/* Suggested / Following / Followers List */}
            {networkTab === 'suggested' && (
              <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                {suggestedUsers.length === 0 ? (
                  <p className="text-xs text-zinc-500 py-2">
                    Community members will appear here as listeners join.
                  </p>
                ) : (
                  suggestedUsers.map((member) => {
                    const following = followingIds.has(member.uid);
                    const liveNow = onlineListeningByUid.get(member.uid);
                    const label = member.stageName || member.displayName;
                    return (
                      <div
                        key={member.uid}
                        className="flex items-center justify-between gap-2.5 py-1.5 border-b border-zinc-100 dark:border-zinc-800/60 last:border-b-0"
                      >
                        <button
                          type="button"
                          onClick={() => setPublicArtistModalProfile(member)}
                          className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                        >
                          <div className="w-9 h-9 rounded-full overflow-hidden bg-[#242424] border border-zinc-200 dark:border-[#282828] shrink-0">
                            {member.avatarUrl ? (
                              <ResilientImage
                                src={member.avatarUrl}
                                kind="avatar"
                                alt={label}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-xs font-bold text-[#1ED760]">
                                {label.charAt(0).toUpperCase()}
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-zinc-900 dark:text-white truncate flex items-center gap-1">
                              <span className="truncate">{label}</span>
                              {member.artistVerified && (
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#1DB954] shrink-0" />
                              )}
                            </div>
                            <div className="text-[11px] text-zinc-500 truncate">
                              {liveNow
                                ? `Listening: ${liveNow.title}`
                                : `${member.role === 'artist' ? 'Artist' : 'Listener'}${
                                    member.genre ? ` · ${member.genre}` : ''
                                  }`}
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            void toggleFollowUser({
                              uid: member.uid,
                              displayName: label,
                              avatarUrl: member.avatarUrl,
                            })
                          }
                          className={`px-3 py-1 rounded-full text-xs font-semibold shrink-0 transition-colors cursor-pointer ${
                            following
                              ? 'bg-zinc-100 dark:bg-[#242424] text-zinc-700 dark:text-zinc-300'
                              : 'bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] font-extrabold'
                          }`}
                        >
                          {following ? 'Following' : 'Follow'}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {networkTab === 'following' && (
              <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                {!firebaseUser ? (
                  <p className="text-xs text-zinc-500 py-2">
                    Sign in to see accounts you follow.
                  </p>
                ) : followingRecords.length === 0 ? (
                  <p className="text-xs text-zinc-500 py-2">
                    You are not following anyone yet. Follow artists and listeners to curate your
                    Following feed.
                  </p>
                ) : (
                  followingRecords.map((rec) => (
                    <div
                      key={rec.id}
                      className="flex items-center justify-between gap-2.5 py-1.5 border-b border-zinc-100 dark:border-[#282828]/60 last:border-b-0"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          handleOpenProfile(
                            rec.followingId,
                            rec.followingName,
                            rec.followingAvatarUrl
                          )
                        }
                        className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                      >
                        <div className="w-8 h-8 rounded-full overflow-hidden bg-[#242424] shrink-0">
                          {rec.followingAvatarUrl ? (
                            <ResilientImage
                              src={rec.followingAvatarUrl}
                              kind="avatar"
                              alt={rec.followingName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-xs font-bold text-[#1ED760]">
                              {rec.followingName.charAt(0).toUpperCase()}
                            </div>
                          )}
                        </div>
                        <span className="text-xs font-bold text-zinc-900 dark:text-white truncate">
                          {rec.followingName}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          void toggleFollowUser({
                            uid: rec.followingId,
                            displayName: rec.followingName,
                            avatarUrl: rec.followingAvatarUrl,
                          })
                        }
                        className="px-2.5 py-1 rounded-full text-xs font-semibold bg-zinc-100 dark:bg-[#242424] text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] shrink-0 cursor-pointer"
                      >
                        Unfollow
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}

            {networkTab === 'followers' && (
              <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                {!firebaseUser ? (
                  <p className="text-xs text-zinc-500 py-2">
                    Sign in to see your followers.
                  </p>
                ) : followerRecords.length === 0 ? (
                  <p className="text-xs text-zinc-500 py-2">
                    No followers yet. Share your favorite songs or playlists in the feed so
                    listeners can discover you.
                  </p>
                ) : (
                  followerRecords.map((rec) => {
                    const followsBack = followingIds.has(rec.followerId);
                    return (
                      <div
                        key={rec.id}
                        className="flex items-center justify-between gap-2.5 py-1.5 border-b border-zinc-100 dark:border-[#282828]/60 last:border-b-0"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            handleOpenProfile(
                              rec.followerId,
                              rec.followerName,
                              rec.followerAvatarUrl
                            )
                          }
                          className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                        >
                          <div className="w-8 h-8 rounded-full overflow-hidden bg-[#242424] shrink-0">
                            {rec.followerAvatarUrl ? (
                              <ResilientImage
                                src={rec.followerAvatarUrl}
                                kind="avatar"
                                alt={rec.followerName}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-xs font-bold text-[#1ED760]">
                                {rec.followerName.charAt(0).toUpperCase()}
                              </div>
                            )}
                          </div>
                          <span className="text-xs font-bold text-zinc-900 dark:text-white truncate">
                            {rec.followerName}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            void toggleFollowUser({
                              uid: rec.followerId,
                              displayName: rec.followerName,
                              avatarUrl: rec.followerAvatarUrl,
                            })
                          }
                          className={`px-3 py-1 rounded-full text-xs font-semibold shrink-0 cursor-pointer ${
                            followsBack
                              ? 'bg-zinc-100 dark:bg-[#242424] text-zinc-700 dark:text-zinc-300'
                              : 'bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] font-extrabold'
                          }`}
                        >
                          {followsBack ? 'Following' : 'Follow Back'}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
