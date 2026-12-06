# Claude Certification Study App

Local Flask app for the five Claude certification exams (CCAO-F, CCDV-F, CCDV-P, CCA-F, CCAR-P):
dashboard, study guides with weakest-domain-first ordering, quizzes (full or by domain, timed or untimed),
flashcards, and spaced-repetition review. Progress is saved to `progress.json` (created on first run).

```bash
cd claude-cert-app
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python app.py
```

(macOS has `python3` but no `pip` or `python` command by default, hence the virtual environment.)

It opens on http://localhost:5000. On macOS, AirPlay Receiver usually holds port 5000, so the app picks the
next free port (5001, ...) and prints the URL. Set `PORT=8000` to choose one.

- Options are shuffled with the same seeded `arrange()` as the source repo's `scripts/build.py`, so letters match the published practice tests.
- Spaced repetition: wrong → 1 day; right streak 1 → 3 days, 2 → 7 days, 3+ → 14 days; a miss resets the streak.
- Readiness = share of each domain's questions you currently answer correctly (latest attempt), weighted by exam domain weight.
- Timed domain quizzes get the bank's suggested minutes scaled to the number of questions.
- Delete `progress.json` to start over.

Data: `data/banks` and `data/guides` come from [preporato/claude-certification-guide](https://github.com/preporato/claude-certification-guide) (MIT, see `data/LICENSE-source`).
