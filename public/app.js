/* =============================================================================
   app.js — the operating system shell
   -----------------------------------------------------------------------------
   Reads window.PUBLIC_CONTENT and renders everything from it. If a value is
   missing the page shows an honest placeholder rather than inventing copy.

   Nothing here fetches a remote resource and nothing executes user input.

   RESPONSIBILITIES
     - render the desktop hero, the robot and the shortcut rail
     - render each "world" (an app window) in its own visual language
     - drive the macOS-style dock, including the running-app indicator
     - drive the menu bar's active-app name as the section changes
     - own the Terminal window's traffic-light controls
   ========================================================================== */

(function (global) {
  'use strict';

  var C = global.PUBLIC_CONTENT;

  /* ------------------------------------------------------------------ */
  /* helpers                                                             */
  /* ------------------------------------------------------------------ */

  function $(id) { return document.getElementById(id); }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function clear(node) { while (node && node.firstChild) node.removeChild(node.firstChild); }

  function setText(id, value, placeholder) {
    var node = $(id);
    if (!node) return;
    if (value === undefined || value === null || value === '') {
      if (global.console && console.warn) {
        console.warn('[public-content] missing value for #' + id);
      }
      node.textContent = placeholder || '—';
    } else {
      node.textContent = value;
    }
  }

  function prefersReducedMotion() {
    return global.matchMedia &&
      global.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function glideTo(top) {
    top = Math.max(0, top);
    if (global.Scenes && global.Scenes.scrollTo(top)) return;
    global.scrollTo({ top: top, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }

  function scrollToSection(selector) {
    var target = document.querySelector(selector);
    if (!target) return;
    /* Inside a world, the world's own bar is pinned above it as well. */
    var world = target.closest('.world');
    var bar = world && world.querySelector('.world__bar');
    glideTo(target.getBoundingClientRect().top + global.scrollY - menubarHeight() - 18 - (bar ? bar.offsetHeight : 0));
  }

  /* The cards are sticky, so where one is on screen says nothing about where
   * it belongs. Its place is the height of the cards before it. */
  function scrollToProject(card) {
    var top = $('projectsList').getBoundingClientRect().top + global.scrollY;
    for (var c = $('projectsList').firstElementChild; c; c = c.nextElementSibling) {
      var style = global.getComputedStyle(c);
      if (c.previousElementSibling) top += parseFloat(style.marginTop) || 0;
      if (c === card) {
        glideTo(top - (style.position === 'sticky' ? parseFloat(style.top) : menubarHeight() + 60));
        return;
      }
      top += c.offsetHeight;
    }
  }

  /* Every way of going somewhere on this page ends here: links, the dock, the
   * terminal and Jarvis. The reader's place moves along with the view, so
   * the next Tab starts from what was just opened. */
  function visit(selector) {
    if (selector === '#terminal') { openApp('terminal'); return; }
    var target = document.querySelector(selector);
    if (!target) return;
    restoreTerminal();
    if (target.classList.contains('proj')) scrollToProject(target);
    else if (target.classList.contains('role')) {
      var head = target.querySelector('.role__head');
      if (head.getAttribute('aria-expanded') !== 'true') head.click();
      scrollToSection(selector);
    } else scrollToWorld(selector);
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  }

  /* ---- tour ---- */
  /* Typing `tour` walks the visitor through the page, one section at a time.
   * It never moves on by itself: the reader says when, with a key or a press. */
  var tourAt = -1;

  function goOnTour(at) {
    var T = C.terminal.tour;
    if (at >= T.stops.length) { endTour(); openApp('terminal'); return; }
    tourAt = Math.max(0, at);
    var stop = T.stops[tourAt];
    var after = T.stops[tourAt + 1];
    $('tour').hidden = false;
    setText('tourAt', 'tour ' + (tourAt + 1) + '/' + T.stops.length + ' ' + stop.name);
    setText('tourSays', stop.says);
    labelKey('tourNext', 'n', after ? T.keys.next + after.name : T.keys.done);
    $('tourBack').hidden = tourAt === 0;
    visit(stop.anchor);
  }

  function labelKey(id, key, label) {
    clear($(id));
    $(id).appendChild(el('kbd', '', key));
    $(id).appendChild(document.createTextNode(' ' + label));
  }

  function endTour() {
    if (tourAt === -1) return;
    /* A reader who quit with the button keeps their place in the page. */
    var section = document.querySelector(C.terminal.tour.stops[tourAt].anchor);
    if ($('tour').contains(document.activeElement)) section.focus({ preventScroll: true });
    tourAt = -1;
    $('tour').hidden = true;
  }

  function initTour() {
    var keys = C.terminal.tour.keys;
    labelKey('tourNext', 'n', keys.done);
    labelKey('tourBack', 'b', keys.back);
    labelKey('tourQuit', 'q', keys.quit);
    $('tourNext').addEventListener('click', function () { goOnTour(tourAt + 1); });
    $('tourBack').addEventListener('click', function () { goOnTour(tourAt - 1); });
    $('tourQuit').addEventListener('click', endTour);
  }

  /* True when the key was one of the tour's. */
  function tourKey(key) {
    if (tourAt === -1) return false;
    if (key === 'n') goOnTour(tourAt + 1);
    else if (key === 'b') goOnTour(tourAt - 1);
    else if (key === 'q' || key === 'Escape') endTour();
    else return false;
    return true;
  }

  /* A terminal over the whole screen would hide whatever was just opened. */
  function restoreTerminal() {
    var win = $('terminal');
    if (!win || !win.classList.contains('is-max')) return false;
    maximizeTerminal(false);
    return true;
  }

  /* The green light does this too, but only those who know a Mac try it. */
  function maximizeTerminal(on) {
    $('terminal').classList.toggle('is-max', on);
    $('termMax').setAttribute('aria-label', on ? 'Restore Terminal' : 'Maximize Terminal');
    $('termFull').textContent = on ? 'exit full screen' : 'full screen';
  }

  /* Jump to a world so that its own title bar lands exactly where it
   * sticks. A world's bar is its first child and hangs below the menu
   * bar, so scrolling the section to the very top of the viewport would
   * leave the bar over the section's heading. Scrolling it down by the
   * menu bar's height puts the bar in the strip it lives in. */
  function scrollToWorld(selector) {
    var target = document.querySelector(selector);
    if (!target) return;
    var bar = target.querySelector('.world__bar');
    if (!bar) {
      scrollToSection(selector);
      return;
    }
    glideTo(target.getBoundingClientRect().top + global.scrollY - menubarHeight());
  }

  function menubarHeight() {
    var menubar = document.querySelector('.menubar');
    return menubar ? Math.round(menubar.getBoundingClientRect().height) : 30;
  }

  /* ================================================================== */
  /* MENU BAR                                                            */
  /* ================================================================== */

  /**
   * The set of apps, in dock order. Each has an id, the label shown in the
   * dock and in the menu bar, and the section it activates.
   */
  var APPS = [
    { id: 'terminal',   label: 'Terminal',   section: '#terminal',   menubar: 'Terminal' },
    { id: 'education',  label: 'Education',  brief: 'Study', section: '#education',  menubar: 'Education' },
    { id: 'experience', label: 'Experience', brief: 'Work', section: '#experience', menubar: 'Experience' },
    { id: 'projects',   label: 'Projects',   section: '#projects',   menubar: 'Projects' },
    { id: 'workshop',   label: 'Workshop',   brief: 'Tools', section: '#workshop',   menubar: 'Workshop' },
    { id: 'museum',     label: 'Museum',     section: '#museum',     menubar: 'Museum' },
    { id: 'jarvis',     label: 'Jarvis',     section: '#robot',     menubar: 'Jarvis' },
    { id: 'lastcall',   label: 'Last Call',  section: '#lastcall',   menubar: 'Last Call' }
  ];

  /* Sections that have no icon in the dock. */
  var OTHER_NAMES = { skills: 'Skills', readme: 'readme.txt' };

  var activeApp = '';
  function setActiveApp(appId) {
    activeApp = appId;
    var app = null;
    for (var i = 0; i < APPS.length; i++) {
      if (APPS[i].id === appId) { app = APPS[i]; break; }
    }
    setText('menubarApp', app ? app.menubar : OTHER_NAMES[appId] || 'Finder');

    var dockItems = document.querySelectorAll('.dock__item');
    for (var d = 0; d < dockItems.length; d++) {
      dockItems[d].classList.toggle('is-active', dockItems[d].getAttribute('data-dock') === appId);
      if (dockItems[d].getAttribute('data-dock') === appId) dockItems[d].setAttribute('aria-current', 'true');
      else dockItems[d].removeAttribute('aria-current');
    }
  }

  /* ------------------------------------------------------------------ */
  /* THE VISITOR'S PLACE                                                 */
  /* ------------------------------------------------------------------ */

  /* The road is measured in window heights, so a change of height moves
   * everything below it, and the visitor would find themselves in another
   * section. Where each part begins is kept, and the view moves along with
   * the part it was showing. */
  function initKeepPlace() {
    var parts = Array.prototype.slice.call(document.querySelectorAll('#hero, #road, #timeline, section.world:not(#experience)'));
    var line = menubarHeight() + 60;
    var tops = [];
    var scrolled = global.scrollY;

    /* Offsets, not rects: a window that is still opening is drawn smaller. */
    function measure() {
      return parts.map(function (node) {
        var top = 0;
        for (; node; node = node.offsetParent) top += node.offsetTop;
        return top;
      });
    }

    global.addEventListener('scroll', function () { scrolled = global.scrollY; }, { passive: true });
    global.addEventListener('pagehide', function () {
      try { global.sessionStorage.setItem('portfolio-place', String(Math.round(global.scrollY))); } catch (e) { /* storage blocked */ }
    });
    /* Back to this page from another one: the place it was left at. */
    try {
      if (global.performance.getEntriesByType('navigation')[0].type === 'back_forward') {
        global.scrollTo({ top: Number(global.sessionStorage.getItem('portfolio-place')) || 0, behavior: 'instant' });
      }
    } catch (e) { /* storage blocked */ }
    if (!global.ResizeObserver) return;

    global.addEventListener('resize', function () {
      var old = tops;
      tops = measure();
      var i = parts.length - 1;
      while (i > 0 && old[i] > scrolled + line) i--;
      var into = scrolled + line - old[i];
      /* Halfway along the road is halfway along it still. */
      if (parts[i].id === 'road') into *= (tops[i + 1] - tops[i]) / (old[i + 1] - old[i]);
      var shift = tops[i] + into - (scrolled + line);
      if (Math.abs(shift) > 2) global.scrollTo({ top: scrolled + shift, behavior: 'instant' });
    });
    new ResizeObserver(function () { tops = measure(); }).observe(document.body);
    tops = measure();
  }

  /* ------------------------------------------------------------------ */
  /* CLOCK                                                               */
  /* ------------------------------------------------------------------ */

  function initClock() {
    var node = $('menubarClock');
    if (!node) return;
    function tick() {
      var d = new Date();
      var days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      var months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      var hh = d.getHours();
      var h12 = hh % 12;
      if (h12 === 0) h12 = 12;
      var mm = String(d.getMinutes());
      if (mm.length < 2) mm = '0' + mm;
      node.textContent = days[d.getDay()] + ' ' + months[d.getMonth()] + ' ' +
        d.getDate() + '  ' + h12 + ':' + mm + ' ' + (hh < 12 ? 'AM' : 'PM');
    }
    tick();
    global.setInterval(tick, 30000);
  }

  /* ================================================================== */
  /* HERO                                                                */
  /* ================================================================== */

  function renderHero() {
    var id = C.identity;
    var hero = C.hero;

    setText('heroEyebrow', id.role + ' · ' + id.company + ' · ' + id.location);
    setText('heroLead', id.tagline, 'I write code that');
    setText('heroSummary', hero.desktopSummary || id.summary);
    setText('heroCtaPrimary', C.hero.ctaPrimary);
    setText('heroCtaSecondary', C.hero.ctaSecondary);

    var facts = $('heroFacts');
    clear(facts);
    var rows = [
      ['Role', id.role + ' · ' + id.companyFull],
      ['Since', C.identity.since],
      ['Location', id.location],
      ['Email', id.email, C.links.email]
    ];
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i];
      var wrap = el('div');
      wrap.appendChild(el('dt', null, row[0]));
      var dd = el('dd');
      if (row[2]) {
        var a = el('a', null, row[1]);
        a.href = row[2];
        dd.appendChild(a);
      } else {
        dd.textContent = row[1] || '—';
      }
      wrap.appendChild(dd);
      facts.appendChild(wrap);
    }
  }

  /* ------------------------------------------------------------------ */
  /* HERO ROTATOR                                                        */
  /* ------------------------------------------------------------------ */

  function initRotator() {
    var node = $('heroRotator');
    if (!node) return;
    var cycles = C.hero.cycles;
    if (!cycles || !cycles.length) {
      var lead = $('heroLead');
      if (lead && lead.textContent && !/[.…]$/.test(lead.textContent.trim())) {
        lead.textContent = lead.textContent.trim() + '…';
      }
      return;
    }

    var index = 0;

    if (prefersReducedMotion()) {
      node.textContent = cycles[0]; /* one static line is the reduced-motion behaviour */
      return;
    }

    /* The line arrives one word at a time, the way a language model writes.
     * Every word is in the document at once and only its paint is delayed,
     * so the heading never reads as a fragment. */
    function stream(text) {
      clear(node);
      text.split(' ').forEach(function (word, i) {
        if (i) node.appendChild(document.createTextNode(' '));
        var token = el('span', 'hero__token', word);
        token.style.animationDelay = (120 + i * 95) + 'ms';
        node.appendChild(token);
      });
      var caret = el('span', 'hero__caret');
      caret.setAttribute('aria-hidden', 'true');
      node.appendChild(caret);
    }

    var timer = null;
    function begin() {
      stream(cycles[0]);
      global.clearInterval(timer);
      timer = global.setInterval(tick, 4200);
    }
    function tick() {
      node.classList.add('is-swapping');
      global.setTimeout(function () {
        index = (index + 1) % cycles.length;
        stream(cycles[index]);
        node.classList.remove('is-swapping');
      }, 300);
    }
    /* The line keeps its place while the opening plays, and arrives when
     * the letters above it have landed. */
    node.textContent = cycles[0];
    if (global.Scenes && global.Scenes.willOpen()) {
      document.addEventListener('scene:opened', begin, { once: true });
    } else {
      begin();
    }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        global.clearInterval(timer);
      } else if (timer) {
        global.clearInterval(timer);
        timer = global.setInterval(tick, 4200);
      }
    });
  }

  /* ================================================================== */
  /* ROBOT                                                               */
  /* ================================================================== */

  var MOUTHS = {
    neutral: 'M132 176 Q160 190 188 176',
    smile:   'M130 174 Q160 194 190 174',
    flat:    'M134 180 L186 180',
    think:   'M132 182 Q152 170 168 180 T190 178',
    happy:   'M126 170 Q160 200 194 170',
    small:   'M142 180 Q160 188 178 180'
  };

  var Robot = {
    current: 'neutral',
    set: function (expression) {
      var line = $('mouthLine');
      if (line && MOUTHS[expression]) {
        line.setAttribute('d', MOUTHS[expression]);
      }
      this.current = expression;
    },
    look: function (dx, dy) {
      var l = $('pupilL');
      var r = $('pupilR');
      if (l) l.setAttribute('transform', 'translate(' + dx + ' ' + dy + ')');
      if (r) r.setAttribute('transform', 'translate(' + dx + ' ' + dy + ')');
    },
    resetLook: function () { this.look(0, 0); }
  };

  function initRobot() {
    var askBtn = $('askBtn');
    var robotBox = $('robot');
    var hintNode = $('robotHint');
    var hints = C.hero.askHints;
    var hintIndex = 0;

    function cycleHint() {
      if (!hintNode || !hints || !hints.length) return;
      hintNode.textContent = hints[hintIndex % hints.length];
      hintIndex++;
    }
    cycleHint();
    if (!prefersReducedMotion()) {
      global.setInterval(cycleHint, 5200);
    }

    if (askBtn) {
      askBtn.addEventListener('click', function () {
        Robot.set('smile');
        if (global.Jarvis) global.Jarvis.open();
      });
    }

    /* The robot watches the pointer — restrained, small movement only. */
    if (robotBox && !prefersReducedMotion() && global.matchMedia('(hover: hover)').matches) {
      var gaze = null;
      document.addEventListener('mousemove', function (e) {
        /* One look per frame, and none once the page has scrolled past him. */
        if (gaze || global.scrollY > global.innerHeight) return;
        gaze = global.requestAnimationFrame(function () {
          gaze = null;
          var rect = robotBox.getBoundingClientRect();
          var dx = e.clientX - (rect.left + rect.width / 2);
          var dy = e.clientY - (rect.top + rect.height * 0.32);
          var far = Math.sqrt(dx * dx + dy * dy) || 1;
          var reach = Math.min(1, far / 160);
          Robot.look(dx / far * reach * 11, dy / far * reach * 7);
        });
      }, { passive: true });
      document.documentElement.addEventListener('mouseleave', function () { Robot.resetLook(); });
    }

    /* Expression changes with the section in view. */
    var sections = [
      { id: '#experience', expr: 'think' },
      { id: '#projects', expr: 'smile' },
      { id: '#terminal', expr: 'flat' },
      { id: '#workshop', expr: 'happy' },
      { id: '#museum', expr: 'smile' },
      { id: '#education', expr: 'smile' },
      { id: '#lastcall', expr: 'happy' }
    ];
    if ('IntersectionObserver' in global) {
      var observer = new IntersectionObserver(function (entries) {
        for (var i = 0; i < entries.length; i++) {
          if (!entries[i].isIntersecting) continue;
          var match = null;
          for (var s = 0; s < sections.length; s++) {
            if (entries[i].target.matches(sections[s].id)) { match = sections[s]; break; }
          }
          if (match) Robot.set(match.expr);
        }
      }, { threshold: 0.4 });
      for (var j = 0; j < sections.length; j++) {
        var node = document.querySelector(sections[j].id);
        if (node) observer.observe(node);
      }
    }
  }

  /* ================================================================== */
  /* EXPERIENCE — editorial service record                                */
  /* ================================================================== */

  function renderExperience() {
    var list = $('timeline');
    clear(list);

    /* The rail down the left mirrors the records. Each item carries a
     * dot on a line, and the rail item for whichever role is open is
     * marked, so the two columns read as one timeline. */
    var rail = $('expRail');
    clear(rail);
    var railItems = [];
    for (var r = 0; r < C.experience.length; r++) {
      var rr = C.experience[r];
      var li = el('li', 'exp__rail-item' + (rr.current ? ' is-current' : ''));
      li.setAttribute('data-role', rr.id);
      var mark = el('span', 'exp__rail-mark');
      mark.setAttribute('aria-hidden', 'true');
      li.appendChild(mark);
      var label = el('span', 'exp__rail-label');
      label.appendChild(el('b', null, rr.position));
      label.appendChild(document.createTextNode(rr.company + ' · ' + rr.periodShort));
      li.appendChild(label);
      rail.appendChild(li);
      railItems.push(li);
    }

    /* Opening a record marks the matching rail item. */
    function markRail(roleId) {
      for (var m = 0; m < railItems.length; m++) {
        railItems[m].classList.toggle('is-active', railItems[m].getAttribute('data-role') === roleId);
      }
    }

    for (var i = 0; i < C.experience.length; i++) {
      var role = el('article', 'role');
      role.setAttribute('data-role', C.experience[i].id);
      role.id = 'role-' + C.experience[i].id;

      /* The record is a disclosure: the header is the only thing shown
       * until the reader asks for it. The top role starts open so the
       * section never reads as an empty list. */
      var open = i === 0;
      var panelId = 'role-panel-' + C.experience[i].id;

      /* The dot and the line that joins this record to the next one. */
      var spine = el('span', 'role__spine');
      spine.setAttribute('aria-hidden', 'true');
      spine.appendChild(el('span', 'role__dot'));
      role.appendChild(spine);

      var head = el('button', 'role__head');
      head.type = 'button';
      head.setAttribute('aria-expanded', open ? 'true' : 'false');
      head.setAttribute('aria-controls', panelId);

      var headMain = el('span', 'role__head-main');
      headMain.appendChild(el('span', 'role__title', C.experience[i].position));
      var headSub = el('span', 'role__head-sub');
      headSub.appendChild(el('span', 'role__company', C.experience[i].companyFull));
      headSub.appendChild(el('span', 'role__sep', '·'));
      headSub.appendChild(el('span', 'role__period', C.experience[i].periodShort));
      headMain.appendChild(headSub);
      head.appendChild(headMain);

      if (C.experience[i].current) head.appendChild(el('span', 'role__badge', 'current'));
      head.appendChild(el('span', 'role__chevron'));
      var heading = el('h3', 'role__heading');
      heading.appendChild(head);
      role.appendChild(heading);

      var body = el('div', 'role__body');
      body.id = panelId;
      body.setAttribute('role', 'region');
      body.setAttribute('aria-label', C.experience[i].position);
      if (C.experience[i].impact) {
        var impact = el('ul', 'role__impact');
        C.experience[i].impact.forEach(function (item) {
          var fact = el('li');
          fact.appendChild(el('b', null, item.figure));
          fact.appendChild(document.createTextNode(' ' + item.label));
          impact.appendChild(fact);
        });
        body.appendChild(impact);
      }
      body.appendChild(el('p', 'role__summary', C.experience[i].summary));

      var ul = el('ul', 'role__bullets');
      for (var b = 0; b < C.experience[i].bullets.length; b++) {
        ul.appendChild(el('li', null, C.experience[i].bullets[b]));
      }
      body.appendChild(ul);

      if (C.experience[i].tech && C.experience[i].tech.length) {
        var tags = el('ul', 'role__tags');
        for (var t = 0; t < C.experience[i].tech.length; t++) {
          tags.appendChild(el('li', null, C.experience[i].tech[t]));
        }
        body.appendChild(tags);
      }

      /* Case examples sit in their own indented block so they read as
       * supporting detail rather than a repeat of the bullets. */
      if (C.experience[i].cases && C.experience[i].cases.length) {
        var cases = el('details', 'role__cases');
        cases.appendChild(el('summary', 'role__cases-title', 'More detail on each piece'));
        var cul = el('ul');
        for (var c = 0; c < C.experience[i].cases.length; c++) {
          var li = el('li');
          li.appendChild(el('b', null, C.experience[i].cases[c].label + ': '));
          li.appendChild(document.createTextNode(C.experience[i].cases[c].detail));
          cul.appendChild(li);
        }
        cases.appendChild(cul);
        body.appendChild(cases);
      }

      role.appendChild(body);
      list.appendChild(role);

      /* The panel animates open and closed rather than snapping, and the
       * header keeps its accessible state in step with the animation. */
      if (open) role.classList.add('is-open');
      if (open) markRail(C.experience[i].id);

      head.addEventListener('click', (function (record, panel, btn, roleId) {
        return function () {
          var isOpen = btn.getAttribute('aria-expanded') === 'true';
          btn.setAttribute('aria-expanded', isOpen ? 'false' : 'true');
          record.classList.toggle('is-open', !isOpen);
          /* Keep the panel out of the tab order and the accessibility
           * tree while it is closed. */
          panel.setAttribute('aria-hidden', isOpen ? 'true' : 'false');
          /* Opening a record marks its line on the rail. Closing it
           * hands the mark back to whichever record is still open. */
          if (!isOpen) {
            markRail(roleId);
          } else {
            var openId = null;
            var recs = list.querySelectorAll('.role.is-open');
            for (var q = 0; q < recs.length; q++) {
              openId = recs[q].getAttribute('data-role');
            }
            markRail(openId);
          }
        };
      })(role, body, head, C.experience[i].id));
    }
  }

  /* ================================================================== */
  /* PROJECTS — casebook                                                  */
  /* ================================================================== */

  function renderProjects() {
    var list = $('projectsList');
    clear(list);

    for (var i = 0; i < C.projects.length; i++) {
      var p = C.projects[i];
      var card = el('article', 'proj');
      card.id = 'project-' + p.id;

      /* The text sits on the left and the illustration on the right. */
      var main = el('div', 'proj__main');

      var kind = el('p', 'proj__kind');
      kind.appendChild(document.createTextNode(p.kind));
      var live = (p.status || '').toLowerCase().indexOf('live') === 0;
      kind.appendChild(el('span', 'proj__status' + (live ? ' is-live' : ''), p.status));
      main.appendChild(kind);

      main.appendChild(el('h3', 'proj__title', p.title));
      main.appendChild(el('p', 'proj__desc', p.description));
      main.appendChild(el('p', 'proj__detail', p.detail));

      var stack = el('ul', 'proj__stack');
      for (var s = 0; s < p.stack.length; s++) {
        stack.appendChild(el('li', null, p.stack[s]));
      }
      main.appendChild(stack);

      var links = el('div', 'proj__links');
      for (var l = 0; l < p.links.length; l++) {
        var a = el('a', 'proj__link', p.links[l].label + ' →');
        a.href = p.links[l].url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        links.appendChild(a);
      }
      main.appendChild(links);

      if (p.note) main.appendChild(el('p', 'proj__note', p.note));
      card.appendChild(main);

      if (p.image) {
        var fig = el('figure', 'proj__figure');
        var img = document.createElement('img');
        img.className = 'proj__img';
        img.src = p.image;
        img.alt = p.imageAlt || '';
        img.loading = 'lazy';
        img.width = 320;
        img.height = 240;
        var view = el('div', 'proj__view');
        view.appendChild(img);
        if (p.imageLong) view.appendChild(runButton(view, img, p.title));
        fig.appendChild(view);
        card.appendChild(fig);
      }

      list.appendChild(card);
    }
  }

  /* A picture taller than its frame runs down to its end under the mouse. A
   * finger, the keyboard and reduced motion get there by pressing it. */
  function runButton(view, img, title) {
    var byMouse = global.matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)');
    img.classList.add('proj__img--long');
    var button = el('button', 'proj__run');
    button.type = 'button';
    button.setAttribute('aria-label', 'Show the rest of the ' + title + ' page');
    button.setAttribute('aria-pressed', 'false');
    button.appendChild(el('span', 'proj__hint', 'See the whole page'));
    button.addEventListener('click', function (e) {
      /* The mouse is already there; its click would pin the picture down. */
      if (byMouse.matches && e.detail) return;
      button.setAttribute('aria-pressed', String(view.classList.toggle('is-down')));
    });
    return button;
  }

  /* ================================================================== */
  /* WORKSHOP                                                            */
  /* ================================================================== */

  /* A key, a pair of brackets and a magnifying glass, on a 24px grid. */
  var TOOL_ICONS = {
    base64: 'M8 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10ZM8 8h.01M11.500 11.500 21 21M17 17l2.500-2.500M14 14l2-2',
    json: 'M9 3C6 3 6 5 6 8s0 4-3 4c3 0 3 1 3 4s0 5 3 5M15 3c3 0 3 2 3 5s0 4 3 4c-3 0-3 1-3 4s0 5-3 5',
    regex: 'M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM15 15l6 6M7 10a3 3 0 0 1 3-3'
  };
  function toolIcon(d) {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'ws__icon');
    svg.setAttribute('aria-hidden', 'true');
    path.setAttribute('d', d);
    svg.appendChild(path);
    return svg;
  }

  /* Runs a class's animation again, even if it is still on. */
  function replay(node, name) {
    node.classList.remove(name);
    void node.offsetWidth;
    node.classList.add(name);
  }

  function initWorkshop() {
    var tabsBox = $('wsTabs');
    var panel = $('wsPanel');
    if (!tabsBox || !panel) return;

    setText('workshopNote', C.workshop.intro);

    var tabs = C.workshop.tabs;
    var activeId = tabs[0] ? tabs[0].id : null;

    /* Each tool is built once and kept, so what was typed into it is still
     * there when the visitor comes back to its tab. */
    var built = {};
    function renderTab(tab) {
      if (!built[tab.id]) {
        var tool = built[tab.id] = el('div');
        tool.appendChild(el('p', 'ws__kicker', tab.kicker));
        tool.appendChild(el('h3', 'ws__title', tab.title));
        tool.appendChild(el('p', 'ws__desc', tab.description));
        var wrap = el('div', 'tool');
        if (tab.id === 'base64') buildBase64(wrap);
        else if (tab.id === 'json') buildJson(wrap);
        else if (tab.id === 'regex') buildRegex(wrap);
        tool.appendChild(wrap);
      }
      clear(panel);
      panel.appendChild(built[tab.id]);
      panel.setAttribute('aria-labelledby', 'ws-tab-' + tab.id);
    }

    for (var i = 0; i < tabs.length; i++) {
      (function (tab) {
        var b = el('button', 'ws__tab');
        b.appendChild(toolIcon(TOOL_ICONS[tab.id]));
        b.appendChild(el('span', 'ws__name', tab.label));
        /* For the eye only: a tab already tells a screen reader if it is open. */
        var hint = el('span', 'ws__hint', tab.id === activeId ? C.workshop.picked : C.workshop.pick);
        hint.setAttribute('aria-hidden', 'true');
        b.appendChild(hint);
        b.type = 'button';
        b.setAttribute('role', 'tab');
        b.id = 'ws-tab-' + tab.id;
        b.setAttribute('aria-selected', tab.id === activeId ? 'true' : 'false');
        b.tabIndex = tab.id === activeId ? 0 : -1;
        b.setAttribute('aria-controls', 'wsPanel');
        b.addEventListener('click', function () {
          activeId = tab.id;
          var all = tabsBox.querySelectorAll('.ws__tab');
          for (var k = 0; k < all.length; k++) {
            all[k].setAttribute('aria-selected', all[k] === b ? 'true' : 'false');
            all[k].tabIndex = all[k] === b ? 0 : -1;
            all[k].querySelector('.ws__hint').textContent = all[k] === b ? C.workshop.picked : C.workshop.pick;
          }
          renderTab(tab);
          replay(b, 'is-picked');
          replay(panel, 'is-landing');
        });
        tabsBox.appendChild(b);
      })(tabs[i]);
    }

    /* One stop for Tab, and the arrows move between the tools. */
    tabsBox.addEventListener('keydown', function (e) {
      var all = Array.prototype.slice.call(tabsBox.querySelectorAll('.ws__tab'));
      var at = all.indexOf(document.activeElement);
      var to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: all.length - 1 }[e.key];
      if (at === -1 || to === undefined) return;
      e.preventDefault();
      to = all[(to + all.length) % all.length];
      to.focus();
      to.click();
    });

    if (tabs[0]) renderTab(tabs[0]);
  }

  /* Says it to a screen reader as well as in colour. */
  function markInvalid(field, wrong) {
    if (wrong) field.setAttribute('aria-invalid', 'true');
    else field.removeAttribute('aria-invalid');
  }

  /* ------------------------- base64 converter -------------------------- */

  /*
   * Two fields, both live:
   *   plain text  ->  base64
   *   base64      ->  plain text
   *
   * UTF-8 safe. The naive btoa()/atob() pair only handles Latin-1 and
   * throws on Bangla text or emoji, so the bytes go through
   * TextEncoder/TextDecoder first. The output is still standard Base64 of
   * the UTF-8 bytes, so it decodes in any other tool.
   */
  function buildBase64(wrap) {
    var pair = el('div', 'tool__pair');

    var plainField = el('div', 'field');
    var plainLabel = el('label', null, 'plain text');
    plainLabel.setAttribute('for', 'base64Plain');
    plainField.appendChild(plainLabel);
    var plain = document.createElement('textarea');
    plain.id = 'base64Plain';
    plain.placeholder = 'Type or paste anything — it is encoded as you type';
    plain.spellcheck = false;
    plainField.appendChild(plain);
    pair.appendChild(plainField);

    var b64Field = el('div', 'field');
    var b64Label = el('label', null, 'base64');
    b64Label.setAttribute('for', 'base64Encoded');
    b64Field.appendChild(b64Label);
    var encoded = document.createElement('textarea');
    encoded.id = 'base64Encoded';
    encoded.placeholder = 'Paste Base64 here — it is decoded as you type';
    encoded.spellcheck = false;
    b64Field.appendChild(encoded);
    pair.appendChild(b64Field);

    wrap.appendChild(pair);

    var HOW = 'Type plain text to encode it, or paste Base64 to decode it.';
    var status = el('p', 'tool__status', HOW);
    status.setAttribute('role', 'status');
    wrap.appendChild(status);

    /* --- encode / decode helpers --- */

    function encodeText(text) {
      var bytes = new TextEncoder().encode(text);
      var binary = '';
      for (var i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
      return btoa(binary);
    }

    function decodeText(b64) {
      var binary = atob(b64);
      var bytes = new Uint8Array(binary.length);
      for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    }

    /* Base64 is often pasted with whitespace and newlines; ignore those. */
    function normalise(b64) {
      return b64.replace(/\s+/g, '');
    }

    /* --- plain -> base64 --- */

    function syncFromPlain() {
      var text = plain.value;
      markInvalid(encoded, false);
      if (!text) {
        encoded.value = '';
        status.className = 'tool__status';
        status.textContent = HOW;
        return;
      }
      try {
        encoded.value = encodeText(text);
        status.className = 'tool__status';
        status.textContent = 'Encoded — ' + text.length + ' character' +
          (text.length === 1 ? '' : 's') + ' → ' + encoded.value.length + ' Base64 characters.';
      } catch (err) {
        status.className = 'tool__status tool__status--err';
        status.textContent = 'Could not encode this text: ' + String(err.message || err);
      }
    }

    /* --- base64 -> plain --- */

    function syncFromEncoded() {
      var raw = normalise(encoded.value);
      if (!raw) {
        markInvalid(encoded, false);
        plain.value = '';
        status.className = 'tool__status';
        status.textContent = HOW;
        return;
      }
      markInvalid(encoded, true);
      if (!/^[A-Za-z0-9+/]+={0,2}$/.test(raw)) {
        status.className = 'tool__status tool__status--err';
        status.textContent =
          'That is not valid Base64 — expected only letters, numbers, "+", "/" and "=". ' +
          'The plain text field was left unchanged.';
        return;
      }
      try {
        plain.value = decodeText(raw);
        markInvalid(encoded, false);
        status.className = 'tool__status';
        status.textContent = 'Decoded — ' + raw.length + ' Base64 characters → ' +
          plain.value.length + ' character' + (plain.value.length === 1 ? '' : 's') + '.';
      } catch (err) {
        status.className = 'tool__status tool__status--err';
        status.textContent =
          'That is not valid Base64 for UTF-8 text. The plain text field was left unchanged.';
      }
    }

    plain.addEventListener('input', syncFromPlain);
    encoded.addEventListener('input', syncFromEncoded);
  }

  /* ------------------------- JSON formatter ---------------------------- */

  /* Only the space between the values changes. Reading the text into an object
   * and writing it back would round long numbers, turn 1.10 into 1.1 and drop
   * a repeated key, all without a word. `src` is known to be valid. */
  function layOutJson(src, minify) {
    var out = [];
    var depth = 0;
    function line() { if (!minify) out.push('\n' + '  '.repeat(depth)); }
    for (var i = 0; i < src.length; i++) {
      var ch = src.charAt(i);
      if (/\s/.test(ch)) continue;
      if (ch === '"') {
        var end = i + 1;
        while (src.charAt(end) !== '"') end += src.charAt(end) === '\\' ? 2 : 1;
        out.push(src.slice(i, end + 1));
        i = end;
      } else if (ch === '{' || ch === '[') {
        out.push(ch);
        var next = i + 1;
        while (/\s/.test(src.charAt(next))) next++;
        if (/[}\]]/.test(src.charAt(next))) { out.push(src.charAt(next)); i = next; continue; }
        depth++;
        line();
      } else if (ch === '}' || ch === ']') {
        depth--;
        line();
        out.push(ch);
      } else {
        out.push(ch);
        if (ch === ',') line();
        else if (ch === ':' && !minify) out.push(' ');
      }
    }
    return out.join('');
  }

  /* Where the text stops being JSON. Browsers word this differently, and for
   * some mistakes they give no place at all. */
  function findJsonFault(src) {
    var token = /"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?(?![\w.])|(?:true|false|null)(?!\w)|[{}[\],:]/y;
    var open = [];
    var want = 'a value';
    for (var at = 0; ; at = token.lastIndex) {
      while (/\s/.test(src.charAt(at))) at++;
      token.lastIndex = at;
      var match = token.exec(src);
      var got = match ? match[0] : '';
      var value = got && !/^[}\]:,]$/.test(got);
      var inObject = open[open.length - 1] === '{';
      var closes = got && got === (inObject ? '}' : ']') && open.length;
      if (!got && at >= src.length && want === 'the end') return null;
      if (closes && /or the closing/.test(want)) { open.pop(); want = open.length ? 'a comma or the closing bracket' : 'the end'; }
      else if (/^a value/.test(want) && value) {
        if (got === '{') { open.push('{'); want = 'a name in double quotes or the closing brace'; }
        else if (got === '[') { open.push('['); want = 'a value or the closing bracket'; }
        else want = open.length ? 'a comma or the closing bracket' : 'the end';
      }
      else if (/^a name/.test(want) && got.charAt(0) === '"') want = 'a colon';
      else if (want === 'a colon' && got === ':') want = 'a value';
      else if (/^a comma/.test(want) && got === ',') want = inObject ? 'a name in double quotes' : 'a value';
      else {
        var found = src.slice(at).match(/^(?:[\w$.+-]+|[^])?/)[0];
        return { at: at, found: found ? '"' + found.slice(0, 24) + '"' : 'the end of the text',
          expected: want === 'the end' ? 'nothing more' : want };
      }
    }
  }

  function buildJson(wrap) {
    var row = el('div', 'tool__row');

    var f = el('div', 'field field--wide');
    var jsonLabel = el('label', null, 'json input');
    jsonLabel.setAttribute('for', 'jsonInput');
    f.appendChild(jsonLabel);
    var ta = document.createElement('textarea');
    ta.id = 'jsonInput';
    ta.placeholder = '{"hello":"world","n":[1,2,3]}';
    ta.spellcheck = false;
    f.appendChild(ta);
    row.appendChild(f);

    var fmt = el('button', 'tool__btn', 'Format');
    fmt.type = 'button';
    row.appendChild(fmt);

    var min = el('button', 'tool__btn tool__btn--ghost', 'Minify');
    min.type = 'button';
    row.appendChild(min);

    var out = el('pre', 'tool__out', 'Paste JSON above, then press Format.');
    out.setAttribute('role', 'status');

    function run(minify) {
      var src = ta.value;
      if (!src.trim()) {
        out.className = 'tool__out tool__out--err';
        out.textContent = 'Nothing to format.';
        return;
      }
      markInvalid(ta, true);
      try {
        JSON.parse(src);
        markInvalid(ta, false);
        out.className = 'tool__out';
        out.textContent = layOutJson(src, minify);
      } catch (err) {
        out.className = 'tool__out tool__out--err';
        var fault = findJsonFault(src);
        if (!fault) { out.textContent = 'Invalid JSON: ' + (err.message || err); return; }
        var lines = src.slice(0, fault.at).split('\n');
        out.textContent = 'Invalid JSON at line ' + lines.length + ', column ' + (lines[lines.length - 1].length + 1) +
          ': expected ' + fault.expected + ', found ' + fault.found + '.';
      }
    }

    fmt.addEventListener('click', function () { run(false); });
    min.addEventListener('click', function () { run(true); });

    wrap.appendChild(row);
    wrap.appendChild(out);
  }

  /* ------------------------- regex tester ------------------------------ */

  /* A pattern like (a+)+$ can take years on a short text, and nothing can
   * stop it from the inside. So it runs beside the page, in a worker that is
   * thrown away after a second. */
  var MOST_MATCHES = 500;
  function findMatches(pattern, flags, text, done) {
    function work(e) {
      var re = new RegExp(e.data.pattern, e.data.flags);
      var matches = [];
      var m;
      while (matches.length <= e.data.most && (m = re.exec(e.data.text)) !== null) {
        var match = m.slice();
        match.at = m.index;
        matches.push(match);
        if (!re.global && !re.sticky) break;
        /* An empty match would be found again for ever. */
        if (m[0] === '') re.lastIndex++;
      }
      self.postMessage(matches.map(function (one) { return { at: one.at, groups: one }; }));
    }
    var file = URL.createObjectURL(new Blob(['self.onmessage=' + work], { type: 'text/javascript' }));
    var worker = new Worker(file);
    var timer = global.setTimeout(function () { finish(null); }, 1000);
    function finish(result) {
      global.clearTimeout(timer);
      worker.terminate();
      URL.revokeObjectURL(file);
      done(result);
    }
    worker.onmessage = function (e) {
      finish(e.data.map(function (one) { one.groups.at = one.at; return one.groups; }));
    };
    worker.onerror = function () { finish(null); };
    worker.postMessage({ pattern: pattern, flags: flags, text: text, most: MOST_MATCHES });
  }

  function buildRegex(wrap) {
    var row = el('div', 'tool__row');

    var pf = el('div', 'field');
    var patLabel = el('label', null, 'pattern');
    patLabel.setAttribute('for', 'regexPattern');
    pf.appendChild(patLabel);
    var pat = document.createElement('input');
    pat.type = 'text';
    pat.id = 'regexPattern';
    pat.placeholder = '(\\w+)@(\\w+\\.\\w+)';
    pat.value = '(\\w+)@(\\w+\\.\\w+)';
    pf.appendChild(pat);
    row.appendChild(pf);

    var ff = el('div', 'field');
    var flagsLabel = el('label', null, 'flags');
    flagsLabel.setAttribute('for', 'regexFlags');
    ff.appendChild(flagsLabel);
    var flags = document.createElement('input');
    flags.type = 'text';
    flags.id = 'regexFlags';
    flags.value = 'g';
    flags.size = 5;
    ff.appendChild(flags);
    row.appendChild(ff);

    var tf = el('div', 'field field--wide');
    var textLabel = el('label', null, 'test text');
    textLabel.setAttribute('for', 'regexText');
    tf.appendChild(textLabel);
    var ta = document.createElement('textarea');
    ta.id = 'regexText';
    ta.placeholder = 'contact: shounaksarker@gmail.com';
    ta.value = 'contact: shounaksarker@gmail.com';
    ta.spellcheck = false;
    tf.appendChild(ta);
    row.appendChild(tf);

    var btn = el('button', 'tool__btn', 'Test');
    btn.type = 'button';
    row.appendChild(btn);

    var out = el('pre', 'tool__out', 'Enter a pattern and some text, then press Test.');
    out.setAttribute('role', 'status');
    /* Not the button's own "disabled": that would drop the keyboard. */
    var busy = false;

    btn.addEventListener('click', function () {
      if (busy) return;
      var src = ta.value;
      var p = pat.value;
      var f = flags.value.replace(/[^gimsuy]/g, '');
      if (!p) {
        out.className = 'tool__out tool__out--err';
        out.textContent = 'Enter a pattern first.';
        return;
      }
      markInvalid(pat, true);
      try {
        new RegExp(p, f);
        markInvalid(pat, false);
      } catch (err) {
        out.className = 'tool__out tool__out--err';
        out.textContent = 'Invalid pattern: ' + (err.message || err);
        return;
      }
      busy = true;
      findMatches(p, f, src, function (matches) {
        busy = false;
        out.className = 'tool__out' + (matches ? '' : ' tool__out--err');
        if (matches) show(matches);
        else out.textContent = 'Stopped after a second. This pattern tries too many combinations on this text.';
      });
    });

    function show(matches) {
      var more = matches.length > MOST_MATCHES;
      if (more) matches.pop();
      if (!matches.length) {
        out.textContent = 'No matches.';
        return;
      }
      var lines = [];
      for (var i = 0; i < matches.length; i++) {
        var mm = matches[i];
        var groups = [];
        for (var g = 1; g < mm.length; g++) {
          groups.push(g + ' → ' + (mm[g] === undefined ? 'undefined' : mm[g]));
        }
        lines.push('match ' + (i + 1) + ' at ' + mm.at + '  "' + mm[0] + '"' +
                   (groups.length ? '\n    ' + groups.join('\n    ') : ''));
      }
      out.textContent = (more ? 'More than ' : '') + matches.length + ' match' + (matches.length === 1 ? '' : 'es') +
        (more ? '. These are the first ' + matches.length + '.' : '') + '\n\n' + lines.join('\n');
    }

    wrap.appendChild(row);
    wrap.appendChild(out);
  }

  /* ================================================================== */
  /* MUSEUM                                                              */
  /* ================================================================== */

  function renderMuseum() {
    var body = $('museumBody');
    clear(body);
    setText('museumNote', C.museum.intro);

    /* The certificates hang as framed exhibits on a wall, and the wall
     * scrolls. The track holds the certificates twice: once for the
     * display and once more as the run-up for the loop. The carousel
     * scrolls the track to the left and, when it reaches the end of the
     * first copy, jumps back by exactly one set's width — which lands on
     * the second copy, so the picture never breaks. */
    var certs = C.museum.certificates;
    var COPIES = 2;

    var viewport = el('div', 'carousel');
    var track = el('div', 'carousel__track');
    viewport.setAttribute('role', 'region');
    viewport.setAttribute('aria-label', 'Certificates');

    for (var copy = 0; copy < COPIES; copy++) {
      for (var i = 0; i < certs.length; i++) {
        var c = certs[i];
        /* The exhibit number counts the real certificates, so the second
         * copy does not restart the numbering at 01. */
        var fig = el('figure', 'exhibit');

        /* The second copy is there only so the run has somewhere to go
         * when it wraps round. It is a visual repeat, so it is hidden
         * from assistive technology and from the browser's own image
         * loading, and it is not counted as an exhibit. */
        if (copy > 0) {
          fig.classList.add('exhibit--repeat');
          fig.setAttribute('aria-hidden', 'true');
        }

        var frame = el('div', 'exhibit__frame');
        if (c.image) {
          var cimg = document.createElement('img');
          cimg.className = 'exhibit__img';
          cimg.src = c.image;
          cimg.alt = copy === 0 ? (c.imageAlt || '') : '';
          /* The repeat's picture is never announced and never needs to be
           * fetched separately - the browser has the first one. */
          if (copy > 0) cimg.setAttribute('aria-hidden', 'true');
          cimg.loading = 'lazy';
          cimg.decoding = 'async';
          frame.appendChild(cimg);
        }
        fig.appendChild(frame);

        var plaque = el('figcaption', 'exhibit__plaque');
        var num = el('p', 'exhibit__num', 'Exhibit ' + String(i + 1).padStart(2, '0'));
        plaque.appendChild(num);
        plaque.appendChild(el('p', 'exhibit__title', c.title));
        var meta = el('p', 'exhibit__meta');
        meta.appendChild(el('span', 'exhibit__issuer', c.issuer));
        if (c.date) {
          meta.appendChild(el('span', 'exhibit__sep', '·'));
          meta.appendChild(el('span', 'exhibit__date', c.date));
        }
        plaque.appendChild(meta);
        if (c.note) plaque.appendChild(el('p', 'exhibit__note', c.note));
        fig.appendChild(plaque);

        track.appendChild(fig);
      }
    }

    viewport.appendChild(track);
    body.appendChild(viewport);

    /* The gallery's floor, with a rope between the visitor and the wall. */
    var recBlock = el('div', 'gallery');
    var ropes = el('div', 'ropes');
    ropes.setAttribute('aria-hidden', 'true');
    for (var p = 0; p < 8; p++) ropes.appendChild(el('span'));
    recBlock.appendChild(ropes);
    recBlock.appendChild(el('p', 'museum__label', 'recognition'));
    for (var r = 0; r < C.museum.recognition.length; r++) {
      var rec = C.museum.recognition[r];
      var rrow = el('div', 'recog');
      var rl = el('div');
      rl.appendChild(el('p', 'cert__title', rec.title));
      rl.appendChild(el('p', 'cert__issuer', rec.organization || rec.detail));
      rrow.appendChild(rl);
      var rr = el('div');
      if (rec.organization) rr.appendChild(el('p', 'cert__note', rec.detail));
      if (rec.note) rr.appendChild(el('p', 'cert__note', rec.note));
      rrow.appendChild(rr);
      recBlock.appendChild(rrow);
    }
    body.appendChild(recBlock);
  }

  /* ================================================================== */
  /* THE MUSEUM CAROUSEL — the wall scrolls on its own                    */
  /* ================================================================== */

  /* The certificates run past on their own, and the wall never ends:
   * when the last one leaves, the first comes round again.
   *
   * The track holds two copies of the set. The carousel scrolls the track
   * to the left and, once it has travelled exactly one set's width, it
   * puts the track back where it started. Because the second copy is
   * sitting in the same place the first one was, the jump is invisible.
   *
   * The gap before the wrap is the gap the track has between its last
   * exhibit and the start of the next copy, so the first certificate is
   * always preceded by a space rather than by the end of the last one.
   */
  function initCarousel() {
    var viewport = document.querySelector('.carousel');
    var track = viewport && viewport.querySelector('.carousel__track');
    if (!viewport || !track) return;

    var exhibits = track.querySelectorAll('.exhibit');
    if (!exhibits.length) return;

    /* Still, the wall would keep most certificates out of sight, so it is
     * scrolled by hand instead. */
    if (prefersReducedMotion()) {
      viewport.classList.add('is-still');
      viewport.tabIndex = 0;
      return;
    }

    /* The speed is in pixels per second. Slow enough to read a plaque. */
    var SPEED = 26;

    var offset = 0;
    var last = 0;
    var running = false;
    var raf = 0;

    /* How far one full set is: the distance from the first exhibit's left
     * edge to the second copy's first exhibit's left edge. */
    var setWidth = 0;

    function measure() {
      var first = exhibits[0].getBoundingClientRect().left;
      var second = exhibits[exhibits.length / 2].getBoundingClientRect().left;
      setWidth = second - first;
    }

    function step(now) {
      if (!running) return;
      if (!last) last = now;
      var dt = (now - last) / 1000;
      last = now;

      /* The pointer is over a certificate: hold the wall still.
       *
       * This is asked every frame rather than being driven by enter and
       * leave events, because the wall is moving: a pointer resting on a
       * certificate slides off it within a few frames, and the leave
       * event that follows would start the wall again the instant it
       * was stopped.
       *
       * The question is asked against where the pointer sits on the
       * track, not against where the pictures are on the screen. The
       * pointer's screen position is turned into a position on the
       * untransformed track by taking off the wall's own offset. That
       * makes the answer independent of how far the wall has already
       * travelled, so the wall cannot slide a certificate out from under
       * the pointer and then decide, wrongly, that the pointer is no
       * longer over one.
       */
      if (pointerOverCertificate()) {
        raf = global.requestAnimationFrame(step);
        return;
      }

      offset -= SPEED * dt;
      if (setWidth > 0 && offset <= -setWidth) {
        /* Back to the start. The track's own translate is unchanged in
         * appearance, because the second copy now sits exactly where the
         * first one was. */
        offset += setWidth;
      }
      track.style.transform = 'translate3d(' + offset.toFixed(2) + 'px, 0, 0)';
      raf = global.requestAnimationFrame(step);
    }

    function start() {
      if (running) return;
      running = true;
      last = 0;
      raf = global.requestAnimationFrame(step);
    }

    function stop() {
      running = false;
      if (raf) global.cancelAnimationFrame(raf);
      raf = 0;
    }

    /* Hovering a certificate stops the wall.
     *
     * The pointer's position is tracked, and every frame the wall asks
     * whether that position is over one of the certificate pictures.
     * The answer comes from the pictures' own rectangles, not from
     * enter and leave events: the wall is moving, so a pointer resting
     * on a certificate slides off it within a few frames, and the leave
     * event that follows would start the wall again the instant it was
     * stopped. Asking each frame has no such race — the answer stays
     * true for as long as the pointer is over a certificate, and the
     * wall, being still, stays where it is.
     *
     * Only the picture itself counts. The mount around it and the
     * plaque underneath are not the certificate, so hovering either
     * leaves the wall running.
     */
    var pointer = { x: -1, y: -1, inside: false };
    var pictures = track.querySelectorAll('.exhibit__img');

    /* Where the pictures sit along the track itself, before the track is
     * moved. The wall is a fixed number of pixels wide whatever the
     * screen is, so this only has to be measured when the layout
     * changes.
     *
     * Only the horizontal position is kept. The vertical position is read
     * live, because the pictures move up and down the screen as the page
     * is scrolled, while the horizontal position is what the wall's own
     * motion changes. */
    var pictureLefts = [];
    var pictureRights = [];

    function measurePictures() {
      pictureLefts = [];
      pictureRights = [];
      for (var i = 0; i < pictures.length; i++) {
        var r = pictures[i].getBoundingClientRect();
        /* The track is moved by `offset`, so taking it off puts the
         * picture back on the track's own coordinates. */
        pictureLefts.push(r.left - offset);
        pictureRights.push(r.right - offset);
      }
    }

    /* Is the pointer over a certificate?
     *
     * The pointer's screen position is turned into a position on the
     * untransformed track by taking the wall's offset off, and it is
     * compared against the certificates' own positions on that track.
     * The answer therefore does not depend on how far the wall has
     * travelled, which is what lets the wall hold still the moment the
     * pointer reaches a certificate, instead of sliding past it.
     *
     * The vertical test uses the live position of each picture, because
     * that is what changes when the page scrolls.
     */
    function pointerOverCertificate() {
      if (!pointer.inside) return false;
      var x = pointer.x - offset;
      for (var i = 0; i < pictures.length; i++) {
        var r = pictures[i].getBoundingClientRect();
        if (x >= pictureLefts[i] && x <= pictureRights[i] &&
            pointer.y >= r.top && pointer.y <= r.bottom) {
          return true;
        }
      }
      return false;
    }

    /* After a tap the browser also sends a made-up mousemove, which would hold
     * the wall for ever. Pointer events say what they come from. */
    viewport.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch') return;
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.inside = true;
    });
    viewport.addEventListener('pointerleave', function (e) {
      if (e.pointerType !== 'touch') pointer.inside = false;
    });

    /* Touching a certificate holds it still for as long as the touch
     * lasts. */
    viewport.addEventListener('touchstart', function (e) {
      var touch = e.touches && e.touches[0];
      if (!touch) return;
      pointer.x = touch.clientX;
      pointer.y = touch.clientY;
      pointer.inside = true;
    }, { passive: true });
    viewport.addEventListener('touchend', function () {
      pointer.inside = false;
    });
    /* A touch that turns into a page scroll is cancelled, not ended. Without
     * this the wall would stay held after the finger has gone. */
    viewport.addEventListener('touchcancel', function () {
      pointer.inside = false;
    });

    /* A touch screen has no hover, so the wall keeps moving. */
    viewport.addEventListener('focusin', stop);
    viewport.addEventListener('focusout', start);

    /* The layout settles after the images have loaded, so the set width
     * is measured once the fonts and pictures are in. */
    function measureAll() {
      measure();
      measurePictures();
    }
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(measureAll);
    }
    global.addEventListener('resize', measureAll);
    global.addEventListener('load', measureAll);
    /* A picture has no width of its own until it has arrived. */
    for (var p = 0; p < pictures.length; p++) pictures[p].addEventListener('load', measureAll);
    document.addEventListener('scene:window', measureAll);
    measureAll();

    /* Only start once the wall is actually on screen. */
    if ('IntersectionObserver' in global) {
      var observer = new IntersectionObserver(function (entries) {
        for (var i = 0; i < entries.length; i++) {
          if (entries[i].isIntersecting) {
            measureAll();
            start();
          } else {
            stop();
          }
        }
      }, { threshold: 0.15 });
      observer.observe(viewport);
    } else {
      start();
    }
  }

  /* ================================================================== */
  /* TODO — the sticky note                                               */
  /* ================================================================== */

  function initTodo() {
    var fileBox = $('todoFile');
    if (!fileBox) return;

    var tab = C.todo;
    if (!tab) return;

    /* Browser-only state: nothing here is saved or sent anywhere. */
    var tasks = (tab.initialTasks || []).slice();

    setText('todoKicker', tab.kicker);
    setText('todoStateNote', tab.stateNote);

    function renderFile() {
      clear(fileBox);
      for (var i = 0; i < tasks.length; i++) {
        var raw = tasks[i];
        var done = raw.indexOf('x ') === 0;

        var line = el('span', 'todo__line' + (done ? ' is-done' : ''));
        line.setAttribute('role', 'listitem');

        /* the checkbox IS the control — click a line to tick it off */
        var check = el('span', 'todo__check', done ? '×' : '');
        check.setAttribute('aria-hidden', 'true');
        line.appendChild(check);

        var text = el('span', 'todo__text');
        if (done) {
          text.appendChild(document.createTextNode(raw.slice(2)));
        } else {
          var m = /^([ABC])\s+(.*)$/.exec(raw);
          if (m) {
            text.appendChild(el('span', 'prio', m[1] + ' '));
            text.appendChild(document.createTextNode(m[2]));
          } else {
            text.appendChild(document.createTextNode(raw));
          }
        }
        line.appendChild(text);

        /* keyboard-accessible toggle */
        line.setAttribute('tabindex', '0');
        line.setAttribute('role', 'button');
        line.setAttribute('aria-pressed', done ? 'true' : 'false');
        line.setAttribute('aria-label', (done ? 'Completed: ' : 'Toggle: ') + raw.replace(/^x /, ''));

        (function (index) {
          function toggle() {
            var t = tasks[index];
            tasks[index] = (t.indexOf('x ') === 0) ? t.slice(2) : 'x ' + t;
            renderFile();
            /* The list was drawn anew, so the line that had the keyboard is gone. */
            fileBox.children[index].focus({ preventScroll: true });
          }
          line.addEventListener('click', toggle);
          line.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); }
          });
        })(i);

        fileBox.appendChild(line);
      }
      if (!tasks.length) {
        fileBox.appendChild(el('span', 'todo__line', '(empty)'));
      }
    }

    var addForm = $('todoAddForm');
    var addInput = $('todoAdd');

    if (addForm) {
      addForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var v = addInput.value.trim();
        if (!v) { addInput.focus(); return; }
        tasks.push(v);
        addInput.value = '';
        renderFile();
        addInput.focus();
      });
    }

    renderFile();
  }

  /* ================================================================== */
  /* LAST CALL — the boarding pass                                       */
  /* ================================================================== */

  function renderLastCall() {
    var lc = C.lastCall;
    setText('lastCallHeadingText', lc.heading);
    setText('lastCallBody', lc.body);
    setText('lastCallFoot', lc.footnote);

    var links = $('lastCallLinks');
    clear(links);
    var rows = [
      ['Email', C.identity.email, C.links.email],
      ['GitHub', C.links.github, C.links.github],
      ['LinkedIn', C.links.linkedin, C.links.linkedin]
    ];
    /* The résumé itself, when there is one on the site. */
    var cv = C.terminal && C.terminal.cv;
    if (cv && cv.pdf) rows.unshift([cv.pdfLabel, 'Résumé', cv.pdf]);
    for (var i = 0; i < rows.length; i++) {
      var li = el('li');
      li.appendChild(el('span', 'lc__label', rows[i][0]));
      var a = el('a', null, rows[i][1]);
      a.href = rows[i][2];
      if (rows[i][2].indexOf('mailto:') !== 0) {
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
      }
      li.appendChild(a);
      links.appendChild(li);
    }

    var actions = $('lastCallActions');
    clear(actions);
    var a = el('a', 'btn btn--amber', lc.cta);
    a.href = lc.ctaUrl;
    actions.appendChild(a);

    var b = el('a', 'btn btn--line', lc.secondaryCta);
    b.href = lc.secondaryCtaUrl;
    b.target = '_blank';
    b.rel = 'noopener noreferrer';
    actions.appendChild(b);

    setText('routeFrom', lc.route.from);
    setText('routeStatus', lc.route.status);
    setText('routeTo', lc.route.to);
    setText('passStamp', lc.stamp);

    /* the gate stub */
    setText('passCompany', C.identity.companyFull);
    setText('passSince', C.identity.since);
    setText('passBase', C.identity.location);
    setText('passContact', C.identity.email);
  }

  /* Stroke icons in the site's line style — no filled brand marks, so the
   * palette stays charcoal, bone and one muted amber. */
  var FOOT_ICONS = {
    email:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
      '<rect x="2.6" y="5" width="18.8" height="14" rx="2.2"/><path d="M3.2 6.6 12 13l8.8-6.4"/></svg>',
    linkedin:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
      '<rect x="3.2" y="3.2" width="17.6" height="17.6" rx="2.4"/>' +
      '<path d="M7.4 10.6v6.2"/><path d="M7.4 7.4v.02"/>' +
      '<path d="M11.4 16.8v-6.2M11.4 13.1c0-1.4 1-2.4 2.4-2.4s2.4 1 2.4 2.4v3.7"/></svg>',
    facebook:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M14.6 3.2h-2A3.2 3.2 0 0 0 9.4 6.4V9.6H7.2v3.1h2.2v8.1h3.2v-8.1h2.4l.5-3.1h-2.9V7.1a1 1 0 0 1 1-1h1.9z"/></svg>',
    support:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M4.6 9.4h12.2v5.1a4 4 0 0 1-4 4H8.6a4 4 0 0 1-4-4z"/>' +
      '<path d="M16.8 10.6h1.4a2.1 2.1 0 0 1 0 4.2h-1.5"/>' +
      '<path d="M3.2 21h14.6"/>' +
      '<path d="M9.4 6.4c-.9-.9-.9-1.9 0-2.8M13.2 6.4c-.9-.9-.9-1.9 0-2.8"/></svg>'
  };

  function renderFooter() {
    setText('footCopyright', C.footer.copyright);

    var list = $('footLinks');
    clear(list);

    var icons = [
      { label: 'Email', url: C.links.email, icon: FOOT_ICONS.email },
      { label: 'LinkedIn', url: C.links.linkedin, icon: FOOT_ICONS.linkedin },
      { label: 'Facebook', url: C.links.facebook, icon: FOOT_ICONS.facebook }
    ];

    for (var i = 0; i < icons.length; i++) {
      (function (item) {
        var li = el('li');
        var a = el('a', 'foot__link');
        a.href = item.url;
        if (item.url.indexOf('mailto:') !== 0) {
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
        }
        a.setAttribute('aria-label', item.label);
        var icon = el('span', 'foot__icon');
        icon.innerHTML = item.icon;
        icon.setAttribute('aria-hidden', 'true');
        a.appendChild(icon);
        li.appendChild(a);
        list.appendChild(li);
      })(icons[i]);
    }

    /* The support page is a personal page rather than a profile, so it gets
     * a tea cup with a readable label beside it. */
    var supportBox = $('footSupport');
    clear(supportBox);
    var support = el('a', 'foot__support');
    support.href = C.links.support;
    support.target = '_blank';
    support.rel = 'noopener noreferrer';
    var supportIcon = el('span', 'foot__icon');
    supportIcon.innerHTML = FOOT_ICONS.support;
    supportIcon.setAttribute('aria-hidden', 'true');
    support.appendChild(supportIcon);
    support.appendChild(el('span', 'foot__support-label', C.footer.supportLabel));
    supportBox.appendChild(support);
  }

  /* ================================================================== */
  /* TERMINAL WINDOW — traffic lights and controls                       */
  /* ================================================================== */

  function initTerminal() {
    if (!global.Terminal) return;
    var screen = $('termScreen');
    var form = $('termForm');
    var input = $('termInput');
    var prompt = $('termPrompt');
    var win = $('terminal');
    if (!screen || !form || !input || !win) return;

    var term = new global.Terminal(screen, prompt);
    global.terminal = term;
    term.input = input;

    prompt.textContent = C.terminal.prompt;

    /* Clicking anywhere inside .window--terminal focuses the command input so
     * the caret begins blinking immediately, while leaving buttons, links and
     * text selection alone. */
    win.addEventListener('click', function (e) {
      if (isClosed() || isMinimized()) return;
      if (e.target && e.target.closest && e.target.closest('a, button, .term__menu')) return;
      var sel = global.getSelection ? global.getSelection() : null;
      if (sel && String(sel)) return;
      if (document.activeElement !== input) {
        input.focus({ preventScroll: true });
      }
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var value = input.value;
      input.value = '';
      closeMenu();
      term.pushHistory(value);
      term.run(value);
    });

    /* ---- the list under the prompt ---- */
    /* Like zsh's own: plain lines, the chosen one in reverse. Typing opens
     * it; the arrows, Tab or the mouse choose from it. */
    var menu = $('termMenu');
    var MENU_ROWS = 6;
    var offers = [];
    var chosen = -1;

    function closeMenu() {
      offers = [];
      choose(-1);
      clear(menu);
      menu.hidden = true;
      input.setAttribute('aria-expanded', 'false');
    }
    function choose(at) {
      chosen = at;
      Array.prototype.forEach.call(menu.querySelectorAll('.term__option'), function (row, i) {
        row.setAttribute('aria-selected', i === at ? 'true' : 'false');
      });
      if (at === -1) input.removeAttribute('aria-activedescendant');
      else input.setAttribute('aria-activedescendant', 'termOption' + at);
    }
    function openMenu() {
      var all = term.matches(input.value);
      closeMenu();
      if (!all.length) return;
      offers = all.slice(0, MENU_ROWS);
      offers.forEach(function (offer, i) {
        var row = el('div', 'term__option');
        row.id = 'termOption' + i;
        row.setAttribute('role', 'option');
        row.setAttribute('aria-selected', 'false');
        row.appendChild(el('span', 'term__option-name', offer.label || offer.text));
        row.appendChild(el('span', 'term__option-note', offer.note));
        row.addEventListener('click', function () { take(offer.text, true); });
        menu.appendChild(row);
      });
      if (all.length > offers.length) {
        var more = el('div', 'term__more', '… ' + (all.length - offers.length) + ' more, keep typing');
        more.setAttribute('role', 'presentation');
        menu.appendChild(more);
      }
      menu.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      term.scroll();
    }
    /* Puts a line on the prompt, and runs it unless it is still missing its
     * argument, in which case the list goes on to those. */
    function take(line, run) {
      input.value = line;
      if (!run || /\s$/.test(line)) { openMenu(); showGhost(); return; }
      form.dispatchEvent(new Event('submit', { cancelable: true }));
    }
    input.addEventListener('input', openMenu);
    input.addEventListener('blur', closeMenu);
    /* Pressing a line must not take the caret out of the prompt. */
    menu.addEventListener('mousedown', function (e) { e.preventDefault(); });

    /* The commands printed in an answer: help's lines, "did you mean". */
    screen.addEventListener('click', function (e) {
      var button = e.target.closest('.t-run, .help__cmd');
      if (!button) return;
      var line = button.getAttribute('data-run');
      if (/\s$/.test(line) || global.matchMedia('(hover: hover)').matches) input.focus({ preventScroll: true });
      take(line, true);
    });

    /* Arrow-key history and Tab completion on the input; Cmd/Ctrl+K clears
     * anywhere inside the terminal window without opening browser search. */
    input.addEventListener('keydown', function (e) {
      if (e.isComposing) return;
      if (e.key === 'Escape' && offers.length) {
        /* Only the list closes, not the full screen behind it. */
        e.stopPropagation();
        closeMenu();
      } else if (e.key === 'Enter' && chosen !== -1) {
        e.preventDefault();
        take(offers[chosen].text, true);
      } else if (e.key === 'ArrowDown' && offers.length) {
        e.preventDefault();
        choose((chosen + 1) % offers.length);
      } else if (e.key === 'ArrowUp' && chosen !== -1) {
        e.preventDefault();
        choose(chosen - 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        closeMenu();
        var v = term.recall('up');
        if (v !== null) input.value = v;
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        var d = term.recall('down');
        if (d !== null) input.value = d;
      } else if (e.key === 'Tab' && !e.shiftKey) {
        /* With nothing to complete, Tab goes on to the next control. Always
         * holding it here would lock keyboard visitors in. */
        var completed = chosen !== -1 ? offers[chosen].text : term.complete(input.value);
        if (completed && completed !== input.value) {
          e.preventDefault();
          take(completed, false);
        } else if (offers.length === 1) {
          e.preventDefault();
          take(offers[0].text, false);
        } else if (offers.length) {
          /* Several fit equally well: go into the list, as zsh does. */
          e.preventDefault();
          choose(0);
        }
      }
    });

    win.addEventListener('keydown', function (e) {
      if (isClosed() || isMinimized()) return;
      if (e.key && e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey) && !e.altKey) {
        e.preventDefault();
        term.cmdClear();
        term.scroll();
        if (document.activeElement !== input) {
          input.focus({ preventScroll: true });
        }
      }
    });

    /* The rest of the likely line, in grey after the caret. The right arrow
     * takes it, the way it does in fish and in code editors. */
    var ghost = el('span', 'term__ghost');
    ghost.setAttribute('aria-hidden', 'true');
    form.appendChild(ghost);
    var ruler = document.createElement('canvas').getContext('2d');
    function showGhost() {
      var rest = term.suggest(input.value);
      ghost.textContent = rest;
      if (!rest) return;
      ruler.font = global.getComputedStyle(input).font;
      var typed = ruler.measureText(input.value).width;
      ghost.style.left = (input.offsetLeft + typed) + 'px';
      ghost.style.top = input.offsetTop + 'px';
      ghost.style.maxWidth = Math.max(0, input.offsetWidth - typed) + 'px';
    }
    input.addEventListener('input', showGhost);
    /* After history recall and Tab have changed the value. */
    input.addEventListener('keyup', showGhost);
    form.addEventListener('submit', showGhost);
    input.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' || !ghost.textContent) return;
      if (input.selectionStart !== input.value.length) return;
      e.preventDefault();
      take(input.value + ghost.textContent, false);
    });

    /* Suggested command buttons. */
    var suggest = $('termSuggest');
    clear(suggest);
    var quick = C.terminal.quickCommands || ['help', 'whoami', 'experience', 'projects',
                                            'open fintracker', 'skills', 'contact',
                                            'cat readme.txt'];
    for (var i = 0; i < quick.length; i++) {
      (function (cmd) {
        var b = el('button', null, cmd);
        b.type = 'button';
        b.addEventListener('click', function () {
          term.pushHistory(cmd);
          term.run(cmd);
          /* On a touch screen this would bring up the keyboard. Where there is
           * one already, the answer must stay where run() scrolled it. */
          if (global.matchMedia('(hover: hover)').matches) input.focus({ preventScroll: true });
        });
        suggest.appendChild(b);
      })(quick[i]);
    }

    setText('termHint', C.terminal.hint);

    /* ---- the traffic lights ---- */

    function isClosed() { return win.classList.contains('is-closed'); }
    function isMinimized() { return win.classList.contains('is-minimized'); }
    function isMaximized() { return win.classList.contains('is-max'); }

    var closeBtn = $('termClose');
    var minBtn = $('termMin');
    var maxBtn = $('termMax');

    if (closeBtn) {
      closeBtn.addEventListener('click', function () {
        win.classList.add('is-closed');
        win.classList.remove('is-minimized');
        setActiveApp('');
        /* the dock reopens it */
        var dockItem = document.querySelector('.dock__item[data-dock="terminal"]');
        if (dockItem) dockItem.focus();
      });
    }

    if (minBtn) {
      minBtn.addEventListener('click', function () {
        win.classList.toggle('is-minimized');
        if (isMinimized()) {
          setActiveApp('');
          var dockItem = document.querySelector('.dock__item[data-dock="terminal"]');
          if (dockItem) dockItem.focus();
        } else {
          setActiveApp('terminal');
        }
      });
    }

    if (maxBtn) {
      maxBtn.addEventListener('click', function () {
        maximizeTerminal(!isMaximized());
        setActiveApp('terminal');
      });
      $('termFull').addEventListener('click', function () {
        maxBtn.click();
        if (global.matchMedia('(hover: hover)').matches) input.focus({ preventScroll: true });
      });
    }

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !document.body.classList.contains('is-held')) restoreTerminal();
    });

    term.greet();
  }

  /* ================================================================== */
  /* DOCK                                                                */
  /* ================================================================== */

  var DOCK_ICONS = {
    terminal:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
      '<rect x="2.5" y="4" width="19" height="16" rx="2.6"/><path d="M2.5 8.2h19"/>' +
      '<path d="M7 12.4l2.6 2.4-2.6 2.4"/><path d="M12.4 17.4h4.6"/></svg>',
    education:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
      '<rect x="6.4" y="6.4" width="11.2" height="11.2" rx="2"/><circle cx="12" cy="12" r="1.7"/>' +
      '<path d="M9.4 6.4V3.2M14.6 6.4V3.2M9.4 20.8v-3.2M14.6 20.8v-3.2M6.4 9.4H3.2M6.4 14.6H3.2M20.8 9.4h-3.2M20.8 14.6h-3.2"/></svg>',
    experience:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
      '<circle cx="12" cy="12" r="8.4"/><path d="M12 6.9V12l3.6 2.2"/></svg>',
    projects:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M4.4 5.2h6.2l1.8 2.2h7.2a1 1 0 0 1 1 1v9.4a1.6 1.6 0 0 1-1.6 1.6H5.4a1 1 0 0 1-1.6-1.6V6.4a1.2 1.2 0 0 1 .6-1.2z"/></svg>',
    workshop:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M14.6 6.2a3.8 3.8 0 0 0 5 5l-8 8a2.4 2.4 0 0 1-3.4-3.4z"/><path d="M6.2 6.6l3.4 3.4-2 2-3.4-3.4z"/></svg>',
    museum:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M3.2 9.2 12 4.4l8.8 4.8"/><path d="M5.6 9.6v8.2M10 9.6v8.2M14 9.6v8.2M18.4 9.6v8.2"/>' +
      '<path d="M3 18.6h18"/></svg>',
    jarvis:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
      '<rect x="3.4" y="5" width="17.2" height="12.6" rx="2.6"/><path d="M8.2 20.4h7.6M12 17.6v2.8"/>' +
      '<circle cx="9.2" cy="11" r="1.3" fill="currentColor" stroke="none"/><circle cx="14.8" cy="11" r="1.3" fill="currentColor" stroke="none"/></svg>',
    lastcall:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M3.4 7.4h17.2v9.2H3.4z"/><path d="M3.4 7.4 6 4.2h12l2.6 3.2"/>' +
      '<path d="M9 11.2h6M9 13.6h3.4"/></svg>'
  };

  function initDock() {
    var inner = $('dock');
    if (!inner) return;

    for (var i = 0; i < APPS.length; i++) {
      (function (app) {
        var item = el('button', 'dock__item');
        item.type = 'button';
        item.setAttribute('data-dock', app.id);
        item.setAttribute('aria-label', 'Open ' + app.label);

        var icon = el('span', 'dock__icon');
        icon.innerHTML = DOCK_ICONS[app.id] || '';
        icon.setAttribute('aria-hidden', 'true');
        item.appendChild(icon);

        var label = el('span', 'dock__label', app.label);
        /* Eight names have to fit side by side on a phone. */
        label.setAttribute('data-short', app.brief || app.label);
        item.appendChild(label);

        item.addEventListener('click', function () {
          openApp(app.id);
        });

        inner.appendChild(item);
      })(APPS[i]);
    }
    initDockSwell(inner);
  }

  /* The icons grow as the pointer nears them. Distances are taken from where
   * the icons sat when the pointer arrived: measuring the grown icons would
   * feed the growth back into itself and make the dock shiver. */
  function initDockSwell(dock) {
    if (prefersReducedMotion() || !global.matchMedia('(hover: hover)').matches) return;
    var items = dock.querySelectorAll('.dock__item');
    var homes = [];
    var REACH = 130;
    var GROWTH = 0.42;

    dock.addEventListener('pointerenter', function () {
      homes = Array.prototype.map.call(items, function (item) {
        var r = item.getBoundingClientRect();
        return r.left + r.width / 2;
      });
    });
    dock.addEventListener('pointermove', function (e) {
      for (var i = 0; i < items.length; i++) {
        var near = Math.max(0, 1 - Math.abs(e.clientX - homes[i]) / REACH);
        items[i].style.setProperty('--swell', (1 + GROWTH * near * near * (3 - 2 * near)).toFixed(3));
      }
    });
    dock.addEventListener('pointerleave', function () {
      for (var i = 0; i < items.length; i++) items[i].style.removeProperty('--swell');
    });
  }

  /* ------------------------------------------------------------------ */
  /* OPENING AN APP                                                     */
  /* ------------------------------------------------------------------ */

  function openApp(appId) {
    /* Jarvis opens as a dialog, not a section. */
    if (appId === 'jarvis') {
      if (global.Jarvis) global.Jarvis.open();
      return;
    }

    var app = null;
    for (var i = 0; i < APPS.length; i++) {
      if (APPS[i].id === appId) { app = APPS[i]; break; }
    }
    if (!app) return;

    var win = document.querySelector(app.section);
    if (!win) return;

    /* The terminal can be closed or minimized — reopening restores it. */
    if (appId === 'terminal') {
      var termWin = $('terminal');
      if (termWin) {
        termWin.classList.remove('is-closed');
        termWin.classList.remove('is-minimized');
      }
    }

    if (appId !== 'terminal') { visit(app.section); setActiveApp(appId); return; }
    setActiveApp(appId);
    scrollToWorld(app.section);

    /* Focus the terminal input so it is immediately usable. */
    var ti = $('termInput');
    if (ti) global.setTimeout(function () { ti.focus({ preventScroll: true }); }, prefersReducedMotion() ? 0 : 340);
  }

  /* ------------------------------------------------------------------ */
  /* RELEASING THE SECTION BARS                                          */
  /* ------------------------------------------------------------------ */

  /* Each world's title bar is pinned while its section is being read.
   * Once the section is 80% scrolled through, the bar lets go and travels
   * away with the section, so the next section's bar can rise up and take
   * over without the two fighting for the same strip of screen.
   *
   * Sticky alone cannot express this: position: sticky pins an element
   * for the whole of its parent's travel. The release has to be decided
   * against the scroll position, so it is done here.
   */
  function initBarRelease() {
    var worlds = document.querySelectorAll('section.world');
    if (!worlds.length) return;

    var menubar = document.querySelector('.menubar');
    var menubarH = menubar ? Math.round(menubar.getBoundingClientRect().height) : 30;

    /* The share of a section that must be scrolled past before its bar
     * lets go. */
    var RELEASE_AT = 0.8;

    var ticking = false;

    function measure() {
      ticking = false;
      for (var i = 0; i < worlds.length; i++) {
        var world = worlds[i];
        var bar = world.querySelector('.world__bar');
        if (!bar) continue;

        var rect = world.getBoundingClientRect();
        /* How much of the section has already gone past the top of the
         * screen, as a share of the section's own height. */
        var passed = (menubarH - rect.top) / Math.max(1, rect.height);
        /* In a section many windows long, the last 20% is still several
         * screens, so the bar also waits for the final one. */
        var released = passed >= RELEASE_AT && rect.bottom - menubarH <= global.innerHeight;

        /* The bar's own height, so the release lifts it by exactly its own
         * height and no more. */
        var barH = bar.getBoundingClientRect().height;
        if (barH > 0) bar.style.setProperty('--bar-h', barH + 'px');

        if (released !== bar.classList.contains('is-released')) {
          bar.classList.toggle('is-released', released);
        }
      }
    }

    function onScroll() {
      if (ticking) return;
      ticking = true;
      /* One frame later, so the measurement happens after the scroll has
       * been applied and the browser has laid the page out. */
      global.requestAnimationFrame(measure);
    }

    global.addEventListener('scroll', onScroll, { passive: true });
    global.addEventListener('resize', onScroll);
    measure();
  }

  /* ------------------------------------------------------------------ */
  /* WATCHING WHICH APP IS IN VIEW                                      */
  /* ------------------------------------------------------------------ */

  function initSectionWatcher() {
    var win = $('terminal');
    if ('IntersectionObserver' in global) {
      var observer = new IntersectionObserver(function (entries) {
        for (var i = 0; i < entries.length; i++) {
          if (!entries[i].isIntersecting) continue;
          var appId = entries[i].target.getAttribute('data-app');
          if (!appId) continue;
          /* a closed terminal should not claim to be the active app */
          if (appId === 'terminal' && win && win.classList.contains('is-closed')) continue;
          setActiveApp(appId);
        }
      }, { threshold: 0.3, rootMargin: '-40px 0px -40px 0px' });

      /* A long section never shows 30% of itself at once, so a world is
       * the active one when it crosses the middle of the screen. */
      var middle = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) setActiveApp(entry.target.getAttribute('data-app'));
        });
      }, { rootMargin: '-50% 0px -49% 0px' });

      var sections = document.querySelectorAll('[data-app]');
      for (var s = 0; s < sections.length; s++) {
        (sections[s].classList.contains('world') ? middle : observer).observe(sections[s]);
      }
    }
  }

  /* ================================================================== */
  /* THEME                                                                */
  /* ================================================================== */

  /* The three themes, in the order the button steps through them.
   * "default" is the charcoal desktop the site has always had, "dusk" the
   * deep violet one and "light" the desk by day. The stored key is still
   * "dusk" so a visitor who already chose it keeps it. */
  var THEMES = ['default', 'dusk', 'light'];
  var THEME_KEY = 'portfolio-theme';

  /* The name each theme is called in the interface. The internal key is
   * "dusk" but the theme is called "deep" on screen, because that is
   * what it looks like. */
  var THEME_NAMES = { 'default': 'charcoal', 'dusk': 'deep', 'light': 'light' };

  function currentTheme() {
    var theme = document.documentElement.getAttribute('data-theme');
    return THEMES.indexOf(theme) === -1 ? 'default' : theme;
  }

  /**
   * Applies a theme to the document and tells the switcher what it now
   * means. The button's label always names the theme you would switch
   * TO, so the accessible name and the visible text never disagree.
   */
  function applyTheme(theme) {
    var next = THEMES.indexOf(theme) === -1 ? 'default' : theme;

    if (next === 'default') {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.setAttribute('data-theme', next);
    }

    /* Remember the choice. A blocked storage quota is not a reason to
     * break the toggle, so the failure is swallowed. */
    try {
      global.localStorage.setItem(THEME_KEY, next);
    } catch (e) { /* storage unavailable — the theme still applies */ }

    updateThemeToggle(next);
  }

  function nextTheme(theme) {
    return THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length];
  }

  function updateThemeToggle(theme) {
    /* A phone paints its own browser bar in this colour. */
    var bar = $('themeColor');
    if (bar) {
      bar.setAttribute('content',
        global.getComputedStyle(document.documentElement).getPropertyValue('--desk').trim());
    }

    var button = $('themeToggle');
    if (!button) return;

    var label = $('themeToggleLabel');
    var other = nextTheme(theme);
    var otherName = THEME_NAMES[other] || other;

    button.setAttribute('aria-label',
      'Switch to the ' + otherName + ' theme');
    if (label) label.textContent = otherName;

    /* the swatch shows the theme that is active right now */
    var swatches = button.querySelectorAll('.theme-toggle__swatch');
    for (var i = 0; i < swatches.length; i++) {
      var on = swatches[i].getAttribute('data-swatch') === theme;
      swatches[i].setAttribute('data-active', on ? 'true' : 'false');
    }
  }

  function initTheme() {
    var button = $('themeToggle');
    if (!button) return;

    /* The boot script already applied the saved theme before first paint.
     * Sync the button with whatever is actually on the document. */
    updateThemeToggle(currentTheme());

    button.addEventListener('click', function () {
      var next = nextTheme(currentTheme());
      if (!document.startViewTransition || prefersReducedMotion()) {
        applyTheme(next);
        return;
      }
      /* The new theme opens as a circle from the button that asked for it. */
      var r = button.getBoundingClientRect();
      var root = document.documentElement.style;
      root.setProperty('--from-x', (r.left + r.width / 2) + 'px');
      root.setProperty('--from-y', (r.top + r.height / 2) + 'px');
      document.startViewTransition(function () { applyTheme(next); });
    });

    /* The terminal's `theme` command drives the same switch, so a visitor
     * who types "theme deep" and a visitor who clicks the menu bar end up
     * in exactly the same place. */
    global.PortfolioTheme = {
      apply: applyTheme,
      current: currentTheme,
      names: THEME_NAMES,
      list: THEMES.slice()
    };
  }

  /* ------------------------------------------------------------------ */
  /* BOOT                                                                */
  /* ------------------------------------------------------------------ */

  /* The drawings blink and breathe without end, which keeps the processor
   * busy even while nobody can see them. */
  function initRest() {
    if (!global.IntersectionObserver) return;
    var watcher = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) { entry.target.classList.toggle('is-away', !entry.isIntersecting); });
    });
    [$('robot'), $('den'), $('lastcall')].forEach(function (node) { if (node) watcher.observe(node); });
  }

  function boot() {
    /* Without these there is no opening, and its cover must not stay. */
    if (!C || !global.Scenes) document.documentElement.classList.remove('is-opening');
    if (!C) {
      document.body.insertAdjacentHTML('afterbegin',
        '<p style="padding:2rem;font-family:monospace">' +
        'public-content.js did not load. The page cannot render its content.</p>');
      return;
    }

    renderHero();
    renderExperience();
    renderProjects();
    renderMuseum();
    if (global.Sections) global.Sections.init();
    renderLastCall();
    renderFooter();

    initRotator();
    initRobot();
    initTerminal();
    initTodo();
    initWorkshop();
    initDock();
    initClock();
    initTheme();
    initSectionWatcher();
    initBarRelease();
    initCarousel();

    setActiveApp('');

    if (global.Jarvis) global.Jarvis.init();
    if (global.Scenes) global.Scenes.init();
    initKeepPlace();
    initRest();
    initTour();

    /* While his window is up, Jarvis is the app in front. Afterwards the menu
     * bar and the dock name the section the visitor was in. */
    var under = '';
    document.addEventListener('jarvis:front', function (e) {
      if (e.detail) under = activeApp;
      setActiveApp(e.detail ? 'jarvis' : under);
    });

    /* Global keyboard: "/" focuses the terminal, "?" opens the assistant. */
    document.addEventListener('keydown', function (e) {
      /* An open Jarvis window has the keyboard to itself. */
      if (document.body.classList.contains('is-held')) return;
      var tag = (e.target && e.target.tagName) || '';
      var typing = tag === 'INPUT' || tag === 'TEXTAREA' || (e.target && e.target.isContentEditable);
      if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (tourKey(e.key)) {
        e.preventDefault();
      } else if (e.key === '/') {
        e.preventDefault();
        openApp('terminal');
      } else if (e.key === '?') {
        e.preventDefault();
        if (global.Jarvis) global.Jarvis.open();
      }
    });

    /* A jump to a world has to land on its title bar, not on the top of
     * the section - otherwise the sticky bar sits over the heading. The
     * browser's own hash handling would put the section top at the top of
     * the viewport, so those links are taken over here. */
    document.addEventListener('click', function (e) {
      var link = e.target;
      while (link && link.tagName !== 'A') link = link.parentNode;
      if (!link) return;
      var href = link.getAttribute('href');
      if (!href || href.charAt(0) !== '#' || href === '#') return;
      var target = document.querySelector(href);
      if (!target) return;
      e.preventDefault();
      visit(href);
      if (global.history && global.history.replaceState) {
        global.history.replaceState(null, '', href);
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  global.App = {
    boot: boot,
    Robot: Robot,
    openApp: openApp,
    goTo: scrollToWorld,
    visit: visit,
    tour: function () { goOnTour(0); },
    setActiveApp: setActiveApp,
    APPS: APPS
  };

})(window);
