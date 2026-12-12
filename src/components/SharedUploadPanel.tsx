import React, { useEffect, useRef, useState } from 'react';
import {
  HelpCircle,
  Music,
  ShieldAlert,
  Upload,
  Video,
} from 'lucide-react';
import {
  BRAND_LOGO_URL,
  SUPER_ADMIN_EMAIL,
  UploadError,
  UploadFileResult,
  UploadProgressDetail,
  buildDeterministicUploadId,
  getFileSignature,
  uploadFileToStorageBucket,
} from '../firebase';
import { MUSIC_STYLES_LIST } from '../constants/seedData';
import { usePlatform } from '../context/PlatformContext';
import {
  TrackMediaType,
  UserPublicProfile,
  formatNairaFromCoins,
} from '../types';
import { UploadProgressPanel } from './UploadProgressPanel';

function detectVideoDurationSeconds(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    let url = '';
    try {
      url = URL.createObjectURL(file);
      const video = document.createElement('video');
      video.preload = 'metadata';
      const cleanup = () => { if (url) URL.revokeObjectURL(url); };
      video.onloadedmetadata = () => {
        const duration = video.duration;
        cleanup();
        resolve(Number.isFinite(duration) && duration > 0 ? duration : null);
      };
      video.onerror = () => { cleanup(); resolve(null); };
      video.src = url;
    } catch {
      if (url) URL.revokeObjectURL(url);
      resolve(null);
    }
  });
}

function detectMediaDuration(file: File, kind: TrackMediaType): Promise<string | null> {
  return new Promise((resolve) => {
    try {
      const url = URL.createObjectURL(file);
      const el = document.createElement(kind === 'video' ? 'video' : 'audio');
      el.preload = 'metadata';
      const cleanup = () => {
        URL.revokeObjectURL(url);
      };
      el.onloadedmetadata = () => {
        const sec = el.duration;
        cleanup();
        if (Number.isFinite(sec) && sec > 0) {
          const m = Math.floor(sec / 60);
          const s = Math.floor(sec % 60);
          resolve(`${m}:${s < 10 ? '0' : ''}${s}`);
        } else {
          resolve(null);
        }
      };
      el.onerror = () => {
        cleanup();
        resolve(null);
      };
      el.src = url;
    } catch {
      resolve(null);
    }
  });
}

export interface SharedUploadPanelProps {
  variant?: 'studio' | 'modal';
  targetProfile?: UserPublicProfile | null;
  onSuccess?: (publishedTitle: string) => void;
  onClose?: () => void;
  onRequestArtistUpgrade?: () => void;
  onBusyChange?: (busy: boolean) => void;
}

export const SharedUploadPanel: React.FC<SharedUploadPanelProps> = ({
  variant = 'studio',
  targetProfile,
  onSuccess,
  onClose,
  onRequestArtistUpgrade,
  onBusyChange,
}) => {
  const {
    firebaseUser,
    currentProfile,
    isAdmin,
    masterControls,
    coinEconomy,
    uploadNewTrack,
    setShowAuthModal,
    setShowProfileModal,
    signInWithGoogle,
    requestEmailVerification,
    openHelpDoc,
    pushToast,
  } = usePlatform();

  const activeProfile = targetProfile || currentProfile;

  const [upMediaType, setUpMediaType] = useState<TrackMediaType>('audio');
  const [upTitle, setUpTitle] = useState('');
  const [upArtistName, setUpArtistName] = useState(
    activeProfile?.stageName || activeProfile?.displayName || ''
  );
  const [upFeat, setUpFeat] = useState('');
  const [upProducer, setUpProducer] = useState('');
  const [upAlbum, setUpAlbum] = useState('');
  const [upYear, setUpYear] = useState('2026');
  const [upGenre, setUpGenre] = useState(activeProfile?.genre || 'Afrobeats');
  const [upDuration, setUpDuration] = useState('3:42');
  const [upDesc, setUpDesc] = useState('');
  const [upLyrics, setUpLyrics] = useState('');
  const [upIsPremium, setUpIsPremium] = useState(false);
  const [upAutoDistribute, setUpAutoDistribute] = useState(true);
  const [upReleaseType, setUpReleaseType] = useState<'single' | 'album' | 'ep'>('single');
  const [upReleaseDate, setUpReleaseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [upCopyrightLine, setUpCopyrightLine] = useState('');
  const [upComposer, setUpComposer] = useState('');
  const [upExplicitContent, setUpExplicitContent] = useState(false);
  const [upOfficialIsrc, setUpOfficialIsrc] = useState('');
  const [upOfficialUpc, setUpOfficialUpc] = useState('');
  const [showReleaseMeta, setShowReleaseMeta] = useState(false);
  const [upAudioFile, setUpAudioFile] = useState<File | null>(null);
  const [upCoverFile, setUpCoverFile] = useState<File | null>(null);
  const [upCanvasFile, setUpCanvasFile] = useState<File | null>(null);
  const [upCanvasDurationSeconds, setUpCanvasDurationSeconds] = useState<number | null>(null);
  const [previewUrls, setPreviewUrls] = useState<{ media: string; cover: string; canvas: string }>({
    media: '',
    cover: '',
    canvas: '',
  });

  // Create temporary local previews for the exact files selected; revoke URLs when files change.
  useEffect(() => {
    const media = upAudioFile ? URL.createObjectURL(upAudioFile) : '';
    const cover = upCoverFile ? URL.createObjectURL(upCoverFile) : '';
    const canvas = upCanvasFile && upMediaType === 'audio' ? URL.createObjectURL(upCanvasFile) : '';
    setPreviewUrls({ media, cover, canvas });
    return () => {
      [media, cover, canvas].forEach((url) => {
        if (url) URL.revokeObjectURL(url);
      });
    };
  }, [upAudioFile, upCoverFile, upCanvasFile, upMediaType]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadDetail, setUploadDetail] = useState<UploadProgressDetail | null>(null);
  const [uploadErrorMsg, setUploadErrorMsg] = useState<string | null>(null);
  const [uploadSuccessMsg, setUploadSuccessMsg] = useState<string | null>(null);

  const uploadAbortRef = useRef<AbortController | null>(null);
  const uploadDraftRef = useRef<{
    trackId: string;
    mediaSig: string;
    mediaUploadId: string;
    uploadedMedia: UploadFileResult | null;
    coverSig: string;
    coverUploadId: string;
    uploadedCover: UploadFileResult | null;
    canvasSig: string;
    canvasUploadId: string;
    uploadedCanvas: UploadFileResult | null;
  } | null>(null);

  useEffect(() => {
    onBusyChange?.(uploading);
  }, [uploading, onBusyChange]);

  useEffect(() => {
    if (!activeProfile) return;
    if (activeProfile.genre) setUpGenre(activeProfile.genre);
    setUpArtistName((prev) =>
      prev.trim() ? prev : activeProfile.stageName || activeProfile.displayName || ''
    );
  }, [activeProfile?.uid, activeProfile?.genre, activeProfile?.stageName, activeProfile?.displayName]);

  const freePremSlots = Math.max(
    0,
    Math.floor(Number(activeProfile?.freePremiumUploadSlots || 0))
  );
  const hasFreeStandardExemption = Boolean(
    isAdmin || activeProfile?.freeUploadAllowed || activeProfile?.freePremiumUpload
  );
  const hasFreePremiumExemption = Boolean(
    isAdmin || activeProfile?.freePremiumUpload || freePremSlots > 0
  );
  const isStandardUploadDisabled =
    coinEconomy.freeUploadMode === 'disabled' && !hasFreeStandardExemption;
  const effectiveUpIsPremium =
    isStandardUploadDisabled ||
    (freePremSlots > 0 &&
      !activeProfile?.freeUploadAllowed &&
      activeProfile?.role === 'listener')
      ? true
      : upIsPremium;

  const standardUploadFee =
    coinEconomy.freeUploadMode === 'paid' && !hasFreeStandardExemption
      ? upMediaType === 'video'
        ? coinEconomy.standardVideoUploadFeeCoins
        : coinEconomy.standardUploadFeeCoins
      : 0;
  const premiumUploadFee = hasFreePremiumExemption
    ? 0
    : upMediaType === 'video'
    ? coinEconomy.premiumVideoUploadFeeCoins
    : coinEconomy.premiumUploadFeeCoins;

  const requiredUploadCoins = effectiveUpIsPremium ? premiumUploadFee : standardUploadFee;

  const isUnverifiedSuperSession = Boolean(
    firebaseUser &&
      !firebaseUser.emailVerified &&
      firebaseUser.email?.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase()
  );

  const handleCancelUpload = () => {
    uploadAbortRef.current?.abort();
  };

  const runUploadSubmit = async () => {
    if (uploading) return;
    setUploadErrorMsg(null);
    setUploadSuccessMsg(null);

    if (!firebaseUser) {
      onClose?.();
      setShowAuthModal(true);
      return;
    }

    if (
      !isAdmin &&
      activeProfile?.role === 'listener' &&
      !activeProfile?.freeUploadAllowed &&
      !activeProfile?.freePremiumUpload &&
      freePremSlots <= 0
    ) {
      pushToast(
        'Listeners cannot upload releases. Please request approval to become an Artist / Creator first.',
        'warning'
      );
      return;
    }

    if (
      !masterControls.allowArtistMusicUpload &&
      !isAdmin &&
      !activeProfile?.freeUploadAllowed &&
      !activeProfile?.freePremiumUpload &&
      freePremSlots <= 0
    ) {
      pushToast('Artist Uploads are temporarily paused by Admin Master Controls.', 'warning');
      return;
    }

    if (!upTitle.trim()) {
      pushToast(`Please enter a ${upMediaType === 'video' ? 'video' : 'track'} title.`, 'warning');
      return;
    }

    if (!upAudioFile) {
      pushToast(
        upMediaType === 'video'
          ? 'Please attach an MP4, MOV, MKV, or WebM video file to upload to Kamweflex.'
          : 'Please attach an MP3, WAV, AAC, M4A, or FLAC audio file so it is saved permanently on Kamweflex.',
        'warning'
      );
      return;
    }

    if (
      requiredUploadCoins > 0 &&
      !isAdmin &&
      (activeProfile?.kmCoins || 0) < requiredUploadCoins
    ) {
      pushToast(
        `This upload requires 🪙 ${requiredUploadCoins.toLocaleString()} KM Coins (${formatNairaFromCoins(
          requiredUploadCoins,
          coinEconomy.nairaPerCoin
        )}). Please deposit KM Coins first.`,
        'error'
      );
      return;
    }

    const folder = upMediaType === 'video' ? 'videos' : 'tracks';
    const activeCanvasFile = upMediaType === 'audio' ? upCanvasFile : null;
    if (activeCanvasFile) {
      const canvasDuration = await detectVideoDurationSeconds(activeCanvasFile);
      if (canvasDuration === null) {
        setUploadErrorMsg('Kamweflex could not verify the Canvas video duration. Select a valid video file before uploading.');
        return;
      }
      if (canvasDuration > 10) {
        setUpCanvasFile(null);
        setUpCanvasDurationSeconds(null);
        setUploadErrorMsg('Canvas videos must be 10 seconds or shorter. This clip is ' + canvasDuration.toFixed(1) + ' seconds, so it will not be uploaded.');
        return;
      }
      setUpCanvasDurationSeconds(canvasDuration);
    }
    const mediaSig = getFileSignature(upAudioFile);
    const coverSig = upCoverFile ? getFileSignature(upCoverFile) : '';
    const canvasSig = activeCanvasFile ? getFileSignature(activeCanvasFile) : '';

    if (!uploadDraftRef.current) {
      uploadDraftRef.current = {
        trackId: `track_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        mediaSig,
        mediaUploadId: buildDeterministicUploadId(folder, upAudioFile),
        uploadedMedia: null,
        coverSig,
        coverUploadId: upCoverFile ? buildDeterministicUploadId('covers', upCoverFile) : '',
        uploadedCover: null,
        canvasSig,
        canvasUploadId: activeCanvasFile
          ? buildDeterministicUploadId('videos', activeCanvasFile)
          : '',
        uploadedCanvas: null,
      };
    } else {
      if (uploadDraftRef.current.mediaSig !== mediaSig) {
        uploadDraftRef.current.mediaSig = mediaSig;
        uploadDraftRef.current.mediaUploadId = buildDeterministicUploadId(folder, upAudioFile);
        uploadDraftRef.current.uploadedMedia = null;
      }
      if (uploadDraftRef.current.coverSig !== coverSig) {
        uploadDraftRef.current.coverSig = coverSig;
        uploadDraftRef.current.coverUploadId = upCoverFile
          ? buildDeterministicUploadId('covers', upCoverFile)
          : '';
        uploadDraftRef.current.uploadedCover = null;
      }
      if (uploadDraftRef.current.canvasSig !== canvasSig) {
        uploadDraftRef.current.canvasSig = canvasSig;
        uploadDraftRef.current.canvasUploadId = activeCanvasFile
          ? buildDeterministicUploadId('videos', activeCanvasFile)
          : '';
        uploadDraftRef.current.uploadedCanvas = null;
      }
    }

    const draft = uploadDraftRef.current;
    const abortCtrl = new AbortController();
    uploadAbortRef.current = abortCtrl;
    const mediaWeight = upCoverFile && activeCanvasFile ? 68 : upCoverFile || activeCanvasFile ? 82 : 96;

    setUploading(true);
    setUploadProgress(
      draft.uploadedMedia
        ? upCoverFile && !draft.uploadedCover
          ? mediaWeight
          : activeCanvasFile && !draft.uploadedCanvas
          ? 84
          : 97
        : 0
    );

    try {
      let uploadedMedia = draft.uploadedMedia;
      if (!uploadedMedia) {
        uploadedMedia = await uploadFileToStorageBucket(upAudioFile, folder, {
          signal: abortCtrl.signal,
          uploadId: draft.mediaUploadId,
          onProgress: (pct) => {
            setUploadProgress(Math.round(pct * (mediaWeight / 100)));
          },
          onDetailedProgress: (detail) => {
            setUploadDetail(detail);
          },
        });
        draft.uploadedMedia = uploadedMedia;
      }

      const mediaUrl = uploadedMedia.url;
      let coverUrl = activeProfile?.avatarUrl || BRAND_LOGO_URL;
      let coverStoragePath = '';
      let coverFileName = '';
      let coverContentType = '';
      let coverSizeBytes: number | undefined;
      if (upCoverFile) {
        const coverFileToUpload = upCoverFile;

        let uploadedCover = draft.uploadedCover;
        if (!uploadedCover) {
          const coverBand = activeCanvasFile ? 14 : 14;
          uploadedCover = await uploadFileToStorageBucket(coverFileToUpload, 'covers', {
            signal: abortCtrl.signal,
            uploadId: draft.coverUploadId,
            onProgress: (pct) => {
              setUploadProgress(mediaWeight + Math.round(pct * (coverBand / 100)));
            },
            onDetailedProgress: (detail) => {
              setUploadDetail(detail);
            },
          });
          draft.uploadedCover = uploadedCover;
        }
        coverUrl = uploadedCover.url;
        coverStoragePath = uploadedCover.storagePath;
        coverFileName = uploadedCover.fileName;
        coverContentType = uploadedCover.contentType;
        coverSizeBytes = uploadedCover.sizeBytes;
      }

      let canvasVideoUrl = '';
      if (activeCanvasFile) {
        let uploadedCanvas = draft.uploadedCanvas;
        if (!uploadedCanvas) {
          const canvasStart = upCoverFile ? mediaWeight + 14 : mediaWeight;
          const canvasBand = Math.max(4, 96 - canvasStart);
          uploadedCanvas = await uploadFileToStorageBucket(activeCanvasFile, 'videos', {
            signal: abortCtrl.signal,
            uploadId: draft.canvasUploadId,
            onProgress: (pct) => {
              setUploadProgress(canvasStart + Math.round(pct * (canvasBand / 100)));
            },
            onDetailedProgress: (detail) => {
              setUploadDetail(detail);
            },
          });
          draft.uploadedCanvas = uploadedCanvas;
        }
        canvasVideoUrl = uploadedCanvas.url;
      }

      setUploadProgress(98);
      setUploadDetail({
        uploadId: draft.trackId,
        fileName: upAudioFile.name,
        fileSizeBytes: upAudioFile.size,
        bytesTransferred: upAudioFile.size,
        totalBytes: upAudioFile.size,
        percent: 98,
        speedBytesPerSec: 0,
        etaSeconds: 0,
        stage: 'registering',
        statusText: 'Publishing release to Kamweflex catalog...',
      });

      let regError = '';
      const resolvedArtistName =
        upArtistName.trim() ||
        activeProfile?.stageName ||
        activeProfile?.displayName ||
        'Kamweflex Artist';

      const ok = await uploadNewTrack({
        title: upTitle,
        artistName: resolvedArtistName,
        featuring: upFeat,
        producer: upProducer,
        album: upAlbum,
        genre: upGenre,
        year: upYear || '2026',
        duration: upDuration,
        description: upDesc,
        lyrics: upLyrics,
        releaseType: upReleaseType,
        ...(upReleaseDate.trim() ? { releaseDate: upReleaseDate.trim() } : {}),
        ...(upCopyrightLine.trim() ? { copyrightLine: upCopyrightLine.trim() } : {}),
        ...(upComposer.trim() ? { composer: upComposer.trim() } : {}),
        ...(upExplicitContent ? { explicitContent: true } : {}),
        ...(upOfficialIsrc.trim() ? { officialIsrc: upOfficialIsrc.trim().toUpperCase() } : {}),
        ...(upOfficialUpc.trim() ? { officialUpc: upOfficialUpc.trim() } : {}),
        mediaType: upMediaType,
        audioUrl: mediaUrl,
        ...(upMediaType === 'video' ? { videoUrl: mediaUrl } : {}),
        ...(upMediaType === 'audio' && canvasVideoUrl ? { canvasVideoUrl } : {}),
        coverUrl,
        storagePath: uploadedMedia.storagePath,
        fileName: uploadedMedia.fileName,
        contentType: uploadedMedia.contentType,
        sizeBytes: uploadedMedia.sizeBytes,
        ...(coverStoragePath ? { coverStoragePath } : {}),
        ...(coverFileName ? { coverFileName } : {}),
        ...(coverContentType ? { coverContentType } : {}),
        ...(typeof coverSizeBytes === 'number' ? { coverSizeBytes } : {}),
        isPremium: effectiveUpIsPremium,
        idempotencyTrackId: draft.trackId,
        autoDistribute: upAutoDistribute,
        onError: (msg) => {
          regError = msg;
        },
      });

      if (ok) {
        const publishedTitle = upTitle.trim();
        setUploadProgress(100);
        setUploadErrorMsg(null);
        setUploadSuccessMsg(`"${publishedTitle}" uploaded & registered permanently on Kamweflex!`);
        uploadDraftRef.current = null;
        setUpTitle('');
        setUpFeat('');
        setUpProducer('');
        setUpAlbum('');
        setUpDesc('');
        setUpLyrics('');
        setUpIsPremium(false);
        setUpReleaseType('single');
        setUpReleaseDate(new Date().toISOString().slice(0, 10));
        setUpCopyrightLine('');
        setUpComposer('');
        setUpExplicitContent(false);
        setUpOfficialIsrc('');
        setUpOfficialUpc('');
        setUpAudioFile(null);
        setUpCoverFile(null);
        setUpCanvasFile(null);
        setUpCanvasDurationSeconds(null);
        onSuccess?.(publishedTitle);
      } else {
        setUploadErrorMsg(
          regError ||
            'Release registration could not be confirmed on Kamweflex yet. Your uploaded media and form details are preserved — click Retry Now.'
        );
      }
    } catch (err) {
      const isCanceled =
        (err instanceof UploadError && err.code === 'UPLOAD_CANCELED') ||
        abortCtrl.signal.aborted;
      const errText = isCanceled
        ? 'Upload canceled. Any already completed blocks are preserved so you can click Retry Now to resume.'
        : err instanceof Error
        ? err.message
        : 'Release upload failed. Please check your connection and retry.';
      setUploadErrorMsg(errText);
      pushToast(errText, isCanceled ? 'warning' : 'error');
    } finally {
      uploadAbortRef.current = null;
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await runUploadSubmit();
  };

  const handleUpgradeClick = () => {
    if (onRequestArtistUpgrade) {
      onRequestArtistUpgrade();
      return;
    }
    onClose?.();
    setShowProfileModal(true);
  };

  const isModal = variant === 'modal';

  return (
    <div className="space-y-4">
      <div>
        <h3 className="font-display text-lg sm:text-xl font-extrabold text-zinc-900 dark:text-white flex items-center gap-2">
          <Upload className="w-5 h-5 text-[#15803D] dark:text-[#1DB954]" />
          <span>
            {upMediaType === 'video'
              ? 'Upload HD Music Video (MP4 / WebM) to Kamweflex'
              : 'Upload 320kbps MP3 Music to Kamweflex'}
          </span>
        </h3>
        <p className="text-xs text-zinc-500 dark:text-[#B3B3B3] mt-1">
          Select Music or Video — Free &amp; Premium KM Coin rules work identically across both (
          {formatNairaFromCoins(1, coinEconomy.nairaPerCoin)} per coin).
          <button
            type="button"
            onClick={() => openHelpDoc('uploading-music')}
            className="ml-2 inline-flex items-center gap-1 font-bold text-[#15803D] dark:text-[#1DB954] hover:underline cursor-pointer"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>Upload Guide</span>
          </button>
        </p>
      </div>

      {!firebaseUser ? (
        <div className="p-5 rounded-2xl bg-[#1DB954]/10 border border-[#1DB954]/30 space-y-3 text-center">
          <p className="text-xs text-zinc-600 dark:text-zinc-300">
            Please sign in and upgrade to Artist / Creator to upload music or videos to Kamweflex.
          </p>
          <button
            type="button"
            onClick={() => {
              onClose?.();
              setShowAuthModal(true);
            }}
            className="px-5 py-2.5 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold cursor-pointer"
          >
            Sign In / Create Account
          </button>
        </div>
      ) : isUnverifiedSuperSession && !isAdmin ? (
        <div className="p-5 rounded-2xl bg-[#FFD000]/12 border border-[#FFD000]/45 space-y-3">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-6 h-6 text-[#D97706] dark:text-[#FFD000] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h4 className="font-display text-sm font-extrabold text-zinc-900 dark:text-white">
                Verify Your Super Admin Email Session
              </h4>
              <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                You are signed in as <strong>{firebaseUser.email}</strong> without email
                verification in this session, so cloud rules block Super Admin publishing. Verify
                your email or sign in with Kamweflex One-Tap — your uploaded file and form details
                stay safe.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="flex-1 py-2.5 px-3 rounded-full kfx-warm-btn bg-gradient-to-r from-[#FFD000] to-[#FFA42B] hover:brightness-105 text-[#050505] text-xs font-extrabold cursor-pointer"
            >
              Verify via Kamweflex One-Tap
            </button>
            <button
              type="button"
              onClick={() => void requestEmailVerification()}
              className="py-2.5 px-3 rounded-full bg-zinc-900 dark:bg-[#282828] border border-zinc-700 dark:border-[#383838] text-white text-xs font-extrabold cursor-pointer"
            >
              Send Verification Link
            </button>
          </div>
        </div>
      ) : !isAdmin &&
        activeProfile?.role === 'listener' &&
        !activeProfile?.freeUploadAllowed &&
        !activeProfile?.freePremiumUpload &&
        freePremSlots <= 0 ? (
        <div className="p-5 rounded-2xl bg-[#FFD000]/10 border border-[#FFD000]/40 space-y-3">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-6 h-6 text-[#D97706] dark:text-[#FFD000] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h4 className="font-display text-sm sm:text-base font-extrabold text-zinc-900 dark:text-white">
                Artist Account Required to Upload Music or Videos
              </h4>
              <p className="text-xs text-zinc-600 dark:text-[#B3B3B3] leading-relaxed">
                Listeners cannot upload releases on Kamweflex unless granted Free Upload privilege
                by Admin. Please upgrade your account to <strong>Artist / Creator</strong> first.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleUpgradeClick}
            className="w-full sm:w-auto px-5 py-2.5 rounded-full kfx-warm-btn bg-gradient-to-r from-[#FFD000] to-[#FFA42B] hover:brightness-105 text-[#050505] text-xs font-extrabold cursor-pointer"
          >
            Upgrade My Account to Artist Level →
          </button>
        </div>
      ) : !masterControls.allowArtistMusicUpload &&
        !isAdmin &&
        !activeProfile?.freeUploadAllowed &&
        !activeProfile?.freePremiumUpload &&
        freePremSlots <= 0 ? (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-500/35 text-xs font-bold text-rose-600 dark:text-rose-300">
          Artist Uploads are temporarily paused by Admin Master Controls.
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Media Type Selector: Music vs Video */}
          <div className="grid grid-cols-2 gap-2.5 p-1.5 rounded-2xl bg-zinc-100 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828]">
            <button
              type="button"
              onClick={() => {
                setUpMediaType('audio');
                setUpAudioFile(null);
                setUpCanvasFile(null);
              }}
              className={`py-2.5 sm:py-3 px-3 sm:px-4 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition cursor-pointer ${
                upMediaType === 'audio'
                  ? 'bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] shadow-sm'
                  : 'text-zinc-600 dark:text-[#B3B3B3]'
              }`}
            >
              <Music className="w-4 h-4" />
              <span>Upload Music (MP3 / WAV)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setUpMediaType('video');
                setUpAudioFile(null);
                setUpCanvasFile(null);
              }}
              className={`py-2.5 sm:py-3 px-3 sm:px-4 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition cursor-pointer ${
                upMediaType === 'video'
                  ? 'kfx-warm-btn bg-gradient-to-r from-[#FFD000] to-[#FFA42B] text-[#050505] shadow-sm'
                  : 'text-zinc-600 dark:text-[#B3B3B3]'
              }`}
            >
              <Video className="w-4 h-4" />
              <span>Upload Video (MP4 / WebM)</span>
            </button>
          </div>

          {(activeProfile?.freeUploadAllowed ||
            activeProfile?.freePremiumUpload ||
            freePremSlots > 0) && (
            <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-xs font-bold text-emerald-600 dark:text-emerald-400">
              Admin Privilege Active:{' '}
              {activeProfile?.freePremiumUpload
                ? 'Unlimited Free Upload for Premium (0 Coins) & Free Standard Upload enabled on this account!'
                : freePremSlots > 0
                ? `🎟️ ${freePremSlots} Free Premium Upload Slot${
                    freePremSlots === 1 ? '' : 's'
                  } available (0 Coins for your next ${freePremSlots} Premium song/video upload${
                    freePremSlots === 1 ? '' : 's'
                  })!`
                : 'Free Standard Upload enabled on this account!'}
            </div>
          )}

          {isStandardUploadDisabled && (
            <div className="p-3 rounded-2xl bg-amber-500/15 border border-amber-500/35 text-xs font-bold text-amber-700 dark:text-amber-300">
              🔒 Free Standard Upload is currently disabled by Admin — only 💎 Premium uploads are
              active right now.
            </div>
          )}

          {/* Release Tier Selector: Standard/Free vs Premium */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              disabled={isStandardUploadDisabled}
              onClick={() => setUpIsPremium(false)}
              className={`p-3.5 rounded-2xl border text-left transition ${
                isStandardUploadDisabled
                  ? 'opacity-45 cursor-not-allowed border-zinc-300 dark:border-zinc-800'
                  : !effectiveUpIsPremium
                  ? 'border-emerald-500 bg-emerald-500/10 cursor-pointer'
                  : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 cursor-pointer'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase text-emerald-600 dark:text-emerald-400">
                  {isStandardUploadDisabled ? 'Free Upload Disabled' : 'Standard Release'}
                </span>
                <span className="text-xs font-mono-num font-extrabold">
                  {standardUploadFee > 0
                    ? `🪙 ${standardUploadFee.toLocaleString()} (${formatNairaFromCoins(
                        standardUploadFee,
                        coinEconomy.nairaPerCoin
                      )})`
                    : '0 Coins (Free)'}
                </span>
              </div>
              <p className="text-[11px] text-zinc-500 mt-1">
                Free for fans to stream &amp; download. Earns +1 KM Coin per 100 plays silently in
                the background.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setUpIsPremium(true)}
              className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                effectiveUpIsPremium
                  ? 'border-[#FFD000] bg-[#FFD000]/10'
                  : 'border-zinc-200 dark:border-[#282828] bg-zinc-50 dark:bg-[#242424]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase text-[#FF8C00] dark:text-[#FFD000]">
                  💎 Premium (Permanent Forever)
                </span>
                <span className="text-xs font-mono-num font-extrabold text-[#FF8C00] dark:text-[#FFD000]">
                  {activeProfile?.freePremiumUpload || isAdmin
                    ? 'Free Privilege (0 Coins)'
                    : freePremSlots > 0
                    ? `🎟️ Free Slot (${freePremSlots} left · 0 Coins)`
                    : `🪙 ${premiumUploadFee.toLocaleString()} (${formatNairaFromCoins(
                        premiumUploadFee,
                        coinEconomy.nairaPerCoin
                      )})`}
                </span>
              </div>
              <p className="text-[11px] text-zinc-500 mt-1">
                Permanent forever on Kamweflex! Earns 🪙{' '}
                {upMediaType === 'video'
                  ? coinEconomy.premiumVideoStreamArtistShareCoins
                  : coinEconomy.premiumStreamArtistShareCoins}{' '}
                per full stream &amp; 🪙{' '}
                {upMediaType === 'video'
                  ? coinEconomy.videoDownloadArtistShareCoins
                  : coinEconomy.downloadArtistShareCoins}{' '}
                per download!
              </p>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">
                {upMediaType === 'video' ? 'Video Title *' : 'Song Title *'}
              </label>
              <input
                type="text"
                required
                value={upTitle}
                onChange={(e) => setUpTitle(e.target.value)}
                placeholder={
                  upMediaType === 'video'
                    ? 'Enter music video title'
                    : 'Enter song title'
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Main Artist Name</label>
              <input
                type="text"
                value={upArtistName}
                onChange={(e) => setUpArtistName(e.target.value)}
                placeholder={
                  activeProfile?.stageName || activeProfile?.displayName || 'Artist Name'
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Featuring Artist (Optional)</label>
              <input
                type="text"
                value={upFeat}
                onChange={(e) => setUpFeat(e.target.value)}
                placeholder="e.g. Musa Keys"
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">
                {upMediaType === 'video' ? 'Director / Producer Credit' : 'Producer Credit'}
              </label>
              <input
                type="text"
                value={upProducer}
                onChange={(e) => setUpProducer(e.target.value)}
                placeholder={
                  upMediaType === 'video'
                    ? 'e.g. Dir. by TG Omori'
                    : 'e.g. Prod. by Sarz / Masterkraft'
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold mb-1">Album / EP Title (Optional)</label>
              <input
                type="text"
                value={upAlbum}
                onChange={(e) => setUpAlbum(e.target.value)}
                placeholder="Single or Album Name"
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">Style / Genre</label>
              <select
                value={upGenre}
                onChange={(e) => setUpGenre(e.target.value)}
                className="w-full px-2.5 sm:px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold"
              >
                {MUSIC_STYLES_LIST.filter(
                  (s) => s.id !== 'All' && s.id !== 'Hit Music' && s.id !== 'Naija Hits'
                ).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Release Year</label>
              <input
                type="text"
                value={upYear}
                onChange={(e) => setUpYear(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Duration (mm:ss)</label>
              <input
                type="text"
                value={upDuration}
                onChange={(e) => setUpDuration(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-num"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">
                {upMediaType === 'video'
                  ? 'MP4 / WebM / MOV / MKV Video File *'
                  : 'MP3 / WAV / AAC / FLAC Audio File *'}
              </label>
              <input
                type="file"
                accept={
                  upMediaType === 'video'
                    ? 'video/*'
                    : 'audio/*,.flac,.aac,.m4a,.wav,.mp3,.ogg'
                }
                onChange={async (e) => {
                  const picked = e.target.files?.[0] || null;
                  e.target.value = '';
                  setUpAudioFile(picked);
                  setUploadErrorMsg(null);
                  setUploadSuccessMsg(null);
                  if (picked) {
                    const dur = await detectMediaDuration(picked, upMediaType);
                    if (dur) setUpDuration(dur);
                  }
                }}
                className="w-full text-xs file:mr-2 file:py-2 file:px-3 file:rounded-full file:border-0 file:bg-[#1DB954] file:text-[#050505] file:font-extrabold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">
                {upMediaType === 'video' ? 'Video Poster / Thumbnail' : 'Cover Art Image'}
              </label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,image/avif,image/*"
                onChange={(e) => {
                  setUpCoverFile(e.target.files?.[0] || null);
                  e.target.value = '';
                  setUploadErrorMsg(null);
                  setUploadSuccessMsg(null);
                }}
                className="w-full text-xs file:mr-2 file:py-2 file:px-3 file:rounded-full file:border-0 file:bg-[#1DB954] file:text-[#050505] file:font-extrabold"
              />
              <p className="text-[10px] text-[#15803D] dark:text-[#1DB954] mt-1 font-semibold">
                Original cover artwork is uploaded unchanged. No genre labels, badges, buttons, or
                watermarks are added to your music cover art.
              </p>
            </div>
          </div>

          {upMediaType === 'audio' && (
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-xs font-bold">
                  Canvas Background Video (Optional · Muted Loop)
                </label>
                {upCanvasFile && (
                  <button
                    type="button"
                    onClick={() => {
                      setUpCanvasFile(null);
                      setUploadErrorMsg(null);
                      setUploadSuccessMsg(null);
                    }}
                    className="text-[11px] font-bold text-rose-500 hover:underline cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
              <input
                type="file"
                accept="video/mp4,video/webm,video/quicktime,video/*,.mp4,.webm,.mov,.m4v,.mkv"
                onChange={async (e) => {
                  const picked = e.target.files?.[0] || null;
                  e.target.value = '';
                  setUploadErrorMsg(null);
                  setUploadSuccessMsg(null);
                  setUpCanvasDurationSeconds(null);
                  if (!picked) {
                    setUpCanvasFile(null);
                    return;
                  }
                  const duration = await detectVideoDurationSeconds(picked);
                  if (duration === null) {
                    setUpCanvasFile(null);
                    setUploadErrorMsg('Kamweflex could not read this Canvas video duration. Choose a valid MP4, WebM, or MOV video.');
                    return;
                  }
                  if (duration > 10) {
                    setUpCanvasFile(null);
                    setUploadErrorMsg('Canvas videos must be 10 seconds or shorter. This clip is ' + duration.toFixed(1) + ' seconds, so it will not be uploaded.');
                    return;
                  }
                  setUpCanvasFile(picked);
                  setUpCanvasDurationSeconds(duration);
                }}
                className="w-full text-xs file:mr-2 file:py-2 file:px-3 file:rounded-full file:border-0 file:bg-[#1DB954] file:text-[#050505] file:font-extrabold"
              />
              <p className="text-[10px] text-zinc-500 dark:text-[#B3B3B3] mt-1">
                {upCanvasFile
                  ? 'Selected Canvas video: ' + upCanvasFile.name + ' · ' + (upCanvasDurationSeconds === null ? 'duration verified' : upCanvasDurationSeconds.toFixed(1) + 's')
                  : 'Optional MP4 / WebM / MOV looping Canvas, muted during playback. Recommended 3–8 seconds; maximum 10 seconds. Longer clips are blocked before upload.'}
              </p>
            </div>
          )}

          {(upAudioFile || upCoverFile || upCanvasFile) && (
            <section className="rounded-2xl border border-[#1DB954]/35 bg-[#1DB954]/5 p-3.5 space-y-3" aria-label="Selected upload preview">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-extrabold text-zinc-900 dark:text-white">Review selected files before uploading</h4>
                <span className="text-[10px] font-bold text-[#15803D] dark:text-[#1DB954]">LOCAL PREVIEW</span>
              </div>
              {upAudioFile && (
                <div className="rounded-xl bg-black/5 dark:bg-white/5 p-3 space-y-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {upMediaType === 'video' ? <Video className="w-4 h-4 shrink-0" /> : <Music className="w-4 h-4 shrink-0" />}
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold truncate">{upAudioFile.name}</p>
                      <p className="text-[10px] text-zinc-500">{(upAudioFile.size / (1024 * 1024)).toFixed(2)} MB · {upMediaType === 'video' ? 'Video' : 'Audio'}</p>
                    </div>
                  </div>
                  {previewUrls.media && (upMediaType === 'video' ? (
                    <video key={previewUrls.media} src={previewUrls.media} controls playsInline preload="metadata" className="w-full max-h-64 rounded-xl bg-black" />
                  ) : (
                    <audio key={previewUrls.media} src={previewUrls.media} controls preload="metadata" className="w-full" />
                  ))}
                </div>
              )}
              {upCoverFile && previewUrls.cover && (
                <div className="flex items-center gap-3 rounded-xl bg-black/5 dark:bg-white/5 p-2.5">
                  <img src={previewUrls.cover} alt="Selected cover artwork preview" className="w-20 h-20 rounded-xl object-cover bg-black" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold">Cover art / video poster</p>
                    <p className="text-[10px] text-zinc-500 break-all">{upCoverFile.name}</p>
                  </div>
                </div>
              )}
              {upCanvasFile && previewUrls.canvas && (
                <div className="space-y-1.5">
                  <p className="text-xs font-bold">Canvas background video · {upCanvasFile.name}</p>
                  <video key={previewUrls.canvas} src={previewUrls.canvas} controls playsInline muted loop preload="metadata" className="w-full max-h-48 rounded-xl bg-black" />
                </div>
              )}
            </section>
          )}

          <div>
            <label className="block text-xs font-bold mb-1">Release Description &amp; Story</label>
            <textarea
              rows={2}
              value={upDesc}
              onChange={(e) => setUpDesc(e.target.value)}
              placeholder="Tell fans about this release, studio/video credits, and inspiration..."
              className="w-full px-3.5 py-2 rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">Official Lyrics / Captions</label>
            <textarea
              rows={isModal ? 2 : 3}
              value={upLyrics}
              onChange={(e) => setUpLyrics(e.target.value)}
              placeholder="Paste full song lyrics or video captions..."
              className="w-full px-3.5 py-2 rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-xs"
            />
          </div>

          <div className="rounded-2xl border border-zinc-200 dark:border-[#282828] bg-zinc-50 dark:bg-[#121212] p-3 space-y-3">
            <button
              type="button"
              onClick={() => setShowReleaseMeta((v) => !v)}
              className="w-full flex items-center justify-between text-xs font-extrabold text-zinc-900 dark:text-white cursor-pointer"
            >
              <span>Release Details (Optional for External DSP Distribution)</span>
              <span className="text-[#15803D] dark:text-[#1DB954]">
                {showReleaseMeta ? 'Hide' : 'Add ISRC / UPC / Rights Info'}
              </span>
            </button>
            {showReleaseMeta && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <div>
                  <label className="block text-[11px] font-bold mb-1">Release Type</label>
                  <select
                    value={upReleaseType}
                    onChange={(e) => setUpReleaseType(e.target.value as 'single' | 'album' | 'ep')}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold"
                  >
                    <option value="single">Single</option>
                    <option value="ep">EP</option>
                    <option value="album">Album</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1">Release Date</label>
                  <input
                    type="date"
                    value={upReleaseDate}
                    onChange={(e) => setUpReleaseDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1">Composer / Songwriter (Optional)</label>
                  <input
                    type="text"
                    value={upComposer}
                    onChange={(e) => setUpComposer(e.target.value)}
                    placeholder="Legal songwriter name(s)"
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1">℗ / © Copyright Line (Optional)</label>
                  <input
                    type="text"
                    value={upCopyrightLine}
                    onChange={(e) => setUpCopyrightLine(e.target.value)}
                    placeholder="e.g. 2026 Your Label / Artist"
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1">Official ISRC (Optional)</label>
                  <input
                    type="text"
                    value={upOfficialIsrc}
                    onChange={(e) => setUpOfficialIsrc(e.target.value)}
                    placeholder="e.g. USRC12600001 (leave blank if pending)"
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-num uppercase"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1">Official UPC / EAN (Optional)</label>
                  <input
                    type="text"
                    value={upOfficialUpc}
                    onChange={(e) => setUpOfficialUpc(e.target.value)}
                    placeholder="12-13 digits (leave blank if pending)"
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-num"
                  />
                </div>
                <label className="sm:col-span-2 flex items-center gap-2 text-xs font-semibold cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={upExplicitContent}
                    onChange={(e) => setUpExplicitContent(e.target.checked)}
                    className="w-4 h-4 rounded accent-[#1DB954]"
                  />
                  <span>Contains Explicit Lyrics / Advisory Content</span>
                </label>
              </div>
            )}
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-2xl bg-[#1DB954]/10 border border-[#1DB954]/30 cursor-pointer">
            <input
              type="checkbox"
              checked={upAutoDistribute}
              onChange={(e) => setUpAutoDistribute(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded accent-[#1DB954] shrink-0"
            />
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-zinc-900 dark:text-white">
                Submit for External Distribution (16+ DSPs: Spotify, Apple Music, YouTube Music, SoundCloud &amp; Audiomack)
              </div>
              <p className="text-[11px] text-zinc-600 dark:text-[#B3B3B3] mt-0.5">
                Requires accepted Distribution Agreement v2026.1 (80% Artist / 20% Kamweflex external royalties). Prepares global catalog feeds with official ISRC/UPC codes assigned on release.
              </p>
            </div>
          </label>

          <UploadProgressPanel
            activeDetail={uploadDetail}
            primaryFile={upAudioFile}
            secondaryFile={upCoverFile}
          tertiaryFile={upCanvasFile}
          tertiaryLabel="Canvas video"
            secondaryLabel={upMediaType === 'video' ? 'Poster' : 'Cover'}
            isUploading={uploading}
            overallPercent={uploadProgress}
            errorMessage={uploadErrorMsg}
            mediaAlreadySavedNotice={Boolean(uploadDraftRef.current?.uploadedMedia)}
            onCancel={handleCancelUpload}
            onRetry={runUploadSubmit}
            completedMessage={uploadSuccessMsg}
          />

          <button
            type="submit"
            disabled={uploading}
            className={`w-full py-3.5 rounded-full text-[#050505] font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 ${
              isModal
                ? 'kfx-warm-btn bg-gradient-to-r from-[#FFD000] to-[#FFA42B] hover:brightness-105'
                : 'bg-[#1DB954] hover:bg-[#1ED760]'
            }`}
          >
            <Upload className="w-4 h-4" />
            <span>
              {uploading
                ? `Saving Permanently (${uploadProgress}%)...`
                : uploadErrorMsg
                ? `Retry Publish ${upMediaType === 'video' ? 'Video' : 'Track'} Now`
                : requiredUploadCoins > 0
                ? `Pay 🪙 ${requiredUploadCoins.toLocaleString()} (${formatNairaFromCoins(
                    requiredUploadCoins,
                    coinEconomy.nairaPerCoin
                  )}) & Publish ${upMediaType === 'video' ? 'Video' : 'Track'} Live`
                : `Publish ${effectiveUpIsPremium ? 'Premium' : 'Free'} ${
                    upMediaType === 'video' ? 'Video' : 'Track'
                  } Live Now (0 Coins)`}
            </span>
          </button>
        </form>
      )}
    </div>
  );
};
