import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, Eye, Flag, Lock, RefreshCw, Shield, Users, Video, X } from 'lucide-react';
import { getFirebaseAuthHeaders } from '../firebase';
import { resolveApiUrl } from '../utils/apiUrl';

type AdminLiveRoom = {
  id: string;
  title: string;
  artistId: string;
  artistName: string;
  visibility: 'public' | 'private';
  status: string;
  viewerCount: number;
  startedAtMs: number;
  lastHeartbeatMs: number;
  connectionHealth: 'healthy' | 'degraded' | 'stale';
  totalGiftsCoins: number;
  totalLikes: number;
};

type AdminLiveRoomDetail = {
  room: AdminLiveRoom & { mutedUserIds: string[]; blockedUserIds: string[] };
  comments: Array<Record<string, any>>;
  viewers: Array<Record<string, any>>;
  guests: Array<Record<string, any>>;
  invites: Array<Record<string, any>>;
  auditHistory: Array<Record<string, any>>;
};

async function adminLiveRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const authHeaders = await getFirebaseAuthHeaders();
  const response = await fetch(resolveApiUrl(path), {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders,
      ...(init.headers || {}),
    },
    cache: 'no-store',
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body?.ok === false) {
    throw new Error(String(body?.error || 'Live Room administration request failed.'));
  }
  return body as T;
}

function formatElapsed(startedAtMs: number): string {
  if (!startedAtMs) return '—';
  const minutes = Math.max(0, Math.floor((Date.now() - startedAtMs) / 60_000));
  return minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

export const AdminLiveRoomManagementPanel: React.FC = () => {
  const [rooms, setRooms] = useState<AdminLiveRoom[]>([]);
  const [selected, setSelected] = useState<AdminLiveRoomDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [working, setWorking] = useState('');
  const [error, setError] = useState('');
  const [videoStatus, setVideoStatus] = useState('');
  const videoContainerRef = useRef<HTMLDivElement | null>(null);
  const liveKitRoomRef = useRef<any>(null);

  const stopInspectionVideo = useCallback(async () => {
    const room = liveKitRoomRef.current;
    liveKitRoomRef.current = null;
    if (room) await room.disconnect().catch(() => {});
    if (videoContainerRef.current) videoContainerRef.current.replaceChildren();
    setVideoStatus('');
  }, []);

  useEffect(() => () => {
    const room = liveKitRoomRef.current;
    liveKitRoomRef.current = null;
    if (room) void room.disconnect().catch(() => {});
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await adminLiveRequest<{ rooms: AdminLiveRoom[] }>('/api/admin/live/rooms');
      setRooms(Array.isArray(result.rooms) ? result.rooms : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load active Live Rooms.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const inspect = useCallback(async (roomId: string) => {
    setDetailLoading(true);
    setError('');
    await stopInspectionVideo();
    try {
      const result = await adminLiveRequest<AdminLiveRoomDetail>(`/api/admin/live/rooms/${encodeURIComponent(roomId)}`);
      setSelected(result);
      setVideoStatus('Requesting a read-only inspection connection…');
      try {
        const access = await adminLiveRequest<{ enabled: boolean; token?: string; url?: string; canPublish?: boolean }>(
          '/api/livekit/token',
          {
            method: 'POST',
            body: JSON.stringify({ broadcastId: roomId, participantName: 'Kamweflex Admin Inspector', intent: 'admin_inspect' }),
          }
        );
        if (!access.enabled || !access.token || !access.url) {
          setVideoStatus('LiveKit is not configured. Room records and moderation controls are available, but video preview is unavailable.');
        } else if (access.canPublish !== false) {
          throw new Error('The inspection connection was not read-only. Connection refused.');
        } else {
          const { Room, RoomEvent } = await import('livekit-client');
          const room = new Room({ adaptiveStream: true, dynacast: true });
          const attachTrack = (track: any) => {
            const elements = track.attach();
            const list = Array.isArray(elements) ? elements : [elements];
            list.forEach((element: HTMLElement) => {
              element.className = 'w-full max-h-[420px] rounded-xl object-contain bg-black';
              videoContainerRef.current?.appendChild(element);
            });
          };
          room.on(RoomEvent.TrackSubscribed, (track: any) => attachTrack(track));
          room.on(RoomEvent.TrackUnsubscribed, (track: any) => {
            track.detach().forEach((element: HTMLElement) => element.remove());
          });
          await room.connect(access.url, access.token);
          liveKitRoomRef.current = room;
          room.remoteParticipants.forEach((participant: any) => {
            participant.trackPublications.forEach((publication: any) => {
              if (publication.track) attachTrack(publication.track);
            });
          });
          setVideoStatus('Connected in read-only admin inspection mode.');
        }
      } catch (videoError) {
        setVideoStatus(videoError instanceof Error ? videoError.message : 'Video inspection connection is unavailable.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not inspect this Live Room.');
    } finally {
      setDetailLoading(false);
    }
  }, [stopInspectionVideo]);

  const moderate = useCallback(async (action: 'mute' | 'unmute' | 'block' | 'unblock' | 'end', targetUid = '') => {
    if (!selected) return;
    const label = action === 'end' ? 'end this broadcast' : `${action} this participant`;
    if (!window.confirm(`Are you sure you want to ${label}?`)) return;
    setWorking(`${action}:${targetUid}`);
    setError('');
    try {
      await adminLiveRequest(`/api/admin/live/rooms/${encodeURIComponent(selected.room.id)}/action`, {
        method: 'POST',
        body: JSON.stringify({ action, targetUid }),
      });
      await inspect(selected.room.id);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The Live Room action failed.');
    } finally {
      setWorking('');
    }
  }, [inspect, refresh, selected]);

  return (
    <section className="kf-surface rounded-3xl p-5 sm:p-6 border border-emerald-500/25 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-emerald-500 text-xs font-black uppercase tracking-wider">
            <Shield className="w-4 h-4" /> Admin Live Room Management
          </div>
          <h3 className="text-base font-extrabold mt-1">Public &amp; Private Live Sessions</h3>
          <p className="text-xs text-zinc-500 mt-1">
            Privileged room inspection, participant moderation and session control. Private-room access is logged.
          </p>
        </div>
        <button type="button" onClick={() => void refresh()} disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl px-3 py-2 bg-emerald-600/10 text-emerald-600 text-xs font-extrabold disabled:opacity-50">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {error && <p role="alert" className="rounded-xl bg-red-500/10 border border-red-500/20 p-3 text-xs text-red-500">{error}</p>}

      {loading ? (
        <p className="text-xs text-zinc-500">Loading active Live Rooms…</p>
      ) : rooms.length === 0 ? (
        <p className="text-xs text-zinc-500">No active Live Rooms were found.</p>
      ) : (
        <div className="grid gap-3">
          {rooms.map((room) => (
            <div key={room.id} className="rounded-2xl border border-zinc-200 dark:border-zinc-800 p-3 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-extrabold truncate">{room.title}</span>
                  <span className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[9px] font-black uppercase ${room.visibility === 'private' ? 'bg-amber-500/15 text-amber-600' : 'bg-emerald-500/15 text-emerald-600'}`}>
                    {room.visibility === 'private' ? <Lock className="w-3 h-3" /> : <Video className="w-3 h-3" />}
                    {room.visibility}
                  </span>
                  <span className={`rounded-md px-2 py-1 text-[9px] font-black uppercase ${room.connectionHealth === 'healthy' ? 'bg-emerald-500/15 text-emerald-600' : room.connectionHealth === 'degraded' ? 'bg-amber-500/15 text-amber-600' : 'bg-red-500/15 text-red-600'}`}>
                    {room.connectionHealth}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-500 mt-1">
                  {room.artistName} · {room.viewerCount} viewers · {formatElapsed(room.startedAtMs)} · 🪙 {room.totalGiftsCoins.toLocaleString()} · {room.totalLikes.toLocaleString()} likes
                </p>
              </div>
              <button type="button" onClick={() => void inspect(room.id)} disabled={detailLoading}
                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 bg-zinc-100 dark:bg-zinc-800 text-xs font-extrabold disabled:opacity-50">
                <Eye className="w-4 h-4" /> Inspect
              </button>
            </div>
          ))}
        </div>
      )}

      {selected && (
        <div className="rounded-2xl border border-emerald-500/25 bg-black/[0.02] dark:bg-white/[0.02] p-4 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-emerald-500 text-[10px] font-black uppercase"><Activity className="w-3.5 h-3.5" /> Audited inspection</div>
              <h4 className="font-extrabold text-sm mt-1 truncate">{selected.room.title}</h4>
              <p className="text-[11px] text-zinc-500">{selected.room.artistName} · {selected.room.visibility} room · {selected.room.viewerCount} reported viewers</p>
            </div>
            <button type="button" onClick={() => { setSelected(null); void stopInspectionVideo(); }} aria-label="Close inspection" className="p-2 rounded-lg bg-zinc-100 dark:bg-zinc-800"><X className="w-4 h-4" /></button>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h5 className="text-xs font-extrabold">Live video inspection</h5>
              <span className="text-[10px] text-zinc-500">Read-only · audited</span>
            </div>
            <div ref={videoContainerRef} className="min-h-24 rounded-xl bg-black flex flex-col gap-2 overflow-hidden" />
            {videoStatus && <p className="text-[10px] text-zinc-500">{videoStatus}</p>}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
            <div className="rounded-xl bg-zinc-100 dark:bg-zinc-900 p-2"><Users className="w-4 h-4 mx-auto mb-1 text-emerald-500" /><strong className="text-sm">{selected.viewers.length}</strong><p className="text-[9px] text-zinc-500">Viewers</p></div>
            <div className="rounded-xl bg-zinc-100 dark:bg-zinc-900 p-2"><Video className="w-4 h-4 mx-auto mb-1 text-emerald-500" /><strong className="text-sm">{selected.guests.length}</strong><p className="text-[9px] text-zinc-500">Stage guests</p></div>
            <div className="rounded-xl bg-zinc-100 dark:bg-zinc-900 p-2"><Flag className="w-4 h-4 mx-auto mb-1 text-emerald-500" /><strong className="text-sm">{selected.comments.length}</strong><p className="text-[9px] text-zinc-500">Recent comments</p></div>
            <div className="rounded-xl bg-zinc-100 dark:bg-zinc-900 p-2"><Lock className="w-4 h-4 mx-auto mb-1 text-emerald-500" /><strong className="text-sm">{selected.invites.length}</strong><p className="text-[9px] text-zinc-500">Invitations</p></div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={Boolean(working)} onClick={() => void moderate('end')}
              className="rounded-xl px-3 py-2 bg-red-600 text-white text-xs font-extrabold disabled:opacity-50">
              End broadcast
            </button>
            <button type="button" disabled={Boolean(working)} onClick={() => void inspect(selected.room.id)}
              className="rounded-xl px-3 py-2 bg-zinc-100 dark:bg-zinc-800 text-xs font-extrabold disabled:opacity-50">
              Refresh inspection
            </button>
          </div>

          <div className="space-y-2">
            <h5 className="text-xs font-extrabold">Participants</h5>
            {selected.viewers.length === 0 && selected.guests.length === 0 ? <p className="text-[11px] text-zinc-500">No participant records are currently available.</p> : (
              [...selected.viewers.map((v) => ({ ...v, _kind: 'viewer' })), ...selected.guests.map((v) => ({ ...v, _kind: 'stage guest' }))].map((rawPerson, index) => {
                const person = rawPerson as Record<string, any> & { _kind: string };
                const uid = String(person.uid || person.userId || '');
                const name = String(person.displayName || person.userName || uid || 'Participant');
                const muted = selected.room.mutedUserIds.includes(uid);
                const blocked = selected.room.blockedUserIds.includes(uid);
                if (!uid) return null;
                return <div key={`${uid}:${person._kind}:${index}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 px-3 py-2">
                  <div className="min-w-0"><strong className="text-xs">{name}</strong><p className="text-[10px] text-zinc-500">{person._kind} · {String(person.status || 'connected')}</p></div>
                  <div className="flex gap-1.5">
                    <button type="button" disabled={Boolean(working)} onClick={() => void moderate(muted ? 'unmute' : 'mute', uid)} className="rounded-lg px-2 py-1 bg-amber-500/15 text-amber-600 text-[10px] font-bold">{muted ? 'Unmute' : 'Mute'}</button>
                    <button type="button" disabled={Boolean(working)} onClick={() => void moderate(blocked ? 'unblock' : 'block', uid)} className="rounded-lg px-2 py-1 bg-red-500/10 text-red-600 text-[10px] font-bold">{blocked ? 'Unblock' : 'Block'}</button>
                  </div>
                </div>;
              })
            )}
          </div>

          <div className="space-y-2">
            <h5 className="text-xs font-extrabold">Recent comments</h5>
            {selected.comments.slice(-10).reverse().map((comment, index) => (
              <div key={String(comment.id || index)} className="rounded-xl bg-zinc-100 dark:bg-zinc-900 px-3 py-2">
                <p className="text-[10px] font-bold">{String(comment.senderName || comment.displayName || 'User')}</p>
                <p className="text-[11px] text-zinc-600 dark:text-zinc-300 break-words">{String(comment.body || comment.text || '')}</p>
              </div>
            ))}
            {selected.comments.length === 0 && <p className="text-[11px] text-zinc-500">No comments available.</p>}
          </div>

          {selected.invites.length > 0 && (
            <div className="space-y-1.5">
              <h5 className="text-xs font-extrabold">Private invitations and access status</h5>
              {selected.invites.map((invite, index) => <p key={String(invite.id || index)} className="text-[11px] text-zinc-500">{String(invite.inviteeUid || invite.id || 'Invitee')} · {String(invite.status || 'unknown')}</p>)}
            </div>
          )}

          <div className="space-y-1.5">
            <h5 className="text-xs font-extrabold">Admin moderation and inspection history</h5>
            {selected.auditHistory.slice(-20).reverse().map((entry, index) => (
              <div key={String(entry.id || index)} className="rounded-xl bg-zinc-100 dark:bg-zinc-900 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold">{String(entry.action || 'admin action').replaceAll('_', ' ')}</span>
                <span className="text-[10px] text-zinc-500">{String(entry.adminUid || 'Admin')} · {String(entry.targetUid || 'room')}</span>
                <span className="text-[10px] text-zinc-500">{entry.createdAt ? new Date(String(entry.createdAt)).toLocaleString() : 'Time unavailable'}</span>
              </div>
            ))}
            {selected.auditHistory.length === 0 && <p className="text-[11px] text-zinc-500">No previous moderation actions recorded for this room.</p>}
          </div>
        </div>
      )}
    </section>
  );
};
