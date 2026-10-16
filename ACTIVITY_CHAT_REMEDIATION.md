# HausPro Activity and Messaging remediation report

## What was achieved

### Activity tab
- Fixed the root cause of the empty Activity screen: `mobile/app/(tabs-client)/activity.js` called `API.activity.feed()`, but the legacy wrapper exposed only `API.activity.list()`. The optional call silently returned an empty array even when the API had activity.
- The feed now combines the authenticated user's `AuditEvent` records and legacy `Activity` records, normalizes them into one timeline contract, sorts newest-first, maps message events, and collapses near-identical duplicates.
- Removed the Activity screen debug log and hardened invalid timestamp handling.
- Chat sends now write privacy-minimized `CHAT_MESSAGE_SENT` / `CHAT_MESSAGE_RECEIVED` audit events for the sender and recipient, so messaging activity can appear in each user's own Activity feed without storing message bodies in the audit metadata.

### Chat access and lifecycle
- Chat creation now requires the accepted quote's actual client/pro pair, validates both database roles, and rejects open-job, cancelled, completed, or disputed states. A merely submitted/rejected quote is not enough.
- Chat creation is idempotent for the same job/participant pair and uses a serializable transaction to reduce duplicate conversations under concurrent requests.
- The chat list now returns counterpart display names, job title/status, latest message, unread count, and whether sending is allowed. Unread counts are aggregated rather than issuing one count query per chat.
- Added a chat-detail endpoint for counterpart/job metadata. Message history returns a consistent `{ items, canSend, closedReason, nextCursor? }` shape, and validates chat membership and message cursors.
- The server checks job/dispute state before sending and rechecks inside a serializable transaction. Messages are rejected while a dispute is open and once a job is closed; client-side hiding is not the only enforcement.
- When a job becomes completed through client confirmation, auto-confirmation, or provider-confirmed payout settlement, its chat rows are deleted in the same transaction. Message and participant rows cascade with the chat. Cancelled chats are hidden and sending is blocked, but they are not currently deleted.
- The chat UI now opens/creates the conversation from an accepted job, displays the counterpart/job title, polls for incoming messages and state changes, shows unread counts/previews, hides the composer during disputes/closure, and shows send/load errors.
- Notification taps now mark the notification read and navigate to its chat when it contains a `chatId`.

## What remains missing or needs verification

- The full API and mobile builds, Prisma client validation/generation, Jest suite, device builds, and database-backed flows were **not run** in this environment because dependencies are not installed and registry installation was unavailable. Syntax transpilation is not a typecheck.
- There is no websocket/realtime transport yet; message and dispute state refresh through polling (5 seconds on a chat, 10 seconds on the chat list). Consider a supported realtime gateway when infrastructure is ready.
- The mobile chat screen does not yet expose older-message cursor pagination, even though the API supports `before`/`nextCursor`; it currently loads the latest page.
- Chat list is capped at 100 with no UI pagination. Notifications have a server cursor but the current notifications screen does not yet expose next-page loading.
- Deleting completed chats also deletes their messages. This matches the requested product behavior, but it conflicts with retaining evidence for later disputes, legal holds, safety investigations, or support cases. Product/legal must approve the retention policy before production; a safer alternative is soft-close plus controlled retention, but that would not be literal deletion.
- Job status is marked `COMPLETED` at client confirmation in the current domain model, before provider payout settlement. The chat deletion follows that current status transition. If the business defines completion as payout settlement instead, the job lifecycle should be changed consistently before release.
- A race between opening a dispute and sending a message is reduced with serializable message-send transactions, but the dispute-opening transaction should also be concurrency-tested against message sends in PostgreSQL.
- Legacy chats that were created for an unaccepted quote are not automatically deleted/migrated. The API now prevents new sends unless the job state is writable, but a one-time data audit should identify malformed legacy chat pairs.
- Add end-to-end tests for client/pro authorization, accepted-quote-only creation, duplicate concurrent creation, dispute-open while a send is in flight, completion deletion, unread counts, activity visibility for both participants, and notification deep links.

## Files changed in this pass

- `api/src/activity/activity.service.ts`
- `api/src/activity/activity.map.ts`
- `api/src/chat/chat.service.ts`
- `api/src/chat/chat.controller.ts`
- `api/src/chat/chat.service.spec.ts` (new)
- `api/src/escrow/escrow.service.ts`
- `api/src/payments/payout.service.ts`
- `mobile/app/(tabs-client)/activity.js`
- `mobile/app/chats/index.tsx`
- `mobile/app/chats/[id].tsx`
- `mobile/app/job/[id]/index.js`
- `mobile/app/job/proof-submitted.js`
- `mobile/app/notifications/index.tsx`
- `mobile/src/core/api/client.ts`
- `mobile/src/lib/api.js`
