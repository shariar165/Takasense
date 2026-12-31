# TakaSense

A money book for Bangladesh that sets aside bills, bazar and Eid savings first, then shows what is safe to spend until payday. Bangla and English. Works offline.

## Run it
Double-click `start.cmd`, or run `node serve.mjs` and open http://localhost:5180. Needs Node.js, no packages.

- `/` is the website
- `/app/` is the app. It starts empty and keeps records in this browser
- `/app/?demo` is the app with made-up records, kept apart from real ones

## Put it on a phone
Offline use and installing need an https address. Upload this folder to any static host (no build step), then open it on the phone and choose Add to Home screen.
Before every release run `npm run stamp`, or people who already installed it keep the old files.

## How the number is worked out
Safe to spend = money in spending accounts − unpaid bills and installments due before payday − everyday budget not yet used − money set aside for bigger costs − goal money kept in those accounts − emergency minimum

- It covers the days up to the next payday. Pay that arrives up to 7 days early starts the next cycle, so next month's rent is not missed.
- Spending inside an everyday budget does not change the number, because that money was already set aside. Unplanned spending lowers it.
- Expected income is never counted before it arrives.
- A loan installment cut from salary lowers the loan once and is not counted again as spending.

All of this is in `app/engine.js`, with tests in `tests/`. Run `npm test`.

## Files
`app/engine.js` sums · `app/store.js` storage and encryption · `app/app.js` screens · `app/words.js` Bangla and English · `app/sample.js` made-up records · `sw.js` offline copy

## Not built yet
Cloud sync and accounts, reminders when the app is closed, a Play Store build, live market prices, AI. The SMS reader has only been tried on example messages, so test it on real bKash, Nagad and Rocket texts.

Font: Anek Bangla, SIL Open Font License (`fonts/OFL.txt`).
