/* =============================================================================
   scenes.js — the big moments
   -----------------------------------------------------------------------------
     1. opening     the page starts inside Jarvis's screen and pulls back
     2. scrolling   the wheel glides instead of stepping
     3. windows     each section opens out of its own dock icon
     4. the road    the career as a drive, moved by the scroll
     5. projects    cards stack, and each screenshot turns to face you
     6. keyboard    a wave runs over the keys
     7. last call   the board flips, the pass tears, the stamp lands

   Runs on GSAP, ScrollTrigger and Lenis, all served from vendor/. If they are
   missing, or the visitor asked for less motion, every section is shown in
   its finished state: nothing is ever hidden waiting for a scene.
   ========================================================================== */

(function (global) {
  'use strict';

  var C = global.PUBLIC_CONTENT;
  var gsap = global.gsap;
  var ScrollTrigger = global.ScrollTrigger;
  var root = document.documentElement;
  var lenis = null;

  function $(id) { return document.getElementById(id); }
  function all(selector, within) {
    return Array.prototype.slice.call((within || document).querySelectorAll(selector));
  }
  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }
  function clamp(low, high, value) { return Math.max(low, Math.min(high, value)); }

  var calm = global.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var moving = !!(gsap && ScrollTrigger) && !calm;

  /* ================================================================== */
  /* 1. OPENING                                                          */
  /* ================================================================== */

  function willOpen() { return moving && root.classList.contains('is-opening'); }

  function opened(played) {
    root.classList.remove('is-opening');
    root.setAttribute('data-opened', played ? 'played' : 'skipped');
    document.dispatchEvent(new CustomEvent('scene:opened', { detail: { played: played } }));
  }

  function playOpening() {
    if (!willOpen()) { opened(false); return; }

    var robot = $('robot');
    var art = robot.querySelector('.robot__art');
    var lead = $('heroLead');
    var words = lead.textContent;

    /* What the screen says while the camera is inside it. */
    var boot = el('div', 'robot__boot');
    boot.setAttribute('aria-hidden', 'true');
    C.hero.boot.forEach(function (line) {
      boot.appendChild(el('div', null, line || '\u00a0'));
    });
    robot.querySelector('.robot__btn').appendChild(boot);

    /* The lead falls in letter by letter. Letters are grouped by word so a
     * line can still only break at a space. */
    lead.textContent = '';
    words.split(' ').forEach(function (word, i) {
      if (i) lead.appendChild(document.createTextNode(' '));
      var group = el('span', 'hero__fall');
      word.split('').forEach(function (letter) { group.appendChild(el('span', null, letter)); });
      lead.appendChild(group);
    });

    /* Far enough in that the glass covers the window on any screen. The
     * glass is 216 x 176 of the drawing's 320 x 400, centred on 160, 140. */
    var box = art.getBoundingClientRect();
    var scale = Math.max(global.innerWidth / (box.width * 0.6),
                         global.innerHeight / (box.height * 0.39));
    var from = {
      x: global.innerWidth / 2 - (box.left + box.width / 2),
      y: global.innerHeight / 2 - (box.top + box.height * 0.35),
      scale: scale
    };
    /* The words start near the window's left edge, whatever its shape. */
    var button = robot.querySelector('.robot__btn');
    var margin = global.innerWidth * 0.08;
    boot.style.left = (button.offsetWidth / 2 - (global.innerWidth / 2 - margin) / scale) + 'px';
    boot.style.top = (box.height * 0.35 - global.innerHeight * 0.36 / scale) + 'px';
    boot.style.fontSize = (Math.min(27, global.innerWidth / 18) / scale) + 'px';
    gsap.set(robot, { transformOrigin: '50% ' + (box.height * 0.35) + 'px' });
    var face = '.robot__eyes, .robot__mouth';
    var others = [$('todo'), document.querySelector('.dock')];

    var tl = gsap.timeline({ onComplete: finish });
    tl.set(face, { opacity: 0 }, 0)
      .fromTo(boot.children, { opacity: 0 }, { opacity: 1, duration: 0.01, stagger: 0.1 }, 0.1)
      .fromTo(robot, from, { x: 0, y: 0, scale: 1, duration: 1.3, ease: 'expo.inOut' }, 1)
      .to(boot, { opacity: 0, duration: 0.2 }, 1.85)
      .to(face, { opacity: 1, duration: 0.05, repeat: 4, yoyo: true }, 2.05)
      .from('.menubar', { yPercent: -110, duration: 0.45, ease: 'power3.out' }, 1.95)
      .from('.hero__eyebrow', { opacity: 0, x: -40, duration: 0.5, ease: 'power3.out' }, 1.95)
      .from('.hero__fall > span', {
        y: function () { return -global.innerHeight * 0.55; },
        rotation: function () { return gsap.utils.random(-60, 60); },
        opacity: 0, duration: 0.8, ease: 'bounce.out', stagger: 0.03
      }, 2)
      .from(['.hero__summary', '.hero__actions'],
        { opacity: 0, y: 44, duration: 0.6, stagger: 0.1, ease: 'power3.out' }, 2.5)
      .from('#terminal', { y: global.innerHeight * 0.6, duration: 0.9, ease: 'back.out(1.15)' }, 2.35)
      .from(others[0], { y: -global.innerHeight * 0.7, rotation: -24, opacity: 0, duration: 0.8, ease: 'back.out(1.3)' }, 2.6)
      .from(others[1], { yPercent: 160, duration: 0.7, ease: 'back.out(1.6)' }, 2.6);

    /* Any sign that the visitor wants to get on ends it at once. */
    var signs = ['wheel', 'touchstart', 'keydown', 'pointerdown'];
    var skipped = false;
    function skip() { skipped = true; tl.progress(1); }
    signs.forEach(function (name) { global.addEventListener(name, skip, { passive: true }); });

    function finish() {
      signs.forEach(function (name) { global.removeEventListener(name, skip); });
      boot.remove();
      lead.textContent = words;
      gsap.set([robot, face, '.menubar', '.hero__eyebrow', '.hero__summary', '.hero__actions', '#terminal'].concat(others),
        { clearProps: 'all' });
      opened(!skipped);
    }
  }

  /* The terminal types its own first command, once, so a visitor sees what
   * it is for. It gives way to anyone who has already started. */
  function demoTerminal() {
    var input = $('termInput');
    var form = $('termForm');
    if (!input || document.activeElement === input || input.value) return;
    var command = C.hero.demoCommand;
    var typed = 0;
    var taken = false;
    function take() { taken = true; }
    ['pointerdown', 'keydown', 'focusin'].forEach(function (name) {
      $('terminal').addEventListener(name, take, { once: true });
    });
    (function key() {
      if (taken) {
        if (command.indexOf(input.value) === 0) input.value = '';
        return;
      }
      input.value = command.slice(0, ++typed);
      if (typed < command.length) { global.setTimeout(key, 95); return; }
      global.setTimeout(function () {
        if (taken || input.value !== command) return;
        form.dispatchEvent(new Event('submit', { cancelable: true }));
      }, 380);
    })();
  }

  /* ================================================================== */
  /* 2. SCROLLING                                                        */
  /* ================================================================== */

  /* Lenis moves the real scroll position, so sticky bars, anchors and find
   * in page all keep working. */
  function initScroll() {
    if (!moving) return;
    ScrollTrigger.config({ ignoreMobileResize: true });
    if (!global.Lenis) return;
    lenis = new global.Lenis({ autoRaf: false, lerp: 0.11, allowNestedScroll: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(function (time) { lenis.raf(time * 1000); });
    gsap.ticker.lagSmoothing(0);
  }

  /* Returns false when there is nothing to glide with, so the caller can
   * use the browser's own scroll. */
  function scrollTo(top) {
    if (!lenis) return false;
    lenis.resize();
    var far = Math.abs(top - global.scrollY) / global.innerHeight;
    lenis.scrollTo(top, { duration: clamp(0.7, 1.8, 0.6 + far * 0.18) });
    return true;
  }

  /* ================================================================== */
  /* 3. WINDOWS OPEN FROM THE DOCK                                       */
  /* ================================================================== */

  function initWindows() {
    if (!moving) return;
    all('section.world').forEach(function (world) {
      gsap.set(world, { opacity: 0 });
      ScrollTrigger.create({
        trigger: world,
        start: 'top 74%',
        once: true,
        onEnter: function () { openWindow(world); }
      });
    });
  }

  function openWindow(world) {
    var rect = world.getBoundingClientRect();
    /* Already above the fold after a jump: there is nothing to see. */
    if (rect.top < -global.innerHeight || rect.bottom < 0) {
      gsap.set(world, { clearProps: 'opacity' });
      return;
    }
    var icon = document.querySelector('.dock__item[data-dock="' + world.getAttribute('data-app') + '"]');
    var spot = icon ? icon.getBoundingClientRect() : null;
    var x = (spot ? spot.left + spot.width / 2 : global.innerWidth / 2) - rect.left;
    var y = global.innerHeight - 40 - rect.top;
    if (icon) {
      gsap.fromTo(icon, { y: 0 }, { y: -26, duration: 0.24, ease: 'power2.out', yoyo: true, repeat: 1, clearProps: 'transform' });
    }
    gsap.fromTo(world,
      { opacity: 0.2, scaleX: 0.08, scaleY: 0.12, transformOrigin: x + 'px ' + y + 'px' },
      {
        opacity: 1, scaleX: 1, scaleY: 1, duration: 0.95, ease: 'expo.out',
        clearProps: 'opacity,transform,transformOrigin',
        /* The museum wall measured its pictures while they were shrunk. */
        onComplete: function () { document.dispatchEvent(new CustomEvent('scene:window')); }
      });
  }

  /* ================================================================== */
  /* 4. THE ROAD                                                         */
  /* ================================================================== */

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var STOP_GAP = 1150;      /* road between two signs */
  var FIRST_SIGN = 900;
  var ROAD_WIDTH = 9200;
  var SCENE_HEIGHT = 820;   /* the height the scene is drawn at */
  var GROUND = 640;

  /* The same town every visit, so nothing shifts between reloads. */
  function townMaker(seed) {
    function rand() { return (seed = (seed * 16807) % 2147483647) / 2147483647; }
    return function (width, low, high, narrow, wide, lit) {
      var out = '';
      var x = 0;
      while (x < width) {
        var w = Math.round(narrow + rand() * (wide - narrow));
        var h = Math.round(low + rand() * (high - low));
        var y = GROUND - h;
        out += '<path d="M' + x + ' ' + GROUND + 'V' + y + 'h' + w + 'V' + GROUND + 'z"/>';
        /* a water tank, then an aerial: every roof in Dhaka has one */
        if (rand() > 0.45) out += '<rect x="' + Math.round(x + w * 0.2) + '" y="' + (y - 30) + '" width="34" height="32" rx="4"/>';
        if (rand() > 0.5) {
          var a = Math.round(x + w * 0.75);
          out += '<path class="road__line" d="M' + a + ' ' + y + 'v-46M' + (a - 12) + ' ' + (y - 36) + 'h24M' + (a - 8) + ' ' + (y - 26) + 'h16"/>';
        }
        if (lit) {
          for (var r = 0; r < Math.floor(h / 36); r++) {
            for (var c = 0; c < Math.floor((w - 20) / 30); c++) {
              if (rand() > 0.62) {
                out += '<rect class="road__lamp' + (rand() > 0.3 ? '' : ' is-cool') + '" x="' + (x + 14 + c * 30) +
                  '" y="' + (y + 16 + r * 36) + '" width="14" height="18" opacity="' + (0.35 + rand() * 0.6).toFixed(2) + '"/>';
              }
            }
          }
        }
        x += w + (rand() > 0.7 ? Math.round(14 + rand() * 30) : 0);
      }
      return out;
    };
  }

  function svgLayer(name, width, body) {
    return '<svg class="road__layer road__' + name + '" width="' + width + '" height="' + SCENE_HEIGHT + '">' + body + '</svg>';
  }

  function poles() {
    var out = '';
    var sags = [[-44, 262, 70], [0, 262, 92], [44, 262, 60], [-30, 288, 84], [30, 288, 110]];
    for (var x = 120; x < ROAD_WIDTH; x += 620) {
      out += '<path class="road__pole" d="M' + x + ' ' + (GROUND + 8) + 'V236M' + (x - 46) + ' 262h92M' + (x - 34) + ' 288h68"/>' +
        '<rect x="' + (x - 20) + '" y="308" width="40" height="52" rx="5"/>';
      sags.forEach(function (s) {
        out += '<path class="road__wire" d="M' + (x + s[0]) + ' ' + s[1] + 'q310 ' + s[2] + ' 620 0"/>';
      });
    }
    return out;
  }

  var CAR =
    '<svg class="road__car" viewBox="0 0 330 130">' +
    '<ellipse class="car__shadow" cx="165" cy="118" rx="150" ry="9"/>' +
    '<path class="car__body" d="M14 98V74Q15 60 38 56L78 50Q104 16 142 14H198Q228 15 256 50L294 57Q316 62 317 80V98Z"/>' +
    '<path class="car__trim" d="M14 98V84H317V98Z"/>' +
    '<path class="car__glass" d="M92 50Q112 26 142 25H160V50ZM170 25H196Q220 26 241 50H170Z"/>' +
    '<path class="car__seam" d="M165 54V96"/><rect class="car__handle" x="176" y="60" width="18" height="5" rx="2"/>' +
    '<path class="car__lamp" d="M300 62Q316 65 317 78H304Z"/><rect class="car__tail" x="14" y="66" width="9" height="16" rx="3"/>' +
    [78, 252].map(function (x) {
      return '<g class="car__wheel" data-x="' + x + '"><circle class="car__tyre" cx="' + x + '" cy="98" r="23"/>' +
        '<circle class="car__hub" cx="' + x + '" cy="98" r="12"/>' +
        '<path class="car__spoke" d="M' + x + ' 86V110M' + (x - 12) + ' 98h24"/></g>';
    }).join('') + '</svg>';

  function buildRoad(road) {
    var town = townMaker(7);
    var stage = el('div', 'road__stage');
    stage.innerHTML =
      '<div class="road__sky road__sky--night"></div><div class="road__sky road__sky--dusk"></div>' +
      '<div class="road__sky road__sky--dawn"></div>' +
      '<div class="road__scene"><div class="road__sun"></div>' +
      svgLayer('far', 4400, town(4400, 120, 330, 70, 150, false)) +
      svgLayer('mid', 6900, town(6900, 90, 270, 110, 230, true)) +
      '<div class="road__tarmac"></div><div class="road__near">' + svgLayer('poles', ROAD_WIDTH, poles()) +
      '<div class="road__kerb"></div><div class="road__dash"></div></div>' +
      '<div class="road__beam"></div>' + CAR + '</div>';

    var near = stage.querySelector('.road__near');
    C.road.stops.forEach(function (stop, i) {
      var sign = el('div', 'road__sign');
      sign.style.left = (FIRST_SIGN + i * STOP_GAP) + 'px';
      var plate = el('div', 'road__plate');
      plate.appendChild(el('b', null, stop.title));
      var note = el('p');
      if (stop.figure) note.appendChild(el('strong', null, stop.figure));
      note.appendChild(document.createTextNode(stop.note));
      plate.appendChild(note);
      sign.appendChild(plate);
      sign.appendChild(el('div', 'road__legs'));
      var stone = el('div', 'road__stone', stop.month);
      stone.appendChild(el('b', null, String(stop.year)));
      sign.appendChild(stone);
      near.appendChild(sign);
    });

    var words = el('div', 'road__words');
    words.appendChild(el('p', 'road__title', C.road.title));
    words.appendChild(el('p', 'road__lede', C.road.lede));
    stage.appendChild(words);
    var date = el('div', 'road__date');
    var month = el('span', 'road__month');
    var year = el('span', 'road__year');
    date.appendChild(month);
    date.appendChild(year);
    stage.appendChild(date);
    road.appendChild(stage);

    var parts = {
      scene: stage.querySelector('.road__scene'),
      far: stage.querySelector('.road__far'),
      mid: stage.querySelector('.road__mid'),
      near: near,
      sun: stage.querySelector('.road__sun'),
      beam: stage.querySelector('.road__beam'),
      dusk: stage.querySelector('.road__sky--dusk'),
      dawn: stage.querySelector('.road__sky--dawn'),
      car: stage.querySelector('.road__car'),
      wheels: all('.car__wheel', stage)
    };

    var stops = C.road.stops;
    var first = stops[0].year * 12 + MONTHS.indexOf(stops[0].month);
    var view = { scale: 1, parked: 450 };

    /* Where the camera stands when the car is beside sign i. */
    function camAt(i) { return FIRST_SIGN + i * STOP_GAP - view.parked; }

    function move(x) {
      var end = camAt(stops.length - 1);
      var gone = clamp(0, 1, x / end);
      parts.far.style.transform = 'translate3d(' + (-x * 0.22) + 'px,0,0)';
      parts.mid.style.transform = 'translate3d(' + (-x * 0.5) + 'px,0,0)';
      parts.near.style.transform = 'translate3d(' + (-x) + 'px,0,0)';
      parts.car.style.transform = 'translate3d(0,' + (Math.sin(x / 38) * 2) + 'px,0)';
      parts.wheels.forEach(function (wheel) {
        wheel.setAttribute('transform', 'rotate(' + (x * 1.6 % 360) + ' ' + wheel.getAttribute('data-x') + ' 98)');
      });
      parts.dusk.style.opacity = clamp(0, 1, (gone - 0.25) / 0.4);
      parts.dawn.style.opacity = clamp(0, 1, (gone - 0.62) / 0.36);
      parts.sun.style.opacity = clamp(0, 1, (gone - 0.5) / 0.2);
      parts.sun.style.transform = 'translate3d(0,' + (260 - gone * gone * 330) + 'px,0)';
      parts.beam.style.opacity = 1 - gone * 0.95;

      /* The date runs on evenly between the two signs the car is between. */
      var i = clamp(0, stops.length - 2, Math.floor((x - camAt(0)) / STOP_GAP));
      var a = stops[i].year * 12 + MONTHS.indexOf(stops[i].month);
      var b = stops[i + 1].year * 12 + MONTHS.indexOf(stops[i + 1].month);
      var at = x < camAt(0) ? first : Math.round(a + (b - a) * clamp(0, 1, (x - camAt(i)) / STOP_GAP));
      month.textContent = MONTHS[at % 12];
      year.textContent = Math.floor(at / 12);
    }

    function fit() {
      var narrow = stage.clientWidth < 700;
      view.scale = stage.clientHeight / SCENE_HEIGHT * (narrow ? 0.76 : 1);
      var width = stage.clientWidth / view.scale;
      parts.scene.style.width = width + 'px';
      parts.scene.style.transform = 'scale(' + view.scale + ')';
      /* The sign stops where all of it can be read. */
      view.parked = narrow ? Math.max(16, (width - 420) / 2) : clamp(330, 620, width * 0.32);
    }

    return { stage: stage, move: move, fit: fit, camAt: camAt, stops: stops.length };
  }

  function initRoad() {
    var road = $('road');
    if (!road) return;
    var bar = road.parentNode.querySelector('.world__bar');
    function top() {
      var menubar = document.querySelector('.menubar');
      road.style.setProperty('--road-top', (menubar.offsetHeight + bar.offsetHeight) + 'px');
    }
    top();
    var drive = buildRoad(road);
    var last = drive.stops - 1;

    if (!moving) {
      road.classList.add('is-parked');
      var park = function () { top(); drive.fit(); drive.move(drive.camAt(last)); };
      park();
      global.addEventListener('resize', park);
      return;
    }

    drive.fit();
    var at = { leg: -0.42 };      /* which sign the car is at, in fractions */
    function draw() { drive.move(Math.max(0, drive.camAt(0) + at.leg * STOP_GAP)); }
    draw();
    var tl = gsap.timeline({
      scrollTrigger: {
        trigger: road,
        start: function () { top(); return 'top ' + road.style.getPropertyValue('--road-top'); },
        end: 'bottom bottom',
        scrub: 0.7,
        invalidateOnRefresh: true,
        onRefresh: function () { drive.fit(); draw(); }
      }
    });
    /* A pause at every sign, long enough to read it. */
    for (var i = 0; i <= last; i++) {
      tl.to(at, { leg: i, duration: i ? 1 : 0.5, ease: 'power1.inOut', onUpdate: draw });
      tl.to({}, { duration: i === last ? 0.55 : 0.4 });
    }

    /* Nothing off screen is worth a layer of graphics memory. */
    new IntersectionObserver(function (entries) {
      road.classList.toggle('is-near', entries[entries.length - 1].isIntersecting);
    }, { rootMargin: '50% 0px' }).observe(road);
  }

  /* ================================================================== */
  /* 5. PROJECTS                                                         */
  /* ================================================================== */

  function initProjects() {
    if (!moving) return;
    var cards = all('.proj');
    gsap.matchMedia().add('(min-width: 901px)', function () {
      cards.forEach(function (card, i) {
        gsap.fromTo(card.querySelector('.proj__figure'),
          { rotationY: -38, rotationX: 14, rotation: 4, x: 90, transformPerspective: 1300 },
          {
            rotationY: 0, rotationX: 0, rotation: 0, x: 0, ease: 'none',
            scrollTrigger: { trigger: card, start: 'top 95%', end: 'top 22%', scrub: 0.6 }
          });
        if (!cards[i + 1]) return;
        gsap.to(card, {
          scale: 0.92, ease: 'none', transformOrigin: '50% 0%',
          scrollTrigger: { trigger: cards[i + 1], start: 'top 90%', end: 'top 20%', scrub: 0.6 }
        });
      });
    });
    gsap.matchMedia().add('(max-width: 900px)', function () {
      cards.forEach(function (card, i) {
        gsap.from(card, {
          x: i % 2 ? 120 : -120, rotation: i % 2 ? 7 : -7, ease: 'none',
          scrollTrigger: { trigger: card, start: 'top 98%', end: 'top 55%', scrub: 0.5 }
        });
      });
    });
  }

  /* ================================================================== */
  /* 6. KEYBOARD                                                         */
  /* ================================================================== */

  function initKeyboard() {
    if (!moving) return;
    var keys = all('.key');
    if (!keys.length) return;
    ScrollTrigger.create({
      trigger: '.keys__board', start: 'top 62%', once: true,
      onEnter: function () {
        keys.forEach(function (key, i) {
          var row = Number(key.getAttribute('data-row'));
          var delay = (key.offsetLeft / 6) + row * 70;
          global.setTimeout(function () { key.classList.add('is-wave'); }, delay);
          global.setTimeout(function () { key.classList.remove('is-wave'); }, delay + 240);
        });
      }
    });
  }

  /* ================================================================== */
  /* 7. NOTEBOOK AND LAST CALL                                           */
  /* ================================================================== */

  function initNotebook() {
    if (!moving) return;
    all('.notebook .card').forEach(function (card, i) {
      gsap.from(card, {
        y: -160, rotation: i % 2 ? 16 : -14, opacity: 0, duration: 0.8, ease: 'back.out(1.5)', delay: (i % 3) * 0.12,
        clearProps: 'all',
        scrollTrigger: { trigger: card.parentNode, start: 'top 70%', once: true }
      });
    });
  }

  function flip(cell, delay) {
    var letters = 'ABCDEFGHIJKLMNOPRSTUVWY';
    var goal = cell.getAttribute('data-letter');
    var face = cell.firstChild;
    var turns = 4 + Math.floor(Math.random() * 5);
    var tl = gsap.timeline({ delay: delay });
    for (var i = 0; i < turns; i++) {
      tl.to(face, { scaleY: 0.05, duration: 0.055, ease: 'power1.in' })
        .call(function (left) {
          face.textContent = left ? letters.charAt(Math.floor(Math.random() * letters.length)) : goal;
        }, [turns - 1 - i])
        .to(face, { scaleY: 1, duration: 0.055, ease: 'power1.out' });
    }
  }

  function initLastCall() {
    if (!moving) return;
    var pass = $('pass');
    all('#flap .flap__cell').forEach(function (cell) { cell.firstChild.textContent = ''; });
    ScrollTrigger.create({
      trigger: '#flap', start: 'top 80%', once: true,
      onEnter: function () {
        all('#flap .flap__row').forEach(function (row, r) {
          all('.flap__cell', row).forEach(function (cell, i) { flip(cell, 0.35 + r * 0.4 + i * 0.045); });
        });
      }
    });
    pass.classList.add('is-whole');
    var stamp = $('passStamp');
    gsap.set(stamp, { opacity: 0 });
    ScrollTrigger.create({
      trigger: pass, start: 'top 58%', once: true,
      onEnter: function () {
        gsap.delayedCall(0.5, function () { pass.classList.remove('is-whole'); });
        gsap.fromTo(stamp, { opacity: 0, scale: 3.4 },
          { opacity: 1, scale: 1, duration: 0.38, delay: 1.25, ease: 'power4.in', clearProps: 'all' });
        gsap.fromTo(pass, { y: 0 }, { y: 9, duration: 0.06, delay: 1.63, yoyo: true, repeat: 3, clearProps: 'transform' });
      }
    });
  }

  /* ================================================================== */

  function init() {
    if (moving) gsap.registerPlugin(ScrollTrigger);
    initScroll();
    /* Top to bottom: each trigger is measured after the ones above it. */
    initRoad();
    initProjects();
    initKeyboard();
    initNotebook();
    initLastCall();
    initWindows();
    document.addEventListener('scene:opened', function (e) {
      if (e.detail.played) demoTerminal();
    }, { once: true });
    playOpening();

    if (!moving) return;
    /* Anything that changes the height of the page moves the triggers
     * below it: a role opening, a webfont, a picture arriving. */
    var timer = null;
    var height = 0;
    new ResizeObserver(function () {
      if (document.body.offsetHeight === height) return;
      height = document.body.offsetHeight;
      global.clearTimeout(timer);
      timer = global.setTimeout(function () { ScrollTrigger.refresh(); }, 250);
    }).observe(document.body);
  }

  /* An open dialog holds the page still. Lenis has to be told, because it
   * moves the page from the wheel itself, whatever the CSS says. */
  function hold(on) {
    if (!lenis) return;
    if (on) lenis.stop(); else lenis.start();
  }

  global.Scenes = { init: init, hold: hold, scrollTo: scrollTo, willOpen: willOpen };
})(window);
