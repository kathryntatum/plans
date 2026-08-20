# plans

Plans and things to look forward to.

## Calendar

Live at https://kathryntatum.github.io/plans/

A static, dependency-free web app for tracking upcoming events (trips,
concerts, milestones like moving) with a countdown to each one, a calendar
view, and a count of how many fun things are coming up each month. Events
can have prep tasks with their own dates and countdowns (e.g. a "move out"
event with a "start packing" task a few weeks earlier).

## Files

- `index.html`, `style.css`, `app.js` — the site. No build step, no
  external dependencies.
- `data/events.json` — the event data. Anything added through the in-page
  form is saved to the browser's local storage only — copy it into this
  file if you want to keep it for good.

## Publishing

Settings → Pages → Source: **Deploy from a branch** → `main` / `root`.
Pushes to `main` go live at the URL above within about a minute.
