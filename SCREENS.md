# Screen Inventory

## Auth / onboarding
- Welcome
- Login
- Register
- Forgot password
- Role selection
- Verification gate
- ID upload
- Phone OTP
- Pro skills
- Selfie/liveness
- Verification review

## Client
- Home
- Jobs
- Activity
- Profile
- Post job
- Job details
- Quotes
- Checkout
- Completion confirmation
- Proof upload
- Dispute
- Settings
- Offline queue
- Notifications (enterprise addition)
- Search (enterprise addition)
- Chat list/detail (enterprise addition)

## Pro
- Jobs board
- My bids
- Earnings
- Bank account
- Job details
- Quote/bid submission foundation
- Verification
- Chat list/detail (enterprise addition)

## Admin
- Dashboard (enterprise addition)
- Users (enterprise addition)
- Verifications (enterprise addition)
- Jobs/reports API foundation

## Navigation architecture
Expo Router remains the routing layer. Role resolution remains server-authoritative and must never be trusted from navigation parameters alone.

## Enterprise screens added in the follow-up pass
- Support centre and ticket list (`/support`)
- Create support ticket (`/support/new`)
- Support conversation/reply (`/support/:id`)
- Notification delivery preferences (`/settings/notifications`)
- Privacy & security (`/settings/security`)
- Sign-out confirmation (`/settings/sign-out`)
- Payment guidance and professional payout-account shortcut (`/settings/payments`)
- Account deletion request guidance (`/settings/delete-account`)
- Admin support queue (`/admin/support`)
- Admin dispute review transition (`/admin/reports`, open → under review only)

## Enterprise-priority screens added
- `/admin/ledger`: append-only payment journal, optional job filter and debit/credit reconciliation by currency.
- `/settings/sessions`: list active refresh-token sessions and revoke a session family; linked from Privacy & Security.
- Admin verification queue now renders short-lived signed verification document previews when assets exist.

- Job detail: client cancellation is available only for open/accepted jobs before payment starts; funded or processing payments must use the payment/dispute workflow.
