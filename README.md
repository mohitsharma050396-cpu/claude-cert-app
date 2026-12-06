<div align="center">

# ◆ Claude Cert Study

**Prepare for all five Claude certification exams in one place, on your own machine.**

Practice quizzes, flip-card review, spaced repetition and full study guides that start with your weakest topics.

![Python](https://img.shields.io/badge/Python-3.9%2B-3776AB?logo=python&logoColor=white)
![Flask](https://img.shields.io/badge/Flask-3.x-000000?logo=flask&logoColor=white)
![Exams](https://img.shields.io/badge/exams-5-d97757)
![Questions](https://img.shields.io/badge/practice%20questions-150-d97757)
![Offline](https://img.shields.io/badge/runs-locally-3fb67a)
![No database](https://img.shields.io/badge/database-none-lightgrey)

![Dashboard](docs/screenshots/dashboard.jpg)

</div>

---

## Why Claude Cert Study?

Reading a 10,000-word study guide from start to finish isn't the same as being ready for the exam. Claude Cert Study turns the guides and question banks into a study loop: **learn → test → review → repeat**. It tracks your weak spots so you know what to study next.

- 🎯 **Weak topics first.** Each domain is scored, and the study guide reorders itself so your lowest-scoring domains come first.
- 🧠 **You keep what you learn.** Missed questions come back tomorrow, and the ones you get right come back less and less often.
- ⏱️ **Practice under exam conditions.** Timed quizzes show a score out of 1000 against the real 720 pass mark.
- 🔒 **Your data stays on your machine.** Nothing to sign up for, no cloud database, no tracking. Your progress is one JSON file.
- ⚡ **Running in under a minute.** Two dependencies and one command.

---

## The five exams

| Code | Certification | Price | Real exam | Domains | Practice bank |
|------|---------------|------:|-----------|:-------:|---------------|
| **CCAO-F** | Claude Certified Associate - Foundations | $99 | 70 questions (60 scored) · 120 min | 6 | 30 questions · 51 min |
| **CCDV-F** | Claude Certified Developer - Foundations | $125 | 70 questions (60 scored) · 120 min | 8 | 30 questions · 51 min |
| **CCDV-P** | Claude Certified Developer - Professional | $175 | 70 questions (60 scored) · 120 min | 8 | 30 questions · 51 min |
| **CCA-F** | Claude Certified Architect - Foundations | $125 | 60 questions · 120 min | 5 | 30 questions · 60 min, with scenarios |
| **CCAR-P** | Claude Certified Architect - Professional | $175 | 70 questions (60 scored) · 120 min | 7 | 30 questions · 51 min |

All exams are scored out of 1000, need 720 to pass, and are taken through Pearson VUE.

---

## Features

### 📊 Dashboard: your readiness at a glance
- A **readiness ring** for each exam: the share of the bank you currently answer correctly, weighted by each domain's share of the real exam.
- **Domain bars** in red, yellow or green show where you're strong and where you're not. Click one to start a quiz on that domain.
- Questions attempted, best quiz score, and how many questions are **due for review today**.

### 📝 Quiz mode: exam-style practice
![Quiz](docs/screenshots/quiz.jpg)
- Take the **full 30-question bank** or **one domain**, **timed** or **untimed**, in the original or shuffled order.
- One question at a time, with the **answer and a full explanation** straight after you submit.
- **Multi-select questions** ("Select TWO") only count if every choice is right, the same as the real exam.
- **Scenario-based questions** (CCA-F) show the shared case study above each question.
- The **results screen** shows your score, your scaled score against the 720 pass mark, results by domain, and every missed question with its explanation.

### 📖 Study mode: guides that adapt to you
![Study](docs/screenshots/study.jpg)
- **Five complete study guides** (about 48,000 words in total), split into 123 sections you can move between.
- With **weakest first** on, chapters and domain notes are sorted by your scores, and colored dots show how strong you are in each. Switch back to guide order at any time.
- **Syntax-highlighted code** for the developer and architect material.
- A **"Quiz me on this domain"** button at the end of every chapter.

### 🃏 Flashcards: fast recall practice
![Flashcards](docs/screenshots/flashcards.jpg)
- The question is on the front; the answer and explanation are on the back.
- Mark each card **Got it** or **Missed it**, and your review schedule updates.
- Filter by exam and domain, and shuffle the deck if you like.

### 🔁 Spaced repetition: review at the right time
Every answer you give, in quizzes, flashcards or reviews, schedules that question's next review:

| Your history on a question | Comes back in |
|---|---|
| Answered wrong | **1 day** |
| Right once | **3 days** |
| Right twice in a row | **7 days** |
| Right 3+ times in a row | **14 days** |
| Wrong after a streak | Back to **1 day** |

The **Review** session gathers every question due today from all five exams.

### 🌗 Built for long study sessions
- A **dark theme** by default, with a one-click switch to **light**.
- **Keyboard-friendly**: `A`–`E` or `1`–`5` to choose, `Enter` to submit and go on, `Space` to flip a card.
- Desktop first, and it still works on small screens.

---

## Quick start

```bash
git clone https://github.com/mohitsharma050396-cpu/claude-cert-app.git
cd claude-cert-app
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python app.py
```

Then open the address it prints, normally **http://localhost:5000**.

> **macOS note:** AirPlay Receiver usually holds port 5000, so the app picks the next free port (5001, 5002, …) and prints the address. To choose one yourself, run `PORT=8000 .venv/bin/python app.py`.
>
> macOS has `python3` but no `pip` or `python` command by default, which is why the steps use a virtual environment.

Delete `progress.json` to reset all progress.

---

## Specifications

| | |
|---|---|
| **Content** | 5 exams · 150 practice questions (32 multi-select) · 34 domains · 5 study guides (about 48,000 words, 123 sections) |
| **Study modes** | Dashboard, Study, Quiz (full or by domain, timed or untimed), Flashcards, Spaced-repetition review |
| **Scoring** | Scaled out of 1000 with a 720 pass line; results by domain; multi-select questions score all or nothing |
| **Timing** | Each bank's suggested time for full quizzes; scaled to the number of questions for domain quizzes |
| **Answer order** | Seeded per bank, so each question's letters are the same on every run and match the source repo's published practice tests. Correct answers are spread evenly across A–D. |
| **Spaced repetition** | Intervals of 1, 3, 7 and 14 days by correct-answer streak; a miss resets to 1 day |
| **Readiness metric** | Σ(domain weight × share of the domain's questions answered correctly on the latest attempt) ÷ Σ(domain weight) |
| **Storage** | One local `progress.json`, created on first run and written safely (to a temporary file, then swapped in). No database. |
| **Backend** | Python 3.9+, Flask 3, Python-Markdown, Jinja2 templates rendered on the server |
| **Frontend** | Plain HTML, CSS and JavaScript (no build step, no framework); Highlight.js from a CDN for code |
| **Dependencies** | 2 (`Flask`, `Markdown`) |
| **Size** | About 1,500 lines of code |
| **Privacy** | Runs only on `127.0.0.1`; no accounts, analytics or outside calls except the CDN for fonts and code highlighting |
| **Platforms** | macOS, Linux, Windows; any modern browser |

### Progress file format

```json
{
  "answers":       [{ "exam": "ccao-f", "question_index": 0, "domain": "d1", "correct": true, "timestamp": "…", "mode": "quiz" }],
  "sr_schedule":   { "ccao-f-0": { "next_review": "2026-12-09", "interval_days": 3, "streak": 1 } },
  "quiz_sessions": [{ "exam": "ccao-f", "score": 24, "total": 30, "domain_scores": { "d1": [4, 5] }, "timed": true }]
}
```

---

## Project structure

```
claude-cert-app/
├── app.py              # Flask app: data loading, option shuffling, stats, spaced repetition, routes, API
├── requirements.txt
├── data/
│   ├── banks/          # 5 question banks (JSON)
│   └── guides/         # 5 study guides (Markdown)
├── static/             # style.css, app.js (quiz, review and flashcard logic), favicon.svg
├── templates/          # dashboard, study, quiz, flashcards, review pages
└── docs/screenshots/
```

---

## Credits

Question banks and study guides come from **[preporato/claude-certification-guide](https://github.com/preporato/claude-certification-guide)** under the MIT License (see [`data/LICENSE-source`](data/LICENSE-source)). The questions were written for that repo and are not taken from the real exams.

*This project is not affiliated with or endorsed by Anthropic.*
