/* =============================================================================
   sections.js — Skills, Education and readme.txt
   -----------------------------------------------------------------------------
     skills      the tools go round on three orbits, and the middle tells about
                 one of them at a time
     education   a circuit board: three chips, and a current that lights them
     readme.txt  a cat asleep on a letter; wake it and the letter can be read

   Every word comes from public-content.js. Without GSAP, or when the visitor
   asked for less motion, each section is still and complete: every tool can be
   picked, every chip is lit, and the letter opens at once.
   ========================================================================== */

(function (global) {
  'use strict';

  var C = global.PUBLIC_CONTENT;
  var gsap = global.gsap;
  var calm = global.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var moving = !!gsap && !calm;

  function $(id) { return document.getElementById(id); }
  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }
  function svg(tag, attributes, parent) {
    var node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.keys(attributes).forEach(function (name) { node.setAttribute(name, attributes[name]); });
    if (parent) parent.appendChild(node);
    return node;
  }
  function narrow(width) { return global.matchMedia('(max-width: ' + width + 'px)').matches; }
  /* Nothing here moves while it is off screen. */
  function whileSeen(node, change) {
    new IntersectionObserver(function (entries) {
      change(entries[entries.length - 1].isIntersecting);
    }, { threshold: 0.12 }).observe(node);
  }

  /* ================================================================== */
  /* SKILLS — the orbit                                                  */
  /* ================================================================== */

  var ICONS = {
    'React':
      'M2 12a10 3.9 0 1 0 20 0a10 3.9 0 1 0-20 0M7 3.34a3.9 10 -30 1 0 10 17.32a3.9 10 -30 1 0-10-17.32M17 3.34a3.9 10 30 1 0-10 17.32a3.9 10 30 1 0 10-17.32M11 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0',
    'Next.js':
      'M2 12a10 10 0 1 0 20 0a10 10 0 1 0-20 0M9 16V8l7.5 10M15.5 8v5.5',
    'Vue.js':
      'M2 4l10 17L22 4h-4l-6 10L6 4ZM9 4l3 5 3-5',
    'Vuex':
      'M3 4l7 12M21 4l-7 12M8 4l4 7 4-7M8 20.5h8',
    'TypeScript':
      'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM6.5 11h5M9 11v6.5M17.8 12c-.7-1.2-3.8-1.3-3.8.5 0 1.8 3.9 1 3.9 3.1 0 2-3.2 2-4.2.6',
    'JavaScript':
      'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM10.5 11v4.8c0 2-2.8 2.2-3.5.5M17.8 12c-.7-1.2-3.8-1.3-3.8.5 0 1.8 3.9 1 3.9 3.1 0 2-3.2 2-4.2.6',
    'HTML':
      'M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 4.5l-3 15',
    'CSS':
      'M9 3.5C5.5 3.5 7 8 6.5 10 6.2 11.3 5 12 3.5 12 5 12 6.2 12.7 6.5 14c.5 2-1 6.5 2.5 6.5M15 3.5c3.5 0 2 4.5 2.5 6.5.3 1.3 1.5 2 3 2-1.5 0-2.7.7-3 2-.5 2 1 6.5-2.5 6.5',
    'Tailwind CSS':
      'M6.5 10.5c1-3.8 3.2-5 5.8-3.4s4 3 7.2-1M3.5 17.5c1-3.8 3.2-5 5.8-3.4s4 3 7.2-1',
    'Charts':
      'M3.5 3.5v17h17M8 16v-4M12.5 16V7M17 16v-6',
    'Node.js':
      'M12 2.3l8.4 4.85v9.7L12 21.7l-8.4-4.85v-9.7ZM9 15.5v-7l6 7v-7',
    'Express.js':
      'M2.5 12H8M8 12l5-6h8M8 12l5 6h8M18 3l3 3-3 3M18 15l3 3-3 3',
    'MySQL':
      'M4 6c0-4 16-4 16 0s-16 4-16 0M4 6v12c0 4 16 4 16 0V6M4 12c0 4 16 4 16 0',
    'REST APIs':
      'M3 8h16M15 4l4 4-4 4M21 16H5M9 12l-4 4 4 4',
    'BFF':
      'M12 2l9.5 5-9.5 5-9.5-5ZM2.5 12l9.5 5 9.5-5M2.5 16.8l9.5 5 9.5-5',
    'Firebase':
      'M12.5 2c.5 4.5 6 6.5 6 12.2a6.5 6.5 0 0 1-13 0c0-3.2 1.5-5 2.7-6.7.4 1.8 1 2.6 2.2 3.2C10.1 7.5 11 4.5 12.5 2Z',
    'Git':
      'M6 8v8M3.5 5.5a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M3.5 18.5a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M15.5 8.5a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M18 11c0 4.5-7 3.5-10.3 5.7',
    'GitHub Actions':
      'M2.5 5.5a3 3 0 1 0 6 0a3 3 0 1 0-6 0M5.5 8.5v3a4 4 0 0 0 4 4H12M12 15.5a4.8 4.8 0 1 0 9.6 0a4.8 4.8 0 1 0-9.6 0M14.7 15.6l1.5 1.5 2.7-3',
    'CI/CD':
      'M12 12c-2-3.2-3.5-4.7-5.5-4.7a4.7 4.7 0 0 0 0 9.4c2 0 3.5-1.5 5.5-4.7s3.5-4.7 5.5-4.7a4.7 4.7 0 0 1 0 9.4c-2 0-3.5-1.5-5.5-4.7Z',
    'Docker':
      'M2 12h16.5c1.7 0 2.8-1 3.3-2.7M2 12c0 5 3 8 8 8 6 0 9-3.5 10-8.2M4.5 12V8.8h9.9V12M7.8 12V5.6h6.6v3.2M11.1 12V5.6',
    'Vercel':
      'M12 3.5l10 17H2Z',
    'Android bridge':
      'M3.5 18a8.5 8.5 0 0 1 17 0ZM7.5 10.7L5.5 7M16.5 10.7L18.5 7M8.5 14.5v.1M15.5 14.5v.1',
    'GPS':
      'M12 22c5-5.5 7.5-8.7 7.5-12.2a7.5 7.5 0 0 0-15 0C4.5 13.3 7 16.5 12 22ZM9.3 9.7a2.7 2.7 0 1 0 5.4 0a2.7 2.7 0 1 0-5.4 0',
    'HTML5':
      'M5 4.5h14a2.5 2.5 0 0 1 2.5 2.5v10a2.5 2.5 0 0 1-2.5 2.5H5A2.5 2.5 0 0 1 2.5 17V7A2.5 2.5 0 0 1 5 4.5ZM10 8.7l5.5 3.3-5.5 3.3Z',
    'Responsive':
      'M12 16H4a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 4 4h13a1.5 1.5 0 0 1 1.5 1.5V7M7 20h5M16.5 10H20a1.5 1.5 0 0 1 1.5 1.5v7A1.5 1.5 0 0 1 20 20h-3.5a1.5 1.5 0 0 1-1.5-1.5v-7a1.5 1.5 0 0 1 1.5-1.5Z'
  };

  var SPEEDS = [1, -0.72, 0.55];   /* the middle ring runs the other way */
  var NEXT_AFTER = 3200;           /* how long one tool is talked about */
  var REST_AFTER_TAP = 7000;       /* long enough to read what was tapped */

  function initOrbit() {
    var orbit = $('orbit');
    if (!orbit) return;
    var rings = $('orbitRings');
    var moons = [];
    var shape = {};
    var picked = null;
    var turned = 0;
    var pickedAt = 0;
    var restUntil = 0;
    var hovered = false;
    var focused = false;

    function pick(moon) {
      if (picked) picked.node.classList.remove('is-on');
      picked = moon;
      moon.node.classList.add('is-on');
      pickedAt = Date.now();
      $('orbitName').textContent = moon.name;
      $('orbitNote').textContent = moon.note;
      if (moving) {
        gsap.fromTo([$('orbitName'), $('orbitNote')], { opacity: 0, y: 10 },
          { opacity: 1, y: 0, duration: 0.4, stagger: 0.06, overwrite: true });
      }
    }

    C.orbit.rings.forEach(function (skills, r) {
      svg('ellipse', { cx: '50%' }, rings);
      skills.forEach(function (skill, i) {
        var node = el('button', 'moon');
        node.type = 'button';
        node.setAttribute('aria-label', skill.name + '. ' + skill.note);
        var face = el('span', 'moon__face');
        var icon = svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' });
        svg('path', { d: ICONS[skill.name] }, icon);
        face.appendChild(icon);
        node.appendChild(face);
        node.appendChild(el('span', 'moon__name', skill.name));
        orbit.appendChild(node);

        /* Rings start turned from each other, or the first of each would
         * stand in one line. */
        var moon = { node: node, name: skill.name, note: skill.note, ring: r, at: i / skills.length * Math.PI * 2 + r * 0.5 };
        moons.push(moon);

        node.addEventListener('pointerenter', function (e) {
          if (e.pointerType !== 'mouse') return;
          hovered = true;
          pick(moon);
        });
        node.addEventListener('pointerleave', function () { hovered = false; });
        node.addEventListener('focus', function () {
          if (!node.matches(':focus-visible')) return;
          focused = true;
          pick(moon);
        });
        node.addEventListener('blur', function () { focused = false; });
        /* A finger never leaves, so a tap rests the orbit for a while
         * instead of until the next one. */
        node.addEventListener('click', function () {
          restUntil = Date.now() + REST_AFTER_TAP;
          pick(moon);
        });
      });
    });

    function place() {
      moons.forEach(function (moon) {
        var angle = moon.at + turned * SPEEDS[moon.ring];
        var near = Math.sin(angle);
        var scale = shape.phone ? 1 : (0.94 + near * 0.08) * Math.min(1, shape.height / 760);
        moon.node.style.transform =
          'translate(' + (shape.width / 2 + Math.cos(angle) * shape.rx[moon.ring]).toFixed(1) + 'px,' +
          (shape.cy + near * shape.ry[moon.ring]).toFixed(1) + 'px) scale(' + scale.toFixed(3) + ')';
      });
    }

    function fit() {
      var width = orbit.clientWidth;
      var height = orbit.clientHeight;
      var phone = narrow(820);
      function of(size) { return function (part) { return size * part; }; }
      shape = {
        phone: phone, width: width, height: height,
        /* Labels are up to 88px wide, and half of one has to fit past the
         * outer ring, so on a narrow window all three draw in. */
        rx: phone ? [0.17, 0.30, 0.43].map(of(width))
          : [0.58, 0.81, 1].map(of(Math.min(0.455 * width, width / 2 - 56))),
        ry: phone ? [82, 147, 212] : [0.18, 0.295, 0.41].map(of(height)),
        cy: phone ? 385 : height * 0.47
      };
      Array.prototype.forEach.call(rings.children, function (ellipse, r) {
        ellipse.setAttribute('cy', shape.cy);
        ellipse.setAttribute('rx', shape.rx[r]);
        ellipse.setAttribute('ry', shape.ry[r]);
      });
      place();
    }

    fit();
    new ResizeObserver(fit).observe(orbit);
    pick(moons.filter(function (moon) { return moon.name === C.orbit.first; })[0] || moons[0]);

    if (!moving) return;
    var seen = false;
    whileSeen(orbit, function (now) {
      seen = now;
      orbit.classList.toggle('is-turning', now);
    });
    gsap.ticker.add(function (time, passed) {
      if (!seen || hovered || focused || Date.now() < restUntil) return;
      turned += Math.min(passed, 50) * 0.00011;
      place();
      /* Seven on, so the light jumps between rings instead of creeping
       * round one. */
      if (Date.now() - pickedAt > NEXT_AFTER) pick(moons[(moons.indexOf(picked) + 7) % moons.length]);
    });
  }

  /* ================================================================== */
  /* EDUCATION — the circuit board                                       */
  /* ================================================================== */

  var LINES = 5;            /* traces between two chips */
  var PULSE = 46;           /* length of the light on a trace */
  var AGAIN_AFTER = 2600;

  function chip(record) {
    var node = el('li', 'chip');
    node.appendChild(el('p', 'chip__years', record.years));
    node.appendChild(el('h3', 'chip__name', record.name));
    node.appendChild(el('p', 'chip__what', record.what));
    node.appendChild(el('p', 'chip__where', record.where));
    if (record.note) node.appendChild(el('p', 'chip__note', record.note));
    return node;
  }

  function initBoard() {
    var board = $('board');
    if (!board) return;
    var list = $('eduChips');
    var traces = $('boardTraces');
    var e = C.education;
    var runs = [];

    /* Oldest first: the current runs the way the years did. */
    e.priorRecords.slice().reverse().map(function (record) {
      return { name: record.abbr, years: record.years, what: record.title, where: record.institution };
    }).concat({
      name: e.degreeShort, years: e.yearPerOldPortfolio, what: e.field, where: e.institutionFull, note: e.awardedNote
    }).forEach(function (record) { list.appendChild(chip(record)); });
    var chips = Array.prototype.slice.call(list.children);

    /* Offsets, not rects: the window this sits in opens from the dock at a
     * twelfth of its size, and a rect read then would be a twelfth too. */
    function boxOf(node) {
      var left = list.offsetLeft + node.offsetLeft;
      var top = list.offsetTop + node.offsetTop;
      return {
        left: left, top: top, right: left + node.offsetWidth, bottom: top + node.offsetHeight,
        width: node.offsetWidth, midX: left + node.offsetWidth / 2, midY: top + node.offsetHeight / 2
      };
    }

    function wire() {
      var stacked = narrow(900);
      var boxes = chips.map(boxOf);
      traces.textContent = '';
      runs = [];
      var under = svg('g', {}, traces);
      var over = svg('g', {}, traces);
      var pins = svg('g', {}, traces);

      function line(path) { svg('path', { d: path, 'class': 'board__trace' }, under); }
      function pin(x, y, wide, high) {
        svg('rect', { 'class': 'board__pin', x: x - wide / 2, y: y - high / 2, width: wide, height: high, rx: 2 }, pins);
      }
      function across(a, b, shift) {
        var from = a.midY + shift;
        var to = b.midY + shift;
        var way = to > from ? 1 : -1;
        var slope = Math.min(Math.abs(to - from), b.left - a.right - 20);
        var bend = (a.right + b.left) / 2 - slope / 2 - way * shift * 0.4;
        to = from + way * slope;
        pin(a.right, from, 16, 10);
        pin(b.left, to, 16, 10);
        return 'M' + a.right + ' ' + from + 'H' + bend + 'L' + (bend + slope) + ' ' + to + 'H' + b.left;
      }
      function down(a, b, shift) {
        var from = a.midX + shift - 18;
        var bend = (a.bottom + b.top) / 2 - 18 - shift * 0.2;
        pin(from, a.bottom, 10, 16);
        pin(from + 36, b.top, 10, 16);
        return 'M' + from + ' ' + a.bottom + 'V' + bend + 'L' + (from + 36) + ' ' + (bend + 36) + 'V' + b.top;
      }

      for (var i = 0; i < boxes.length - 1; i++) {
        var run = [];
        for (var n = 0; n < LINES; n++) {
          var path = (stacked ? down : across)(boxes[i], boxes[i + 1], (n - 2) * 24);
          line(path);
          run.push([
            svg('path', { d: path, 'class': 'board__pulse board__pulse--halo' }, over),
            svg('path', { d: path, 'class': 'board__pulse' }, over)
          ]);
        }
        runs.push(run);
      }

      /* Loose ends that run off to a hole in the board, so the chips sit on
       * something. A phone has no room for them. */
      if (stacked) return;
      boxes.forEach(function (box, i) {
        for (var n = 0; n < 7; n++) {
          var x = box.left + box.width * (n + 1) / 8;
          var aside = (n < 3 ? -1 : 1) * (18 + (n * 11) % 22);
          loose(x, aside, box.top, -1, Math.min(box.top - 30, 40 + (n * 37 + i * 23) % 62));
          loose(x, aside, box.bottom, 1, Math.min(board.offsetHeight - box.bottom - 30, 40 + (n * 29 + i * 31) % 62));
        }
      });
      function loose(x, aside, y, way, length) {
        if (length < Math.abs(aside) + 14) return;
        var end = y + way * length;
        line('M' + x + ' ' + y + 'V' + (end - way * Math.abs(aside)) + 'L' + (x + aside) + ' ' + end);
        svg('circle', { 'class': 'board__hole', cx: x + aside, cy: end, r: 6 }, under);
        pin(x, y, 10, 16);
      }
    }

    function light(i) {
      chips[i].classList.add('is-lit');
      if (moving) gsap.fromTo(chips[i], { scale: 1.035 }, { scale: 1, duration: 0.5, ease: 'power2.out', clearProps: 'transform' });
    }

    function send(run, arrived) {
      run.forEach(function (pair, n) {
        pair.forEach(function (path, front) {
          var length = path.getTotalLength();
          path.style.strokeDasharray = PULSE + ' ' + (length + PULSE + 14);
          gsap.fromTo(path, { strokeDashoffset: PULSE, opacity: front ? 1 : 0.28 }, {
            strokeDashoffset: -length, duration: 0.85, delay: n * 0.07, ease: 'power1.in',
            onComplete: function () {
              path.style.opacity = 0;
              if (n === 2 && front) arrived();
            }
          });
        });
      });
    }

    wire();
    new ResizeObserver(wire).observe(board);

    if (!moving) {
      chips.forEach(function (node, i) { light(i); });
      return;
    }
    var seen = false;
    var powered = false;
    function surge(i) {
      if (!seen && i === 0) { powered = false; return; }
      light(i);
      if (runs[i]) send(runs[i], function () { surge(i + 1); });
      else global.setTimeout(function () { surge(0); }, AGAIN_AFTER);
    }
    whileSeen(list, function (now) {
      seen = now;
      if (!now || powered) return;
      powered = true;
      global.setTimeout(function () { surge(0); }, 350);
    });
  }

  /* ================================================================== */
  /* README — the cat on the letter                                      */
  /* ================================================================== */

  /* The letter is the text the terminal prints for "cat readme.txt", so it is
   * read from those lines: a line ending in a colon heads a list, "- " is an
   * item, and a dash starts the signature. */
  function writeLetter(letter) {
    var lines = C.readme.body.filter(function (line) { return line !== ''; });
    var rest = el('div', 'letter__rest');
    rest.id = 'letterRest';
    var lists = rest.appendChild(el('div', 'letter__lists'));
    var list = null;
    letter.appendChild(el('p', 'letter__hi', lines[0]));
    letter.appendChild(el('p', 'letter__lead', lines[1]));
    lines.slice(2).forEach(function (line) {
      if (/:$/.test(line)) {
        var part = lists.appendChild(el('div'));
        part.appendChild(el('h3', 'letter__head', line.slice(0, -1)));
        list = part.appendChild(el('ul', 'letter__list'));
      } else if (/^\s*- /.test(line)) {
        list.appendChild(el('li', '', line.replace(/^\s*- /, '')));
      } else if (/^— /.test(line)) {
        var sign = rest.appendChild(el('p', 'letter__sign', line + ' '));
        sign.appendChild(el('span')).id = 'catMood';
      } else if (!/^\s*\(/.test(line)) {
        rest.appendChild(el('p', 'letter__text', line));
      }
    });
    letter.appendChild(rest);
    return rest;
  }

  function initCat() {
    var den = $('den');
    if (!den) return;
    var cat = $('cat');
    var letter = $('readmeFile');
    var rest = writeLetter(letter);
    var words = C.readme.cat;
    var jumping = false;

    /* The letter folds away above a reader who has come down to the cat, and
     * would leave them in the next section. */
    function follow() {
      if (den.getBoundingClientRect().top < 0) global.App.goTo('#readme');
    }

    function set(awake) {
      var say = awake ? words.awake : words.asleep;
      den.classList.toggle('is-awake', awake);
      cat.setAttribute('aria-expanded', String(awake));
      cat.setAttribute('aria-label', say.label);
      $('denHint').textContent = say.hint;
      $('catMood').textContent = say.mood;
    }
    set(false);

    function jump(awake) {
      jumping = true;
      var before = letter.offsetHeight;
      gsap.timeline({ onComplete: function () { jumping = false; } })
        .to(cat, { scaleY: 0.8, scaleX: 1.06, transformOrigin: '50% 100%', duration: 0.16, ease: 'power2.out' })
        .to(cat, { y: -70, scaleY: 1.1, scaleX: 0.95, opacity: 0, duration: 0.2, ease: 'power2.out' })
        .add(function () {
          /* Changed while the cat is in the air, so it lands beside the
           * letter instead of sliding there. */
          set(awake);
          gsap.fromTo(letter, { height: before },
            { height: letter.offsetHeight, duration: 0.75, ease: 'power3.inOut', clearProps: 'height' });
          if (!awake) { follow(); return; }
          gsap.from(rest.querySelectorAll('h3, li, p'), {
            opacity: 0, y: 16, duration: 0.4, stagger: 0.07, delay: 0.4, ease: 'power2.out', clearProps: 'all'
          });
        })
        .fromTo(cat, { y: -150, opacity: 0, scaleX: 0.94, scaleY: 1.1 }, { y: 0, opacity: 1, duration: 0.38, ease: 'power2.in' })
        .to(cat, { scaleY: 0.88, scaleX: 1.07, duration: 0.1 })
        .to(cat, { scaleY: 1, scaleX: 1, duration: 0.6, ease: 'elastic.out(1, .45)', clearProps: 'transform,opacity' });
    }

    cat.addEventListener('click', function () {
      var awake = !den.classList.contains('is-awake');
      if (!moving) { set(awake); if (!awake) follow(); }
      else if (!jumping) jump(awake);
    });

    /* Awake, it follows the pointer with its eyes. */
    if (!moving) return;
    var head = $('catHead');
    var pupils = head.querySelectorAll('.cat__slit');
    function part(value) { return Math.max(-1, Math.min(1, value)); }
    document.addEventListener('pointermove', function (e) {
      if (!den.classList.contains('is-awake')) return;
      var box = head.getBoundingClientRect();
      if (box.bottom < 0 || box.top > global.innerHeight) return;
      var x = part((e.clientX - box.left - box.width / 2) / 380);
      var y = part((e.clientY - box.top - box.height / 2) / 300);
      gsap.to(pupils, { x: x * 13, y: y * 7, duration: 0.3, overwrite: true });
      gsap.to(head, { rotation: x * 7, y: y * 5, svgOrigin: '180 230', duration: 0.6, overwrite: true });
    }, { passive: true });
  }

  function init() {
    initOrbit();
    initBoard();
    initCat();
  }

  global.Sections = { init: init };
})(window);
