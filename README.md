# My Money

A personal money tracker where **you type in every expense yourself**: how much, where it went, how you paid, and a category.
Typing it is the point: you notice what you spend.

Started from a friend's FinanceTracker app (which read HDFC alert emails from Gmail). This copy has **no Gmail reading,
no server and no sign-in**. Everything is saved on your phone, in the app's own storage.

## Screens

- **Today** (home): spent today, what's left of today's budget, today's entries, and a big **Add what you spent** button.
  **Money in** (top right) records money you received.
- **Add**: type the amount → where it went (past places are one tap) → UPI / Card / Cash → tap a category to save.
  After saving it tells you what today now adds up to.
- **Budget**: monthly budget, category limits, subscriptions, projection.
- **Who owes me**: splits and money you lent.
- **Transactions**: every entry by month, search, edit; **Back up / Restore** at the bottom.

## Your data

Saved only on this device (browser `localStorage`). It survives closing the app, but is lost if you delete the app or
clear Safari/Chrome website data. Use **Transactions → Back up** now and then and keep the file somewhere safe;
**Restore** brings it back (and replaces what's there).

On iPhone, the home-screen app and Safari keep **separate** storage. Add it to the home screen first and only use it from there.

## Run it on your computer

```
cd web
npm install
npm run dev        # open the printed http://localhost:5173 link
npx vitest run     # tests
npm run build      # production files in web/dist
```

To use it on your phone it has to be hosted on an https address (e.g. Vercel, Netlify or GitHub Pages: all free).
Then open it in Safari → Share → Add to Home Screen.
