/**
 * Jarvis — a small curated local intent map.
 *
 * No API key, no model download, no external chat service. Questions are
 * matched against keyword sets in English, বাংলা and Banglish; the answer is
 * one to three sentences plus one internal link, built from the same content
 * module the pages use.
 */

import { profile, projects, roles, education } from '../content.js';

const INTENT_DEFS = [
  {
    id: 'role',
    keywords: [
      'pathao', 'kaj', 'kaaj', 'job', 'work', 'kore', 'করেন', 'কাজ', 'কী করেন',
      'কি করেন', 'what do you do', 'what does shounak do', 'role', 'position',
      'title', 'engineer', 'daily', 'daily kaj', 'day to day', 'kolkatar',
      'কলকাতা', 'kolkata', 'job korte', 'কাজ করতে', 'duties', 'করেন',
    ],
    build() {
      const current = roles[0];
      return {
        text: `Shounak is a ${profile.title} at ${profile.companyFull}, based in ${profile.location}. He owns frontend architecture for platform-level systems used by 2,800+ daily active users, and reviews work across the frontend group.`,
        link: { href: '/experience', label: 'Work experience' },
      };
    },
  },
  {
    id: 'projects',
    keywords: [
      'project', 'proj', 'personal', 'github', 'repo', 'code', 'dora', 'দেখাও',
      'দেখান', 'backend', 'show me a backend project', 'prizebond', 'prize bond',
      'fintracker', 'finance', 'money', 'chart', 'made', 'build', 'banano',
      'বানানো', 'কোন প্রকল্প', 'কোনো প্রকল্প', 'ট্র্যাকার',
    ],
    build() {
      const list = projects
        .map((p) => `${p.title} — ${p.summary}`)
        .join(' ');
      return {
        text: `He has two personal projects. ${list}`,
        link: { href: '/#projects', label: 'See both projects' },
      };
    },
  },
  {
    id: 'education',
    keywords: [
      'education', 'porse', 'parbe', 'study', 'studied', 'degree', 'university',
      'college', 'school', 'hsc', 'ssc', 'bangla', 'পড়েছে', 'পড়েছেন',
      'পড়াশোনা', 'শিক্ষা', 'কোথায় পড়েছে', 'কোথায় পড়েছেন', 'education koto',
      'bachelor', 'bsc', 'b.sc', 'national university', 'ist',
    ],
    build() {
      return {
        text: `He has a B.Sc. in Electronics and Communication Engineering from ${education.institution}, graduated in ${education.year}. Before that: HSC at Govt. Science College and SSC at Motijheel Govt. Boys’ High School.`,
        link: { href: '/#education', label: 'Education' },
      };
    },
  },
  {
    id: 'mentorship',
    keywords: [
      'review', 'mentor', 'mentoring', 'guide', 'delegat', 'teach', 'junior',
      'reviewer', 'পর্যালোচনা', 'রিভিউ', 'মেন্টর', 'পরামর্শ', 'দল',
      'who reviews', 'team', 'lead',
    ],
    build() {
      return {
        text: 'He reviews other engineers’ implementations and keeps the review responsibility even when he delegates the build. One example was replacing hard-coded options with a mapping so the options live in one place.',
        link: { href: '/experience#review', label: 'Review story' },
      };
    },
  },
  {
    id: 'contact',
    keywords: [
      'contact', 'email', 'mail', 'reach', 'talk', 'hire', 'call', 'যোগাযোগ',
      'ইমেইল', 'ফোন', 'কথা', 'সম্পর্ক', 'linkedin', 'resume', 'cv',
      'রিজিউমে', 'সিভি',
    ],
    build() {
      return {
        text: `The quickest way to reach him is email: ${profile.email}. GitHub and LinkedIn are linked from the same page, and the CV is available as a PDF download.`,
        link: { href: '/#contact', label: 'Contact details' },
      };
    },
  },
  {
    id: 'cv',
    keywords: [
      'cv', 'resume', 'curriculum vitae', 'pdf', 'download', 'ডাউনলোড',
      'সিভি', 'বায়ো', 'bio',
    ],
    build() {
      return {
        text: 'The CV is a PDF with the full role history, skills and the two personal projects. It opens directly from the link.',
        link: { href: profile.cv, label: 'Open the CV (PDF)' },
      };
    },
  },
  {
    id: 'workload',
    keywords: [
      'workload', 'filter', 'team hours', 'saved view', 'sprint', 'স্প্রিন্ট',
      'ওয়ার্কলোড', 'টিম',
    ],
    build() {
      return {
        text: 'In the workload reporting work he corrected a calculation where filtering to one engineer still showed the whole team’s hours, added saved team and member views, and let leads include subtasks.',
        link: { href: '/experience#workload', label: 'Workload story' },
      };
    },
  },
  {
    id: 'support',
    keywords: [
      'support', 'case', 'agent', 'handoff', 'ticket', 'notes', 'টিকিট',
      'সাপোর্ট', 'এজেন্ট', 'কেস',
    ],
    build() {
      return {
        text: 'In the support handoff work he preserved internal notes as multiple append-only case history entries and moved role-based access checks to the server, so a new agent picks up the prior context.',
        link: { href: '/experience#support', label: 'Support story' },
      };
    },
  },
  {
    id: 'architecture',
    keywords: [
      'react', 'next.js', 'nextjs', 'vue', 'migrat', 'architect', 'ssr',
      'frontend', 'রিঅ্যাক্ট', 'ভিউ', 'ফ্রন্টএন্ড', 'মাইগ্রেশন', 'টেকনোলজি',
      'stack', 'technology',
    ],
    build() {
      return {
        text: 'He rebuilt the Pathao platform frontend from Vue to React and Next.js, covering the folder structure, the SSR strategy, a frontend-facing API layer and the data-fetching logic.',
        link: { href: '/experience#architecture', label: 'Architecture story' },
      };
    },
  },
];

/** Detect the language of a question. */
export function detectLanguage(text) {
  const value = String(text || '');
  if (/[ঀ-৿]/.test(value)) return 'bn';
  const banglish = /\b(kothay|porse|parbe|ki|kaj|kaaj|karen|college|degree|resume|cv|project|github|email|contact|talk|kothao|pore|shesh|shurute|koto|kobe|kon|konta)\b/i;
  if (banglish.test(value)) return 'bn';
  return 'en';
}

/** Normalise Banglish spellings that vary between writers. */
function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[?؟!।]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Find the best matching intent. Returns null when nothing matches well
 * enough, so the caller can offer two choices instead of guessing.
 */
export function matchIntent(question) {
  const normalized = normalize(question);
  if (!normalized) return null;

  const scored = [];
  for (const intent of INTENT_DEFS) {
    let score = 0;
    for (const keyword of intent.keywords) {
      const needle = normalize(keyword);
      if (!needle) continue;
      if (normalized.includes(needle)) {
        // Longer keywords are more specific, so they score higher.
        score += needle.split(' ').length * 2 + needle.length / 12;
      }
    }
    if (score > 0) scored.push({ intent, score });
  }

  if (!scored.length) return null;
  scored.sort((a, b) => b.score - a.score);
  return { best: scored[0].intent, score: scored[0].score, ranked: scored };
}

/** English answer text for an intent, ready to render. */
export function answerFor(intentId, language) {
  const intent = INTENT_DEFS.find((item) => item.id === intentId);
  if (!intent) return null;
  const answer = intent.build();
  if (language === 'bn') {
    return {
      text: BENGALI_ANSWERS[intentId] || answer.text,
      link: answer.link,
    };
  }
  return answer;
}

const BENGALI_ANSWERS = {
  role:
    'শৌনাক পাঠাও লিমিটেডে সফটওয়্যার ইঞ্জিনিয়ার II, ঢাকায় থাকেন। তিনি ২,৮০০+ ডেইলি অ্যাক্টিভ ইউজার ব্যবহার করা প্ল্যাটফর্ম লেভেলের সিস্টেমের ফ্রন্টএন্ড আর্কিটেকচারের দায়িত্ব নেন, এবং টিমের কাজ রিভিউ করেন।',
  projects:
    'তাঁর দুটি ব্যক্তিগত প্রকল্প আছে। Prizebond Checker — বড় ডেটাসেট খোঁজা ব্রাউজারের বদলে সার্ভারে ইনডেক্সড MySQL কোয়েরিতে নিয়ে এসেছে, ফলে ব্রাউজার মেমোরি ক্র্যাশ আর হয় না। Fintracker — Next.js, Express ও MySQL দিয়ে আয়-ব্যয়ের চার্ট।',
  education:
    'তিনি ইনস্টিটিউট অব সায়েন্স অ্যান্ড টেকনোলজি (ন্যাশনাল ইউনিভার্সিটি) থেকে ইলেকট্রনিক্স অ্যান্ড কমিউনিকেশন ইঞ্জিনিয়ারিং বিএসসি সম্পন্ন করেছেন, ২০২৩ সালে। আগে: Govt. Science College থেকে HSC, Motijheel Govt. Boys’ High School থেকে SSC।',
  mentorship:
    'তিনি অন্য ইঞ্জিনিয়ারদের ইমপ্লিমেন্টেশন রিভিউ করেন এবং বিল্ড ডেলিগেট করেও রিভিউয়ের দায়িত্ব রাখেন। একটি উদাহরণ: হার্ড-কোড করা অপশনগুলোর বদলে একটি mapping ব্যবহার করানো, যাতে অপশন এক জায়গায় থাকে।',
  contact:
    'সবচেয়ে দ্রুত যোগাযোগের উপায় ইমেইল: shounaksarker@gmail.com। একই পাতায় GitHub ও LinkedIn লিংক রয়েছে, আর সিভি PDF হিসেবে ডাউনলোড করা যায়।',
  cv: 'সিভি পিডিএফ হিসেবে আছে — এতে পুরো রোল হিস্ট্রি, স্কিলস ও দুটি ব্যক্তিগত প্রকল্প রয়েছে। লিংক থেকে সরাসরি খোলা যায়।',
  workload:
    'ওয়ার্কলোড রিপোর্টিংয়ে তিনি একটি গণনার ভুল ঠিক করেন — একজন ইঞ্জিনিয়ার ফিল্টার করলেও পুরো টিমের ঘণ্টা দেখা যাচ্ছিল। সাথে সেভ করা টিম ও মেম্বার ভিউ, আর সাবটাস্ক অন্তর্ভুক্ত করার সুবিধা যোগ করেন।',
  support:
    'সাপোর্ট হ্যান্ডঅফে তিনি ইন্টারনাল নোটগুলো একাধিক অ্যাপেন্ড-অনলি কেস হিস্ট্রি হিসেবে রাখেন, আর রোল-ভিত্তিক অ্যাক্সেস চেক সার্ভারে সরান — ফলে নতুন এজেন্ট আগের কনটেক্স্ট পায়।',
  architecture:
    'তিনি পাঠাও প্ল্যাটফর্ম ফ্রন্টএন্ড Vue থেকে React ও Next.js-এ রিবিল্ড করেন — ফোল্ডার স্ট্রাকচার, SSR স্ট্র্যাটেজি, ফ্রন্টএন্ড-ফেসিং API লেয়ার ও ডেটা ফেচিং লজিকসহ।',
};

/** Starter questions shown when the panel opens. */
export const STARTERS = [
  { text: 'What does Shounak do at Pathao?', lang: 'en' },
  { text: 'Show me a backend project', lang: 'en' },
  { text: 'কোথায় পড়েছে?', lang: 'bn' },
];

/** When two intents match almost equally well, offer both. */
export function chooseAmbiguous(ranked) {
  if (!ranked || ranked.length < 2) return null;
  const [first, second] = ranked;
  if (second.score >= first.score * 0.75) {
    return [first.intent, second.intent];
  }
  return null;
}
