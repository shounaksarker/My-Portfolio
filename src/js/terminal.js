/**
 * Terminal — a local allowlist navigator.
 *
 * Input is never evaluated as code and no shell command is run. Every command
 * maps to a fixed handler that renders readable DOM text and real links.
 */

import {
  profile,
  projects,
  roles,
  education,
  exhibits,
  headlinePhrases,
} from '../content.js';
import { THEMES, applyTheme, currentTheme } from './themes.js';
import { resolveWorld, worldById, WORLD_IDS } from './worlds.js';

const HELP = [
  ['help', 'list commands with one-line descriptions'],
  ['whoami [--verbose]', 'name, title, Dhaka — verbose adds the full profile'],
  ['ls / tree', 'list what is on this site / show it as a tree'],
  ['pwd', 'print the working directory'],
  ['work / work workload', 'show experience links / open the workload story'],
  ['projects', 'list both personal projects with links'],
  ['open <target>', 'go to a project, a section, a story or a world'],
  ['skills mysql', 'show a skill example and its project link'],
  ['education / museum', 'navigate to the named section'],
  ['cat readme.txt', 'expand and focus the readme'],
  ['cv / contact', 'output usable links'],
  ['theme [name]', 'switch the desk mood — lilac, phosphor, amber, noir'],
  ['ask <question>', 'open Jarvis with the question and answer'],
  ['clear', 'clear terminal output'],
];

/** The command names the terminal knows, for completion and suggestions. */
const COMMAND_NAMES = [
  'help',
  'whoami',
  'ls',
  'pwd',
  'tree',
  'work',
  'projects',
  'open',
  'skills',
  'education',
  'museum',
  'cat',
  'cv',
  'contact',
  'theme',
  'ask',
  'clear',
];

/**
 * Words the terminal completes after a command name. These are the arguments
 * that make sense to type by hand.
 */
const ARGUMENT_TARGETS = [
  'prizebond',
  'fintracker',
  'projects',
  'experience',
  'education',
  'museum',
  'readme.txt',
  'workload',
  'support',
  'architecture',
  'review',
  'mysql',
  'react',
  'apis',
  'lilac',
  'phosphor',
  'amber',
  'noir',
  '--verbose',
  // The worlds, so `open <Tab>` offers every destination the shell knows.
  ...WORLD_IDS,
];

/**
 * Boot sequence. The terminal types these lines, one at a time, before it
 * accepts input. It is the first thing a visitor reads, so it has to feel
 * like a machine waking up rather than a list appearing.
 */
const BOOT_LINES = [
  { text: 'shounak_os — portfolio shell v2.1', variant: 'muted' },
  { text: 'mounting /profile ................ ok', variant: 'muted' },
  { text: 'mounting /projects .............. ok', variant: 'muted' },
  { text: 'mounting /experience ............ ok', variant: 'muted' },
  { text: 'starting jarvis voice service ... ok', variant: 'muted' },
  { text: 'ready.', variant: 'ok' },
];

/** Milliseconds between typed characters. */
const TYPE_SPEED = 16;

/** Milliseconds a line pauses before the next one starts. */
const LINE_PAUSE = 170;

function sleep(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}



function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function line(text, variant) {
  const p = el('p', `terminal__line${variant ? ` terminal__line--${variant}` : ''}`, text);
  return p;
}

function linkLine(prefix, href, label, suffix = '') {
  const p = el('p', 'terminal__line');
  if (prefix) p.append(document.createTextNode(prefix));
  const a = el('a', null, label);
  a.href = href;
  p.append(a);
  if (suffix) p.append(document.createTextNode(suffix));
  return p;
}

/**
 * A bulleted list inside the terminal. Each entry is either a plain string
 * or an object with an optional prefix, label, link and suffix.
 */
function listLine(items) {
  const ul = el('ul', 'terminal__list');
  for (const item of items) {
    const li = el('li');
    if (typeof item === 'string') {
      li.textContent = item;
    } else {
      if (item.prefix) li.append(document.createTextNode(item.prefix));
      if (item.href) {
        const a = el('a', null, item.label);
        a.href = item.href;
        li.append(a);
      } else {
        li.append(document.createTextNode(item.label));
      }
      if (item.suffix) li.append(document.createTextNode(item.suffix));
    }
    ul.append(li);
  }
  return ul;
}

/** Normalize case and surrounding whitespace, then split into command + argument. */
function parse(raw) {
  const cleaned = String(raw || '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!cleaned) return { command: '', argument: '' };
  const index = cleaned.indexOf(' ');
  if (index === -1) return { command: cleaned.toLowerCase(), argument: '' };
  return {
    command: cleaned.slice(0, index).toLowerCase(),
    argument: cleaned.slice(index + 1).trim(),
  };
}

/** Levenshtein distance, used to suggest the closest supported command. */
function distance(a, b) {
  const rows = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j += 1) rows[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      rows[i][j] = Math.min(
        rows[i - 1][j] + 1,
        rows[i][j - 1] + 1,
        rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
  }
  return rows[a.length][b.length];
}

export function createTerminal({ output, input, form, examples, onAsk }) {
  const history = [];
  let cursor = 0;
  let draft = '';
  let booted = false;

  function render(nodes) {
    output.append(...nodes);
    output.scrollTop = output.scrollHeight;
  }

  /**
   * Put the caret in the prompt without moving the page.
   *
   * A plain focus() scrolls the input into view, and the terminal lives in the
   * first world. When the boot finished at the moment a world was opening,
   * that scroll pulled the page straight back to the desk and the world the
   * reader had just chosen landed off screen.
   */
  function focusInput() {
    input.focus({ preventScroll: true });
  }

  /**
   * Type a single line character by character. A blinking caret trails the
   * text so it reads as something being written, not revealed.
   */
  async function typeLine(text, variant) {
    const node = line('', variant);
    const caret = el('span', 'terminal__caret');
    node.append(caret);
    render([node]);

    for (const character of text) {
      // The visitor skipped the boot while this line was typing.
      if (output.dataset.booted === 'cancelled') return;
      node.insertBefore(document.createTextNode(character), caret);
      output.scrollTop = output.scrollHeight;
      // eslint-disable-next-line no-await-in-loop
      await sleep(TYPE_SPEED);
    }

    // eslint-disable-next-line no-await-in-loop
    await sleep(LINE_PAUSE);
  }

  /**
   * Run the boot sequence. Any interaction cancels it and jumps straight to
   * a ready prompt, so a visitor who is in a hurry is never trapped.
   */
  async function boot() {
    if (booted) return;
    booted = true;

    if (prefersReducedMotion()) {
      for (const bootLine of BOOT_LINES) render([line(bootLine.text, bootLine.variant)]);
      output.dataset.booted = 'true';
      input.disabled = false;
      focusInput();
      return;
    }

    output.dataset.booting = 'true';
    input.disabled = true;

    for (const bootLine of BOOT_LINES) {
      if (output.dataset.booted === 'cancelled') break;
      // eslint-disable-next-line no-await-in-loop
      await typeLine(bootLine.text, bootLine.variant);
    }

    output.dataset.booting = 'false';
    // A cancelled boot stays cancelled; the visitor already skipped it.
    if (output.dataset.booted !== 'cancelled') output.dataset.booted = 'true';
    input.disabled = false;
    focusInput();
  }

  /** Skip the boot animation on any early interaction. */
  function skipBoot() {
    if (output.dataset.booted !== 'true' && output.dataset.booted !== 'cancelled') {
      output.dataset.booted = 'cancelled';
      // Clear the half-typed boot so the terminal opens on a clean prompt
      // rather than a truncated list of mount messages.
      output.replaceChildren();
    }
    if (input.disabled) {
      input.disabled = false;
      focusInput();
    }
  }

  function echo(command) {
    const p = el('p', 'terminal__line terminal__line--echo');
    p.append(document.createTextNode('guest@shounak ~ % '));
    p.append(document.createTextNode(command));
    return p;
  }

  function nearestCommand(input) {
    let best = null;
    let bestScore = Infinity;
    for (const command of COMMAND_NAMES) {
      const score = distance(input, command);
      if (score < bestScore) {
        bestScore = score;
        best = command;
      }
    }
    return bestScore <= 3 ? best : null;
  }

  const handlers = {
    help() {
      render([
        el('p', 'terminal__line terminal__line--muted', 'Supported commands:'),
        listLine(HELP.map(([cmd, desc]) => `${cmd} — ${desc}`)),
      ]);
    },

    whoami(argument) {
      if (argument && argument.toLowerCase() === '--verbose') {
        render([
          line(`${profile.name} — ${profile.title}`),
          listLine([
            `company — ${profile.companyFull}`,
            `location — ${profile.location}`,
            `email — ${profile.email}`,
            `focus — frontend architecture and code review`,
            `stack — React, Next.js, MySQL, Express, Node.js`,
            `since — ${education.year} (B.Sc. Electronics and Communication Engineering)`,
          ]),
          linkLine('Résumé: ', profile.cv, 'open the CV'),
        ]);
        return;
      }
      render([
        line(`${profile.name} — ${profile.title} at ${profile.companyFull}, ${profile.location}.`),
        linkLine('Résumé: ', profile.cv, 'open the CV'),
        line('Try: whoami --verbose'),
      ]);
    },

    pwd() {
      render([line('/home/shounak/portfolio')]);
    },

    ls() {
      render([
        el('p', 'terminal__line terminal__line--muted', 'Contents of the portfolio:'),
        listLine([
          { prefix: 'drwxr-xr-x  experience/', label: 'the full role history', href: '/experience' },
          { prefix: 'drwxr-xr-x  projects/', label: 'two personal projects', href: '/#projects' },
          { prefix: 'drwxr-xr-x  education/', label: 'B.Sc. and earlier', href: '/#education' },
          { prefix: 'drwxr-xr-x  workshop/', label: 'skills, one at a time', href: '/#workshop' },
          { prefix: 'drwxr-xr-x  museum/', label: 'certificates and the presentation', href: '/#museum' },
          { prefix: '-rw-r--r--  readme.txt', label: 'the short version', href: '/#readme' },
        ]),
      ]);
    },

    tree() {
      render([
        el('p', 'terminal__line terminal__line--muted', 'portfolio/'),
        listLine([
          '├── experience/  4 roles, 4 stories',
          '├── projects/     prizebond, fintracker',
          '├── education/    B.Sc., HSC, SSC',
          '├── workshop/     react, mysql, apis, review',
          '├── museum/       3 exhibits',
          '└── readme.txt',
        ]),
      ]);
    },

    theme(argument) {
      if (!argument) {
        const active = currentTheme();
        render([
          el('p', 'terminal__line terminal__line--muted', 'Desk moods:'),
          listLine(
            THEMES.map((theme) => ({
              prefix: theme.id === active ? '● ' : '  ',
              label: `${theme.name} — ${theme.note}`,
            })),
          ),
          line(`Active: ${active}. Try: theme phosphor.`),
        ]);
        return;
      }
      const id = argument.toLowerCase();
      const theme = THEMES.find((item) => item.id === id || item.name.toLowerCase() === id);
      if (!theme) {
        render([
          line(`No mood called “${argument}”.`),
          line(`Available: ${THEMES.map((item) => item.id).join(', ')}.`),
        ]);
        return;
      }
      applyTheme(theme.id);
      render([line(`Mood set to ${theme.name} — ${theme.note}.`)]);
    },

    work(argument) {
      if (argument) {
        const target = roles
          .flatMap((role) => role.stories.map((story) => ({ role, story })))
          .find(({ story }) => story.id === argument.toLowerCase());
        if (target) {
          render([
            line(`${target.story.title} — ${target.role.position}, ${target.role.company}.`),
            linkLine('Open the story: ', `/experience#${target.story.id}`, target.story.title),
          ]);
          return;
        }
        const role = roles.find((item) => item.id === argument.toLowerCase());
        if (role) {
          render([line(`${role.position} — ${role.company}, ${role.startDate} – ${role.endDate}.`)]);
          return;
        }
        render([line(`No work entry called “${argument}”. Try: work, work workload, work support.`)]);
        return;
      }
      render([
        el('p', 'terminal__line terminal__line--muted', 'Experience entries:'),
        listLine([
          { prefix: 'workload — ', label: 'workload story', href: '/experience#workload' },
          { prefix: 'support — ', label: 'support handoffs story', href: '/experience#support' },
          { prefix: 'architecture — ', label: 'platform frontend rebuild', href: '/experience#architecture' },
          { prefix: 'review — ', label: 'reviewing implementations', href: '/experience#review' },
        ]),
        linkLine('Full history: ', '/experience', 'open the experience page'),
      ]);
    },

    projects() {
      render([
        el('p', 'terminal__line terminal__line--muted', 'Personal projects:'),
        listLine(
          projects.map((project) => ({
            prefix: `${project.title} — `,
            label: project.live || project.repo ? 'open the card' : 'read the card',
            href: `/#${project.id}`,
          })),
        ),
      ]);
    },

    open(argument) {
      const target = argument.toLowerCase();

      // A world. The shell owns the transition, so the terminal asks it to
      // open one and lets the wipe carry the visitor there.
      const world = resolveWorld(target);
      if (world) {
        const meta = worldById(world);
        render([
          line(`Opening ${meta.label} — ${meta.blurb}`),
          line('The screen will fold. One moment.'),
        ]);
        window.shounakShell?.open(world);
        return;
      }

      // A project card.
      const project = projects.find((item) => item.id === target);
      if (project) {
        render([
          line(`${project.title} — ${project.summary}`),
          linkLine('Jump to the card: ', `/#${project.id}`, project.title),
        ]);
        window.location.hash = project.id;
        return;
      }

      // A section of the site.
      const sections = {
        projects: '/#projects',
        experience: '/experience',
        education: '/#education',
        workshop: '/#workshop',
        museum: '/#museum',
        contact: '/#contact',
        readme: '/#readme',
        'readme.txt': '/#readme',
      };
      if (sections[target]) {
        render([linkLine('Opening: ', sections[target], target)]);
        window.location.href = sections[target];
        return;
      }

      // A case story on the experience page.
      const stories = {
        workload: '/experience#workload',
        support: '/experience#support',
        architecture: '/experience#architecture',
        review: '/experience#review',
      };
      if (stories[target]) {
        render([linkLine('Opening the story: ', stories[target], `${target} story`)]);
        window.location.href = stories[target];
        return;
      }

      render([line(`No project or section called “${argument}”. Try: open prizebond.`)]);
    },

    skills(argument) {
      if (!argument) {
        render([
          el('p', 'terminal__line terminal__line--muted', 'Skills used in the personal projects:'),
          listLine([
            'MySQL — indexed server-side queries',
            'Express — API layer for the dashboard',
            'Node.js — runtime for the API and search',
            'React / Next.js — frontends',
          ]),
          line('Try: skills mysql'),
        ]);
        return;
      }
      const key = argument.toLowerCase();
      const map = {
        mysql: {
          text: 'MySQL — indexed server-side queries replaced browser-side searches in the Prizebond Checker, so large datasets no longer crash the tab.',
          href: '/#prizebond',
          label: 'Prizebond Checker',
        },
        react: {
          text: 'React / Next.js — rebuilt the Pathao platform frontend from Vue, and used in both personal projects.',
          href: '/experience#architecture',
          label: 'architecture story',
        },
        'next.js': {
          text: 'Next.js — used in Fintracker, and in the platform frontend rebuild at Pathao.',
          href: '/#fintracker',
          label: 'Fintracker',
        },
        node: {
          text: 'Node.js — runs the Express API and the indexed search service.',
          href: '/#prizebond',
          label: 'Prizebond Checker',
        },
        express: {
          text: 'Express — API layer between the MySQL database and the Next.js dashboard.',
          href: '/#fintracker',
          label: 'Fintracker',
        },
      };
      const hit = map[key];
      if (!hit) {
        render([line(`No skill example for “${argument}”. Try: skills mysql.`)]);
        return;
      }
      render([line(hit.text), linkLine('See it: ', hit.href, hit.label)]);
    },

    education() {
      render([
        line(`${education.degree}, ${education.institution}, ${education.year}.`),
        linkLine('Open the section: ', '/#education', 'education'),
      ]);
    },

    museum() {
      render([
        el('p', 'terminal__line terminal__line--muted', 'Exhibits:'),
        listLine(
          exhibits.map((exhibit) => ({
            prefix: `${exhibit.title} — `,
            label: exhibit.issuer,
            href: `/#${exhibit.id}`,
          })),
        ),
      ]);
    },

    cat(argument) {
      if (argument && argument.toLowerCase().replace(/\.txt$/, '') !== 'readme') {
        render([line(`No file called “${argument}”. Try: cat readme.txt.`)]);
        return;
      }
      const details = document.getElementById('readme');
      if (details) {
        details.open = true;
        details.scrollIntoView({ behavior: 'smooth', block: 'center' });
        details.focus?.();
      }
      render([line('readme.txt — expanded above.')]);
    },

    cv() {
      render([linkLine('Résumé: ', profile.cv, 'download the CV (PDF)')]);
    },

    contact() {
      render([
        linkLine('Email: ', `mailto:${profile.email}`, profile.email),
        linkLine('GitHub: ', profile.github, 'github.com/shounaksarker'),
        linkLine('LinkedIn: ', profile.linkedin, 'linkedin.com/in/shounaksarker'),
      ]);
    },

    ask(argument) {
      if (!argument) {
        render([line('Try: ask what does Shounak do at Pathao?')]);
        return;
      }
      if (typeof onAsk === 'function') onAsk(argument);
      render([line(`Asking Jarvis: “${argument}”`)]);
    },

    clear() {
      output.replaceChildren();
    },
  };

  /**
   * Crash the terminal on purpose.
   *
   * `kill -9 1` kills the init process, so the panel flickers, prints a
   * kernel-style panic and reboots itself. It is the one easter egg that
   * proves the terminal is a real interface and not a canned animation.
   */
  async function crash() {
    const section = output.closest('.terminal');
    if (section) section.dataset.crashed = 'true';
    render([
      el('p', 'terminal__line terminal__line--err', 'Killed process 1 (init)'),
      el('p', 'terminal__line terminal__line--err', 'shounak_os: panic — core dumped'),
    ]);

    // The input stays locked while the machine is down, so a command typed
    // during the panic is not silently deleted by the reboot below.
    input.disabled = true;
    await sleep(420);

    output.replaceChildren();
    if (section) section.dataset.crashed = 'false';

    // Reboot through the normal boot sequence so it feels like a real restart.
    booted = false;
    output.dataset.booted = '';
    output.dataset.booting = 'true';
    input.disabled = true;
    for (const bootLine of BOOT_LINES) {
      if (output.dataset.booted === 'cancelled') break;
      // eslint-disable-next-line no-await-in-loop
      await typeLine(bootLine.text, bootLine.variant);
    }
    output.dataset.booting = 'false';
    if (output.dataset.booted !== 'cancelled') output.dataset.booted = 'true';
    input.disabled = false;
    focusInput();
  }

  function run(raw) {
    const text = String(raw || '').trim();
    if (!text) return;
    if (text !== history.at(-1)) history.push(text);
    if (history.length > 100) history.shift();
    cursor = history.length;
    draft = '';
    render([echo(text)]);

    // The crash easter egg. It is checked before the command table so the
    // shell-looking command never reaches a handler.
    if (/^kill\s+-9\s+1$/.test(text) || text === 'kill -9') {
      crash();
      return;
    }

    const { command, argument } = parse(text);
    const handler = handlers[command];
    if (Object.hasOwn(handlers, command)) {
      handler(argument);
      return;
    }

    const suggestion = nearestCommand(command);
    render([
      line(`Unknown command: ${command}`),
      suggestion
        ? line(`Did you mean “${suggestion}”? Type help for the full list.`)
        : line('Try help.'),
    ]);
  }

  /**
   * Tab completion.
   *
   * The first Tab completes to the first match; a second Tab cycles through
   * the remaining matches. This is the behaviour a shell has, and it is the
   * difference between a terminal that feels real and one that does not.
   *
   * The cycle state is tracked separately from the input value. The value has
   * already been rewritten to a completed word by the time the next Tab
   * arrives, so the fragment the visitor originally typed has to be kept.
   */
  let completionState = { fragment: '', index: 0, active: false };

  function complete() {
    const value = input.value;
    const parts = value.split(/\s+/);
    const last = parts[parts.length - 1] ?? '';

    // While a cycle is running, the last word is the completion itself, so
    // the fragment to match on is the one the visitor originally typed.
    // The cycle only stays alive while the input still holds the word we
    // completed to; if the visitor edits the line by any other means the
    // stale fragment must not hijack the next match.
    const cycleLive =
      completionState.active && last.toLowerCase() === completionState.completed.toLowerCase();
    const fragment = cycleLive ? completionState.fragment : last.toLowerCase();

    // Complete the command name only when the caret is in the first word.
    const pool = parts.length === 1 ? COMMAND_NAMES : ARGUMENT_TARGETS;

    const matches = pool.filter((item) => item.toLowerCase().startsWith(fragment));
    if (!matches.length) {
      completionState = { fragment: '', completed: '', index: 0, active: false };
      return;
    }

    if (matches.length === 1) {
      parts[parts.length - 1] = matches[0];
      input.value = parts.join(' ');
      input.setSelectionRange(input.value.length, input.value.length);
      completionState = { fragment: '', completed: '', index: 0, active: false };
      return;
    }

    // Cycle through the matches on repeated Tab presses.
    let index;
    if (!cycleLive || completionState.fragment !== fragment) {
      index = 0;
    } else {
      index = (completionState.index + 1) % matches.length;
    }
    completionState = { fragment, completed: matches[index], index, active: true };

    parts[parts.length - 1] = matches[index];
    input.value = parts.join(' ');
    input.setSelectionRange(input.value.length, input.value.length);
  }

  /**
   * Ctrl+R — search the command history.
   *
   * Each press looks further back through the history for the next entry
   * that contains what has been typed so far.
   */
  function searchHistory() {
    const fragment = input.value.toLowerCase();
    if (!fragment) return;

    // Start looking from the end of the history, then walk backwards.
    for (let index = history.length - 1; index >= 0; index -= 1) {
      const entry = history[index];
      if (entry.toLowerCase().includes(fragment)) {
        input.value = entry;
        input.setSelectionRange(input.value.length, input.value.length);
        cursor = index + 1;
        return;
      }
    }
  }

  input.addEventListener('keydown', (event) => {
    // Any key while booting drops straight to the prompt.
    skipBoot();
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'l') {
      event.preventDefault();
      handlers.clear();
      return;
    }
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'r') {
      event.preventDefault();
      searchHistory();
      return;
    }
    if (event.key === 'Tab') {
      event.preventDefault();
      complete();
      return;
    }
    // Typing anything other than Tab ends the completion cycle.
    if (event.key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey) {
      completionState = { fragment: '', completed: '', index: 0, active: false };
    }
    if (!['ArrowUp', 'ArrowDown'].includes(event.key) || !history.length) return;
    event.preventDefault();
    if (cursor === history.length) draft = input.value;
    cursor = Math.max(0, Math.min(history.length, cursor + (event.key === 'ArrowUp' ? -1 : 1)));
    input.value = cursor === history.length ? draft : history[cursor];
    input.setSelectionRange(input.value.length, input.value.length);
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    // The machine is down while it boots or reboots. Commands typed in that
    // window are refused rather than run against a half-started shell.
    if (input.disabled) return;
    run(input.value);
    input.value = '';
  });

  // Clicking into the terminal while it boots should also skip ahead.
  form.addEventListener('pointerdown', skipBoot);

  examples.addEventListener('click', (event) => {
    const button = event.target.closest('[data-command]');
    if (!button) return;
    run(button.dataset.command);
    focusInput();
  });

  return { run, boot, focus: () => focusInput() };
}
