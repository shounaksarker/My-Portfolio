/**
 * Single public content source for the portfolio.
 *
 * Everything the homepage, the /experience page, the terminal, the workshop
 * and the Jarvis assistant show comes from this module. IDs referenced here are
 * the same IDs used by the terminal and the assistant so there is a single
 * vocabulary across the site.
 *
 * Only approved public facts live here. Internal issue ids, worklogs,
 * performance-review discussion and private links are intentionally absent.
 */

export const profile = {
  name: 'Rajanya Sarker Shounak',
  shortName: 'Shounak',
  title: 'Software Engineer II',
  company: 'Pathao',
  companyFull: 'Pathao Ltd.',
  location: 'Dhaka, Bangladesh',
  email: 'shounaksarker@gmail.com',
  phone: '+8801960916139',
  github: 'https://github.com/shounaksarker',
  linkedin: 'https://www.linkedin.com/in/shounaksarker/',
  portfolio: 'https://ssraj.vercel.app/',
  portfolioAbout: 'https://ssraj.vercel.app/about',
  cv: '/assets/cv/CV_Shounak-Software_Engineer.pdf',
  cvLabel: 'Download CV',
};

export const headlinePhrases = [
  {
    id: 'workload',
    lines: ["helps teams see who's", 'carrying the workload.'],
    story: '/experience#workload',
    storyLabel: 'Read the story ↗',
  },
  {
    id: 'support',
    lines: ['keeps case notes together', 'when agents change.'],
    story: '/experience#support',
    storyLabel: 'Read the story ↗',
  },
];

export const todo = [
  { done: true, text: 'Move driver training in-app' },
  { done: true, text: 'Build a prize bond checker' },
  { done: false, text: 'Explore my work ↓', href: '#experience' },
];

export const projects = [
  {
    id: 'prizebond',
    title: 'Prizebond Checker',
    fragment: '#prizebond',
    summary:
      'Moved large dataset prize bond searches out of the browser and into indexed MySQL queries on the server.',
    problem:
      'Searching a full draw in the browser crashed the tab and made the result unusable on large datasets.',
    implementation:
      'The check runs server-side against indexed MySQL rows, so the browser only receives the matching result.',
    technologies: ['MySQL', 'Express', 'Node.js', 'React'],
    live: 'https://prizebondbd.vercel.app/',
    repo: 'https://github.com/shounaksarker/prizebond-checker',
  },
  {
    id: 'fintracker',
    title: 'Fintracker',
    fragment: '#fintracker',
    summary:
      'Tracks income and expenses over time with charts, built with Next.js, Express and MySQL.',
    problem:
      'Personal money records were scattered across spreadsheets, with no way to see a trend over months.',
    implementation:
      'Income and expense records are stored in MySQL and served through an Express API to a Next.js dashboard that charts them over time.',
    technologies: ['Next.js', 'Express', 'MySQL', 'Tailwind CSS'],
    live: null,
    repo: null,
  },
];

export const experiencePreview = [
  {
    id: 'workload',
    title: 'Workload reporting',
    impact:
      'Filtering to one engineer could still show the whole team’s hours, so the calculation was corrected and saved team and member views were added.',
    link: '/experience#workload',
    linkLabel: 'Read the workload story',
  },
  {
    id: 'support',
    title: 'Support handoffs',
    impact:
      'Support notes are now kept as case history with role-based access checked on the server, so a new agent can pick up the prior context.',
    link: '/experience#support',
    linkLabel: 'Read the support story',
  },
];

export const roles = [
  {
    id: 'pathao-engineer-ii',
    position: 'Software Engineer II',
    company: 'Pathao Ltd.',
    startDate: 'Jan 2026',
    endDate: 'Present',
    scope:
      'Owns frontend architecture for platform-level systems used by 2,800+ daily active users, and reviews work across the frontend group.',
    open: true,
    technologies: ['React', 'Next.js', 'TypeScript', 'SSR/CSR'],
    stories: [
      {
        id: 'workload',
        title: 'Workload reporting',
        body:
          'Filtering to a single engineer could still show the whole team’s hours. I corrected the workload calculation, added saved team and member views, and gave leads the option to include subtasks. A lead can now reopen the intended view at sprint review and see the numbers they filtered for.',
      },
      {
        id: 'support',
        title: 'Support handoffs',
        body:
          'Internal notes are now preserved as multiple append-only case history entries instead of overwriting one another, and who may read a conversation is checked on the server by role. When an agent changes, the next person picks up the same prior context instead of starting from an empty ticket.',
      },
      {
        id: 'architecture',
        title: 'Platform frontend rebuild',
        body:
          'I rebuilt the platform vertical frontend from Vue to React and Next.js, covering the folder structure, the SSR strategy, a frontend-facing API layer and the data-fetching logic. Features now live in predictable places, one fetching layer owns the request shape, and adding a screen no longer means rebuilding the data path.',
      },
      {
        id: 'review',
        title: 'Reviewing other implementations',
        body:
          'I review other engineers’ implementations and guide the changes that follow. In one case I asked for a hard-coded list of options to be replaced with a mapping, so the options live in one place and adding one no longer means editing scattered conditionals.',
      },
    ],
  },
  {
    id: 'pathao-engineer-i',
    position: 'Software Engineer I',
    company: 'Pathao Ltd.',
    startDate: 'Jul 2024',
    endDate: 'Dec 2025',
    scope:
      'Built rider-facing features for the Pathao platform and moved driver onboarding training from manual office handling into the app across Bangladesh and Nepal.',
    open: false,
    technologies: ['Vue.js', 'Vuex', 'JavaScript', 'Node.js'],
    stories: [
      {
        id: 'nepal-rides',
        title: 'Riding in Nepal',
        body:
          'I extended the ride-sharing feature to cover rental rides and auto rides in Nepal’s cities, so the same product surface could serve a different set of vehicle types and local operating conditions.',
      },
      {
        id: 'bnpl-points',
        title: 'BNPL and Pathao Points',
        body:
          'I redesigned the Buy Now Pay Later and Pathao Points flows, including the navigation between steps, so people could move through an application without losing their place or re-entering what they had already given.',
      },
      {
        id: 'driver-training',
        title: 'Driver onboarding training in-app',
        body:
          'I built the driver onboarding training platform so training happens inside the app instead of at an office desk. Operations moved from manual handling to in-app assignment and progress tracking across Bangladesh and Nepal, which shortened the path from hiring a driver to getting them on the road.',
      },
    ],
  },
  {
    id: 'pathao-associate',
    position: 'Associate Software Engineer',
    company: 'Pathao Ltd.',
    startDate: 'Apr 2024',
    endDate: 'Jun 2024',
    scope:
      'Worked on the web ride-sharing product for bike and car rides, shipping features and refactoring existing code.',
    open: false,
    technologies: ['Vue.js', 'JavaScript', 'Firebase', 'Node.js'],
    stories: [
      {
        id: 'web-rides',
        title: 'Bike and car ride sharing on the web',
        body:
          'I developed the ride-sharing feature for bike and car rides on the web platform and implemented new capabilities on existing projects.',
      },
      {
        id: 'refactoring',
        title: 'Refactoring for maintainability',
        body:
          'I refactored functions and optimised code paths so that later changes landed in one clear place instead of spreading through the codebase.',
      },
    ],
  },
  {
    id: 'pathao-intern',
    position: 'Intern Software Engineer',
    company: 'Pathao Ltd.',
    startDate: 'Dec 2023',
    endDate: 'Mar 2024',
    scope:
      'Fixed dashboard bugs and applied Vue.js and Vuex patterns on real production projects.',
    open: false,
    technologies: ['Vue.js', 'Vuex', 'JavaScript'],
    stories: [
      {
        id: 'dashboard-bugs',
        title: 'Dashboard bug fixes',
        body:
          'I fixed errors and bugs in internal dashboards, and assisted with issues across other projects as they came up.',
      },
      {
        id: 'vue-vuex',
        title: 'Practical Vue.js and Vuex work',
        body:
          'I learned and applied Vue.js and Vuex on production projects rather than in isolation, so the state patterns I use today came from shipping code.',
      },
    ],
  },
  {
    id: 'devfirm',
    position: 'Frontend Developer',
    company: 'Devfirm Ltd.',
    startDate: 'Jun 2023',
    endDate: 'Nov 2023',
    scope:
      'Built client-facing e-commerce and marketing work, including a shopping cart, an admin dashboard and a responsive company website.',
    open: false,
    technologies: ['React.js', 'Firebase', 'Tailwind CSS', 'JavaScript'],
    stories: [
      {
        id: 'ecommerce',
        title: 'E-commerce cart and admin dashboard',
        body:
          'I developed the shopping cart and the admin dashboard that goes with it, so a client could take an order and manage it without leaving the product.',
      },
      {
        id: 'company-site',
        title: 'Responsive company website',
        body:
          'I designed and built a responsive company website with Firebase for real-time data storage, working with the team to meet client expectations.',
      },
    ],
  },
];

export const education = {
  heading: 'Education',
  // The marker-pen line. Written by hand, in capitals, the way someone
  // writes the degree they are proud of on the top of a page.
  marker: 'B.Sc. ECE',
  markerNote: 'electronics & communication',
  degree: 'B.Sc. in Electronics and Communication Engineering',
  institution: 'Institute of Science & Technology (National University)',
  year: '2023',
  detail:
    'Studied digital systems, embedded programming and communication theory, with a growing focus on software development and web technologies.',
  secondary: [
    { label: 'HSC', value: 'Govt. Science College' },
    { label: 'SSC', value: 'Motijheel Govt. Boys’ High School' },
  ],
  // The path from school to software, drawn as a line with stops.
  path: [
    { year: '2015', title: 'SSC', note: 'science, and a lot of code', now: false },
    { year: '2017', title: 'HSC', note: 'shifted towards electronics', now: false },
    { year: '2020', title: 'B.Sc. ECE', note: 'embedded and signals', now: true },
    { year: 'now', title: 'Software', note: 'building for the web', now: false },
  ],
};

export const workshop = [
  {
    id: 'react',
    label: 'React / Next.js',
    title: 'Platform frontend migration',
    body:
      'Rebuilt the Pathao platform vertical frontend from Vue to React and Next.js, setting the folder structure, the SSR strategy, the frontend-facing API layer and the data-fetching logic. New features now land in a predictable place and the request shape lives in one layer.',
    link: '/experience#architecture',
    linkLabel: 'See the architecture story',
  },
  {
    id: 'mysql',
    label: 'MySQL',
    title: 'Prizebond Checker',
    body:
      'Built a server-side search over prize bond data using indexed MySQL queries. The search no longer runs in the browser, so large datasets no longer crash the tab, and the result arrives as a single matching record.',
    link: '#prizebond',
    linkLabel: 'See the project',
  },
  {
    id: 'apis',
    label: 'APIs / BFF',
    title: 'API integration for operations dashboards',
    body:
      'Built the API integration that operations dashboards sit on, including the frontend-facing API layer for the platform vertical. The dashboard reads from a defined contract instead of assembling its own requests.',
    link: '/experience#architecture',
    linkLabel: 'See the architecture story',
  },
  {
    id: 'review',
    label: 'Code review',
    title: 'Delegated implementation, retained review',
    body:
      'I delegate a feature’s implementation and keep the review responsibility for it: reading the change, giving specific feedback and following the follow-up through to merge. One example was replacing hard-coded options with a mapping so the options live in one place.',
    link: '/experience#review',
    linkLabel: 'See the review story',
  },
];

export const exhibits = [
  {
    id: 'esheba',
    title: 'E-sheba project presentation',
    caption:
      'Presented the E-sheba project to the Mayor of Dhaka South City Corporation, with a Member and a Councilor.',
    issuer: 'Dhaka South City Corporation',
    year: '2023',
    image: '/assets/img/esheba-presentation-1200.avif',
    imageSrcSet:
      '/assets/img/esheba-presentation-720.avif 720w, /assets/img/esheba-presentation-1200.avif 1200w',
    imageFallback: '/assets/img/esheba-presentation-1200.webp',
    imageFallbackSrcSet:
      '/assets/img/esheba-presentation-720.webp 720w, /assets/img/esheba-presentation-1200.webp 1200w',
    width: 1200,
    height: 571,
    alt: 'Shounak presenting the E-sheba project at a Dhaka South City Corporation event.',
    focal: 'right center',
    large: true,
  },
  {
    id: 'cert-javascript',
    title: 'Programming With JavaScript',
    caption: 'Coursera certificate, graded 95.3%.',
    issuer: 'Coursera',
    year: '2022',
    image: '/assets/img/cert-javascript-720.avif',
    imageSrcSet:
      '/assets/img/cert-javascript-480.avif 480w, /assets/img/cert-javascript-720.avif 720w',
    imageFallback: '/assets/img/cert-javascript-720.webp',
    imageFallbackSrcSet:
      '/assets/img/cert-javascript-480.webp 480w, /assets/img/cert-javascript-720.webp 720w',
    width: 720,
    height: 369,
    alt: 'Coursera certificate for Programming With JavaScript.',
    focal: 'center',
    large: false,
  },
  {
    id: 'cert-react',
    title: 'React Basic',
    caption: 'Coursera certificate, graded 97.5%.',
    issuer: 'Coursera',
    year: '2023',
    image: '/assets/img/cert-react-basic-720.avif',
    imageSrcSet:
      '/assets/img/cert-react-basic-480.avif 480w, /assets/img/cert-react-basic-720.avif 720w',
    imageFallback: '/assets/img/cert-react-basic-720.webp',
    imageFallbackSrcSet:
      '/assets/img/cert-react-basic-480.webp 480w, /assets/img/cert-react-basic-720.webp 720w',
    width: 720,
    height: 369,
    alt: 'Coursera certificate for React Basic.',
    focal: 'center',
    large: false,
  },
];

export const readme = {
  lines: [
    'Rajanya Sarker Shounak',
    'Software Engineer II at Pathao, Dhaka.',
    'I build and maintain frontend architecture for platform-level systems used by 2,800+ daily active users, mostly with React and Next.js.',
    'I also write backend code when the data needs it, and I review the work of other engineers on my team.',
    'B.Sc. in Electronics and Communication Engineering, Institute of Science & Technology (National University), 2023.',
    'Projects: Prizebond Checker and Fintracker.',
  ],
};

export const lastCall = {
  heading: 'Last Call',
  line: 'Want to talk about a platform problem?',
};

/**
 * The arcade cabinet.
 *
 * The cabinet is a small game that uses the real project list: each project
 * is a cartridge, and the scoreboard is what each one is worth. The visitor
 * plays it, and the high-score table is the same table as the projects list.
 */
export const arcade = {
  eyebrow: 'Insert coin',
  title: 'The Arcade',
  blurb:
    'Two cartridges on the shelf, one cabinet, and a scoreboard that reads like a project list. Play it — the leaderboard is real.',
  cabinetLabel: 'prizebond cabinet — press start',
  scoreLabel: 'SCORE',
  levelLabel: 'LEVEL',
  livesLabel: 'LIVES',
  highScoreLabel: 'HIGH SCORE',
  startLabel: 'START',
  readyText: 'READY',
  overText: 'GAME OVER',
  pressStart: 'PRESS START',
  controls: 'Arrow keys to steer · Space to fire · P to pause',
  cartridges: [
    {
      id: 'prizebond',
      label: 'PRIZEBOND',
      year: '2023',
      kind: 'shooter',
      score: 3000,
      accent: '#ffe600',
      blurb: 'Fire through a stack of prize bonds. Every hit is one indexed query.',
    },
    {
      id: 'fintracker',
      label: 'FINTRACK',
      year: '2024',
      kind: 'invader',
      score: 5000,
      accent: '#7fd39a',
      blurb: 'Defend the ledger from six columns of spending. Rows march closer.',
    },
  ],
  leaderboard: [
    { rank: 1, name: 'FINTRACK', score: 5000, tag: 'ledger defence' },
    { rank: 2, name: 'PRIZEBOND', score: 3000, tag: 'indexed search' },
    { rank: 3, name: 'SHARED API', score: 2500, tag: 'one contract' },
    { rank: 4, name: 'SSR PASS', score: 2000, tag: 'one fetch layer' },
  ],
};

/**
 * The globe.
 *
 * A Three.js sphere with the places the work actually reaches. Each pin is a
 * real place from the roles: the office in Dhaka, the training rollout across
 * Bangladesh and Nepal, and the platform's users.
 */
export const globe = {
  eyebrow: 'Coordinates',
  title: 'The Globe',
  blurb:
    'A small planet with the places this work reaches pinned to it. Spin it, or pick a pin.',
  pins: [
    {
      id: 'dhaka',
      label: 'Dhaka',
      country: 'Bangladesh',
      lat: 23.81,
      lon: 90.41,
      note: 'The base. Platform frontend, support tooling, and the desk this site is built from.',
    },
    {
      id: 'nepal',
      label: 'Kathmandu',
      country: 'Nepal',
      lat: 27.71,
      lon: 85.32,
      note: 'Rides went here — rental rides and autos, on the same product surface as Bangladesh.',
    },
    {
      id: 'kolkata',
      label: 'Kolkata',
      country: 'India',
      lat: 22.57,
      lon: 88.36,
      note: 'Where the early E-sheba work was presented, before it reached city hall.',
    },
    {
      id: 'london',
      label: 'London',
      country: 'United Kingdom',
      lat: 51.51,
      lon: -0.13,
      note: 'The coursework side of the tree — Coursera certificates graded 95% and 97%.',
    },
  ],
  readout: 'Globe — drag to spin, tap a pin to read',
};

/** The three quick commands shown on a wide screen. */
export const terminalExamples = ['help', 'work', 'projects'];

/**
 * The full command set, offered as tap targets. A phone has no Tab key and no
 * Ctrl+R, so every command has to be reachable by tapping — including the
 * world jumps.
 */
export const terminalCommands = [
  'ls',
  'pwd',
  'tree',
  'whoami --verbose',
  'open museum',
  'open arcade',
  'theme',
  'clear',
];
