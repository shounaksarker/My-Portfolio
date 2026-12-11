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

const HELP = [
  ['help', 'list commands with one-line descriptions'],
  ['whoami', 'name, current title and Dhaka'],
  ['work / work workload', 'show experience links / open the workload story'],
  ['projects', 'list both personal projects with links'],
  ['open prizebond', 'go to the Prizebond project card'],
  ['skills mysql', 'show a skill example and its project link'],
  ['education / museum', 'navigate to the named section'],
  ['cat readme.txt', 'expand and focus the readme'],
  ['cv / contact', 'output usable links'],
  ['ask <question>', 'open Jarvis with the question and answer'],
  ['clear', 'clear terminal output'],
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

function listLine(items) {
  const ul = el('ul', 'terminal__list');
  for (const item of items) {
    const li = el('li');
    if (typeof item === 'string') {
      li.textContent = item;
    } else {
      if (item.prefix) li.append(document.createTextNode(item.prefix));
      const a = el('a', null, item.label);
      a.href = item.href;
      li.append(a);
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

const COMMANDS = [
  'help',
  'whoami',
  'work',
  'projects',
  'open',
  'skills',
  'education',
  'museum',
  'cat',
  'cv',
  'contact',
  'ask',
  'clear',
];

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
      input.focus();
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
    input.focus();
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
      input.focus();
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
    for (const command of COMMANDS) {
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

    whoami() {
      render([
        line(`${profile.name} — ${profile.title} at ${profile.companyFull}, ${profile.location}.`),
        linkLine('Résumé: ', profile.cv, 'open the CV'),
      ]);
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
      const project = projects.find((item) => item.id === argument.toLowerCase());
      if (!project) {
        render([line(`No project called “${argument}”. Try: open prizebond.`)]);
        return;
      }
      render([
        line(`${project.title} — ${project.summary}`),
        linkLine('Jump to the card: ', `/#${project.id}`, project.title),
      ]);
      window.location.hash = project.id;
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

  function run(raw) {
    const text = String(raw || '').trim();
    if (!text) return;
    if (text !== history.at(-1)) history.push(text);
    if (history.length > 100) history.shift();
    cursor = history.length;
    draft = '';
    render([echo(text)]);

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

  input.addEventListener('keydown', (event) => {
    // Any key while booting drops straight to the prompt.
    skipBoot();
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'l') {
      event.preventDefault();
      handlers.clear();
      return;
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
    run(input.value);
    input.value = '';
  });

  // Clicking into the terminal while it boots should also skip ahead.
  form.addEventListener('pointerdown', skipBoot);

  examples.addEventListener('click', (event) => {
    const button = event.target.closest('[data-command]');
    if (!button) return;
    run(button.dataset.command);
    input.focus();
  });

  return { run, boot, focus: () => input.focus() };
}
