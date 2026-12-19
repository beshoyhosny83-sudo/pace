/* Pace — exam time trainer.
   Plain browser JavaScript. No build step, no dependencies. */

(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var STORE = 'pace.v1';

  var state = {
    exam: 'Arabic \u2014 paper two',
    totalMin: 180,
    questions: [
      { label: 'Reading comprehension', marks: 20 },
      { label: 'Grammar', marks: 20 },
      { label: 'Literature essay', marks: 30 },
      { label: 'Poetry analysis', marks: 30 }
    ]
  };

  var session = null;
  var raf = null;
  var lastReport = null;

  /* ---------- helpers ---------- */

  function pad(n) { return n < 10 ? '0' + n : String(n); }

  function fmt(sec) {
    var s = Math.max(0, Math.round(sec));
    return pad(Math.floor(s / 60)) + ':' + pad(s % 60);
  }

  function signed(sec) {
    var v = Math.round(sec);
    if (v === 0) return '0:00';
    var a = Math.abs(v);
    return (v > 0 ? '+' : '\u2212') + Math.floor(a / 60) + ':' + pad(a % 60);
  }

  function allocate(totalSec, marks) {
    var n = marks.length;
    if (!n) return [];
    var sum = marks.reduce(function (a, b) { return a + b; }, 0);
    if (sum <= 0) sum = n;
    var weights = marks.map(function (m) { return m > 0 ? m : 0; });
    if (weights.every(function (w) { return w === 0; })) weights = marks.map(function () { return 1; });
    var raw = weights.map(function (w) { return totalSec * (w / sum); });
    var out = raw.map(function (x) { return Math.floor(x); });
    var rem = totalSec - out.reduce(function (a, b) { return a + b; }, 0);
    var order = raw
      .map(function (x, i) { return { i: i, f: x - Math.floor(x) }; })
      .sort(function (a, b) { return b.f - a.f; });
    for (var k = 0; k < rem; k++) out[order[k % order.length].i] += 1;
    return out;
  }

  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) {}
  }

  function load() {
    try {
      var raw = localStorage.getItem(STORE);
      if (!raw) return;
      var saved = JSON.parse(raw);
      if (saved && Array.isArray(saved.questions) && saved.questions.length) {
        state = {
          exam: String(saved.exam || ''),
          totalMin: Math.max(1, Number(saved.totalMin) || 180),
          questions: saved.questions.map(function (q, i) {
            return {
              label: String(q.label || 'Question ' + (i + 1)),
              marks: Math.max(0, Number(q.marks) || 0)
            };
          })
        };
      }
    } catch (e) {}
  }

  /* ---------- setup ---------- */

  function renderSetup() {
    $('examName').value = state.exam;
    $('totalMin').value = state.totalMin;

    var list = $('qlist');
    list.innerHTML = '';

    state.questions.forEach(function (q, i) {
      var li = document.createElement('li');
      li.className = 'qrow';

      var idx = document.createElement('span');
      idx.className = 'idx';
      idx.textContent = String(i + 1);

      var label = document.createElement('input');
      label.type = 'text';
      label.value = q.label;
      label.setAttribute('aria-label', 'Question ' + (i + 1) + ' name');
      label.addEventListener('input', function () {
        state.questions[i].label = label.value;
        save();
        renderBudgetNote();
      });

      var marks = document.createElement('input');
      marks.type = 'number';
      marks.min = '0';
      marks.step = '1';
      marks.value = q.marks;
      marks.setAttribute('aria-label', 'Question ' + (i + 1) + ' marks');
      marks.addEventListener('input', function () {
        state.questions[i].marks = Math.max(0, Number(marks.value) || 0);
        save();
        renderBudgetNote();
      });

      var time = document.createElement('span');
      time.className = 'qtime';
      time.setAttribute('data-q', String(i));

      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'del';
      del.textContent = '\u00d7';
      del.setAttribute('aria-label', 'Remove question ' + (i + 1));
      del.addEventListener('click', function () {
        if (state.questions.length === 1) return;
        state.questions.splice(i, 1);
        save();
        renderSetup();
      });

      li.appendChild(idx);
      li.appendChild(label);
      li.appendChild(marks);
      li.appendChild(time);
      li.appendChild(del);
      list.appendChild(li);
    });

    renderBudgetNote();
  }

  function renderBudgetNote() {
    var totalSec = Math.max(1, state.totalMin) * 60;
    var marks = state.questions.map(function (q) { return q.marks; });
    var plan = allocate(totalSec, marks);
    var sum = marks.reduce(function (a, b) { return a + b; }, 0);
    var n = state.questions.length;

    var chips = document.querySelectorAll('.qtime');
    for (var k = 0; k < chips.length; k++) {
      var idx = Number(chips[k].getAttribute('data-q'));
      chips[k].textContent = plan[idx] != null ? fmt(plan[idx]) : '';
    }

    var head = n + (n === 1 ? ' question' : ' questions') + ' \u00b7 ' + sum + (sum === 1 ? ' mark' : ' marks');
    if (n === 1) {
      head += ' \u00b7 all ' + fmt(totalSec);
    } else {
      head += ' \u00b7 first ' + fmt(plan[0]) + ', last ' + fmt(plan[n - 1]);
    }
    $('budgetNote').textContent = head;
  }

  /* ---------- session ---------- */

  function startSession() {
    var totalSec = Math.max(1, state.totalMin) * 60;
    var marks = state.questions.map(function (q) { return q.marks; });
    var planned = allocate(totalSec, marks);

    session = {
      exam: state.exam || 'Untitled exam',
      totalSec: totalSec,
      labels: state.questions.map(function (q, i) { return q.label || 'Question ' + (i + 1); }),
      marks: marks,
      planned: planned,
      actual: planned.map(function () { return 0; }),
      i: 0,
      acc: 0,
      startTs: now(),
      paused: false
    };

    $('setup').classList.add('hidden');
    $('report').classList.add('hidden');
    $('run').classList.remove('hidden');
    $('pause').textContent = 'Pause';
    renderRun();
    loop();
  }

  function now() { return (window.performance && performance.now) ? performance.now() : Date.now(); }

  function currentSec() {
    if (!session) return 0;
    return session.acc + (session.paused ? 0 : (now() - session.startTs) / 1000);
  }

  function elapsedSec() {
    if (!session) return 0;
    var done = 0;
    for (var k = 0; k < session.i; k++) done += session.actual[k];
    return done + currentSec();
  }

  function loop() {
    if (raf) cancelAnimationFrame(raf);
    var step = function () {
      if (!session) return;
      renderRun();
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }

  function renderRun() {
    if (!session) return;
    var i = session.i;
    var cur = currentSec();
    var planned = session.planned[i];
    var remain = planned - cur;

    $('runExam').textContent = session.exam;
    $('runIndex').textContent = 'Question ' + (i + 1) + ' of ' + session.labels.length;
    $('runQuestion').textContent = session.labels[i];

    var clock = $('clock');
    if (remain >= 0) {
      clock.textContent = fmt(remain);
      clock.classList.remove('overtime');
    } else {
      clock.textContent = '+' + fmt(-remain);
      clock.classList.add('overtime');
    }

    $('clockNote').textContent =
      'planned ' + fmt(planned) + ' \u00b7 ' + session.marks[i] + ' marks' +
      (session.paused ? ' \u00b7 paused' : '');

    var el = elapsedSec();
    var pct = Math.min(100, (el / session.totalSec) * 100);
    var fill = $('barFill');
    fill.style.width = pct + '%';
    if (el > session.totalSec) fill.classList.add('over');
    else fill.classList.remove('over');

    $('elapsedNote').textContent = fmt(el) + ' used';
    $('leftNote').textContent = (el > session.totalSec ? '+' + fmt(el - session.totalSec) : fmt(session.totalSec - el)) + ' of ' + fmt(session.totalSec);
  }

  function advance(markDone) {
    if (!session) return;
    session.actual[session.i] = currentSec();
    session.i += 1;
    session.acc = 0;
    session.startTs = now();
    if (session.i >= session.labels.length) {
      finish();
    } else {
      renderRun();
    }
  }

  function finish() {
    if (raf) cancelAnimationFrame(raf);
    raf = null;
    lastReport = {
      exam: session.exam,
      labels: session.labels.slice(),
      planned: session.planned.slice(),
      actual: session.actual.slice()
    };
    $('run').classList.add('hidden');
    $('report').classList.remove('hidden');
    session = null;
    renderReport();
  }

  function renderReport() {
    // session is null here, so pass data through a local copy
    var data = lastReport;
    if (!data) return;

    var totalPlanned = data.planned.reduce(function (a, b) { return a + b; }, 0);
    var totalActual = data.actual.reduce(function (a, b) { return a + b; }, 0);
    var drift = totalActual - totalPlanned;

    $('reportTitle').textContent = data.exam;
    $('reportSub').textContent =
      'You planned ' + fmt(totalPlanned) + ' and used ' + fmt(totalActual) + '. ' +
      (drift > 0 ? 'You ran ' + fmt(drift) + ' long.' : drift < 0 ? 'You finished ' + fmt(-drift) + ' early.' : 'Exactly on budget.');

    var worst = { i: -1, d: 0 };
    data.actual.forEach(function (a, i) {
      var d = a - data.planned[i];
      if (d > worst.d) worst = { i: i, d: d };
    });

    var leak = $('leak');
    if (worst.i >= 0 && worst.d >= 30) {
      leak.innerHTML = '';
      var b = document.createElement('strong');
      b.textContent = data.labels[worst.i];
      leak.appendChild(document.createTextNode('Biggest leak: '));
      leak.appendChild(b);
      leak.appendChild(document.createTextNode(
        ' took ' + fmt(data.actual[worst.i]) + ' against a ' + fmt(data.planned[worst.i]) + ' budget, ' + fmt(worst.d) + ' over. That is where the next revision hour should go.'
      ));
      leak.classList.remove('hidden');
    } else {
      leak.classList.add('hidden');
    }

    var body = $('reportBody');
    body.innerHTML = '';
    data.labels.forEach(function (label, i) {
      var tr = document.createElement('tr');
      var d = data.actual[i] - data.planned[i];

      var c1 = document.createElement('td');
      c1.textContent = label;

      var c2 = document.createElement('td');
      c2.className = 'num';
      c2.textContent = fmt(data.planned[i]);

      var c3 = document.createElement('td');
      c3.className = 'num';
      c3.textContent = fmt(data.actual[i]);

      var c4 = document.createElement('td');
      c4.className = 'num drift ' + (d > 0 ? 'pos' : d < 0 ? 'neg' : '');
      c4.textContent = signed(d);

      tr.appendChild(c1); tr.appendChild(c2); tr.appendChild(c3); tr.appendChild(c4);
      body.appendChild(tr);
    });
  }

  /* ---------- wiring ---------- */

  $('examName').addEventListener('input', function () {
    state.exam = $('examName').value;
    save();
  });

  $('totalMin').addEventListener('input', function () {
    var v = Number($('totalMin').value);
    state.totalMin = Math.max(1, Math.min(600, v || 1));
    save();
    renderBudgetNote();
  });

  $('addQ').addEventListener('click', function () {
    state.questions.push({
      label: 'Question ' + (state.questions.length + 1),
      marks: state.questions.length ? state.questions[state.questions.length - 1].marks : 10
    });
    save();
    renderSetup();
    var inputs = $('qlist').querySelectorAll('input[type="text"]');
    if (inputs.length) inputs[inputs.length - 1].focus();
  });

  $('start').addEventListener('click', startSession);

  $('done').addEventListener('click', function () { advance(true); });
  $('skip').addEventListener('click', function () { advance(false); });

  $('plus').addEventListener('click', function () {
    if (!session) return;
    session.planned[session.i] += 60;
    renderRun();
  });

  $('pause').addEventListener('click', function () {
    if (!session) return;
    if (session.paused) {
      session.paused = false;
      session.startTs = now();
      $('pause').textContent = 'Pause';
    } else {
      session.acc = currentSec();
      session.paused = true;
      $('pause').textContent = 'Resume';
    }
    renderRun();
  });

  $('again').addEventListener('click', function () {
    $('report').classList.add('hidden');
    startSession();
  });

  $('newExam').addEventListener('click', function () {
    $('report').classList.add('hidden');
    $('setup').classList.remove('hidden');
    renderSetup();
  });

  document.addEventListener('keydown', function (e) {
    if (!session) return;
    var tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.code === 'Space') { e.preventDefault(); advance(true); }
    if (e.key === 'p' || e.key === 'P') { $('pause').click(); }
  });

  load();
  renderSetup();
})();
