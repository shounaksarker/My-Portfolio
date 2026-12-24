/* =============================================================================
   terminal.js — the read-only command terminal
   -----------------------------------------------------------------------------
   DESIGN RULE: this file never evaluates anything.
   - no eval()
   - no new Function()
   - no setTimeout(string)
   - no dynamic import / require
   - no fetch to arbitrary URLs

   The parser does exactly two things:
     1. normalise the typed line into a command word and an argument string
     2. look the command word up in a hard-coded ALLOWLIST switch

   Anything not in the allowlist is refused with a helpful message. The
   allowlist below is a switch statement over literal strings, so there is no
   path from user input to code execution.

   V2 CHANGES
     - the prompt reads like a real zsh session: visitor@shounak ~ %
     - "Last login" banner on boot
     - command history with arrow-key recall lives here, next to the parser
     - Cmd/Ctrl+K clears, Tab completes against the allowlist
   ========================================================================== */

(function (global) {
  'use strict';

  /* ------------------------------------------------------------------ */
  /* Small text helpers                                                  */
  /* ------------------------------------------------------------------ */

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  /* ------------------------------------------------------------------ */
  /* Terminal                                                             */
  /* ------------------------------------------------------------------ */

  function Terminal(screenEl, promptEl) {
    this.screen = screenEl;
    /* The scrollable plate (.term) holds both the output log and the inline
     * command row so the prompt stays on a new line right after output. */
    this.scrollEl = (screenEl && screenEl.parentElement &&
      screenEl.parentElement.classList &&
      screenEl.parentElement.classList.contains('term'))
      ? screenEl.parentElement
      : screenEl;
    this.promptEl = promptEl;
    this.content = global.PUBLIC_CONTENT;
    this.history = [];
    this.historyIndex = -1;
    this.draft = '';
  }

  /* A plain .replace() would read "$&" in what was typed as a code of its own. */
  function fill(message, typed) { return message.split('{input}').join(typed); }

  Terminal.prototype.write = function (text, cls) {
    var line = el('span', 'term__line' + (cls ? ' term__line--' + cls : ''));
    line.appendChild(document.createTextNode(text));
    this.screen.appendChild(line);
    return line;
  };

  Terminal.prototype.writeRich = function (segments, cls) {
    /* segments: array of [text, cssClass] pairs; a third element is the href */
    var line = el('span', 'term__line' + (cls ? ' term__line--' + cls : ''));
    for (var i = 0; i < segments.length; i++) {
      var text = segments[i][0];
      var klass = segments[i][1];
      if (klass === 'link') {
        /* A real address, so that hovering, copying and a middle click all
         * work. A link into the page is picked up by app.js, like any other. */
        var a = el('a', 't-link', text);
        a.href = segments[i][2];
        if (/^https?:/.test(segments[i][2])) {
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
        }
        line.appendChild(a);
      } else if (klass) {
        line.appendChild(el('span', klass, text));
      } else {
        line.appendChild(document.createTextNode(text));
      }
    }
    this.screen.appendChild(line);
    return line;
  };

  Terminal.prototype.blank = function () {
    this.screen.appendChild(el('span', 'term__line term__line--gap'));
  };

  Terminal.prototype.scroll = function () {
    var target = this.scrollEl || this.screen;
    if (target) target.scrollTop = target.scrollHeight;
  };

  Terminal.prototype.scrollToEcho = function (echoEl) {
    var target = this.scrollEl || this.screen;
    if (!target) return;
    if (!echoEl || !echoEl.parentNode || target.clientHeight <= 0) {
      target.scrollTop = target.scrollHeight;
      return;
    }
    var targetRect = target.getBoundingClientRect();
    var echoRect = echoEl.getBoundingClientRect();
    var echoOffset = (echoRect.top - targetRect.top) + target.scrollTop;
    var padTop = parseFloat(global.getComputedStyle(target).paddingTop) || 0;
    /* If the command and its full reply fit inside one view, scroll to the
     * bottom so the fresh prompt stays visible; otherwise align the echoed
     * command at the top so the reply's starting point is immediately visible. */
    if (target.scrollHeight - (echoOffset - padTop) <= target.clientHeight + 2) {
      target.scrollTop = target.scrollHeight;
    } else {
      target.scrollTop = Math.max(0, echoOffset - padTop);
    }
  };

  /* ------------------------------------------------------------------ */
  /* Command rendering — one function per allowlisted command.            */
  /* ------------------------------------------------------------------ */

  /* The whole list has to fit the window, so it is in groups and each line
   * is short. `help open` has the long version. */
  Terminal.prototype.cmdHelp = function (arg) {
    var T = this.content.terminal;
    var wanted = String(arg || '').trim().toLowerCase();
    if (wanted) return this.explain(wanted);

    T.helpGroups.forEach(function (group) {
      var row = el('div', 'term__line help');
      row.appendChild(el('span', 'help__name t-dim', group.name));
      var list = el('div', 'help__list');
      group.commands.forEach(function (name) {
        var c = this.commandNamed(name);
        var line = this.runner(this.needsArgument(name) ? name + ' ' : name, '');
        line.className = 'help__cmd';
        var usage = name + (c.args ? ' ' + c.args : '');
        /* The column is this wide; `help whoami` still tells the rest. */
        line.appendChild(el('span', 't-cmd', usage.length > 14 ? name : usage));
        line.appendChild(document.createTextNode(' '));
        line.appendChild(el('span', 'help__note', c.short));
        list.appendChild(line);
      }, this);
      row.appendChild(list);
      this.screen.appendChild(row);
    }, this);
    this.write(T.helpNote, 'dim');
  };

  /* `help <command>` */
  Terminal.prototype.explain = function (name) {
    var c = this.commandNamed(name);
    if (!c) {
      this.write('help: no command called "' + name + '".', 'err');
      this.offer(this.closest(name, this.commandNames()), 'help ');
      return;
    }
    this.writeRich([[c.name + (c.args ? ' ' + c.args : ''), 't-cmd']]);
    this.write(c.description, 'out');
    if (name !== 'help' && this.argumentTargets(name).length) this.writeChoices(name);
  };

  Terminal.prototype.commandNames = function () {
    return this.content.terminal.commands.map(function (c) { return c.name; });
  };
  Terminal.prototype.commandNamed = function (name) {
    return this.content.terminal.commands.filter(function (c) { return c.name === name; })[0];
  };
  /* <target> has to be there; [role] may be left out. */
  Terminal.prototype.needsArgument = function (name) {
    var c = this.commandNamed(name);
    return !!c && c.args.charAt(0) === '<';
  };

  /* A command to press. app.js runs what is in data-run; one that ends in a
   * space still needs its argument, and is put on the command line instead. */
  Terminal.prototype.runner = function (command, label) {
    var b = el('button', 't-run', label === undefined ? command : label);
    b.type = 'button';
    b.setAttribute('data-run', command);
    return b;
  };

  /* Everything a command can be given, each one ready to press. */
  Terminal.prototype.writeChoices = function (name) {
    var line = el('span', 'term__line');
    this.argumentTargets(name).forEach(function (arg, i) {
      if (i) line.appendChild(document.createTextNode('  '));
      line.appendChild(this.runner(name + ' ' + arg, arg));
    }, this);
    this.screen.appendChild(line);
  };

  /* did you mean "…"? */
  Terminal.prototype.offer = function (word, before) {
    if (!word) return false;
    var line = this.write(this.content.terminal.unknown.meant, 'out');
    line.appendChild(this.runner((before || '') + word));
    line.appendChild(document.createTextNode('?'));
    return true;
  };

  Terminal.prototype.cmdWhoami = function () {
    var id = this.content.identity;
    this.write(id.whoami, 'out');
    this.blank();
    this.writeRich([['name     ', 't-dim'], [id.name, 't-out']]);
    this.writeRich([['role     ', 't-dim'], [id.role + ' @ ' + id.companyFull, 't-out']]);
    this.writeRich([['email    ', 't-dim'], [id.email, 't-out']]);
    this.writeRich([['location ', 't-dim'], [id.location, 't-out']]);
  };

  /* `whoami --verbose` adds the rest of the public profile. */
  Terminal.prototype.cmdWhoamiVerbose = function () {
    var id = this.content.identity;
    this.cmdWhoami();
    this.blank();
    this.writeRich([['summary  ', 't-dim'], [id.summary || '', 't-out']]);
    this.blank();
    var links = this.content.links || {};
    this.writeRich([['email    ', 't-dim'], [id.email, 'link', 'mailto:' + id.email]]);
    if (links.github) {
      this.writeRich([['github   ', 't-dim'], [links.github, 'link', links.github]]);
    }
    if (links.linkedin) {
      this.writeRich([['linkedin ', 't-dim'], [links.linkedin, 'link', links.linkedin]]);
    }
    this.blank();
    this.write('"contact" prints the same links in a tidier list.', 'dim');
  };

  Terminal.prototype.cmdExperience = function () {
    var exp = this.content.experience;
    for (var i = 0; i < exp.length; i++) {
      var r = exp[i];
      this.writeRich([
        [r.position, 't-cmd'],
        ['  ·  ', 't-dim'],
        [r.companyFull, 't-out'],
        ['  ·  ', 't-dim'],
        [r.periodShort, 't-dim']
      ]);
      for (var b = 0; b < r.bullets.length; b++) {
        this.write('  · ' + r.bullets[b], 'out');
      }
      if (r.tech && r.tech.length) {
        this.write('  tech: ' + r.tech.join(', '), 'dim');
      }
      this.blank();
    }
    this.write('for the full write-up, see the Experience section.', 'dim');
  };

  Terminal.prototype.cmdProjects = function () {
    var projects = this.content.projects;
    for (var i = 0; i < projects.length; i++) {
      var p = projects[i];
      this.writeRich([
        [p.title, 't-cmd'],
        ['  ·  ', 't-dim'],
        [p.status, 't-dim']
      ]);
      this.write('  ' + p.description, 'out');
      this.write('  stack: ' + p.stack.join(', '), 'dim');
      for (var l = 0; l < p.links.length; l++) {
        this.writeRich([
          ['  ', 't-dim'],
          [p.links[l].label + ' → ', 't-out'],
          [p.links[l].url, 'link', p.links[l].url]
        ]);
      }
      if (p.note) this.write('  note: ' + p.note, 'dim');
      this.blank();
    }
    this.write('try "open fintracker" or "open prizebond" to jump to one.', 'dim');
  };

  Terminal.prototype.cmdOpen = function (arg) {
    var target = String(arg || '').trim().toLowerCase();
    var allowed = this.content.terminal.openTargets;
    if (!target) {
      this.write('open: needs a target. one of:', 'err');
      this.writeChoices('open');
      return;
    }
    if (allowed.indexOf(target) === -1) {
      this.write('open: unknown target "' + target + '".', 'err');
      if (!this.offer(this.closest(target, allowed), 'open ')) this.writeChoices('open');
      return;
    }

    /* A section of this page. These are not projects, so they are looked up
     * before the project list and scroll straight to the section. */
    var sections = this.content.terminal.openSections || [];
    var sectionMatch = null;
    for (var s = 0; s < sections.length; s++) {
      if (sections[s].id === target) { sectionMatch = sections[s]; break; }
    }
    if (sectionMatch) {
      this.write('opening ' + sectionMatch.name + '…', 'out');
      this.blank();
      this.write(sectionMatch.note, 'out');
      this.blank();
      this.writeRich([
        ['scrolling to the section → ', 't-dim'],
        ['go', 'link', sectionMatch.anchor]
      ]);
      this.scrollTo(sectionMatch.anchor);
      return;
    }

    var projects = this.content.projects;
    var match = null;
    for (var i = 0; i < projects.length; i++) {
      if (projects[i].terminalTarget === target) { match = projects[i]; break; }
    }
    if (!match) {
      this.write('open: "' + target + '" is not in the project list.', 'err');
      return;
    }
    this.write('opening ' + match.title + '…', 'out');
    this.blank();
    this.write(match.detail, 'out');
    this.write('stack: ' + match.stack.join(', '), 'dim');
    for (var l = 0; l < match.links.length; l++) {
      this.writeRich([
        [match.links[l].label + ' → ', 't-out'],
        [match.links[l].url, 'link', match.links[l].url]
      ]);
    }
    if (match.note) this.write('note: ' + match.note, 'dim');
    this.blank();
    this.writeRich([
      ['scrolling to the project → ', 't-dim'],
      ['go', 'link', '#project-' + match.id]
    ]);
    this.scrollTo('#project-' + match.id);
  };

  /* Lands the reader on the thing they asked for, the way a real `open`
   * would. */
  Terminal.prototype.scrollTo = function (anchor) {
    if (global.App) global.App.visit(anchor);
  };

  /* ------------------------------------------------------------------ */
  /* ls — what is on this site                                         */
  /* ------------------------------------------------------------------ */

  Terminal.prototype.cmdLs = function () {
    var listing = this.content.terminal.listing;
    this.write(this.content.terminal.cwd, 'c');
    this.blank();
    for (var i = 0; i < listing.length; i++) {
      var item = listing[i];
      this.writeRich([
        [item.name, item.kind === 'dir' ? 't-cmd' : 't-out'],
        [item.kind === 'dir' ? '  ' : '   ', 't-dim'],
        [item.note, 't-dim']
      ]);
    }
    this.blank();
    this.write('try "tree" for the same thing as a tree.', 'dim');
  };

  /* ------------------------------------------------------------------ */
  /* pwd — the working directory                                        */
  /* ------------------------------------------------------------------ */

  Terminal.prototype.cmdPwd = function () {
    this.write(this.content.terminal.cwd, 'out');
  };

  /* ------------------------------------------------------------------ */
  /* tree — the site, drawn                                             */
  /* ------------------------------------------------------------------ */

  Terminal.prototype.cmdTree = function () {
    var tree = this.content.terminal.tree;
    this.write(this.content.terminal.cwd, 'c');
    this.blank();
    for (var i = 0; i < tree.length; i++) {
      var node = tree[i];
      var last = i === tree.length - 1;
      this.writeRich([
        [last ? '└── ' : '├── ', 't-dim'],
        [node.name, node.kind === 'dir' ? 't-cmd' : 't-out']
      ]);
      if (node.children) {
        for (var c = 0; c < node.children.length; c++) {
          var childLast = c === node.children.length - 1;
          this.writeRich([
            [last ? '    ' : '│   ', 't-dim'],
            [childLast ? '└── ' : '├── ', 't-dim'],
            [node.children[c], 't-dim']
          ]);
        }
      }
    }
    this.blank();
    this.write('try "ls" for the same thing as a listing.', 'dim');
  };

  /* ------------------------------------------------------------------ */
  /* work — the roles, or one role                                       */
  /* ------------------------------------------------------------------ */

  Terminal.prototype.cmdWork = function (arg) {
    var roles = this.content.terminal.workRoles;
    var wanted = String(arg || '').trim().toLowerCase();

    if (!wanted) {
      for (var i = 0; i < roles.length; i++) {
        this.writeRich([
          [roles[i].id, 't-cmd'],
          ['  ·  ', 't-dim'],
          [roles[i].position, 't-out'],
          ['  ·  ', 't-dim'],
          [roles[i].company, 't-dim']
        ]);
      }
      this.blank();
      this.write('try "work pathao-se-ii" to open one, or "experience" for the full write-up.', 'dim');
      return;
    }

    var match = null;
    for (var r = 0; r < roles.length; r++) {
      if (roles[r].id === wanted) { match = roles[r]; break; }
    }
    if (!match) {
      this.write('work: no role called "' + wanted + '".', 'err');
      if (!this.offer(this.closest(wanted, this.argumentTargets('work')), 'work ')) this.writeChoices('work');
      return;
    }
    this.write(match.position + ' — ' + match.company, 'out');
    this.blank();
    this.writeRich([
      ['scrolling to the record → ', 't-dim'],
      ['go', 'link', '#role-' + match.record]
    ]);
    this.scrollTo('#role-' + match.record);
  };

  /* ------------------------------------------------------------------ */
  /* cv / resume — open the résumé PDF in a new tab                      */
  /* ------------------------------------------------------------------ */

  Terminal.prototype.cmdCv = function () {
    var cv = this.content.terminal.cv;
    if (cv && cv.pdf) {
      this.write('opening resume...', 'out');
      global.open(cv.pdf, '_blank', 'noopener');
    } else {
      this.write('cv: resume PDF is unavailable.', 'err');
    }
  };

  /* ------------------------------------------------------------------ */
  /* theme — switch the desk mood                                        */
  /* ------------------------------------------------------------------ */

  Terminal.prototype.cmdTheme = function (arg) {
    var themes = this.content.terminal.themes;
    var active = this.currentThemeId();

    if (!arg) {
      this.write('desk themes', 'out');
      this.blank();
      for (var i = 0; i < themes.length; i++) {
        this.writeRich([
          [themes[i].id === active ? '● ' : '  ', 't-dim'],
          [themes[i].name, themes[i].id === active ? 't-cmd' : 't-out'],
          ['  — ' + themes[i].note, 't-dim']
        ]);
      }
      this.blank();
      this.write('try "theme light", "theme deep" or "theme charcoal".', 'dim');
      return;
    }

    var wanted = String(arg).trim().toLowerCase();
    var match = null;
    for (var t = 0; t < themes.length; t++) {
      if (themes[t].id === wanted || themes[t].name.toLowerCase() === wanted) {
        match = themes[t];
        break;
      }
    }
    if (!match) {
      this.write('theme: no theme called "' + wanted + '".', 'err');
      if (!this.offer(this.closest(wanted, this.argumentTargets('theme')), 'theme ')) this.writeChoices('theme');
      return;
    }

    if (global.PortfolioTheme && typeof global.PortfolioTheme.apply === 'function') {
      global.PortfolioTheme.apply(match.id);
      this.write('theme set to ' + match.name + ' — ' + match.note + '.', 'out');
    } else {
      this.write('theme: the switcher is unavailable.', 'err');
    }
  };

  /** The theme id currently on the document. */
  Terminal.prototype.currentThemeId = function () {
    return document.documentElement.getAttribute('data-theme') || 'default';
  };

  Terminal.prototype.cmdSkills = function () {
    var groups = this.content.skills;
    for (var i = 0; i < groups.length; i++) {
      var g = groups[i];
      this.write(g.group, 'c');
      this.write('  ' + g.items.join('  ·  '), 'out');
      this.write('  ' + g.note, 'dim');
      this.blank();
    }
  };

  Terminal.prototype.cmdContact = function () {
    var id = this.content.identity;
    var links = this.content.links;
    this.writeRich([['email    ', 't-dim'], [id.email, 'link', links.email]]);
    this.writeRich([['github   ', 't-dim'], [links.github, 'link', links.github]]);
    this.writeRich([['linkedin ', 't-dim'], [links.linkedin, 'link', links.linkedin]]);
    this.blank();
    this.write('email is the fastest way to reach him.', 'dim');
  };

  Terminal.prototype.cmdCat = function (arg) {
    var file = String(arg || '').trim().toLowerCase();
    if (!file) {
      this.write('cat: needs a file. one of:', 'err');
      this.writeChoices('cat');
      return;
    }
    if (file === 'todo.txt') {
      this.content.todo.initialTasks.forEach(function (task) { this.write(task, 'out'); }, this);
      this.blank();
      this.writeRich([['the note itself → ', 't-dim'], ['go', 'link', '#todo']]);
      return;
    }
    if (file === 'cv.txt') {
      var cv = this.content.terminal.cv;
      this.write(cv.intro, 'out');
      this.blank();
      this.writeRich([['résumé   ', 't-dim'], [cv.pdfLabel, 'link', cv.pdf]]);
      this.cmdContact();
      return;
    }
    if (file !== 'readme.txt') {
      this.write(fill(this.content.terminal.catUnknown, String(arg || '')), 'err');
      if (!this.offer(this.closest(file, this.argumentTargets('cat')), 'cat ')) this.writeChoices('cat');
      return;
    }
    var lines = this.content.readme.body;
    for (var i = 0; i < lines.length; i++) {
      if (lines[i] === '') {
        this.blank();
      } else {
        this.write(lines[i], 'out');
      }
    }
    this.blank();
    this.write(this.content.readme.catIntro, 'dim');
  };

  /* ------------------------------------------------------------------ */
  /* match — the skills of a job, checked against the page               */
  /* ------------------------------------------------------------------ */

  /* Every skill the page names, by its lower-case name: { name, where }.
   * `where` lists the companies and projects that say they used it; for a
   * skill none of them lists, the orbit's own note stands in. */
  Terminal.prototype.knownSkills = function () {
    if (this.skillIndex) return this.skillIndex;
    var C = this.content;
    var self = this;
    var index = this.skillIndex = {};
    function add(name, place) {
      var key = self.skillKey(name);
      var entry = index[key] = index[key] || { name: name, where: [], note: '' };
      if (place && entry.where.indexOf(place) === -1) entry.where.push(place);
      return entry;
    }
    C.skills.forEach(function (group) { group.items.forEach(function (item) { add(item); }); });
    C.experience.forEach(function (role) {
      (role.tech || []).forEach(function (t) { add(t, role.companyFull.replace(/ Ltd\.?$/, '')); });
    });
    C.projects.forEach(function (project) { project.stack.forEach(function (t) { add(t, project.title); }); });
    C.orbit.rings.forEach(function (ring) { ring.forEach(function (item) { add(item.name).note = item.note; }); });
    return index;
  };

  /* "Next.js 15", "nextjs" and "Next" are one skill. */
  Terminal.prototype.skillKey = function (name) {
    var aliases = this.content.terminal.match.aliases;
    var key = String(name).trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.!?]+$/, '');
    function alias(k) { return Object.prototype.hasOwnProperty.call(aliases, k) ? aliases[k] : k; }
    key = alias(key);
    var plain = key.replace(/\s*v?\d+(\.\d+)*$/, '');
    if (plain) key = alias(plain);
    return /[a-z]js$/.test(key) ? alias(key.replace(/js$/, '')) : key;
  };

  /* Finds the skills in a list, or in a sentence from a job post. */
  Terminal.prototype.readSkills = function (text) {
    var known = this.knownSkills();
    var filler = this.content.terminal.match.filler;
    var self = this;
    var out = { skills: [], loose: false };
    function has(key) { return Object.prototype.hasOwnProperty.call(known, key); }
    function add(typed) {
      var key = self.skillKey(typed);
      if (!out.skills.some(function (s) { return s.key === key; })) {
        out.skills.push({ key: key, typed: typed, found: has(key) ? known[key] : null });
      }
    }
    var chunks = text.split(/[,;|\n]+|\s(?:and|or|&)\s/i).map(function (c) { return c.trim(); }).filter(Boolean);
    chunks.forEach(function (chunk) {
      if (has(self.skillKey(chunk))) { add(chunk); return; }
      var words = chunk.split(/\s+/);
      var spare = [];
      var hits = 0;
      for (var i = 0; i < words.length; i++) {
        for (var size = 3; size > 0; size--) {
          var phrase = words.slice(i, i + size).join(' ');
          if (i + size <= words.length && has(self.skillKey(phrase))) break;
        }
        if (size) { add(phrase); hits++; i += size - 1; }
        else if (filler.indexOf(words[i].toLowerCase()) === -1 && !/^[\d+.\-]+$/.test(words[i])) spare.push(words[i]);
      }
      if (!spare.length) return;
      /* "react kubernetes": each word is a skill. "graph databases" between
       * commas: one skill. Anything longer is prose, and is left alone. */
      if (chunks.length === 1 && words.length <= 8) spare.forEach(add);
      else if (!hits && spare.length <= 3) add(spare.join(' '));
      else out.loose = true;
    });
    return out;
  };

  Terminal.prototype.cmdMatch = function (arg) {
    var says = this.content.terminal.match;
    var MOST = 12;
    if (!arg) {
      this.write(says.usage, 'out');
      this.write('', 'out').appendChild(this.runner(says.example));
      return;
    }
    var read = this.readSkills(arg);
    var hits = read.skills.filter(function (s) { return s.found; }).length;
    if (!read.skills.length) { this.write(says.nothing, 'err'); return; }

    var line = !hits ? says.none : read.loose ? says.loose : hits === read.skills.length ? says.all : says.some;
    this.write(line.replace('{n}', hits).replace('{all}', read.skills.length), 'out');
    read.skills.slice(0, MOST).forEach(function (skill) {
      var row = el('div', 'term__line match');
      row.appendChild(el('span', skill.found ? 'match__yes' : 't-dim', skill.found ? '✓' : '–'));
      row.appendChild(el('span', 't-out', skill.found ? skill.found.name : skill.typed));
      row.appendChild(this.matchNote(skill));
      this.screen.appendChild(row);
    }, this);
    if (read.skills.length > MOST) this.write('… ' + (read.skills.length - MOST) + ' more', 'dim');
  };

  Terminal.prototype.matchNote = function (skill) {
    if (skill.found) return el('span', 't-out', this.whereUsed(skill.found));
    /* A slip in a long name is offered; short names are too alike for that. */
    var near = skill.key.length < 8 ? '' : Object.keys(this.knownSkills()).filter(function (key) {
      return distance(key, skill.key) === 1;
    })[0];
    if (!near) return el('span', 't-dim', this.content.terminal.match.missing);
    var note = el('span', 't-out', this.content.terminal.unknown.meant);
    note.appendChild(this.runner('match ' + near, near));
    note.appendChild(document.createTextNode('?'));
    return note;
  };

  Terminal.prototype.whereUsed = function (skill) {
    return skill.where.length ? skill.where.join(', ') : skill.note;
  };

  /* ------------------------------------------------------------------ */
  /* tour — the page, one section at a time. app.js leads it.            */
  /* ------------------------------------------------------------------ */

  Terminal.prototype.cmdTour = function () {
    this.write(this.content.terminal.tour.start, 'out');
    /* Pressing the chip puts the focus on the prompt after this returns. The
     * tour's keys need it on the page, so the tour goes last. */
    if (global.App) global.setTimeout(global.App.tour, 0);
  };

  Terminal.prototype.cmdClear = function () {
    this.screen.innerHTML = '';
  };

  Terminal.prototype.cmdAsk = function (arg) {
    var question = String(arg || '').trim();
    this.write('ask: opening Jarvis…', 'out');
    if (global.Jarvis && typeof global.Jarvis.ask === 'function') {
      global.Jarvis.ask(question);
    } else {
      this.write('ask: the assistant is unavailable.', 'err');
    }
  };

  /* ------------------------------------------------------------------ */
  /* The parser                                                           */
  /* ------------------------------------------------------------------ */

  /**
   * Split a raw line into { command, args, raw }.
   * No expression evaluation of any kind — just string slicing.
   */
  Terminal.prototype.parse = function (raw) {
    var line = String(raw == null ? '' : raw).trim();
    if (!line) return null;

    var spaceAt = line.indexOf(' ');
    var command = (spaceAt === -1 ? line : line.slice(0, spaceAt)).toLowerCase();
    var args = spaceAt === -1 ? '' : line.slice(spaceAt + 1).trim();

    return { command: command, args: args, raw: line };
  };

  /**
   * THE ALLOWLIST.
   * A literal switch over hard-coded command words. Every branch is written
   * out by hand. There is no dynamic dispatch, no eval, no Function.
   */
  Terminal.prototype.dispatch = function (parsed) {
    switch (parsed.command) {
      case 'help':
        return this.cmdHelp(parsed.args);
      case 'whoami':
        return (parsed.args === '--verbose')
          ? this.cmdWhoamiVerbose()
          : this.cmdWhoami();
      case 'ls':
        return this.cmdLs();
      case 'pwd':
        return this.cmdPwd();
      case 'tree':
        return this.cmdTree();
      case 'experience':
        return this.cmdExperience();
      case 'work':
        return this.cmdWork(parsed.args);
      case 'projects':
        return this.cmdProjects();
      case 'open':
        return this.cmdOpen(parsed.args);
      case 'skills':
        return this.cmdSkills();
      case 'match':
        return this.cmdMatch(parsed.args);
      case 'tour':
        return this.cmdTour();
      case 'contact':
        return this.cmdContact();
      case 'cv':
      case 'resume':
        return this.cmdCv();
      case 'cat':
        return this.cmdCat(parsed.args);
      case 'theme':
        return this.cmdTheme(parsed.args);
      case 'clear':
        return this.cmdClear();
      case 'ask':
        return this.cmdAsk(parsed.args);
      default:
        return this.unknown(parsed);
    }
  };

  /* ------------------------------------------------------------------ */
  /* A line that is no command                                           */
  /* ------------------------------------------------------------------ */

  /* Says what went wrong the way zsh does, and then what to type instead.
   * It only ever offers: nothing runs, and Jarvis is asked nothing, until
   * the visitor presses the suggestion. */
  Terminal.prototype.unknown = function (parsed) {
    var T = this.content.terminal;
    var says = T.unknown;
    if (parsed.command === 'sudo') { this.write(says.sudo, 'err'); return; }

    var hello = !parsed.args && T.greetings.indexOf(parsed.command.replace(/[!.,]+$/, '')) !== -1;
    if (!hello) this.write(fill(says.notFound, parsed.command), 'err');
    if (!hello && this.isQuestion(parsed)) {
      this.write(says.question, 'out').appendChild(this.runner('ask ' + parsed.raw));
      return;
    }
    if (!hello && this.offer(this.meant(parsed))) return;
    var line = this.write(hello ? says.hello : '', 'out');
    line.appendChild(this.runner('help'));
    line.appendChild(document.createTextNode(says.help));
  };

  Terminal.prototype.isQuestion = function (parsed) {
    if (/\?\s*$/.test(parsed.raw) || /[\u0980-\u09FF]/.test(parsed.raw)) return true;
    return !!parsed.args && parsed.raw.replace(/\s+/g, '').toLowerCase() !== 'whoami' &&
      this.content.terminal.questionWords.indexOf(parsed.command) !== -1;
  };

  /* The whole line the visitor probably wanted, or ''. */
  Terminal.prototype.meant = function (parsed) {
    var T = this.content.terminal;
    var word = parsed.command;
    if (parsed.raw.replace(/\s+/g, '').toLowerCase() === 'whoami') return 'whoami';
    var habit = Object.prototype.hasOwnProperty.call(T.habits, word) ? T.habits[word] : '';
    if (habit.indexOf(' ') !== -1) return habit;
    /* A place on its own: "museum" for "open museum". */
    if (!habit && T.openTargets.indexOf(word) !== -1) return 'open ' + word;
    var command = habit || this.closest(word, this.commandNames());
    if (!command) {
      var place = this.closest(word, T.openTargets);
      return place ? 'open ' + place : '';
    }
    var targets = this.argumentTargets(command);
    var given = parsed.args.toLowerCase().replace(/^[~./]+|\/+$/g, '');
    var arg = targets.length && given ? this.closest(given, targets) : '';
    return arg ? command + ' ' + arg : command;
  };

  /* The word in the list that was probably meant, or ''. A start is enough,
   * and so is one slip in a short word or two in a longer one. */
  Terminal.prototype.closest = function (typed, words) {
    var best = '';
    var least = typed.length < 5 ? 2 : 3;
    if (typed.length < 3) return '';
    for (var i = 0; i < words.length; i++) {
      if (words[i].indexOf(typed) === 0) return words[i];
      var slips = distance(typed, words[i]);
      if (slips < least) { least = slips; best = words[i]; }
    }
    return best;
  };

  /* How many letters have to be added, dropped, changed or swapped. */
  function distance(a, b) {
    var rows = [];
    for (var i = 0; i <= a.length; i++) {
      rows.push([i]);
      for (var j = 1; j <= b.length; j++) {
        rows[i][j] = !i ? j : Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1,
          rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
          rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
        }
      }
    }
    return rows[a.length][b.length];
  }

  /* ------------------------------------------------------------------ */
  /* Public run method                                                   */
  /* ------------------------------------------------------------------ */

  Terminal.prototype.run = function (raw) {
    var parsed = this.parse(raw);
    if (!parsed) return;

    /* Echo the command the way a real shell would. The echo has its own
     * colour — the prompt in the accent, the command itself in the accent
     * too but at full strength — so the line you typed is never confused
     * with the answer it produced. */
    var echo = el('span', 'term__line term__line--echo');
    echo.appendChild(el('span', 'term__echo-prompt', this.content.terminal.prompt + ' '));
    echo.appendChild(el('span', 'term__echo-cmd', parsed.raw));
    this.screen.appendChild(echo);

    this.dispatch(parsed);
    this.stagger(echo);
    this.scrollToEcho(echo);
  };

  /* The answer prints line by line. The text is in the document at once, so
   * screen readers and copying are unaffected: only the paint is delayed,
   * and never by more than half a second however long the answer is. */
  Terminal.prototype.stagger = function (echo) {
    var line = echo.nextSibling;
    for (var i = 0; line; line = line.nextSibling, i++) {
      line.classList.add('term__line--in');
      line.style.animationDelay = Math.min(i * 22, 500) + 'ms';
    }
  };

  /**
   * The rest of the line a visitor is probably typing, or ''. Their own
   * history comes first, then the command list with its arguments.
   */
  Terminal.prototype.suggest = function (value) {
    var typed = String(value || '').toLowerCase();
    if (!typed.trim()) return '';
    var pool = this.history.slice().reverse();
    var commands = this.content.terminal.commands;
    for (var i = 0; i < commands.length; i++) {
      pool.push(commands[i].name);
      if (!commands[i].args || (commands[i].name === 'help' && typed.indexOf(' ') === -1)) continue;
      var args = this.argumentTargets(commands[i].name);
      for (var a = 0; a < args.length; a++) pool.push(commands[i].name + ' ' + args[a]);
    }
    for (var p = 0; p < pool.length; p++) {
      if (pool[p].length > typed.length && pool[p].toLowerCase().indexOf(typed) === 0) {
        return pool[p].slice(typed.length);
      }
    }
    return '';
  };

  /**
   * The lines that fit what has been typed so far, for the list under the
   * prompt: [{ text, note }]. Commands come first, then places and files, so
   * "mus" finds "open museum" without knowing `open`.
   */
  Terminal.prototype.matches = function (value) {
    var typed = String(value || '').replace(/^\s+/, '').toLowerCase();
    var self = this;
    var found = [];
    if (!typed) return found;

    function add(text, note) {
      if (!found.some(function (f) { return f.text === text; })) found.push({ text: text, note: note });
    }
    function addArguments(name, start) {
      self.argumentTargets(name).forEach(function (arg) {
        if (arg.toLowerCase().indexOf(start) === 0) add(name + ' ' + arg, self.noteFor(name, arg));
      });
    }

    var space = typed.indexOf(' ');
    if (typed.slice(0, space) === 'match') return this.skillMatches(String(value).replace(/^\s+/, ''));
    if (space !== -1) {
      var rest = typed.slice(space + 1).replace(/^\s+/, '');
      addArguments(typed.slice(0, space), rest);
      /* Nothing left to choose once the line is complete. */
      return found.length === 1 && found[0].text.toLowerCase() === typed.trim() ? [] : found;
    }
    this.content.terminal.commands.forEach(function (c) {
      if (c.name === typed && c.name !== 'help') addArguments(c.name, '');
      else if (c.name !== typed && c.name.indexOf(typed) === 0) {
        add(c.name + (self.needsArgument(c.name) ? ' ' : ''), c.short);
      }
    });
    if (typed.length > 1) ['open', 'cat', 'theme', 'work'].forEach(function (name) { addArguments(name, typed); });
    return found;
  };

  /* For `match` the list goes on after every comma. */
  Terminal.prototype.skillMatches = function (line) {
    var known = this.knownSkills();
    var cut = Math.max(line.indexOf(' '), line.lastIndexOf(',')) + 1;
    var before = line.slice(0, cut);
    var start = line.slice(cut).trim().toLowerCase();
    var taken = before.slice(before.indexOf(' ') + 1).split(',').map(this.skillKey, this);
    if (Object.prototype.hasOwnProperty.call(known, this.skillKey(start))) return [];
    return Object.keys(known).filter(function (key) {
      return taken.indexOf(key) === -1 && known[key].name.toLowerCase().indexOf(start) === 0;
    }).map(function (key) {
      return { text: before.replace(/\s*$/, ' ') + known[key].name, label: known[key].name, note: this.whereUsed(known[key]) };
    }, this);
  };

  /* A few words on what an argument leads to. */
  Terminal.prototype.noteFor = function (name, arg) {
    var T = this.content.terminal;
    function by(list, key, field) {
      var hit = list.filter(function (item) { return item[key] === arg; })[0];
      return hit ? hit[field] : '';
    }
    if (name === 'open') return by(T.openSections, 'id', 'name') || by(this.content.projects, 'terminalTarget', 'title');
    if (name === 'theme') return by(T.themes, 'name', 'note');
    if (name === 'cat') return by(T.listing, 'name', 'note');
    if (name === 'help') return by(T.commands, 'name', 'short');
    if (name === 'work') return by(T.workRoles, 'id', 'position') + ', ' + by(T.workRoles, 'id', 'company');
    return name === 'whoami' ? 'the full profile' : '';
  };

  /* ------------------------------------------------------------------ */
  /* History                                                             */
  /* ------------------------------------------------------------------ */

  Terminal.prototype.pushHistory = function (raw) {
    var value = String(raw == null ? '' : raw).trim();
    if (!value) return;
    this.history.push(value);
    this.historyIndex = -1;
  };

  /** Arrow up / arrow down recall, exactly like a shell. */
  Terminal.prototype.recall = function (direction) {
    if (!this.history.length) return null;

    if (direction === 'up') {
      if (this.historyIndex === -1) {
        this.draft = this.input ? this.input.value : '';
        this.historyIndex = this.history.length - 1;
      } else if (this.historyIndex > 0) {
        this.historyIndex--;
      } else {
        return this.history[this.historyIndex];
      }
      return this.history[this.historyIndex];
    }

    /* down */
    if (this.historyIndex === -1) return null;
    if (this.historyIndex < this.history.length - 1) {
      this.historyIndex++;
      return this.history[this.historyIndex];
    }
    this.historyIndex = -1;
    return this.draft;
  };

  /**
   * Tab completion against the allowlist.
   *
   * The first word completes against the command names. Once a command has
   * been typed, the second word completes against that command's own
   * arguments — the project ids for `open`, the theme names for `theme` —
   * so a visitor can type "open mu" and press Tab.
   */
  Terminal.prototype.complete = function (value) {
    var raw = String(value == null ? '' : value);
    var parts = raw.split(/\s+/);
    var typed = (parts[0] || '').toLowerCase();
    /* After a finished word and a space there is nothing to complete yet. */
    if (/\S\s+$/.test(raw)) return null;
    /* Second word: complete the arguments of the command already typed. */
    if (parts.length > 1) {
      var command = parts[0].toLowerCase();
      var argTyped = parts[parts.length - 1].toLowerCase();
      var args = this.argumentTargets(command);
      if (args.length) {
        var argMatches = args.filter(function (a) {
          return a.indexOf(argTyped) === 0;
        });
        if (argMatches.length === 1) {
          return parts.slice(0, parts.length - 1).join(' ') + ' ' + argMatches[0] + ' ';
        }
        if (argMatches.length > 1) {
          var argPrefix = argMatches[0];
          for (var a = 1; a < argMatches.length; a++) {
            while (argPrefix.length && argMatches[a].indexOf(argPrefix) !== 0) {
              argPrefix = argPrefix.slice(0, -1);
            }
          }
          if (argPrefix.length > argTyped.length) {
            return parts.slice(0, parts.length - 1).join(' ') + ' ' + argPrefix;
          }
        }
      }
      return null;
    }

    /* First word: complete the command names. */
    var words = this.content.terminal.commands.map(function (c) { return c.name; });
    var matches = words.filter(function (w) { return w.indexOf(typed) === 0; });
    if (!matches.length) return null;
    if (matches.length === 1) return matches[0] + ' ';
    /* several — complete as far as the common prefix allows */
    var prefix = matches[0];
    for (var i = 1; i < matches.length; i++) {
        while (prefix.length && matches[i].indexOf(prefix) !== 0) {
          prefix = prefix.slice(0, -1);
        }
      }
    return prefix.length > typed.length ? prefix : null;
  };

  /**
   * The arguments a command accepts, used by Tab completion. The project
   * and section ids come from the openTargets list.
   */
  Terminal.prototype.argumentTargets = function (command) {
    var T = this.content.terminal;

    if (command === 'open') return (T.openTargets || []).slice();
    /* Only the names a visitor sees. The older ids ("dusk") still work when
     * they are typed in full. */
    if (command === 'theme') return (T.themes || []).map(function (theme) { return theme.name; });
    if (command === 'work') return (T.workRoles || []).map(function (r) { return r.id; });
    if (command === 'cat') return ['readme.txt', 'todo.txt', 'cv.txt'];
    if (command === 'whoami') return ['--verbose'];
    if (command === 'help') return this.commandNames();
    return [];
  };

  /* ------------------------------------------------------------------ */
  /* Boot                                                                */
  /* ------------------------------------------------------------------ */

  Terminal.prototype.greet = function () {
    /* A real zsh session starts with a login banner. */
    this.write(this.content.terminal.banner, 'dim');
    this.blank();
    this.write(this.content.terminal.greeting, 'out');
    this.blank();
    this.write(this.content.terminal.hint, 'dim');
    this.scroll();
  };

  global.Terminal = Terminal;

})(window);
