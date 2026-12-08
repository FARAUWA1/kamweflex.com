import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Coins,
  Gift,
  MessageSquare,
  Mic,
  MicOff,
  Phone,
  PhoneIncoming,
  PhoneOff,
  Radio,
  Send,
  Square,
  Trash2,
  Users,
  Video,
  VideoOff,
  Volume2,
} from 'lucide-react';
import { ResilientImage } from './ResilientImage';
import { usePlatform } from '../context/PlatformContext';
import { ActivePageView, formatNairaFromCoins } from '../types';

const StreamVideoTile: React.FC<{
  stream: MediaStream | null;
  muted?: boolean;
  mirror?: boolean;
  className?: string;
}> = ({ stream, muted = false, mirror = false, className = '' }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (videoEl) {
      if (videoEl.srcObject !== stream) {
        videoEl.srcObject = stream;
      }
      if (stream) {
        videoEl.play().catch(() => {});
      }
    }

    const audioEl = audioRef.current;
    if (audioEl && !muted) {
      if (audioEl.srcObject !== stream) {
        audioEl.srcObject = stream;
      }
      if (stream) {
        audioEl.play().catch(() => {});
      }
    }

    const ensurePlay = () => {
      if (videoRef.current && stream) {
        if (videoRef.current.srcObject !== stream) {
          videoRef.current.srcObject = stream;
        }
        videoRef.current.play().catch(() => {});
      }
      if (audioRef.current && stream && !muted) {
        if (audioRef.current.srcObject !== stream) {
          audioRef.current.srcObject = stream;
        }
        audioRef.current.play().catch(() => {});
      }
    };

    ensurePlay();

    if (!stream) return;
    stream.addEventListener('addtrack', ensurePlay);
    const tracks = stream.getTracks();
    tracks.forEach((tr) => tr.addEventListener('unmute', ensurePlay));
    if (!muted) {
      window.addEventListener('pointerdown', ensurePlay, { passive: true });
    }
    return () => {
      stream.removeEventListener('addtrack', ensurePlay);
      tracks.forEach((tr) => tr.removeEventListener('unmute', ensurePlay));
      if (!muted) {
        window.removeEventListener('pointerdown', ensurePlay);
      }
    };
  }, [stream, muted]);

  return (
    <>
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        onLoadedMetadata={(e) => {
          e.currentTarget.play().catch(() => {});
        }}
        className={`${className} ${mirror ? 'scale-x-[-1]' : ''}`}
      />
      {!muted && stream && (
        <audio
          ref={audioRef}
          autoPlay
          playsInline
          onLoadedMetadata={(e) => {
            e.currentTarget.play().catch(() => {});
          }}
          className="w-0 h-0 opacity-0 pointer-events-none absolute"
        />
      )}
    </>
  );
};

export const PrivateChatRoomView: React.FC = () => {
  const {
    currentProfile,
    users,
    coinEconomy,
    onlineUsers,
    privateChatPeer,
    setPrivateChatPeer,
    privateSyncChats,
    sendPrivateSyncChat,
    sendPrivateSyncVoiceNote,
    giftSyncRoomCoins,
    privateCallSession,
    localPrivateStream,
    remotePrivateStream,
    privateMicMuted,
    privateCameraOff,
    startPrivateSyncCall,
    acceptPrivateSyncCall,
    declinePrivateSyncCall,
    endPrivateSyncCall,
    togglePrivateCallMic,
    togglePrivateCallCamera,
    setActivePage,
    pushToast,
  } = usePlatform();

  const [chatDraft, setChatDraft] = useState('');
  const [showGiftPanel, setShowGiftPanel] = useState(false);
  const [giftCoinsAmount, setGiftCoinsAmount] = useState<string>('50');
  const [sendingGift, setSendingGift] = useState(false);

  // Voice Note Recording State
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [uploadingVoiceNote, setUploadingVoiceNote] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordStreamRef = useRef<MediaStream | null>(null);
  const recordStartMsRef = useRef<number>(0);
  const recordTimerRef = useRef<number | null>(null);
  const shouldSendVoiceRef = useRef<boolean>(false);

  const pageTopRef = useRef<HTMLDivElement | null>(null);
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const prevThreadLenRef = useRef<number | null>(null);
  const prevPeerIdRef = useRef<string | undefined>(undefined);

  // Build clean peer list enriched with avatarUrl and last message preview
  const availablePeers = useMemo(() => {
    const myUid = currentProfile?.uid;
    const map = new Map<
      string,
      {
        userId: string;
        userName: string;
        clientId?: string;
        avatarUrl?: string;
        online: boolean;
        lastMessagePreview: string;
        lastMessageMs: number;
      }
    >();

    const lookupLastMessage = (otherId: string) => {
      if (!myUid) return { preview: '', ms: 0 };
      let latestMs = 0;
      let latestPreview = '';
      for (const m of privateSyncChats) {
        const matches =
          (m.fromUserId === myUid && m.toUserId === otherId) ||
          (m.fromUserId === otherId && m.toUserId === myUid);
        if (matches && (m.createdAtMs || 0) >= latestMs) {
          latestMs = m.createdAtMs || 0;
          const prefix = m.fromUserId === myUid ? 'You: ' : '';
          if (m.voiceNoteUrl) {
            latestPreview = `${prefix}Voice note (${m.voiceNoteDurationSec || 1}s)`;
          } else if (m.giftCoins && m.giftCoins > 0) {
            latestPreview = `${prefix}Gifted ${m.giftCoins} K M`;
          } else {
            latestPreview = `${prefix}${m.body || ''}`;
          }
        }
      }
      return { preview: latestPreview, ms: latestMs };
    };

    for (const p of onlineUsers) {
      if (p.userId && p.userId !== 'guest' && p.userId !== myUid) {
        const usr = users.find((u) => u.uid === p.userId);
        const last = lookupLastMessage(p.userId);
        map.set(p.userId, {
          userId: p.userId,
          userName: p.userName || usr?.stageName || usr?.displayName || 'Listener',
          clientId: p.clientId,
          avatarUrl: p.avatarUrl || usr?.avatarUrl || '',
          online: true,
          lastMessagePreview: last.preview,
          lastMessageMs: last.ms,
        });
      }
    }

    for (const msg of privateSyncChats) {
      const otherId = msg.fromUserId === myUid ? msg.toUserId : msg.fromUserId;
      const otherName = msg.fromUserId === myUid ? msg.toUserName : msg.fromUserName;
      if (otherId && otherId !== myUid && !map.has(otherId)) {
        const usr = users.find((u) => u.uid === otherId);
        const last = lookupLastMessage(otherId);
        map.set(otherId, {
          userId: otherId,
          userName: otherName || usr?.stageName || usr?.displayName || 'Listener',
          avatarUrl: usr?.avatarUrl || '',
          online: false,
          lastMessagePreview: last.preview,
          lastMessageMs: last.ms,
        });
      }
    }

    if (privateChatPeer?.userId && privateChatPeer.userId !== myUid && !map.has(privateChatPeer.userId)) {
      const usr = users.find((u) => u.uid === privateChatPeer.userId);
      const last = lookupLastMessage(privateChatPeer.userId);
      map.set(privateChatPeer.userId, {
        userId: privateChatPeer.userId,
        userName: privateChatPeer.userName || usr?.stageName || usr?.displayName || 'Listener',
        clientId: privateChatPeer.clientId,
        avatarUrl: privateChatPeer.avatarUrl || usr?.avatarUrl || '',
        online: false,
        lastMessagePreview: last.preview,
        lastMessageMs: last.ms,
      });
    }

    return Array.from(map.values()).sort((a, b) => {
      if (a.lastMessageMs !== b.lastMessageMs) return b.lastMessageMs - a.lastMessageMs;
      if (a.online !== b.online) return a.online ? -1 : 1;
      return a.userName.localeCompare(b.userName);
    });
  }, [onlineUsers, privateSyncChats, privateChatPeer, users, currentProfile?.uid]);

  // Auto-select most recent / first peer if none selected yet
  useEffect(() => {
    if (!privateChatPeer && availablePeers.length > 0) {
      const first = availablePeers[0];
      setPrivateChatPeer({
        userId: first.userId,
        userName: first.userName,
        clientId: first.clientId,
        avatarUrl: first.avatarUrl,
        roomId: 'global',
      });
    }
  }, [privateChatPeer, availablePeers, setPrivateChatPeer]);

  const activePeer = useMemo(() => {
    if (!privateChatPeer) return null;
    const liveMatch = availablePeers.find((p) => p.userId === privateChatPeer.userId);
    const usr = users.find((u) => u.uid === privateChatPeer.userId);
    return {
      userId: privateChatPeer.userId,
      userName:
        liveMatch?.userName ||
        privateChatPeer.userName ||
        usr?.stageName ||
        usr?.displayName ||
        'Listener',
      clientId: liveMatch?.clientId || privateChatPeer.clientId,
      avatarUrl: liveMatch?.avatarUrl || privateChatPeer.avatarUrl || usr?.avatarUrl || '',
      online: Boolean(liveMatch?.online),
      lastMessagePreview: liveMatch?.lastMessagePreview || '',
      roomId: privateChatPeer.roomId || 'global',
    };
  }, [privateChatPeer, availablePeers, users]);

  const threadMessages = useMemo(() => {
    const myUid = currentProfile?.uid;
    if (!myUid || !activePeer) return [];
    return privateSyncChats.filter(
      (m) =>
        (m.fromUserId === myUid && m.toUserId === activePeer.userId) ||
        (m.fromUserId === activePeer.userId && m.toUserId === myUid)
    );
  }, [privateSyncChats, currentProfile?.uid, activePeer]);

  // Always bring the user straight to the top header of the Private Chat page
  useEffect(() => {
    const scrollToHeaderTop = () => {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      if (document.documentElement) document.documentElement.scrollTop = 0;
      if (document.body) document.body.scrollTop = 0;
    };
    scrollToHeaderTop();
    const raf = window.requestAnimationFrame(scrollToHeaderTop);
    return () => window.cancelAnimationFrame(raf);
  }, [activePeer?.userId]);

  // Scroll only the inner chat container so the latest chat message is immediately visible
  useEffect(() => {
    const currentPeerId = activePeer?.userId;
    if (prevPeerIdRef.current !== currentPeerId) {
      prevPeerIdRef.current = currentPeerId;
      prevThreadLenRef.current = threadMessages.length;
      if (messagesContainerRef.current) {
        messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
      }
      return;
    }
    if (prevThreadLenRef.current !== null && threadMessages.length > prevThreadLenRef.current) {
      if (messagesContainerRef.current) {
        messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
      }
    }
    prevThreadLenRef.current = threadMessages.length;
  }, [threadMessages.length, activePeer?.userId]);

  useEffect(() => {
    return () => {
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      recordStreamRef.current?.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
    };
  }, []);

  const handleBackToHome = () => {
    setActivePage(ActivePageView.HOME);
  };

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePeer || !chatDraft.trim()) return;
    sendPrivateSyncChat(
      activePeer.userId,
      activePeer.userName,
      chatDraft.trim(),
      activePeer.clientId
    );
    setChatDraft('');
  };

  const startRecordingVoiceNote = async () => {
    if (!activePeer) {
      pushToast('Select a listener first to send a voice note.', 'warning');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      pushToast('Voice note recording is not supported on this browser.', 'error');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordStreamRef.current = stream;
      recordedChunksRef.current = [];
      shouldSendVoiceRef.current = false;

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {
            // ignore
          }
        });
        recordStreamRef.current = null;
        if (recordTimerRef.current) {
          window.clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
        const durSec = Math.max(1, Math.round((Date.now() - recordStartMsRef.current) / 1000));
        setIsRecordingVoice(false);
        setRecordingSeconds(0);

        if (shouldSendVoiceRef.current && recordedChunksRef.current.length > 0 && activePeer) {
          const blob = new Blob(recordedChunksRef.current, {
            type: recorder.mimeType || 'audio/webm',
          });
          setUploadingVoiceNote(true);
          void sendPrivateSyncVoiceNote(activePeer, blob, durSec).finally(() => {
            setUploadingVoiceNote(false);
          });
        }
      };

      mediaRecorderRef.current = recorder;
      recordStartMsRef.current = Date.now();
      setRecordingSeconds(0);
      setIsRecordingVoice(true);
      recorder.start(250);

      recordTimerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - recordStartMsRef.current) / 1000);
        setRecordingSeconds(elapsed);
        if (elapsed >= 90) {
          shouldSendVoiceRef.current = true;
          recorder.stop();
        }
      }, 500);
    } catch {
      pushToast('Please allow microphone access to record a voice note.', 'error');
    }
  };

  const finishAndSendVoiceNote = () => {
    if (!mediaRecorderRef.current || mediaRecorderRef.current.state === 'inactive') return;
    shouldSendVoiceRef.current = true;
    mediaRecorderRef.current.stop();
  };

  const cancelVoiceNote = () => {
    shouldSendVoiceRef.current = false;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      setIsRecordingVoice(false);
      setRecordingSeconds(0);
    }
  };

  const handleGiftCoins = async () => {
    if (!activePeer) return;
    const coins = Math.floor(Number(giftCoinsAmount));
    if (!Number.isFinite(coins) || coins <= 0) {
      pushToast('Enter a valid KM Coin amount to gift.', 'warning');
      return;
    }
    setSendingGift(true);
    const ok = await giftSyncRoomCoins(activePeer.userId, activePeer.userName, coins);
    setSendingGift(false);
    if (ok) {
      setShowGiftPanel(false);
    }
  };

  const formatRecordClock = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const [, setStreamTrackVersion] = useState(0);
  useEffect(() => {
    const bump = () => setStreamTrackVersion((v) => v + 1);
    const streams = [remotePrivateStream, localPrivateStream].filter(
      (s): s is MediaStream => Boolean(s)
    );
    if (streams.length === 0) return;

    streams.forEach((s) => {
      s.addEventListener('addtrack', bump);
      s.addEventListener('removetrack', bump);
      s.getTracks().forEach((tr) => {
        tr.addEventListener('unmute', bump);
        tr.addEventListener('mute', bump);
        tr.addEventListener('ended', bump);
      });
    });

    return () => {
      streams.forEach((s) => {
        s.removeEventListener('addtrack', bump);
        s.removeEventListener('removetrack', bump);
        s.getTracks().forEach((tr) => {
          tr.removeEventListener('unmute', bump);
          tr.removeEventListener('mute', bump);
          tr.removeEventListener('ended', bump);
        });
      });
    };
  }, [remotePrivateStream, localPrivateStream]);

  const remoteHasLiveVideo = Boolean(
    remotePrivateStream &&
      remotePrivateStream
        .getVideoTracks()
        .some((t) => t.enabled && !t.muted && t.readyState !== 'ended')
  );
  const localHasLiveVideo = Boolean(
    !privateCameraOff &&
      localPrivateStream &&
      localPrivateStream.getVideoTracks().some((t) => t.enabled && t.readyState !== 'ended')
  );

  const peerCallUser = useMemo(
    () => users.find((u) => u.uid === privateCallSession.peerUserId),
    [users, privateCallSession.peerUserId]
  );
  const peerCallAvatar =
    (activePeer?.userId === privateCallSession.peerUserId ? activePeer.avatarUrl : '') ||
    peerCallUser?.avatarUrl ||
    '';

  return (
    <div ref={pageTopRef} className="max-w-4xl mx-auto px-3 sm:px-5 py-3.5 sm:py-5 space-y-3">
      {/* Clean Page Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleBackToHome}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs sm:text-sm font-bold text-white transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-amber-400" />
            <span>Back to Home</span>
          </button>

          <button
            type="button"
            onClick={() => setActivePage(ActivePageView.LIVE_BROADCAST)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-xs font-bold text-rose-300 transition cursor-pointer"
          >
            <Radio className="w-3.5 h-3.5" />
            <span>Live Broadcast</span>
          </button>
        </div>

        {currentProfile && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs font-bold text-amber-300">
            <Coins className="w-3.5 h-3.5 text-amber-400" />
            <span>{(currentProfile.kmCoins || 0).toLocaleString()} KM</span>
          </div>
        )}
      </div>

      {/* Simple & Organized Private Chat Container */}
      <div className="rounded-2xl border border-zinc-800 bg-[#0d1017] text-white shadow-2xl overflow-hidden flex flex-col">
        {/* Recent Private Chats & Room Listeners Strip (with Profile Picture + Last Chat Preview) */}
        {availablePeers.length > 0 && (
          <div className="px-3.5 py-2.5 bg-zinc-950/80 border-b border-zinc-800/90 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-bold text-zinc-400">
              <span className="inline-flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-amber-400" />
                <span>Private Chats ({availablePeers.length})</span>
              </span>
              <span className="text-[10px] text-zinc-500">Tap a person to open chat</span>
            </div>
            <div className="flex items-center gap-2 kfx-carousel-scroll pb-1">
              {availablePeers.map((p) => {
                const isSelected = activePeer?.userId === p.userId;
                return (
                  <button
                    key={p.userId}
                    type="button"
                    onClick={() =>
                      setPrivateChatPeer({
                        userId: p.userId,
                        userName: p.userName,
                        clientId: p.clientId,
                        avatarUrl: p.avatarUrl,
                        roomId: 'global',
                      })
                    }
                    className={`flex items-center gap-2.5 px-2.5 py-2 rounded-xl border text-left shrink-0 transition cursor-pointer min-w-[175px] max-w-[220px] ${
                      isSelected
                        ? 'bg-amber-500/15 border-amber-400 text-white'
                        : 'bg-zinc-900/80 border-zinc-800 text-zinc-200 hover:border-zinc-700'
                    }`}
                  >
                    <div className="relative shrink-0">
                      <ResilientImage
                        src={p.avatarUrl}
                        kind="avatar"
                        alt={p.userName}
                        className="w-9 h-9 rounded-full object-cover border border-zinc-700 bg-zinc-800"
                      />
                      <span
                        className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-zinc-950 ${
                          p.online ? 'bg-emerald-400' : 'bg-zinc-500'
                        }`}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold truncate">{p.userName}</div>
                      <div className="text-[11px] text-zinc-400 truncate">
                        {p.lastMessagePreview || (p.online ? 'Online now' : 'Start private chat')}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Active Partner Top Header: Profile Picture + Name + Last Chat Status + Call/Gift Buttons */}
        {activePeer ? (
          <div className="px-4 py-3.5 bg-zinc-900/90 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative shrink-0">
                <ResilientImage
                  src={activePeer.avatarUrl}
                  kind="avatar"
                  alt={activePeer.userName}
                  className="w-12 h-12 rounded-full object-cover border-2 border-amber-400/60 bg-zinc-800"
                />
                <span
                  className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-zinc-900 ${
                    activePeer.online ? 'bg-emerald-400' : 'bg-zinc-500'
                  }`}
                />
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="text-sm sm:text-base font-extrabold text-white truncate">
                    {activePeer.userName}
                  </h1>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      activePeer.online
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : 'bg-zinc-800 text-zinc-400'
                    }`}
                  >
                    {activePeer.online ? 'Online' : 'Offline'}
                  </span>
                </div>
                <p className="text-xs text-zinc-400 truncate max-w-[260px] sm:max-w-sm">
                  {activePeer.lastMessagePreview
                    ? `Last chat: ${activePeer.lastMessagePreview}`
                    : 'Private 1-on-1 conversation'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  void startPrivateSyncCall(
                    activePeer.userId,
                    activePeer.userName,
                    'voice',
                    activePeer.clientId
                  )
                }
                disabled={privateCallSession.status !== 'idle'}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-45 border border-emerald-500/35 text-xs font-bold text-emerald-300 transition cursor-pointer"
                title="Voice Call"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>Voice</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  void startPrivateSyncCall(
                    activePeer.userId,
                    activePeer.userName,
                    'video',
                    activePeer.clientId
                  )
                }
                disabled={privateCallSession.status !== 'idle'}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 disabled:opacity-45 border border-sky-500/35 text-xs font-bold text-sky-300 transition cursor-pointer"
                title="Video Call"
              >
                <Video className="w-3.5 h-3.5" />
                <span>Video</span>
              </button>

              <button
                type="button"
                onClick={() => setShowGiftPanel((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                  showGiftPanel
                    ? 'bg-amber-500 text-zinc-950 border-amber-400'
                    : 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border-amber-500/35'
                }`}
              >
                <Gift className="w-3.5 h-3.5" />
                <span>Gift KM</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="p-8 text-center border-b border-zinc-800">
            <Users className="w-10 h-10 text-amber-400 mx-auto mb-2 opacity-80" />
            <h2 className="text-base font-bold text-white">No Private Chat Selected</h2>
            <p className="text-xs text-zinc-400 mt-1 max-w-md mx-auto">
              Select any online member or creator above, or visit a creator&apos;s Live Broadcast profile to start 1-on-1 chatting, voice/video calling, or gifting KM Coins.
            </p>
            <button
              type="button"
              onClick={() => setActivePage(ActivePageView.LIVE_BROADCAST)}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-bold transition cursor-pointer"
            >
              <Radio className="w-4 h-4" />
              <span>Explore Live Broadcasts</span>
            </button>
          </div>
        )}

        {/* Collapsible KM Coin Gifting Bar */}
        {activePeer && showGiftPanel && (
          <div className="px-4 py-3 bg-amber-500/10 border-b border-amber-500/25 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-amber-300">
                Gift KM to {activePeer.userName}:
              </span>
              {[10, 50, 100, 500].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setGiftCoinsAmount(String(preset))}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition cursor-pointer ${
                    Number(giftCoinsAmount) === preset
                      ? 'bg-amber-500 text-zinc-950 border-amber-400'
                      : 'bg-zinc-900 text-amber-200 border-amber-500/30 hover:bg-amber-500/20'
                  }`}
                >
                  {preset} KM
                </button>
              ))}
              <input
                type="number"
                min={1}
                value={giftCoinsAmount}
                onChange={(e) => setGiftCoinsAmount(e.target.value)}
                className="w-20 px-2.5 py-1 rounded-lg bg-zinc-950 border border-amber-500/35 text-xs font-semibold text-white focus:outline-none focus:border-amber-400"
                placeholder="Coins"
              />
              <span className="text-[11px] text-amber-200/80">
                ({formatNairaFromCoins(Math.max(0, Number(giftCoinsAmount) || 0), coinEconomy.nairaPerCoin)})
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleGiftCoins()}
                disabled={sendingGift}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 text-xs font-bold transition cursor-pointer"
              >
                <Coins className="w-3.5 h-3.5" />
                <span>{sendingGift ? 'Sending...' : 'Send Gift'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowGiftPanel(false)}
                className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-zinc-300 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}

        {/* 1-on-1 Voice & Video Call Stage (Bidirectional Camera + Audio) */}
        {privateCallSession.status !== 'idle' && (
          <div className="p-3.5 sm:p-4 bg-zinc-950 border-b border-zinc-800">
            {privateCallSession.status === 'incoming' && (
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-emerald-500/20 flex items-center justify-center text-emerald-300 animate-pulse">
                    <PhoneIncoming className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-white">
                      Incoming {privateCallSession.mode === 'video' ? 'Video' : 'Voice'} Call
                    </p>
                    <p className="text-xs text-emerald-300">
                      {privateCallSession.peerName} is calling you...
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void acceptPrivateSyncCall()}
                    className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-bold transition cursor-pointer"
                  >
                    Answer
                  </button>
                  <button
                    type="button"
                    onClick={declinePrivateSyncCall}
                    className="px-4 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300 text-xs font-bold transition cursor-pointer"
                  >
                    Decline
                  </button>
                </div>
              </div>
            )}

            {privateCallSession.status === 'outgoing' && (
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-sky-500/10 border border-sky-500/30">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-sky-500/20 flex items-center justify-center text-sky-300 animate-pulse">
                    <Phone className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-white">
                      Calling {privateCallSession.peerName}...
                    </p>
                    <p className="text-xs text-sky-300">
                      {privateCallSession.mode === 'video' ? 'Video' : 'Voice'} call ringing
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={endPrivateSyncCall}
                  className="px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold transition cursor-pointer"
                >
                  End
                </button>
              </div>
            )}

            {privateCallSession.status === 'active' && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Remote Partner Feed (Always mounted when stream exists so video frames render immediately) */}
                  <div className="relative h-56 sm:h-64 rounded-2xl overflow-hidden bg-zinc-900 border border-zinc-800 flex items-center justify-center">
                    {remotePrivateStream && (
                      <StreamVideoTile
                        stream={remotePrivateStream}
                        muted={false}
                        className={`w-full h-full object-cover ${
                          remoteHasLiveVideo ? 'opacity-100' : 'opacity-0 pointer-events-none absolute inset-0'
                        }`}
                      />
                    )}
                    {!remoteHasLiveVideo && (
                      <div className="text-center z-10 px-3">
                        <ResilientImage
                          src={peerCallAvatar}
                          kind="avatar"
                          alt={privateCallSession.peerName}
                          className="w-16 h-16 rounded-full object-cover border-2 border-amber-400/50 mx-auto mb-2 bg-zinc-800"
                        />
                        <p className="text-sm font-bold text-white">{privateCallSession.peerName}</p>
                        <p className="text-xs text-emerald-400 flex items-center justify-center gap-1 mt-0.5">
                          <Volume2 className="w-3.5 h-3.5 animate-pulse" />
                          <span>Connected Live</span>
                        </p>
                      </div>
                    )}
                    <span className="absolute bottom-2.5 left-2.5 z-20 px-2.5 py-1 rounded-lg bg-black/75 text-[11px] font-semibold text-white">
                      {privateCallSession.peerName}
                    </span>
                  </div>

                  {/* Local Self Feed */}
                  <div className="relative h-56 sm:h-64 rounded-2xl overflow-hidden bg-zinc-900 border border-zinc-800 flex items-center justify-center">
                    {localPrivateStream && (
                      <StreamVideoTile
                        stream={localPrivateStream}
                        muted
                        mirror
                        className={`w-full h-full object-cover ${
                          localHasLiveVideo ? 'opacity-100' : 'opacity-0 pointer-events-none absolute inset-0'
                        }`}
                      />
                    )}
                    {!localHasLiveVideo && (
                      <div className="text-center z-10 px-3">
                        <ResilientImage
                          src={currentProfile?.avatarUrl}
                          kind="avatar"
                          alt="You"
                          className="w-16 h-16 rounded-full object-cover border-2 border-zinc-700 mx-auto mb-2 bg-zinc-800"
                        />
                        <p className="text-sm font-bold text-white">You</p>
                        <p className="text-xs text-zinc-400 mt-0.5">
                          {privateMicMuted ? 'Mic Muted' : 'Voice Active'}
                        </p>
                      </div>
                    )}
                    <span className="absolute bottom-2.5 left-2.5 z-20 px-2.5 py-1 rounded-lg bg-black/75 text-[11px] font-semibold text-white">
                      You {privateMicMuted ? '• Muted' : ''}
                    </span>
                  </div>
                </div>

                {/* Simple Call Controls */}
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={togglePrivateCallMic}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      privateMicMuted
                        ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                        : 'bg-zinc-900 text-white border-zinc-700 hover:bg-zinc-800'
                    }`}
                  >
                    {privateMicMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                    <span>{privateMicMuted ? 'Unmute' : 'Mute'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void togglePrivateCallCamera()}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      privateCameraOff
                        ? 'bg-zinc-900 text-zinc-300 border-zinc-700 hover:bg-zinc-800'
                        : 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                    }`}
                  >
                    {privateCameraOff ? (
                      <VideoOff className="w-4 h-4" />
                    ) : (
                      <Video className="w-4 h-4" />
                    )}
                    <span>{privateCameraOff ? 'Camera On' : 'Camera Off'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={endPrivateSyncCall}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold transition cursor-pointer"
                  >
                    <PhoneOff className="w-4 h-4" />
                    <span>End Call</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Clean 1-on-1 Messages Timeline */}
        <div
          ref={messagesContainerRef}
          className="p-4 sm:p-5 overflow-y-auto space-y-3 min-h-[42vh] max-h-[54vh] bg-[#0b0e14]"
        >
          {activePeer && threadMessages.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <ResilientImage
                src={activePeer.avatarUrl}
                kind="avatar"
                alt={activePeer.userName}
                className="w-14 h-14 rounded-full object-cover border border-amber-400/50 mx-auto bg-zinc-800"
              />
              <p className="text-sm font-bold text-zinc-200">
                Say hello to {activePeer.userName}
              </p>
              <p className="text-xs text-zinc-500 max-w-xs mx-auto">
                Send a message, voice note, or gift KM Coins privately.
              </p>
            </div>
          ) : (
            threadMessages.map((msg) => {
              const isMine = msg.fromUserId === currentProfile?.uid;
              const isGift = Boolean(msg.giftCoins && msg.giftCoins > 0);
              const timeStr = new Date(msg.createdAtMs || Date.now()).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              });

              return (
                <div
                  key={msg.id}
                  className={`flex items-end gap-2 ${isMine ? 'justify-end' : 'justify-start'}`}
                >
                  {!isMine && activePeer && (
                    <ResilientImage
                      src={activePeer.avatarUrl}
                      kind="avatar"
                      alt={activePeer.userName}
                      className="w-7 h-7 rounded-full object-cover border border-zinc-700 bg-zinc-800 shrink-0 mb-0.5"
                    />
                  )}

                  <div
                    className={`max-w-[82%] sm:max-w-[68%] rounded-2xl px-3.5 py-2.5 border ${
                      isGift
                        ? 'bg-amber-500/15 border-amber-400/40 text-amber-100'
                        : isMine
                        ? 'bg-amber-500 text-zinc-950 border-amber-400'
                        : 'bg-zinc-900 text-zinc-100 border-zinc-800'
                    }`}
                  >
                    {isGift && (
                      <div className="flex items-center gap-2 py-0.5">
                        <Gift className="w-4 h-4 text-amber-400 shrink-0" />
                        <span className="text-xs sm:text-sm font-bold text-amber-200">
                          {msg.body}
                        </span>
                      </div>
                    )}

                    {msg.voiceNoteUrl ? (
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1.5 text-xs font-semibold">
                          <Mic className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            Voice Note{' '}
                            {msg.voiceNoteDurationSec ? `(${msg.voiceNoteDurationSec}s)` : ''}
                          </span>
                        </div>
                        <audio
                          controls
                          preload="metadata"
                          src={msg.voiceNoteUrl}
                          className="h-9 w-52 sm:w-64 max-w-full rounded-lg"
                        />
                      </div>
                    ) : (
                      !isGift && (
                        <p className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap break-words">
                          {msg.body}
                        </p>
                      )
                    )}

                    <div
                      className={`text-[10px] mt-1 text-right ${
                        isGift
                          ? 'text-amber-200/70'
                          : isMine
                          ? 'text-zinc-900/75 font-semibold'
                          : 'text-zinc-500'
                      }`}
                    >
                      {timeStr}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Clean Bottom Message & Voice Note Composer */}
        {activePeer && (
          <div className="p-3 bg-zinc-950 border-t border-zinc-800">
            {isRecordingVoice ? (
              <div className="flex items-center justify-between gap-2.5 px-3.5 py-2 rounded-xl bg-rose-500/15 border border-rose-500/35">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping" />
                  <span className="text-xs sm:text-sm font-bold text-rose-200">
                    Recording • {formatRecordClock(recordingSeconds)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={cancelVoiceNote}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-zinc-200 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Cancel</span>
                  </button>
                  <button
                    type="button"
                    onClick={finishAndSendVoiceNote}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-bold cursor-pointer"
                  >
                    <Square className="w-3 h-3 fill-current" />
                    <span>Send Voice</span>
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSendText} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void startRecordingVoiceNote()}
                  disabled={uploadingVoiceNote}
                  className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-zinc-900 hover:bg-amber-500/20 border border-zinc-800 hover:border-amber-500/40 text-amber-300 transition shrink-0 cursor-pointer"
                  title="Record Voice Note"
                >
                  <Mic className={`w-4 h-4 ${uploadingVoiceNote ? 'animate-pulse' : ''}`} />
                </button>

                <input
                  type="text"
                  value={chatDraft}
                  onChange={(e) => setChatDraft(e.target.value)}
                  placeholder={
                    uploadingVoiceNote
                      ? 'Sending voice note...'
                      : `Write a message to ${activePeer.userName}...`
                  }
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs sm:text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-amber-400"
                />

                <button
                  type="submit"
                  disabled={!chatDraft.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-zinc-950 text-xs sm:text-sm font-bold transition shrink-0 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">Send</span>
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
