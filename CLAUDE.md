# Buchclub "Hardcover & Heartbreaks"

Private web app for a 3-person book club (Alicia, Theresa, Lisa): next meeting + calendar export, Lostopf (random draw of book proposals), library with covers and half-heart ratings (1-5). Full concept: project doc `konzept-buchclub-webseite` in the claude.ai project "Hardcover & Heartbreakes".

## Rules
- UI language: German ("du"). Code and comments: English.
- Static site on GitHub Pages. **No build step, no npm.** Only ES modules; libraries only via CDN with a pinned version.
- All Firebase access goes through `js/firebase.js`.
- Mobile first (test at 390 px).
- Repo is public: never commit secrets. The Firebase web config is public by design; protection = login + `firestore.rules`.
- Firebase Storage is NOT used (paid for new projects). Covers = Open Library URL or small data URL in the book document.
- Out of scope: meeting polls, votes, RSVPs, statistics, notifications.

## Working style (Ponytail)
- Smallest change that fully solves the task; first ask whether it is needed at all.
- Use existing helpers, then browser/platform features, then existing dependencies. No new dependency for a few lines.
- No unrequested abstractions, options or config. Deleting beats adding.
- Never cut: validation at trust boundaries, data-loss protection, security, accessibility, what the user asked for.
- Non-trivial logic (draw, .ics) gets a small self-check.
- End every answer with 1–2 lines: what was skipped/unchecked and what risks remain.

## Data model
`members/{uid}` (name, progress {bookId, page, at} = reading race) · `books/{id}` (status: pool | archiv | naechstes | gelesen) · `books/{id}/ratings/{uid}` · `meeting/next` · `meta/lastDraw`
