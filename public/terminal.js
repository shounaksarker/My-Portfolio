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
     - Ctrl+L clears, Tab completes against the allowlist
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

  /** Escape for safe inclusion in the terminal log. */
  function esc(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  /* ------------------------------------------------------------------ */
  /* Terminal                                                             */
  /* ------------------------------------------------------------------ */

  function Terminal(screenEl, promptEl) {
    this.screen = screenEl;
    this.promptEl = promptEl;
    this.content = global.PUBLIC_CONTENT;
    this.history = [];
    this.historyIndex = -1;
    this.draft = '';
  }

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
        var a = el('a', 't-link', text);
        a.href = '#';
        a.addEventListener('click', (function (href) {
          return function (e) {
            e.preventDefault();
            if (href.charAt(0) === '#') {
              var target = document.querySelector(href);
              if (target) {
                target.scrollIntoView({ behavior: 'smooth', block: 'start' });
                target.setAttribute('tabindex', '-1');
                target.focus({ preventScroll: true });
              }
            } else {
              global.open(href, '_blank', 'noopener');
            }
          };
        })(segments[i][2] || '#'));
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
    this.screen.scrollTop = this.screen.scrollHeight;
  };

  /* ------------------------------------------------------------------ */
  /* Command rendering — one function per allowlisted command.            */
  /* ------------------------------------------------------------------ */

  Terminal.prototype.cmdHelp = function () {
    var cmds = this.content.terminal.commands;
    this.write('available commands', 'out');
    this.blank();
    for (var i = 0; i < cmds.length; i++) {
      var c = cmds[i];
      var usage = c.name + (c.args ? ' ' + c.args : '');
      this.writeRich([
        ['  ' + usage, 't-cmd'],
        [c.description ? '  — ' + c.description : '', 't-dim']
      ]);
    }
    this.blank();
    this.write('this is a fixed list. unknown commands are refused, and nothing', 'dim');
    this.write('typed here is ever executed as shell code.', 'dim');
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

  Terminal.prototype.cmdExperience = function () {
    var exp = this.content.experience;
    this.write('experience', 'out');
    this.blank();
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
    this.write('projects', 'out');
    this.blank();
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
      this.write('open: needs a target. one of: ' + allowed.join(', '), 'err');
      return;
    }
    if (allowed.indexOf(target) === -1) {
      this.write('open: unknown target "' + target + '". one of: ' + allowed.join(', '), 'err');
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
      ['go', 'link', '#projects']
    ]);
    var section = document.getElementById('projects');
    if (section) {
      section.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  Terminal.prototype.cmdSkills = function () {
    var groups = this.content.skills;
    this.write('skills', 'out');
    this.blank();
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
    this.write('contact', 'out');
    this.blank();
    this.writeRich([['email    ', 't-dim'], [id.email, 'link', links.email]]);
    this.writeRich([['github   ', 't-dim'], [links.github, 'link', links.github]]);
    this.writeRich([['linkedin ', 't-dim'], [links.linkedin, 'link', links.linkedin]]);
    this.blank();
    this.write('email is the fastest way to reach him.', 'dim');
  };

  Terminal.prototype.cmdCat = function (arg) {
    var file = String(arg || '').trim().toLowerCase();
    if (file !== 'readme.txt') {
      this.write(this.content.terminal.catUnknown.replace('{input}', String(arg || '')), 'err');
      return;
    }
    var lines = this.content.readme.body;
    this.write('readme.txt', 'out');
    this.blank();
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
        return this.cmdHelp();
      case 'whoami':
        return this.cmdWhoami();
      case 'experience':
        return this.cmdExperience();
      case 'projects':
        return this.cmdProjects();
      case 'open':
        return this.cmdOpen(parsed.args);
      case 'skills':
        return this.cmdSkills();
      case 'contact':
        return this.cmdContact();
      case 'cat':
        return this.cmdCat(parsed.args);
      case 'clear':
        return this.cmdClear();
      case 'ask':
        return this.cmdAsk(parsed.args);
      default:
        this.write(
          this.content.terminal.unknownCommand.replace('{input}', parsed.raw),
          'err'
        );
    }
  };

  /* ------------------------------------------------------------------ */
  /* Public run method                                                   */
  /* ------------------------------------------------------------------ */

  Terminal.prototype.run = function (raw) {
    var parsed = this.parse(raw);
    if (!parsed) return;

    /* Echo the command the way a real shell would. */
    var echo = el('span', 'term__line');
    echo.appendChild(el('span', 't-dim', this.content.terminal.prompt + ' '));
    echo.appendChild(el('span', 't-cmd', parsed.raw));
    this.screen.appendChild(echo);

    this.dispatch(parsed);
    this.scroll();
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

  /** Tab completion against the allowlist. */
  Terminal.prototype.complete = function (value) {
    var words = this.content.terminal.commands.map(function (c) { return c.name; });
    var typed = String(value || '').split(/\s+/)[0].toLowerCase();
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
