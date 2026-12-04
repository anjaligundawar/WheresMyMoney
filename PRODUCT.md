# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack
Vite + React + TypeScript + Tailwind + vite-plugin-pwa. No backend: data lives in the browser's localStorage on the phone, with Backup/Restore to a JSON file.


## Users
One user, on their phone. Opens the app right after paying, to type in what they spent.


## Product Purpose
Notice spending by recording it by hand. Every entry is typed: amount, where it went, how it was paid, a category. The friction of typing is deliberate; everything around it should be as fast as possible.


## Positioning
Forked from a friend's Gmail/HDFC-email tracker. This version reads no email and has no account or server.


## Operating Context
- Every entry is manual and confirmed on save (no pending/sorting queue).
- Add flow: amount → where (past places one tap) → UPI / Card / Cash → category ticket saves.
- After saving, a toast shows the amount and today's total spent.
- One-handed use; primary controls in the bottom half.


## Capabilities and Constraints
- Money is integer paise; displayed as Indian rupees with Indian digit grouping (₹1,00,000.00).
- All times shown in Asia/Kolkata.
- English UI. Dark mode only.
- No sign-in. Data is per device; Backup/Restore moves it.
- Screens: Today (home), Add, Budget, Who owes me, Transactions.

## Evidence on Hand
No data yet; starts empty.


## Product Principles
1. Typing the amount is the point; everything after it is as few taps as possible.
2. Amounts are the hero; everything else supports reading them.
3. Never lose data: backups are one tap, restore asks twice.
4. One-handed first: reach decides placement.
5. No AI slop: deliberate, specific choices over templated defaults.

## Accessibility & Inclusion
WCAG AA contrast, 44pt+ tap targets, respects reduced motion. No extra needs.
