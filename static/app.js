/* Claude Cert Study: theme, quiz/review engine, flashcards. */
(function () {
  "use strict";

  // ---------- theme ----------
  function applyTheme(t) {
    document.documentElement.dataset.theme = t;
    var dark = document.getElementById("hl-dark"), light = document.getElementById("hl-light");
    if (dark && light) { dark.disabled = t !== "dark"; light.disabled = t === "dark"; }
  }
  applyTheme(document.documentElement.dataset.theme || "dark");
  var toggle = document.getElementById("theme-toggle");
  if (toggle) toggle.addEventListener("click", function () {
    var t = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    try { localStorage.setItem("theme", t); } catch (e) {}
    applyTheme(t);
  });

  // ---------- helpers ----------
  function h(tag, attrs, children) {
    var el = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      if (k === "class") el.className = attrs[k];
      else if (k === "html") el.innerHTML = attrs[k];
      else if (k === "text") el.textContent = attrs[k];
      else if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== null && attrs[k] !== undefined && attrs[k] !== false) el.setAttribute(k, attrs[k]);
    }
    (children || []).forEach(function (c) { if (c) el.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return el;
  }

  function highlightAll(root) {
    if (!window.hljs || !root) return;
    root.querySelectorAll("pre code").forEach(function (el) {
      if (!el.dataset.highlighted) window.hljs.highlightElement(el);
    });
  }

  function codeBlock(code) {
    if (!code) return null;
    var c = h("code", { class: "language-" + (code.lang || "plaintext"), text: code.text });
    var pre = h("pre", { class: "qcode" }, [c]);
    if (window.hljs) { try { window.hljs.highlightElement(c); } catch (e) {} }
    return pre;
  }

  var WORDS = { 2: "TWO", 3: "THREE", 4: "FOUR", 5: "FIVE" };

  function post(url, body) {
    return fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); })
      .catch(function () { return { error: "network" }; });
  }

  function fmtTime(s) {
    s = Math.max(0, Math.round(s));
    var m = Math.floor(s / 60), r = s % 60;
    return m + ":" + (r < 10 ? "0" : "") + r;
  }

  function sameSet(a, b) {
    if (a.length !== b.length) return false;
    var x = a.slice().sort(), y = b.slice().sort();
    for (var i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
    return true;
  }

  function levelOf(pct) { return pct < 60 ? "weak" : pct < 80 ? "fair" : "strong"; }

  // ---------- quiz / review engine ----------
  function runQuiz(root, cfg) {
    var qs = cfg.questions;
    var state = { i: 0, selected: [], submitted: false, results: [], done: false };
    var timerEl = null, deadline = null, tick = null;

    var progressFill = h("div", { class: "progress-fill" });
    var counter = h("span", { class: "small muted" });
    timerEl = cfg.timed ? h("span", { class: "timer" }) : null;
    var head = h("div", { class: "quiz-head" }, [
      h("div", null, [h("div", { class: "quiz-title", text: cfg.title }), counter]),
      timerEl,
    ]);
    var bar = h("div", { class: "progress thin" }, [progressFill]);
    var body = h("div", { class: "quiz-body" });
    root.appendChild(head);
    root.appendChild(bar);
    root.appendChild(body);

    if (cfg.timed) {
      deadline = Date.now() + cfg.seconds * 1000;
      var update = function () {
        var left = (deadline - Date.now()) / 1000;
        timerEl.textContent = "⏱ " + fmtTime(left);
        timerEl.classList.toggle("low", left < 300);
        if (left <= 0) { clearInterval(tick); finish(true); }
      };
      update();
      tick = setInterval(update, 500);
    }

    function render() {
      var q = qs[state.i];
      var multi = q.answer.length > 1;
      counter.textContent = "Question " + (state.i + 1) + " of " + qs.length +
        (cfg.mode === "review" ? " · " + q.exam_code : "");
      progressFill.style.width = (100 * state.i / qs.length) + "%";
      body.innerHTML = "";

      var card = h("div", { class: "card qcard" });
      card.appendChild(h("div", { class: "qmeta" }, [
        h("span", { class: "pill", text: q.exam_code }),
        h("span", { class: "muted small", text: q.domain_name }),
      ]));
      if (q.scenario) {
        card.appendChild(h("details", { class: "scenario", open: "" }, [
          h("summary", { text: "Scenario: " + q.scenario.title }),
          h("div", { html: q.scenario.html }),
        ]));
      }
      card.appendChild(h("div", { class: "stem", html: q.stem_html }));
      var cb = codeBlock(q.code);
      if (cb) card.appendChild(cb);
      if (multi) card.appendChild(h("div", { class: "multi-hint", text: "Select " + (WORDS[q.answer.length] || q.answer.length) + " answers" }));

      var list = h("div", { class: "options" + (multi ? " multi" : "") });
      q.options.forEach(function (o) {
        var btn = h("button", { class: "option", type: "button", "data-letter": o.letter, onclick: function () { choose(o.letter); } }, [
          h("span", { class: "opt-letter", text: o.letter }),
          h("span", { class: "opt-text", html: o.html }),
        ]);
        list.appendChild(btn);
      });
      card.appendChild(list);

      var feedback = h("div", { class: "feedback" });
      card.appendChild(feedback);

      var submit = h("button", { class: "btn primary", type: "button", id: "submit-btn", onclick: submitAnswer, text: "Submit" });
      var next = h("button", { class: "btn primary", type: "button", id: "next-btn", onclick: advance,
        text: state.i + 1 < qs.length ? "Next question →" : "See results" });
      next.hidden = true;
      var hint = h("span", { class: "small muted kbd-hint", text: "Keys: A–E to choose · Enter to submit / continue" });
      card.appendChild(h("div", { class: "qactions" }, [hint, h("div", null, [submit, next])]));
      body.appendChild(card);
      state.selected = [];
      state.submitted = false;
      syncSelection();
    }

    function syncSelection() {
      var q = qs[state.i];
      body.querySelectorAll(".option").forEach(function (b) {
        b.classList.toggle("selected", state.selected.indexOf(b.dataset.letter) >= 0);
      });
      var btn = document.getElementById("submit-btn");
      if (btn) btn.disabled = state.selected.length !== q.answer.length;
    }

    function choose(letter) {
      if (state.submitted || state.done) return;
      var q = qs[state.i];
      if (!q.options.some(function (o) { return o.letter === letter; })) return;
      if (q.answer.length === 1) state.selected = [letter];
      else {
        var k = state.selected.indexOf(letter);
        if (k >= 0) state.selected.splice(k, 1);
        else if (state.selected.length < q.answer.length) state.selected.push(letter);
        else { state.selected.shift(); state.selected.push(letter); }
      }
      syncSelection();
    }

    function submitAnswer() {
      var q = qs[state.i];
      if (state.submitted || state.selected.length !== q.answer.length) return;
      state.submitted = true;
      var correct = sameSet(state.selected, q.answer);
      state.results.push({ q: q, correct: correct, chosen: state.selected.slice() });
      body.querySelectorAll(".option").forEach(function (b) {
        var L = b.dataset.letter;
        b.disabled = true;
        if (q.answer.indexOf(L) >= 0) b.classList.add("correct");
        else if (state.selected.indexOf(L) >= 0) b.classList.add("wrong");
      });
      var fb = body.querySelector(".feedback");
      fb.className = "feedback show " + (correct ? "ok" : "bad");
      fb.innerHTML = "";
      fb.appendChild(h("div", { class: "fb-title", text: (correct ? "✓ Correct" : "✗ Incorrect") + " · answer " + q.answer.join(", ") }));
      fb.appendChild(h("div", { class: "fb-expl", html: q.explanation_html }));
      var saved = h("div", { class: "small muted fb-sched" });
      fb.appendChild(saved);
      document.getElementById("submit-btn").hidden = true;
      var nb = document.getElementById("next-btn");
      nb.hidden = false;
      nb.focus();
      post("/api/answer", { exam: q.exam, index: q.index, correct: correct, mode: cfg.mode }).then(function (r) {
        if (r && r.schedule) saved.textContent = "Saved · next review in " + r.schedule.interval_days + " day" + (r.schedule.interval_days === 1 ? "" : "s");
        else saved.textContent = "Could not save this answer.";
      });
    }

    function advance() {
      if (!state.submitted) return;
      if (state.i + 1 < qs.length) { state.i++; render(); window.scrollTo({ top: 0, behavior: "smooth" }); }
      else finish(false);
    }

    function finish(timedOut) {
      if (state.done) return;
      state.done = true;
      if (tick) clearInterval(tick);
      progressFill.style.width = "100%";
      var answered = state.results.length;
      var score = state.results.filter(function (r) { return r.correct; }).length;
      var total = qs.length;
      var scaled = Math.round(1000 * score / total);
      var domainScores = {};
      qs.forEach(function (q, i) {
        var d = q.exam + "|" + q.domain;
        if (!domainScores[d]) domainScores[d] = { exam: q.exam, domain: q.domain, name: q.domain_name, code: q.exam_code, right: 0, total: 0 };
        domainScores[d].total++;
        if (state.results[i] && state.results[i].correct) domainScores[d].right++;
      });

      if (cfg.mode === "quiz") {
        var ds = {};
        Object.keys(domainScores).forEach(function (k) { var v = domainScores[k]; ds[v.domain] = [v.right, v.total]; });
        post("/api/session", { exam: cfg.exam, domain: cfg.domain, score: score, total: total, domain_scores: ds, timed: cfg.timed });
      }

      counter.textContent = "Finished" + (timedOut ? " · time ran out" : "");
      if (timerEl) timerEl.textContent = timedOut ? "⏱ 0:00" : "⏱ " + fmtTime((deadline - Date.now()) / 1000) + " left";
      body.innerHTML = "";
      var pass = scaled >= cfg.passing;
      var summary = h("div", { class: "card result" });
      summary.appendChild(h("div", { class: "result-top" }, [
        h("div", { class: "result-score" }, [
          h("div", { class: "big-num", text: score + "/" + total }),
          h("div", { class: "muted", text: answered < total ? (total - answered) + " unanswered (counted wrong)" : "all answered" }),
        ]),
        h("div", { class: "result-scaled" }, [
          h("div", { class: "scaled-num " + (pass ? "ok" : "bad"), text: scaled }),
          h("div", { class: "muted small", text: "scaled / 1000 · pass at " + cfg.passing }),
        ]),
        h("div", { class: "verdict " + (pass ? "ok" : "bad"), text: pass ? "Above the passing bar" : "Below the passing bar" }),
      ]));
      var scale = h("div", { class: "scale" }, [
        h("div", { class: "scale-fill " + (pass ? "ok" : "bad"), style: "width:" + (scaled / 10) + "%" }),
        h("div", { class: "scale-mark", style: "left:" + (cfg.passing / 10) + "%", title: "Passing: " + cfg.passing }),
      ]);
      summary.appendChild(scale);

      summary.appendChild(h("h3", { text: "By domain" }));
      var dl = h("div", { class: "dbars" });
      Object.keys(domainScores).sort().forEach(function (k) {
        var v = domainScores[k];
        var pct = Math.round(100 * v.right / v.total);
        dl.appendChild(h("div", { class: "dbar lvl-" + levelOf(pct) }, [
          h("span", { class: "dbar-name", text: (cfg.mode === "review" ? v.code + " · " : "") + v.name }),
          h("span", { class: "dbar-track" }, [h("span", { class: "dbar-fill", style: "width:" + pct + "%" })]),
          h("span", { class: "dbar-val", text: v.right + "/" + v.total }),
        ]));
      });
      summary.appendChild(dl);

      var missed = state.results.filter(function (r) { return !r.correct; });
      if (missed.length) {
        summary.appendChild(h("h3", { text: "Missed questions" }));
        var ml = h("div", { class: "missed" });
        missed.forEach(function (r) {
          ml.appendChild(h("details", { class: "missed-item" }, [
            h("summary", { html: "<span class='pill'>" + r.q.exam_code + " Q" + (r.q.index + 1) + "</span> " + r.q.stem_html }),
            h("div", { class: "small", html: "<p><b>You chose " + r.chosen.join(", ") + "; answer " + r.q.answer.join(", ") + ".</b></p><p>" + r.q.explanation_html + "</p>" }),
          ]));
        });
        summary.appendChild(ml);
      }

      var actions = h("div", { class: "actions" }, [
        h("a", { class: "btn", href: "/", text: "Dashboard" }),
        cfg.study_url ? h("a", { class: "btn", href: cfg.study_url, text: "Study weakest domains" }) : null,
        h("a", { class: "btn primary", href: location.href, text: cfg.mode === "review" ? "Check for more" : "Retake" }),
      ]);
      summary.appendChild(actions);
      body.appendChild(summary);
    }

    document.addEventListener("keydown", function (e) {
      if (state.done || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      var k = e.key.toUpperCase();
      if ("ABCDE".indexOf(k) >= 0 && k.length === 1) { choose(k); e.preventDefault(); }
      else if ("12345".indexOf(k) >= 0 && k.length === 1) { choose("ABCDE"[+k - 1]); e.preventDefault(); }
      else if (e.key === "Enter") {
        if (e.target && e.target.tagName === "BUTTON" && e.target.id !== "next-btn" && e.target.id !== "submit-btn") return;
        e.preventDefault();
        if (state.submitted) advance(); else submitAnswer();
      }
    });

    render();
  }

  // ---------- flashcards ----------
  function runFlashcards(root, cards) {
    var order = cards.slice();
    var i = 0, flipped = false, tally = { got: 0, missed: 0 };
    var shuffle = document.getElementById("fc-shuffle");
    if (shuffle) shuffle.addEventListener("change", function () {
      order = cards.slice();
      if (shuffle.checked) for (var j = order.length - 1; j > 0; j--) { var r = Math.floor(Math.random() * (j + 1)); var t = order[j]; order[j] = order[r]; order[r] = t; }
      i = 0; render();
    });

    function render() {
      root.innerHTML = "";
      if (!order.length) { root.appendChild(h("p", { class: "muted", text: "No cards match this filter." })); return; }
      if (i >= order.length) {
        root.appendChild(h("div", { class: "card result center" }, [
          h("div", { class: "big-num", text: tally.got + " / " + (tally.got + tally.missed) }),
          h("p", { class: "muted", text: "Got it vs. total marked this round. Missed cards come back tomorrow in Review." }),
          h("div", { class: "actions center" }, [
            h("a", { class: "btn", href: "/", text: "Dashboard" }),
            h("a", { class: "btn", href: "/review", text: "Review due" }),
            h("button", { class: "btn primary", type: "button", text: "Go again", onclick: function () { i = 0; tally = { got: 0, missed: 0 }; render(); } }),
          ]),
        ]));
        return;
      }
      var q = order[i];
      flipped = false;
      var front = h("div", { class: "fc-face fc-front" }, [
        h("div", { class: "qmeta" }, [h("span", { class: "pill", text: q.exam_code }), h("span", { class: "muted small", text: q.domain_name })]),
        q.scenario ? h("div", { class: "scenario-note small muted", text: "Scenario: " + q.scenario.title }) : null,
        h("div", { class: "stem", html: q.stem_html }),
        codeBlock(q.code),
        h("div", { class: "fc-opts" }, q.options.map(function (o) {
          return h("div", { class: "fc-opt" }, [h("b", { text: o.letter + ". " }), h("span", { html: o.html })]);
        })),
        h("div", { class: "fc-hint small muted", text: "Click or press Space to flip" }),
      ]);
      var back = h("div", { class: "fc-face fc-back" }, [
        h("div", { class: "fc-answer" }, [h("span", { class: "muted small", text: "Answer" }), h("div", { class: "fc-letters", text: q.answer.join(", ") })]),
        h("div", { class: "fc-opts" }, q.options.filter(function (o) { return q.answer.indexOf(o.letter) >= 0; }).map(function (o) {
          return h("div", { class: "fc-opt right" }, [h("b", { text: o.letter + ". " }), h("span", { html: o.html })]);
        })),
        h("div", { class: "fb-expl", html: q.explanation_html }),
      ]);
      var card = h("div", { class: "fc-card", tabindex: "0", onclick: flip }, [h("div", { class: "fc-inner" }, [front, back])]);
      var marks = h("div", { class: "fc-marks" }, [
        h("button", { class: "btn bad-btn", type: "button", text: "✗ Missed it", onclick: function () { mark(false); } }),
        h("button", { class: "btn ok-btn", type: "button", text: "✓ Got it", onclick: function () { mark(true); } }),
      ]);
      marks.hidden = true;
      root.appendChild(h("div", { class: "fc-top small muted" }, [
        h("span", { text: "Card " + (i + 1) + " of " + order.length }),
        h("span", { text: "✓ " + tally.got + " · ✗ " + tally.missed }),
      ]));
      root.appendChild(h("div", { class: "progress thin" }, [h("div", { class: "progress-fill", style: "width:" + (100 * i / order.length) + "%" })]));
      root.appendChild(card);
      root.appendChild(marks);
      root.appendChild(h("div", { class: "fc-nav" }, [
        h("button", { class: "btn ghost", type: "button", text: "← Prev", disabled: i === 0 ? "" : null, onclick: function () { if (i > 0) { i--; render(); } } }),
        h("span", { class: "small muted", text: "Space flip · 1 missed · 2 got it · ← → skip" }),
        h("button", { class: "btn ghost", type: "button", text: "Skip →", onclick: function () { i++; render(); } }),
      ]));

      function flip() {
        flipped = !flipped;
        card.classList.toggle("flipped", flipped);
        if (flipped) marks.hidden = false;
      }
      root._flip = flip;
      root._marks = marks;
    }

    function mark(ok) {
      var q = order[i];
      if (ok) tally.got++; else tally.missed++;
      post("/api/answer", { exam: q.exam, index: q.index, correct: ok, mode: "flashcard" });
      i++;
      render();
    }

    document.addEventListener("keydown", function (e) {
      if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      if (i >= order.length) return;
      if (e.key === " ") { e.preventDefault(); root._flip && root._flip(); }
      else if (e.key === "ArrowRight") { i++; render(); }
      else if (e.key === "ArrowLeft" && i > 0) { i--; render(); }
      else if ((e.key === "1" || e.key === "2") && root._marks && !root._marks.hidden) mark(e.key === "2");
    });

    render();
  }

  window.App = { runQuiz: runQuiz, runFlashcards: runFlashcards, highlightAll: highlightAll };
})();
