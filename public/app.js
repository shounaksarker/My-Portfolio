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

  function scrollToSection(selector) {
    var target = document.querySelector(selector);
    if (!target) return;
    var behavior = prefersReducedMotion() ? 'auto' : 'smooth';
    target.scrollIntoView({ behavior: behavior, block: 'start' });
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
    { id: 'notebook',   label: 'Notebook',   section: '#education', menubar: 'Notebook' },
    { id: 'experience', label: 'Experience', section: '#experience', menubar: 'Experience' },
    { id: 'projects',   label: 'Projects',   section: '#projects',   menubar: 'Projects' },
    { id: 'workshop',   label: 'Workshop',   section: '#workshop',   menubar: 'Workshop' },
    { id: 'museum',     label: 'Museum',     section: '#museum',     menubar: 'Museum' },
    { id: 'jarvis',     label: 'Jarvis',     section: '#robot',     menubar: 'Jarvis' },
    { id: 'lastcall',   label: 'Last Call',  section: '#lastcall',   menubar: 'Last Call' }
  ];

  function setActiveApp(appId) {
    var app = null;
    for (var i = 0; i < APPS.length; i++) {
      if (APPS[i].id === appId) { app = APPS[i]; break; }
    }
    setText('menubarApp', app ? app.menubar : 'Finder');
    setText('menubarSection', app ? app.label : 'Desktop');

    var dockItems = document.querySelectorAll('.dock__item');
    for (var d = 0; d < dockItems.length; d++) {
      dockItems[d].classList.toggle('is-active', dockItems[d].getAttribute('data-dock') === appId);
      if (dockItems[d].getAttribute('data-dock') === appId) dockItems[d].setAttribute('aria-current', 'true');
      else dockItems[d].removeAttribute('aria-current');
    }
    var railItems = document.querySelectorAll('.rail__item');
    for (var r = 0; r < railItems.length; r++) {
      railItems[r].classList.toggle('is-active', railItems[r].getAttribute('data-rail') === appId);
    }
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
      ['Since', C.experience[0] ? C.experience[0].periodShort : ''],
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
    node.textContent = cycles[0];

    if (prefersReducedMotion()) return; /* one static line is the reduced-motion behaviour */

    var timer = null;
    function tick() {
      node.classList.add('is-swapping');
      global.setTimeout(function () {
        index = (index + 1) % cycles.length;
        node.textContent = cycles[index];
        node.classList.remove('is-swapping');
      }, 300);
    }
    timer = global.setInterval(tick, 4200);

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        global.clearInterval(timer);
      } else {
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
      robotBox.addEventListener('mousemove', function (e) {
        var rect = robotBox.getBoundingClientRect();
        var relX = (e.clientX - rect.left) / rect.width - 0.5;
        var relY = (e.clientY - rect.top) / rect.height - 0.5;
        Robot.look(Math.max(-4, Math.min(4, relX * 8)),
                   Math.max(-3, Math.min(3, relY * 6)));
      });
      robotBox.addEventListener('mouseleave', function () { Robot.resetLook(); });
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
    setText('experienceNote', C.experienceNote);

    /* the small role rail down the left */
    var rail = $('expRail');
    clear(rail);
    for (var r = 0; r < C.experience.length; r++) {
      var rr = C.experience[r];
      var li = el('li', rr.current ? 'is-current' : null);
      li.appendChild(el('b', null, rr.position));
      li.appendChild(document.createTextNode(rr.company + ' · ' + rr.periodShort));
      rail.appendChild(li);
    }

    for (var i = 0; i < C.experience.length; i++) {
      var role = el('article', 'role');
      role.setAttribute('data-role', C.experience[i].id);

      var meta = el('div', 'role__meta');
      meta.appendChild(el('p', 'role__period', C.experience[i].periodShort));
      meta.appendChild(el('p', 'role__company', C.experience[i].companyFull));
      if (C.experience[i].current) meta.appendChild(el('span', 'role__badge', 'current'));
      role.appendChild(meta);

      var body = el('div', 'role__body');
      body.appendChild(el('h3', 'role__title', C.experience[i].position));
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
        var cases = el('div', 'role__cases');
        cases.appendChild(el('p', 'role__cases-title', 'case examples'));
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
    }
  }

  /* ================================================================== */
  /* PROJECTS — casebook                                                  */
  /* ================================================================== */

  function renderProjects() {
    var list = $('projectsList');
    clear(list);
    setText('projectsNote', C.projectsNote);

    for (var i = 0; i < C.projects.length; i++) {
      var p = C.projects[i];
      var card = el('article', 'proj');

      var kind = el('p', 'proj__kind');
      kind.appendChild(document.createTextNode(p.kind));
      var live = (p.status || '').toLowerCase().indexOf('live') === 0;
      kind.appendChild(el('span', 'proj__status' + (live ? ' is-live' : ''), p.status));
      card.appendChild(kind);

      card.appendChild(el('h3', 'proj__title', p.title));
      card.appendChild(el('p', 'proj__desc', p.description));
      card.appendChild(el('p', 'proj__detail', p.detail));

      var stack = el('ul', 'proj__stack');
      for (var s = 0; s < p.stack.length; s++) {
        stack.appendChild(el('li', null, p.stack[s]));
      }
      card.appendChild(stack);

      var links = el('div', 'proj__links');
      for (var l = 0; l < p.links.length; l++) {
        var a = el('a', 'proj__link', p.links[l].label + ' →');
        a.href = p.links[l].url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        links.appendChild(a);
      }
      card.appendChild(links);

      if (p.note) card.appendChild(el('p', 'proj__note', p.note));

      list.appendChild(card);
    }
  }

  /* ================================================================== */
  /* SKILLS — the bench                                                  */
  /* ================================================================== */

  function renderSkills() {
    var list = $('skillsList');
    clear(list);
    setText('skillsNote', C.skillsNote);

    for (var i = 0; i < C.skills.length; i++) {
      var g = C.skills[i];
      var row = el('div', 'skill');
      row.appendChild(el('p', 'skill__group', g.group));

      var items = el('ul', 'skill__items');
      for (var k = 0; k < g.items.length; k++) {
        items.appendChild(el('li', null, g.items[k]));
      }
      row.appendChild(items);
      row.appendChild(el('p', 'skill__note', g.note));

      list.appendChild(row);
    }
  }

  /* ================================================================== */
  /* EDUCATION — the notebook                                             */
  /* ================================================================== */

  function renderEducation() {
    var e = C.education;
    setText('eduDegree', e.degree);
    setText('eduInst', e.institutionFull);
    setText('eduYear', e.displayYear);
    setText('eduDetail', e.detail);
    setText('eduStampYear', e.displayYear);
  }

  /* ================================================================== */
  /* WORKSHOP                                                            */
  /* ================================================================== */

  function initWorkshop() {
    var tabsBox = $('wsTabs');
    var panel = $('wsPanel');
    if (!tabsBox || !panel) return;

    setText('workshopNote', C.workshop.intro);

    var tabs = C.workshop.tabs;
    var activeId = tabs[0] ? tabs[0].id : null;

    function renderTab(tab) {
      clear(panel);
      panel.appendChild(el('p', 'ws__kicker', tab.kicker));
      panel.appendChild(el('h3', 'ws__title', tab.title));
      panel.appendChild(el('p', 'ws__desc', tab.description));

      var wrap = el('div', 'tool');
      if (tab.id === 'grades') buildGrades(wrap);
      else if (tab.id === 'json') buildJson(wrap);
      else if (tab.id === 'regex') buildRegex(wrap);
      panel.appendChild(wrap);
    }

    for (var i = 0; i < tabs.length; i++) {
      (function (tab) {
        var b = el('button', 'ws__tab', tab.label);
        b.type = 'button';
        b.setAttribute('role', 'tab');
        b.id = 'ws-tab-' + tab.id;
        b.setAttribute('aria-selected', tab.id === activeId ? 'true' : 'false');
        b.setAttribute('aria-controls', 'wsPanel');
        b.addEventListener('click', function () {
          activeId = tab.id;
          var all = tabsBox.querySelectorAll('.ws__tab');
          for (var k = 0; k < all.length; k++) {
            all[k].setAttribute('aria-selected', all[k] === b ? 'true' : 'false');
          }
          renderTab(tab);
        });
        tabsBox.appendChild(b);
      })(tabs[i]);
    }

    if (tabs[0]) renderTab(tabs[0]);
  }

  /* ------------------------- grade calculator -------------------------- */

  function buildGrades(wrap) {
    var row = el('div', 'tool__row');

    var subjects = [
      { label: 'Marks per course', def: '' },
      { label: 'Number of courses', def: '6' },
      { label: 'Credits per course', def: '3' }
    ];
    var inputs = [];

    for (var i = 0; i < subjects.length; i++) {
      var f = el('div', 'field');
      var subLabel = el('label', null, subjects[i].label);
      subLabel.setAttribute('for', 'gradeInput' + i);
      f.appendChild(subLabel);
      var input = document.createElement('input');
      input.type = 'text';
      input.value = subjects[i].def;
      input.id = 'gradeInput' + i;
      f.appendChild(input);
      row.appendChild(f);
      inputs.push(input);
    }

    var btn = el('button', 'tool__btn', 'Calculate');
    btn.type = 'button';
    row.appendChild(btn);

    var out = el('pre', 'tool__out', 'Enter marks as a comma-separated list, e.g. 85, 78, 92, 64, 71, 88');

    /* BD grading scale: letter, point, min %. */
    var SCALE = [
      { letter: 'A+', point: 5.00, min: 80 },
      { letter: 'A',  point: 4.00, min: 75 },
      { letter: 'B+', point: 3.50, min: 70 },
      { letter: 'B',  point: 3.00, min: 65 },
      { letter: 'C+', point: 2.50, min: 60 },
      { letter: 'C',  point: 2.00, min: 55 },
      { letter: 'D',  point: 1.00, min: 50 },
      { letter: 'F',  point: 0.00, min: 0  }
    ];

    function gradeFor(pct) {
      for (var s = 0; s < SCALE.length; s++) {
        if (pct >= SCALE[s].min) return SCALE[s];
      }
      return SCALE[SCALE.length - 1];
    }

    btn.addEventListener('click', function () {
      var raw = inputs[0].value.trim();
      var marks = raw.length ? raw.split(/[,\s]+/).filter(function (x) { return x !== ''; }) : [];
      var nums = [];
      var bad = false;
      for (var m = 0; m < marks.length; m++) {
        var v = parseFloat(marks[m]);
        if (isNaN(v) || v < 0 || v > 100) { bad = true; break; }
        nums.push(v);
      }
      if (bad) {
        out.className = 'tool__out tool__out--err';
        out.textContent = 'Each mark must be a number between 0 and 100.';
        return;
      }
      if (!nums.length) {
        out.className = 'tool__out tool__out--err';
        out.textContent = 'No marks entered.';
        return;
      }

      var credits = parseFloat(inputs[2].value) || 0;
      var totalPoints = 0;
      var totalCredits = 0;
      var lines = [];
      for (var i2 = 0; i2 < nums.length; i2++) {
        var g = gradeFor(nums[i2]);
        totalPoints += g.point * credits;
        totalCredits += credits;
        lines.push('  ' + String(nums[i2]).padStart(5) + '%   ' + g.letter +
                   '   point ' + g.point.toFixed(2));
      }
      var gpa = totalCredits ? (totalPoints / totalCredits) : 0;
      var avg = 0;
      for (var a = 0; a < nums.length; a++) avg += nums[a];
      avg = avg / nums.length;

      out.className = 'tool__out';
      out.textContent =
        'marks\n' + lines.join('\n') +
        '\n\naverage     ' + avg.toFixed(2) + '%' +
        '\nGPA (4.00)  ' + gpa.toFixed(2) +
        '\ncredits     ' + totalCredits;
    });

    wrap.appendChild(row);
    wrap.appendChild(out);
  }

  /* ------------------------- JSON formatter ---------------------------- */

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

    var out = el('pre', 'tool__out', 'Paste JSON on the left, then press Format.');

    function run(minify) {
      var src = ta.value.trim();
      if (!src) {
        out.className = 'tool__out tool__out--err';
        out.textContent = 'Nothing to format.';
        return;
      }
      try {
        var parsed = JSON.parse(src);
        var text = minify ? JSON.stringify(parsed) : JSON.stringify(parsed, null, 2);
        out.className = 'tool__out';
        out.textContent = text;
      } catch (err) {
        out.className = 'tool__out tool__out--err';
        var msg = String(err.message || err);
        /* Point at the line the browser already identified. */
        var lineMatch = /position (\d+)/.exec(msg);
        var line = '';
        if (lineMatch) {
          var pos = parseInt(lineMatch[1], 10);
          var before = src.slice(0, pos);
          line = ' (line ' + (before.split('\n').length) + ')';
        }
        out.textContent = 'Invalid JSON' + line + ': ' + msg;
      }
    }

    fmt.addEventListener('click', function () { run(false); });
    min.addEventListener('click', function () { run(true); });

    wrap.appendChild(row);
    wrap.appendChild(out);
  }

  /* ------------------------- regex tester ------------------------------ */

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

    btn.addEventListener('click', function () {
      var src = ta.value;
      var p = pat.value;
      var f = flags.value.replace(/[^gimsuy]/g, '');
      if (!p) {
        out.className = 'tool__out tool__out--err';
        out.textContent = 'Enter a pattern first.';
        return;
      }
      var re;
      try {
        re = new RegExp(p, f);
      } catch (err) {
        out.className = 'tool__out tool__out--err';
        out.textContent = 'Invalid pattern: ' + (err.message || err);
        return;
      }
      var matches = [];
      var m;
      var guard = 0;
      re.lastIndex = 0;
      while ((m = re.exec(src)) !== null) {
        matches.push(m);
        if (m.index === re.lastIndex) re.lastIndex++;
        if (++guard > 500) break;
      }
      out.className = 'tool__out';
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
        lines.push('match ' + (i + 1) + ' at ' + mm.index + '  "' + mm[0] + '"' +
                   (groups.length ? '\n    ' + groups.join('\n    ') : ''));
      }
      out.textContent = matches.length + ' match' + (matches.length === 1 ? '' : 'es') +
        '\n\n' + lines.join('\n');
    });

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

    var certBlock = el('div', 'museum__block');
    certBlock.appendChild(el('p', 'museum__label', 'certificates'));
    for (var i = 0; i < C.museum.certificates.length; i++) {
      var c = C.museum.certificates[i];
      var row = el('div', 'cert');
      var left = el('div');
      left.appendChild(el('p', 'cert__title', c.title));
      left.appendChild(el('p', 'cert__issuer', c.issuer));
      row.appendChild(left);
      var right = el('div');
      right.appendChild(el('p', 'cert__note', c.note));
      row.appendChild(right);
      certBlock.appendChild(row);
    }
    body.appendChild(certBlock);

    var recBlock = el('div', 'museum__block');
    recBlock.appendChild(el('p', 'museum__label', 'recognition'));
    for (var r = 0; r < C.museum.recognition.length; r++) {
      var rec = C.museum.recognition[r];
      var rrow = el('div', 'cert');
      var rl = el('div');
      rl.appendChild(el('p', 'cert__title', rec.title));
      rl.appendChild(el('p', 'cert__issuer', rec.organization || rec.detail));
      rrow.appendChild(rl);
      var rr = el('div');
      rr.appendChild(el('p', 'cert__note', rec.detail));
      if (rec.note) rr.appendChild(el('p', 'cert__note', rec.note));
      rrow.appendChild(rr);
      recBlock.appendChild(rrow);
    }
    body.appendChild(recBlock);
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
  /* CAT readme                                                          */
  /* ================================================================== */

  function renderReadme() {
    var r = C.readme;
    setText('readmeKicker', r.catIntro);
    setText('readmeFoot', r.catFoot || 'The same file the terminal prints with "cat readme.txt".');
    var box = $('readmeFile');
    if (box) box.textContent = r.body.join('\n');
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
      ['Email', C.links.email, C.links.email],
      ['GitHub', C.links.github, C.links.github],
      ['LinkedIn', C.links.linkedin, C.links.linkedin]
    ];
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

    /* the gate stub */
    setText('passCompany', C.identity.companyFull);
    setText('passSince', C.experience[0] ? C.experience[0].periodShort : '');
    setText('passBase', C.identity.location);
    setText('passContact', C.identity.email);
  }

  function renderFooter() {
    setText('footNote', C.footer.note);
    setText('footColophon', C.footer.colophon);
  }

  /* ================================================================== */
  /* TERMINAL WINDOW — traffic lights and controls                       */
  /* ================================================================== */

  function initTerminal() {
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

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var value = input.value;
      input.value = '';
      term.pushHistory(value);
      term.run(value);
    });

    /* Arrow-key history, Ctrl+L to clear, Tab to complete. */
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        var v = term.recall('up');
        if (v !== null) input.value = v;
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        var d = term.recall('down');
        if (d !== null) input.value = d;
      } else if (e.key === 'l' && e.ctrlKey) {
        e.preventDefault();
        term.cmdClear();
        term.greet();
      } else if (e.key === 'Tab') {
        e.preventDefault();
        var completed = term.complete(input.value);
        if (completed) input.value = completed;
      }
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
          input.focus();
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
        } else {
          setActiveApp('terminal');
        }
      });
    }

    if (maxBtn) {
      maxBtn.addEventListener('click', function () {
        win.classList.toggle('is-max');
        maxBtn.setAttribute('aria-label', isMaximized() ? 'Restore Terminal' : 'Maximize Terminal');
        setActiveApp('terminal');
      });
    }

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
    notebook:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M4.5 4.6h13a2 2 0 0 1 2 2v12.8a1 1 0 0 1-1 1h-14z"/>' +
      '<path d="M4.5 4.6v15.8"/><path d="M7.8 8.6h8.4M7.8 12h8.4M7.8 15.4h5.6"/></svg>',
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

  var RAIL_ICONS = {
    terminal: DOCK_ICONS.terminal,
    experience: DOCK_ICONS.experience,
    projects: DOCK_ICONS.projects,
    workshop: DOCK_ICONS.workshop,
    museum: DOCK_ICONS.museum,
    notebook: DOCK_ICONS.notebook,
    lastcall: DOCK_ICONS.lastcall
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

        item.appendChild(el('span', 'dock__label', app.label));

        item.addEventListener('click', function () {
          openApp(app.id);
        });

        inner.appendChild(item);
      })(APPS[i]);
    }
  }

  /* ------------------------------------------------------------------ */
  /* OPENING AN APP                                                     */
  /* ------------------------------------------------------------------ */

  function openApp(appId) {
    /* Jarvis opens as a dialog, not a section. */
    if (appId === 'jarvis') {
      if (global.Jarvis) global.Jarvis.open();
      setActiveApp('jarvis');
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

    setActiveApp(appId);
    scrollToSection(app.section);

    /* Focus the terminal input so it is immediately usable. */
    if (appId === 'terminal') {
      var ti = $('termInput');
      if (ti) global.setTimeout(function () { ti.focus(); }, prefersReducedMotion() ? 0 : 340);
    }
  }

  /* ------------------------------------------------------------------ */
  /* THE DESKTOP SHORTCUT RAIL                                           */
  /* ------------------------------------------------------------------ */

  function initRail() {
    var rail = $('rail');
    if (!rail) return;

    var items = [
      { id: 'terminal', label: 'Terminal', target: '#terminal' },
      { id: 'projects', label: 'Projects', target: '#projects' },
      { id: 'notebook', label: 'Education', target: '#education' },
      { id: 'workshop', label: 'Workshop', target: '#workshop' },
      { id: 'museum', label: 'Museum', target: '#museum' },
      { id: 'lastcall', label: 'Contact', target: '#lastcall' }
    ];

    for (var i = 0; i < items.length; i++) {
      (function (item) {
        var a = el('a', 'rail__item');
        a.href = item.target;
        a.setAttribute('data-rail', item.id);
        var icon = el('span', 'rail__icon');
        icon.innerHTML = RAIL_ICONS[item.id] || '';
        icon.setAttribute('aria-hidden', 'true');
        a.appendChild(icon);
        a.appendChild(el('span', 'rail__label', item.label));
        a.addEventListener('click', function () {
          setActiveApp(item.id);
        });
        rail.appendChild(a);
      })(items[i]);
    }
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

      var sections = document.querySelectorAll('[data-app]');
      for (var s = 0; s < sections.length; s++) {
        observer.observe(sections[s]);
      }
    }
  }

  /* ================================================================== */
  /* BOOT                                                                */
  /* ================================================================== */

  function boot() {
    if (!C) {
      document.body.insertAdjacentHTML('afterbegin',
        '<p style="padding:2rem;font-family:monospace">' +
        'public-content.js did not load. The page cannot render its content.</p>');
      return;
    }

    renderHero();
    renderExperience();
    renderProjects();
    renderSkills();
    renderEducation();
    renderMuseum();
    renderReadme();
    renderLastCall();
    renderFooter();

    initRotator();
    initRobot();
    initTerminal();
    initTodo();
    initWorkshop();
    initRail();
    initDock();
    initClock();
    initSectionWatcher();

    setActiveApp('');

    if (global.Jarvis) global.Jarvis.init();

    /* Global keyboard: "/" focuses the terminal, "?" opens the assistant. */
    document.addEventListener('keydown', function (e) {
      var tag = (e.target && e.target.tagName) || '';
      var typing = tag === 'INPUT' || tag === 'TEXTAREA' || (e.target && e.target.isContentEditable);
      if (typing) return;
      if (e.key === '/') {
        e.preventDefault();
        openApp('terminal');
      } else if (e.key === '?') {
        e.preventDefault();
        if (global.Jarvis) global.Jarvis.open();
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
    setActiveApp: setActiveApp,
    APPS: APPS
  };

})(window);
