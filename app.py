#!/usr/bin/env python3
"""Claude Certification Study App.

A local Flask app for studying the five Claude certification exams, built on the
question banks and study guides from github.com/preporato/claude-certification-guide.

Run:  pip install -r requirements.txt && python app.py
"""
import datetime as dt
import json
import os
import random
import re
import socket
import threading
from pathlib import Path

import markdown
from flask import Flask, abort, jsonify, redirect, render_template, request, url_for
from markupsafe import Markup, escape

BASE = Path(__file__).resolve().parent
DATA = BASE / "data"
PROGRESS_FILE = BASE / "progress.json"

EXAMS = ["ccao-f", "ccdv-f", "ccdv-p", "cca-f", "ccar-p"]
LETTERS = "ABCDE"
PASSING = 720
PRICES = {"ccao-f": 99, "ccdv-f": 125, "ccdv-p": 175, "cca-f": 125, "ccar-p": 175}

# Guide chapters (Part I) map to exam domains one-to-one, except where the guide has
# more chapters than the exam has domains. These are mapped by topic.
CHAPTER_DOMAINS = {
    "cca-f": {1: "d1", 2: "d2", 3: "d1", 4: "d2", 5: "d3", 6: "d4", 7: "d5", 8: "d5"},
    "ccar-p": {1: "d1", 2: "d2", 3: "d3", 4: "d3", 5: "d4", 6: "d5", 7: "d6", 8: "d7"},
}

# Spaced repetition: consecutive-correct streak -> days until next review.
SR_INTERVALS = {0: 1, 1: 3, 2: 7}
SR_MAX_INTERVAL = 14

app = Flask(__name__)


# ---------------------------------------------------------------------------
# Question banks
# ---------------------------------------------------------------------------

def arrange(bank):
    """Shuffle each question's options and resolve {x} references to letters.

    Same logic as arrange() in the source repo's scripts/build.py: a fixed seed per
    bank, and for single-answer 4-option questions a rotating slot system so the
    correct answers spread evenly across A-D."""
    rng = random.Random("claude-certification-guide/" + bank["id"])
    slots = []
    out = []
    for q in bank["questions"]:
        keys = sorted(q["options"])
        correct = q["answer"]
        if len(correct) == 1 and len(keys) == 4:
            if not slots:
                slots = list(range(4))
                rng.shuffle(slots)
            target = slots.pop()
            others = [k for k in keys if k not in correct]
            rng.shuffle(others)
            order = others[:target] + correct + others[target:]
        else:
            order = keys[:]
            rng.shuffle(order)
        letter = {k: LETTERS[i] for i, k in enumerate(order)}
        explanation = re.sub(r"\{([a-e])\}", lambda m: letter[m.group(1)], q["explanation"])
        out.append({
            "domain": q["domain"],
            "scenario": q.get("scenario"),
            "stem": q["stem"],
            "code": q.get("code"),
            "options": [{"letter": letter[k], "text": q["options"][k]} for k in order],
            "answer": sorted(letter[k] for k in correct),
            "explanation": explanation,
        })
    return out


def inline(text):
    """Escape plain text for HTML, turning `code spans` into <code> and newlines into <br>."""
    out = []
    for part in re.split(r"(`[^`\n]+`)", text or ""):
        if len(part) > 1 and part.startswith("`") and part.endswith("`"):
            out.append(f"<code>{escape(part[1:-1])}</code>")
        else:
            out.append(str(escape(part)).replace("\n", "<br>"))
    return Markup("".join(out))


app.jinja_env.filters["inline"] = inline


def load_banks():
    banks, questions = {}, {}
    for exam in EXAMS:
        bank = json.loads((DATA / "banks" / f"{exam}.json").read_text(encoding="utf-8"))
        domains = {d["id"]: d for d in bank["domains"]}
        scenarios = {s["id"]: s for s in bank.get("scenarios", [])}
        qs = []
        for i, q in enumerate(arrange(bank)):
            sc = scenarios.get(q["scenario"]) if q["scenario"] else None
            qs.append({
                "id": f"{exam}-{i}",
                "exam": exam,
                "exam_code": bank["code"],
                "index": i,
                "domain": q["domain"],
                "domain_name": domains[q["domain"]]["name"],
                "stem_html": str(inline(q["stem"])),
                "code": q["code"],
                "scenario": {"title": sc["title"], "html": str(inline(sc["text"]))} if sc else None,
                "options": [{"letter": o["letter"], "html": str(inline(o["text"]))} for o in q["options"]],
                "answer": q["answer"],
                "explanation_html": str(inline(q["explanation"])),
            })
        banks[exam] = bank
        questions[exam] = qs
    return banks, questions


BANKS, QUESTIONS = load_banks()


def get_bank(exam):
    if exam not in BANKS:
        abort(404)
    return BANKS[exam]


# ---------------------------------------------------------------------------
# Progress storage (progress.json)
# ---------------------------------------------------------------------------

_lock = threading.Lock()


def now_iso():
    return dt.datetime.now().replace(microsecond=0).isoformat()


def today():
    return dt.date.today()


def load_progress():
    if not PROGRESS_FILE.exists():
        p = {"created": now_iso(), "updated": now_iso(), "answers": [], "sr_schedule": {}, "quiz_sessions": []}
        save_progress(p)
        return p
    p = json.loads(PROGRESS_FILE.read_text(encoding="utf-8"))
    for key, default in (("answers", []), ("sr_schedule", {}), ("quiz_sessions", [])):
        p.setdefault(key, default)
    return p


def save_progress(p):
    p["updated"] = now_iso()
    tmp = PROGRESS_FILE.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(p, indent=2), encoding="utf-8")
    tmp.replace(PROGRESS_FILE)


def schedule(entry, correct):
    """Update one spaced-repetition entry after an answer."""
    streak = (entry or {}).get("streak", 0) + 1 if correct else 0
    interval = SR_INTERVALS.get(streak, SR_MAX_INTERVAL)
    return {
        "next_review": (today() + dt.timedelta(days=interval)).isoformat(),
        "interval_days": interval,
        "streak": streak,
    }


def record_answer(exam, index, correct, mode):
    q = QUESTIONS[exam][index]
    with _lock:
        p = load_progress()
        p["answers"].append({
            "exam": exam,
            "question_index": index,
            "domain": q["domain"],
            "correct": bool(correct),
            "timestamp": now_iso(),
            "mode": mode,
        })
        key = f"{exam}-{index}"
        p["sr_schedule"][key] = schedule(p["sr_schedule"].get(key), correct)
        save_progress(p)
        return p["sr_schedule"][key]


def due_questions(p):
    t = today().isoformat()
    due = []
    for key, entry in p["sr_schedule"].items():
        exam, _, idx = key.rpartition("-")
        if exam in QUESTIONS and idx.isdigit() and int(idx) < len(QUESTIONS[exam]) and entry["next_review"] <= t:
            due.append((entry["next_review"], exam, int(idx)))
    due.sort()
    return [QUESTIONS[e][i] for _, e, i in due]


# ---------------------------------------------------------------------------
# Stats
# ---------------------------------------------------------------------------

def level(pct):
    if pct is None:
        return "none"
    if pct < 60:
        return "weak"
    if pct < 80:
        return "fair"
    return "strong"


def exam_stats(exam, p):
    """Per-exam stats from each question's most recent answer."""
    bank = BANKS[exam]
    qs = QUESTIONS[exam]
    latest = {}
    for a in p["answers"]:
        if a["exam"] == exam and 0 <= a["question_index"] < len(qs):
            latest[a["question_index"]] = a["correct"]
    domains = []
    weighted = 0.0
    total_weight = sum(d["weight"] for d in bank["domains"]) or 1
    for d in bank["domains"]:
        idxs = [q["index"] for q in qs if q["domain"] == d["id"]]
        tried = [i for i in idxs if i in latest]
        right = sum(1 for i in tried if latest[i])
        pct = round(100 * right / len(tried)) if tried else None
        if idxs:
            weighted += d["weight"] * right / len(idxs)
        domains.append({
            "id": d["id"], "name": d["name"], "weight": d["weight"],
            "total": len(idxs), "attempted": len(tried), "correct": right,
            "pct": pct, "level": level(pct),
        })
    t = today().isoformat()
    due = sum(1 for k, e in p["sr_schedule"].items() if k.rpartition("-")[0] == exam and e["next_review"] <= t)
    sessions = [s for s in p["quiz_sessions"] if s["exam"] == exam]
    return {
        "exam": exam,
        "code": bank["code"],
        "name": bank["name"],
        "price": PRICES.get(exam),
        "exam_info": bank["exam"],
        "total": len(qs),
        "attempted": len(latest),
        "correct": sum(1 for v in latest.values() if v),
        "readiness": round(100 * weighted / total_weight),
        "domains": domains,
        "due": due,
        "sessions": len(sessions),
        "best": max((round(1000 * s["score"] / s["total"]) for s in sessions if s["total"]), default=None),
    }


# ---------------------------------------------------------------------------
# Study guides
# ---------------------------------------------------------------------------

def github_slug(value, separator="-"):
    s = value.strip().lower()
    s = re.sub(r"[^\w\- ]", "", s)
    return s.replace(" ", "-")


def split_guide(text):
    """Split a guide into sections at '#' and '##' headings (outside code fences)."""
    sections = []
    group = "Getting started"
    cur = None
    fence = False
    for line in text.splitlines():
        if line.lstrip().startswith("```"):
            fence = not fence
        if not fence and line.startswith("# "):
            title = line[2:].strip()
            if sections or cur:  # skip the document title
                group = title
            cur = None
            continue
        if not fence and line.startswith("## "):
            cur = {"title": line[3:].strip(), "group": group, "lines": []}
            sections.append(cur)
            continue
        if cur is not None:
            cur["lines"].append(line)
    return [s for s in sections if s["title"].lower() != "contents"]


def section_domain(exam, title, domain_ids):
    m = re.match(r"Chapter (\d+):", title)
    if m:
        n = int(m.group(1))
        d = CHAPTER_DOMAINS.get(exam, {}).get(n, f"d{n}")
        return d if d in domain_ids else None
    m = re.match(r"Domain (\d+):", title)
    if m:
        d = f"d{m.group(1)}"
        return d if d in domain_ids else None
    return None


def load_guides():
    guides = {}
    for exam in EXAMS:
        text = (DATA / "guides" / f"{exam}.md").read_text(encoding="utf-8")
        domain_ids = {d["id"] for d in BANKS[exam]["domains"]}
        sections = []
        anchor_owner = {}
        for i, s in enumerate(split_guide(text)):
            body = f"## {s['title']}\n\n" + "\n".join(s["lines"])
            html = markdown.markdown(
                body,
                extensions=["fenced_code", "tables", "toc", "sane_lists"],
                extension_configs={"toc": {"slugify": github_slug}},
            )
            slug = github_slug(s["title"]) or f"section-{i}"
            for anchor in re.findall(r'id="([^"]+)"', html):
                anchor_owner.setdefault(anchor, slug)
            sections.append({
                "slug": slug, "title": s["title"], "group": s["group"], "html": html,
                "domain": section_domain(exam, s["title"], domain_ids), "order": i,
            })
        # Rewrite in-guide links (#anchor) to point at the section page that holds them.
        for s in sections:
            def fix(m):
                anchor = m.group(1)
                owner = anchor_owner.get(anchor)
                if not owner:
                    return m.group(0)
                return f'href="/study/{exam}/{owner}#{anchor}"'
            s["html"] = Markup(re.sub(r'href="#([^"]+)"', fix, s["html"]))
        guides[exam] = sections
    return guides


GUIDES = load_guides()


# ---------------------------------------------------------------------------
# Pages
# ---------------------------------------------------------------------------

@app.context_processor
def globals_():
    return {"EXAMS": EXAMS, "BANKS": BANKS, "PASSING": PASSING}


@app.route("/")
def dashboard():
    p = load_progress()
    stats = [exam_stats(e, p) for e in EXAMS]
    due = due_questions(p)
    t = today().isoformat()
    answered_today = sum(1 for a in p["answers"] if a["timestamp"].startswith(t))
    recent = list(reversed(p["quiz_sessions"][-6:]))
    for s in recent:
        s["scaled"] = round(1000 * s["score"] / s["total"]) if s["total"] else 0
        s["code"] = BANKS[s["exam"]]["code"] if s["exam"] in BANKS else s["exam"]
    return render_template("dashboard.html", stats=stats, due=len(due),
                           answered_today=answered_today, total_answers=len(p["answers"]),
                           recent=recent)


@app.route("/study/<exam>")
@app.route("/study/<exam>/<slug>")
def study(exam, slug=None):
    bank = get_bank(exam)
    p = load_progress()
    st = exam_stats(exam, p)
    dstats = {d["id"]: d for d in st["domains"]}
    sections = GUIDES[exam]
    adaptive = request.args.get("order", "adaptive") != "guide"

    def strength(s):
        d = dstats.get(s["domain"]) if s["domain"] else None
        return d["pct"] if d and d["pct"] is not None else 50

    groups = []
    for s in sections:
        if not groups or groups[-1]["name"] != s["group"]:
            groups.append({"name": s["group"], "sections": []})
        groups[-1]["sections"].append(s)
    if adaptive:
        for g in groups:
            if any(s["domain"] for s in g["sections"]):
                g["sections"] = sorted(g["sections"], key=lambda s: (strength(s), s["order"]))
                g["adaptive"] = True
    flat = [s for g in groups for s in g["sections"]]

    attempted = [d for d in st["domains"] if d["pct"] is not None]
    weakest = min(attempted, key=lambda d: d["pct"]) if attempted else None
    if slug is None:
        target = None
        if weakest:
            target = next((s for s in flat if s["domain"] == weakest["id"]), None)
        return redirect(url_for("study", exam=exam, slug=(target or flat[0])["slug"],
                                **({} if adaptive else {"order": "guide"})))
    current = next((s for s in sections if s["slug"] == slug), None)
    if current is None:
        abort(404)
    pos = flat.index(current)
    return render_template(
        "study.html", bank=bank, exam=exam, groups=groups, current=current, dstats=dstats,
        prev=flat[pos - 1] if pos > 0 else None, next=flat[pos + 1] if pos + 1 < len(flat) else None,
        adaptive=adaptive, weakest=weakest, stats=st,
    )


@app.route("/quiz/<exam>")
def quiz_setup(exam):
    bank = get_bank(exam)
    p = load_progress()
    st = exam_stats(exam, p)
    return render_template("quiz_setup.html", bank=bank, exam=exam, stats=st,
                           domain=request.args.get("domain", ""))


@app.route("/quiz/<exam>/run")
def quiz_run(exam):
    bank = get_bank(exam)
    domain = request.args.get("domain") or None
    timed = request.args.get("timed") == "1"
    qs = QUESTIONS[exam]
    if domain:
        qs = [q for q in qs if q["domain"] == domain]
        if not qs:
            abort(404)
    if request.args.get("shuffle") == "1":
        qs = qs[:]
        random.shuffle(qs)
    minutes = bank["minutes"] if not domain else max(1, round(bank["minutes"] * len(qs) / len(QUESTIONS[exam])))
    dname = next((d["name"] for d in bank["domains"] if d["id"] == domain), None)
    config = {
        "mode": "quiz", "exam": exam, "domain": domain, "timed": timed,
        "seconds": minutes * 60 if timed else 0, "passing": PASSING, "questions": qs,
        "domains": {d["id"]: d["name"] for d in bank["domains"]},
        "title": f"{bank['code']} quiz" + (f": {dname}" if dname else ""),
        "study_url": url_for("study", exam=exam),
    }
    return render_template("quiz.html", bank=bank, exam=exam, config=config, minutes=minutes,
                           title=config["title"])


@app.route("/flashcards")
def flashcards():
    exam = request.args.get("exam", "")
    domain = request.args.get("domain", "")
    cards = []
    for e in ([exam] if exam in BANKS else EXAMS):
        cards += [q for q in QUESTIONS[e] if not domain or q["domain"] == domain]
    domains = BANKS[exam]["domains"] if exam in BANKS else []
    return render_template("flashcards.html", cards=cards, exam=exam, domain=domain, domains=domains)


@app.route("/review")
def review():
    p = load_progress()
    due = due_questions(p)
    config = {"mode": "review", "timed": False, "seconds": 0, "passing": PASSING,
              "questions": due, "title": "Spaced repetition review", "domains": {}}
    return render_template("review.html", config=config, count=len(due))


@app.route("/favicon.ico")
def favicon():
    return app.send_static_file("favicon.svg")


# ---------------------------------------------------------------------------
# API
# ---------------------------------------------------------------------------

@app.post("/api/answer")
def api_answer():
    data = request.get_json(force=True)
    exam = data.get("exam")
    index = data.get("index")
    mode = data.get("mode", "quiz")
    if exam not in QUESTIONS or not isinstance(index, int) or not 0 <= index < len(QUESTIONS[exam]):
        return jsonify({"error": "unknown question"}), 400
    if mode not in ("quiz", "flashcard", "review"):
        mode = "quiz"
    entry = record_answer(exam, index, bool(data.get("correct")), mode)
    return jsonify({"ok": True, "schedule": entry})


@app.post("/api/session")
def api_session():
    data = request.get_json(force=True)
    exam = data.get("exam")
    if exam not in BANKS:
        return jsonify({"error": "unknown exam"}), 400
    domain_scores = {k: [int(v[0]), int(v[1])] for k, v in (data.get("domain_scores") or {}).items()}
    session = {
        "exam": exam,
        "timestamp": now_iso(),
        "score": int(data.get("score", 0)),
        "total": int(data.get("total", 0)),
        "domain_scores": domain_scores,
        "timed": bool(data.get("timed")),
    }
    if data.get("domain"):
        session["domain"] = data["domain"]
    with _lock:
        p = load_progress()
        p["quiz_sessions"].append(session)
        save_progress(p)
    return jsonify({"ok": True})


# ---------------------------------------------------------------------------

def pick_port(preferred):
    """Use the preferred port if free; otherwise the next free one (macOS AirPlay holds 5000)."""
    for port in range(preferred, preferred + 20):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind(("127.0.0.1", port))
                return port
            except OSError:
                continue
    return preferred


if __name__ == "__main__":
    load_progress()  # create progress.json on first run
    preferred = int(os.environ.get("PORT", 5000))
    port = pick_port(preferred)
    if port != preferred:
        print(f" * Port {preferred} is in use; using {port} instead.")
    print(f" * Claude Certification Study App: http://localhost:{port}")
    app.run(host="127.0.0.1", port=port, debug=os.environ.get("FLASK_DEBUG") == "1")
