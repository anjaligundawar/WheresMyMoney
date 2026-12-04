# web

The app itself. See [../README.md](../README.md) for what it does, how to run it and where your data lives.

- `src/lib/store.ts`: on-device storage, backup and restore
- `src/lib/db.ts`: all reads and writes (split and payback rules live here)
- `src/screens/AddEntry.tsx`: the add flow; `src/screens/Today.tsx`: home screen
