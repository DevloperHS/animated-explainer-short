/* window.buildOverlays(tl, host, FILM). Every style is a pure function of timeline time. */
(function () {
  var IN = 0.28, OUT = 0.18;
  var INK = "#2B1A12";
  var ICONS = {
    clock: '<svg viewBox="0 0 32 32" fill="none" stroke="#2B1A12" stroke-width="3.5" stroke-linecap="round"><circle cx="16" cy="16" r="12.5" fill="#FFF6E6"/><path d="M16 9v7.5l5 3"/></svg>',
    repeat: '<svg viewBox="0 0 32 32" fill="none" stroke="#2B1A12" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15a8 8 0 0 1 8-8h11M21 3l5 4-5 4M26 17a8 8 0 0 1-8 8H7M11 21l-5 4 5 4"/></svg>',
    ok: '<svg viewBox="0 0 32 32" fill="none" stroke-linecap="round" stroke-linejoin="round"><circle cx="16" cy="16" r="14" fill="#2F5D50"/><path d="M9 16.5l5 5 9-10" stroke="#FFF6E6" stroke-width="4"/></svg>',
    stuck: '<svg viewBox="0 0 32 32" fill="none" stroke-linecap="round"><circle cx="16" cy="16" r="14" fill="#E4572E"/><path d="M16 8.5v9M16 23.2v.2" stroke="#FFF6E6" stroke-width="4.5"/></svg>',
    tick: '<svg viewBox="0 0 32 32" fill="none" stroke="#2F5D50" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"><path d="M7 16l7 8L28 4"/></svg>'
  };

  function el(tag, cls, parent, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function clamp(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function ramp(t, a, d) { return clamp((t - a) / d); }
  function back(p) { var s = 1.7, q = p - 1; return 1 + q * q * ((s + 1) * q + s); }
  function pulse(t, a, d) { var p = (t - a) / d; return p > 0 && p < 1 ? Math.sin(p * Math.PI) : 0; }
  function show(e, v) { e.style.visibility = v ? "inherit" : "hidden"; }
  function beatsOf(o, kind) { return (o.beats || []).filter(function (b) { return b.do === kind; }); }
  /* on-screen wording: the EDL's text cut to a few words that read on a phone */
  var SHORT = {
    "attempt #10 (same one)": "#10: SAME THING",
    "40 min": "40 MIN",
    "No definition of done": "No \u201cdone\u201d",
    "Old attempts get buried": "Old tries buried",
    "Done: read files, ran tests": "Ran the tests",
    "Stuck: 1 failing test (login)": "Stuck: login test",
    "GOAL: fix failing login test": "GOAL: fix login",
    "TRIED: config check \u2192 failed x2": "TRIED: config x2",
    "RESULT: config is fine": "RESULT: config OK",
    "NEXT: read the error log": "NEXT: error log"
  };
  function short(s) { return SHORT[s] || s; }
  function card(root, cls, pill, fix) {
    var c = el("div", "ov-card " + cls, root);
    if (pill) el("div", "ov-pill" + (fix ? " ov-fix" : ""), c, pill);
    return c;
  }
  /* height grows from 0 to h as k goes 0..1, so cards stay small until content arrives */
  function grow(e, k, h) { e.style.height = (h * k).toFixed(2) + "px"; e.style.opacity = k; show(e, k > 0); }

  /* each builder fills `root` and returns update(t) */
  var BUILD = {
    title: function (o, root) {
      var plate = el("div", "ov-plate", root);
      o.props.lines.forEach(function (s) { el("div", "", plate, s); });
    },

    chip: function (o, root) {
      var c = el("div", "ov-chip", root);
      c.innerHTML = ICONS[o.props.icon] || "";
      el("span", "", c, short(o.props.text));
    },

    counter: function (o, root) {
      var c = el("div", "ov-card ov-counter", root);
      el("span", "", c, o.props.label);
      var n = el("span", "ov-num", c);
      var sets = beatsOf(o, "set");
      return function (t) {
        var v = o.props.from, at = -9;
        sets.forEach(function (b) { if (t >= b.t) { v = b.target; at = b.t; } });
        n.textContent = v;
        n.style.transform = "scale(" + (1 + 0.16 * pulse(t, at, 0.3)) + ")";
      };
    },

    loopDiagram: function (o, root) {
      var c = card(root, "ov-loop", o.props.pill || "AGENT LOOP");
      c.insertAdjacentHTML("afterbegin",
        '<svg viewBox="0 0 620 240" fill="none" stroke="' + INK + '" stroke-width="7" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M281 70H335M322 57l15 13-15 13"/><path d="M468 113V144M456 133l12 13 12-13"/>' +
        '<path d="M339 188H285M298 175l-15 13 15 13"/><path d="M152 145V114M140 125l12-13 12 13"/></svg>');
      var pos = [[31, 33], [347, 33], [347, 151], [31, 151]];
      var words = o.props.words || o.props.nodes.map(function (s) { return String(s).toUpperCase(); });
      var nodes = o.props.nodes.map(function (s, i) {
        var n = el("div", "ov-node", c, words[i] || s);
        n.style.left = pos[i][0] + "px"; n.style.top = pos[i][1] + "px";
        return n;
      });
      var hl = beatsOf(o, "highlight");
      return function (t) {
        var cur = -1, at = -9;
        hl.forEach(function (b) { if (t >= b.t) { cur = b.target; at = b.t; } });
        nodes.forEach(function (n, i) {
          n.style.background = i === cur ? "#FFC845" : "#F1E3C8";
          n.style.transform = "scale(" + (i === cur ? 1.03 + 0.07 * pulse(t, at, 0.26) : 1) + ")";
        });
      };
    },

    /* illustrative relative units: equal-sized steps, so call n sends n units */
    barChart: function (o, root) {
      var c = card(root, "ov-bars", "TOKENS PER STEP");
      var pill = c.querySelector(".ov-pill");
      var plot = el("div", "ov-plot", c);
      var UNIT = 24, N = 5;
      var beat = beatsOf(o, "showLabel")[0];
      /* the card leaves before the close-up, so give the headline time to be read */
      var at = beat ? Math.min(beat.t, o.end - 1.15) : o.end - 1.15;
      var gap = Math.max(0.2, (at - o.start - 0.6) / (N - 1));
      var bars = [];
      for (var i = 0; i < N; i++) {
        var col = el("div", "ov-col", plot);
        var num = el("div", "ov-x", col, (i + 1) + "x");
        var bar = el("div", "ov-bar", col);
        el("div", "ov-seg-new", bar).style.height = UNIT + "px";
        if (i) el("div", "ov-seg-old", bar).style.height = UNIT * i + "px";
        bars.push({ col: col, bar: bar, num: num, t: o.start + 0.15 + gap * i });
      }
      el("div", "ov-legend", c).innerHTML = '<span><i class="ov-seg-old"></i>history</span><span><i class="ov-seg-new"></i>new</span>';
      return function (t) {
        bars.forEach(function (b) {
          var p = ramp(t, b.t, 0.3);
          b.bar.style.transform = "scaleY(" + (p ? back(p) : 0) + ")";
          b.num.style.opacity = p;
          show(b.col, p > 0);
        });
        pill.textContent = t >= at ? "HISTORY RE-SENT" : "TOKENS PER STEP";
        pill.style.transform = "translateX(-50%) scale(" + (1 + 0.1 * pulse(t, at, 0.3)) + ")";
      };
    },

    reasonCard: function (o, root) {
      var c = card(root, "ov-reason", o.props.pill || "WHY IT CIRCLES");
      /* headline holds the card until the first reason lands: no empty rows */
      var lead = el("div", "ov-lead", c, o.props.lead || "2 REASONS");
      var rows = o.props.items.map(function (s, i) {
        var r = el("div", "ov-row", c);
        el("span", "ov-badge", r, i + 1);
        el("span", "", r, short(s));
        return r;
      });
      var rev = beatsOf(o, "reveal");
      return function (t) {
        rows.forEach(function (r, i) {
          var b = rev.filter(function (x) { return x.target === i; })[0];
          /* a reveal at the card's own start is a recap: show it settled */
          /* a late reveal is pulled forward so it can be read before the card leaves */
          var p = !b ? 0 : b.t <= o.start + 0.01 ? 1 : ramp(t, Math.min(b.t, o.end - 1.5), 0.24);
          grow(r, p, 66);
          r.style.transform = "translateX(" + (1 - p) * 18 + "px)";
          if (i === 0) lead.style.display = p > 0 ? "none" : "block";
        });
      };
    },

    fixCard: function (o, root, FILM) {
      var p = o.props;
      var c = card(root, "ov-fixcard", (p.pill || "FIX") + " " + p.num, true);
      el("div", "ov-head", c, p.title);
      var head = c.querySelector(".ov-head"), pill = c.querySelector(".ov-pill");
      if (p.code) el("div", "ov-code", c, p.code);
      if (p.extra === "tickets") {
        var wrap = el("div", "ov-tix", c);
        var grid = el("div", "ov-tixgrid", wrap);
        var left = el("div", "ov-left", wrap);
        var num = el("span", "", left);
        left.appendChild(document.createTextNode("left"));
        var tix = [];
        for (var i = 0; i < 25; i++) tix.push(el("b", "", grid));
        var ev = FILM.edl.events.tickets;
        return function (t) {
          var n = 25;
          ev.forEach(function (e) { if (t >= e.t) n = e.remaining; });
          num.textContent = n;
          tix.forEach(function (b, i) { b.className = i < n ? "" : "ov-used"; });
        };
      }
      if (p.extra === "notes") {
        var box = el("div", "ov-notes", c);
        var lines = p.notes.map(function (s) {
          var row = el("div", "ov-line", box);
          var span = el("span", "", row);
          var txt = el("span", "", span);
          var strike = el("i", "ov-strike", span);
          return { row: row, txt: txt, strike: strike, s: short(s) };
        });
        var types = FILM.edl.events.notesType;
        var strikes = beatsOf(o, "strike"), his = beatsOf(o, "highlight");
        return function (t) {
          /* the headline gives way to the file as the first line is typed */
          var open = t >= types[0].t;
          head.style.display = open ? "none" : "block";
          box.style.display = open ? "block" : "none";
          pill.textContent = open ? (p.pill || "FIX") + " " + p.num + ": NOTES" : (p.pill || "FIX") + " " + p.num;
          lines.forEach(function (l, i) {
            var ty = types[i].t;
            var next = types[i + 1] ? types[i + 1].t : ty + 0.5;
            var k = ramp(t, ty, Math.min(0.45, (next - ty) * 0.85));
            /* a row exists only once it has text */
            var n = Math.round(k * l.s.length);
            l.row.style.display = n > 0 ? "block" : "none";
            l.txt.textContent = l.s.slice(0, n);
            var st = 0, hi = false;
            strikes.forEach(function (b) { if (b.target === i) st = ramp(t, b.t, 0.22); });
            his.forEach(function (b) { if (b.target === i && t >= b.t) hi = true; });
            l.strike.style.width = st * 100 + "%";
            l.txt.style.opacity = 1 - 0.4 * st;
            l.row.style.background = hi ? "#FFC845" : "transparent";
          });
        };
      }
    },

    reportCard: function (o, root) {
      var c = card(root, "ov-report", o.props.pill || "STEP REPORT", true);
      var rows = o.props.rows.map(function (s, i) {
        var r = el("div", "ov-row", c);
        r.innerHTML = /^stuck/i.test(s) ? ICONS.stuck : ICONS.ok;
        el("span", "", r, short(s));
        return r;
      });
      return function (t) {
        rows.forEach(function (r, i) {
          var p = ramp(t, o.start + 0.12 + 0.4 * i, 0.22);
          grow(r, p, 74);
          r.style.transform = "translateX(" + (1 - p) * 18 + "px)";
        });
      };
    },

    recapCard: function (o, root) {
      var c = card(root, "ov-recap");
      var rows = o.props.rows.map(function (s) {
        var r = el("div", "ov-row", c);
        var box = el("span", "ov-box", r);
        box.innerHTML = ICONS.tick;
        el("span", "", r, s);
        return { r: r, mark: box.firstChild };
      });
      var stamp = el("div", "ov-stamp", c, o.props.stamp);
      var ticks = beatsOf(o, "tick"), sb = beatsOf(o, "stamp")[0];
      return function (t) {
        rows.forEach(function (row, i) {
          var b = ticks.filter(function (x) { return x.target === i; })[0];
          var p = b ? ramp(t, b.t, 0.24) : 0;
          show(row.mark, p > 0);
          row.mark.style.transform = "scale(" + (p ? back(p) : 0) + ")";
          row.r.style.opacity = 0.5 + 0.5 * p;
        });
        var k = sb ? ramp(t, sb.t, 0.2) : 0;
        stamp.style.display = k > 0 ? "block" : "none";
        stamp.style.opacity = Math.min(1, k * 2);
        stamp.style.transform = "rotate(-4deg) scale(" + (1 + 0.7 * (1 - k) * (1 - k)) + ")";
      };
    }
  };

  /* y of each item's top edge; everything stays inside y 195-470 (pills sit 26px above their card) */
  var TOP = { title: 198, chip: 384, counter: 200, loopDiagram: 223, barChart: 223, reasonCard: 223, fixCard: 223, reportCard: 223, recapCard: 200 };

  window.buildOverlays = function (tl, host, FILM) {
    var edl = FILM.edl;
    var list = edl.overlays.map(function (o) { return Object.assign({}, o); });

    /* never leave a card over an extreme close-up */
    list.forEach(function (o) {
      edl.shots.forEach(function (s) {
        if (s.cam === "NOOR_ECU" && o.start < s.start && o.end > s.start) o.end = s.start;
        /* pip drives up the frame in the straight-line top-down: clear the notes before it gets there */
        if (edl.profile === "agent-loops" && s.id === "S23" && o.props.extra === "notes") o.end = Math.min(o.end, s.start + 0.9);
      });
    });

    var items = list.map(function (o) {
      var root = el("div", "ov-item ov-t-" + o.type, host);
      root.setAttribute("data-ov", o.id);
      if (o.type !== "title") root.style.top = TOP[o.type] + "px";
      /* a chip sharing the screen with the title sits under it; alone it goes to the top */
      if (o.type === "chip" && !list.some(function (x) { return x.type === "title" && x.start < o.end && o.start < x.end; })) root.style.top = "200px";
      var update = BUILD[o.type](o, root, FILM);
      /* O08 -> O08b: same card carrying on, so swap with no exit/entry */
      var joinsPrev = list.some(function (x) { return x !== o && x.type === o.type && x.props.title && x.props.title === o.props.title && Math.abs(x.end - o.start) < 0.02; });
      var joinsNext = list.some(function (x) { return x !== o && x.type === o.type && x.props.title && x.props.title === o.props.title && Math.abs(x.start - o.end) < 0.02; });
      return { o: o, root: root, update: update, noIn: o.start <= 0 || joinsPrev, noOut: joinsNext };
    });

    function render(t) {
      items.forEach(function (it) {
        var o = it.o, on = t >= o.start - 1e-4 && t < o.end - 1e-4;
        it.root.style.visibility = on ? "visible" : "hidden";
        if (!on) return;
        var pin = it.noIn ? 1 : ramp(t, o.start, IN);
        var pout = it.noOut ? 0 : ramp(t, o.end - OUT, OUT);
        it.root.style.opacity = Math.min(1, pin * 2.5) * (1 - pout);
        it.root.style.transform = "scale(" + ((0.7 + 0.3 * back(pin)) * (1 - 0.08 * pout)) + ")";
        if (it.update) it.update(t);
      });
    }

    var D = edl.duration;
    var clock = { v: 0, get t() { return this.v; }, set t(x) { this.v = x; render(x); } };
    tl.fromTo(clock, { t: 0 }, { t: D, duration: D, ease: "none" }, 0);
    render(0);
  };
})();
