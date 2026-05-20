# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev       # Start dev server (Vite, hot reload)
npm run build     # Production build → dist/
npm run preview   # Preview production build locally
```

No test or lint scripts are configured.

## Architecture

This is a single-page React app that calculates upcoming Duolingo streak milestone dates ("birthdays"). It is deployed on Vercel.

**All application logic lives in one file: `src/App.jsx`** (~735 lines). It handles:
- Streak input, validation, and LocalStorage persistence (saves streak value + timestamp, auto-increments on revisit)
- Milestone calculation: monthly (up to 3), multiples of 100/250/500/1000, and yearly (with leap year handling) — capped at top 15 results within a ~2000-day horizon
- Calendar export: Google Calendar URL builder and iCal `.ics` file generator
- Motivational messages shown at key thresholds, controlled by a `useRef` timer
- Language switching (triggers `i18next.changeLanguage`)

**Internationalization** is in `src/i18n.js` — all UI strings in 6 languages (EN, ES, PT, FR, IT, DE). Language is auto-detected via `i18next-browser-languagedetector` and can be changed at runtime.

**Styling** is Tailwind CSS utility classes inline in JSX. `src/index.css` only contains the Tailwind directives.

**Analytics** via `@vercel/analytics` — the `<Analytics />` component is mounted in `src/main.jsx`.
