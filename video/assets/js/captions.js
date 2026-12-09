/* window.buildCaptions(tl, host, FILM). Call after fonts have loaded (text is measured here).
   Every style is a pure function of timeline time. */
(function () {
  var SIZE = 50, MIN = 34, MAXW = 480, MAXCH = 18, PAUSE = 0.22, HOLD = 0.28;
  /* the only highlight colour: the active word. Everything else is white. */
  var ACTIVE = "#FFC845";

  /* split a phrase into chunks of <=4 words / <=18 chars: fewest chunks, no orphans, balanced */
  function split(words) {
    var best = [{ cost: 0, cut: [] }];
    for (var i = 1; i <= words.length; i++) {
      best[i] = null;
      for (var j = Math.max(0, i - 4); j < i; j++) {
        var part = words.slice(j, i);
        var len = part.map(function (w) { return w.text; }).join(" ").length;
        if (len > MAXCH && part.length > 1) continue;
        var cost = best[j].cost + 1000 + (part.length === 1 ? 600 : 0) + (MAXCH - len) * (MAXCH - len);
        if (!best[i] || cost < best[i].cost) best[i] = { cost: cost, cut: best[j].cut.concat([part]) };
      }
    }
    return best[words.length].cut;
  }

  function groupLine(line) {
    var out = [], phrase = [];
    line.words.forEach(function (w, i) {
      phrase.push(w);
      var next = line.words[i + 1];
      if (!next || /[.,!?:;]$/.test(w.text) || next.start - w.end > PAUSE) {
        out = out.concat(split(phrase));
        phrase = [];
      }
    });
    return out.map(function (ws) { return { speaker: line.speaker, words: ws }; });
  }

  window.buildCaptions = function (tl, host, FILM) {
    var groups = [];
    FILM.timing.lines.forEach(function (l) {
      groups = groups.concat(groupLine(l));
    });

    var ctx = document.createElement("canvas").getContext("2d");
    ctx.font = "700 " + SIZE + "px UIPoppins";

    groups.forEach(function (g, i) {
      g.start = g.words[0].start;
      var last = g.words[g.words.length - 1];
      var next = groups[i + 1] ? groups[i + 1].words[0].start : FILM.timing.duration;
      g.end = Math.min(next, last.end + HOLD);

      var el = document.createElement("div");
      el.className = "cap-group";
      /* fit: text + gaps + room for the 1.1x active word and the stroke */
      var gapEm = 0.44;
      var widths = g.words.map(function (w) { return ctx.measureText(w.text).width; });
      var wEm = (widths.reduce(function (a, b) { return a + b; }, 0) + 0.1 * Math.max.apply(null, widths)) / SIZE + gapEm * (g.words.length - 1);
      var size = Math.max(MIN, Math.min(SIZE, Math.floor((MAXW - 14) / wEm)));
      el.style.fontSize = size + "px";
      el.style.columnGap = (gapEm * size).toFixed(1) + "px";
      g.spans = g.words.map(function (w) {
        var s = document.createElement("span");
        s.className = "cap-word";
        s.textContent = w.text;
        el.appendChild(s);
        return s;
      });
      host.appendChild(el);
      g.el = el;
    });

    function render(t) {
      groups.forEach(function (g) {
        var on = t >= g.start - 1e-4 && t < g.end - 1e-4;
        g.el.style.visibility = on ? "visible" : "hidden";
        if (!on) return;
        g.words.forEach(function (w, i) {
          var until = g.words[i + 1] ? g.words[i + 1].start : g.end;
          var active = t >= w.start - 1e-4 && t < until - 1e-4;
          var k = active ? Math.min(1, 0.5 + (t - w.start) / 0.16) : 0;
          g.spans[i].style.color = active ? ACTIVE : "#FFFFFF";
          g.spans[i].style.transform = "scale(" + (1 + 0.1 * k) + ")";
        });
      });
    }

    var D = FILM.edl.duration;
    var clock = { v: 0, get t() { return this.v; }, set t(x) { this.v = x; render(x); } };
    tl.fromTo(clock, { t: 0 }, { t: D, duration: D, ease: "none" }, 0);
    render(0);
    window.__captionGroups = groups.map(function (g) {
      return { start: g.start, end: g.end, text: g.words.map(function (w) { return w.text; }).join(" "), size: g.el.style.fontSize };
    });
  };
})();
