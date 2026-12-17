# Integrated Live Room repair plan

This work is based on the current Live Room change stack (PR #61 -> PR #63 -> PR #64) and must remain isolated from production until validated.

## Required behavior

- Public rooms only: public live sessions appear in For You, Following, Popular, and Recent discovery as appropriate; public joining must work from web and Android.
- Private rooms: invitation creation, delivery, accept/decline, revocation, join, reconnect, and direct-link attempts must be authorized server-side. Only the host and accepted invitees may join.
- Admin inspection: authorized admins may inspect active public and private sessions only through an explicit privileged endpoint. Every private-room inspection and moderation action must be recorded in an audit trail. Admin inspection must not silently grant publishing rights or bypass ordinary private-room access.
- Admin management: list active sessions, inspect viewer/guest state, connection health and recent events, review comments/reports, mute/block/remove participants, inspect invitation history, and end sessions.
- Resilient connections: support host, audience, guest/stage, and invited participant paths; heartbeat/reconnect after transport loss or network changes; keep viewer and event updates idempotent across multiple client connections.

## Audit findings at the PR #64 head

- The Live Room admin dashboard already has an active-broadcast summary, a basic active-room list with force-end, and report review. It does not yet provide the requested detailed session inspection, private invitation history, connection-health view, or full participant/comment moderation console.
- The Firestore parent-read rule intentionally allows private broadcast reads only for the host or accepted invitees. Do not broaden this rule to all admins or make private rooms discoverable in a public query.
- The LiveKit token endpoint currently derives publishing permission from host/stage/admin role but does not visibly enforce private-room invitation authorization before issuing the token. This needs to be corrected before private-room access can be considered secure.
- The join-stream endpoint registers viewers after checking active status and blocked users, but the inspected code does not visibly enforce private-room invitation authorization before registration.
- The session model and REST normalization need a consistent public/private visibility field so public discovery can filter safely without mixing private sessions into a public feed.
- The backend already has viewer deduplication by user ID with multiple client IDs, stale-viewer pruning, HTTP signal mailboxes, broadcast-wide event queues, heartbeat expiry, and host/room moderation primitives. Extend and test these rather than replacing them.

## Implementation sequence

1. Add explicit visibility to the shared web/Android session models and normalize legacy sessions to public only where existing product behavior requires it.
2. Enforce private access in every join, viewer-heartbeat, signaling, and LiveKit-token path; test direct-ID and reconnect attempts.
3. Keep public discovery on a public-only query/path. Give admins a separate privileged session-inspection endpoint rather than changing ordinary Firestore private-read rules.
4. Add audited admin inspection and moderation APIs, including private invitation/access history and connection-health snapshots.
5. Extend the existing Admin Dashboard with an integrated Live Room Management section using existing KamweFlex styling.
6. Bring Android behavior into parity without changing package identity, signing compatibility, Firebase configuration, or unrelated app features.
7. Run Firestore rules tests, Worker/backend tests, web type/build tests, Android unit/build checks, and manual public/private multi-device tests before merge or deployment.

## Safety gates

- No direct changes to main; no production Firebase Hosting or Worker deployment from this branch.
- Do not expose private room metadata or invite lists in public feeds.
- Do not give an admin inspection token publish permissions unless a separate, explicitly authorized action requires it.
- Preserve current camera, stage, tap/like, comment, gift, battle, and existing admin functionality.
- Build a release APK only after code checks pass; verify that its package and signing certificate allow installation over the currently installed KamweFlex app.
