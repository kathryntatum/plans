# plans

Plans and things to look forward to.

## Calendar

Live at https://kathryntatum.github.io/plans/ (deployed automatically from
`calendar/` on every push to `main` via GitHub Actions).

`calendar/` is a static, dependency-free web app for tracking upcoming
events (trips, concerts, milestones like moving) with a countdown to each
one, a calendar view, and a count of how many fun things are coming up each
month. Events can have prep tasks with their own dates and countdowns (e.g.
a "move out" event with a "start packing" task a few weeks earlier).

Event data lives in `calendar/data/events.json`. Anything added through the
in-page form is saved to the browser's local storage only — copy it into
the JSON file if you want to keep it for good.

To run it locally:

```
cd calendar
python3 -m http.server 8000
```

Then open http://localhost:8000. It's plain HTML/CSS/JS (`index.html`,
`style.css`, `app.js`) with no build step and no external dependencies.
