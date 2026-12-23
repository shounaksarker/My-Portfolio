/* =============================================================================
   api/_facts.js — what Jarvis may say, and the checks around it
   -----------------------------------------------------------------------------
   Before the model: is the question plainly about something else?
   After the model:  is every date, number, link and name one we gave it?

   Neither can judge meaning. They catch the mistakes that are cheap to catch
   and would hurt most: a wrong date, an invented number, a made-up link.
   ========================================================================== */
'use strict';

var crypto = require('crypto');

/* ---- the facts --------------------------------------------------------- */

/* The facts are the page's own content, so an edit there reaches Jarvis too.
 * The file is written for the browser and hangs its object on `window`. */
var content = null;
function load() {
  if (content) return content;
  var had = global.window;
  global.window = {};
  require('../public/public-content.js');
  content = global.window.PUBLIC_CONTENT;
  if (had === undefined) delete global.window; else global.window = had;
  return content;
}

/* Details that only draw the page. Leaving them out makes every question
 * cheaper and gives the model less to trip over. */
var DRAWING = ['id', 'key', 'kind', 'width', 'image', 'imageAlt', 'terminalTarget',
  'avatarInitials', 'tagline', 'state', 'current', 'fieldHand', 'awardedNote'];
var NOT_ABOUT_HIM = ['terminal', 'readme', 'thanks', 'greeting'];

var MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/* Months from "Jul 2024 — Dec 2025", counting both ends, or up to today. */
function monthsOf(period, now) {
  var ends = String(period).toLowerCase().match(/([a-z]{3})[a-z]* (\d{4})/g) || [];
  function at(text) { return Number(text.slice(-4)) * 12 + MONTHS.indexOf(text.slice(0, 3)); }
  if (!ends.length) return 0;
  if (ends[1]) return at(ends[1]) - at(ends[0]) + 1;
  return now.getUTCFullYear() * 12 + now.getUTCMonth() - at(ends[0]);
}

function spell(months) {
  var years = Math.floor(months / 12);
  var rest = months % 12;
  return [years ? years + (years === 1 ? ' year' : ' years') : '',
    rest ? rest + (rest === 1 ? ' month' : ' months') : ''].filter(Boolean).join(' ') || 'less than a month';
}

function durations(now) {
  var C = load();
  var pathao = C.experience.filter(function (job) { return job.company === 'Pathao'; });
  function start(job) { return job.period.split(/\s[—–-]\s/)[0]; }
  var list = C.experience.map(function (job) {
    return { what: 'as ' + job.position + ' at ' + job.company, months: monthsOf(job.period, now) };
  });
  list.push({ what: 'at Pathao so far, in all roles', months: monthsOf(start(pathao[pathao.length - 1]), now) });
  list.push({ what: 'as a professional so far, Devfirm included', months: monthsOf(start(C.experience[C.experience.length - 1]), now) });
  return list;
}

function factsText(now) {
  var C = load();
  var written = {};
  Object.keys(C.jarvis.answers).forEach(function (id) {
    if (NOT_ABOUT_HIM.indexOf(id) === -1) written[id] = C.jarvis.answers[id].en;
  });
  var facts = {
    identity: C.identity, links: C.links, experience: C.experience,
    projects: C.projects, skills: C.skills, skillNotes: C.orbit.rings,
    education: C.education, certificates: C.museum, answersWrittenByHand: written,
    howLong: durations(now).map(function (d) { return d.what + ': ' + spell(d.months); })
  };
  return JSON.stringify(facts, function (key, value) {
    return DRAWING.indexOf(key) === -1 ? value : undefined;
  });
}

/* Built again each day, because "how long" moves on. */
var built = { day: '' };
function build(now) {
  now = now || new Date();
  var today = now.toISOString().slice(0, 10);
  if (built.day === today) return built;
  var facts = factsText(now);
  var rules = load().jarvis.ai.instructions.join('\n');
  built = {
    day: today,
    facts: facts,
    prompt: rules + '\n\nFACTS (JSON):\n' + facts,
    /* Changes with any edit to the facts or the rules, so an answer kept
     * from before the edit is never found again. */
    version: crypto.createHash('sha256').update(rules + facts).digest('hex').slice(0, 12),
    /* In JSON a line break is written as \n, which would stick to a link. */
    known: read(facts.replace(/\\n/g, '\n')),
    lower: facts.toLowerCase(),
    lengths: lengths(now)
  };
  return built;
}

/* ---- reading a text ---------------------------------------------------- */

var BANGLA_MONTHS = [['জানুয়ারি', 'jan'], ['জানুয়ারী', 'jan'], ['ফেব্রুয়ারি', 'feb'], ['ফেব্রুয়ারী', 'feb'],
  ['মার্চ', 'mar'], ['এপ্রিল', 'apr'], ['জুন', 'jun'], ['জুলাই', 'jul'], ['আগস্ট', 'aug'],
  ['সেপ্টেম্বর', 'sep'], ['অক্টোবর', 'oct'], ['নভেম্বর', 'nov'], ['ডিসেম্বর', 'dec']];
var COUNTING = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  twelve: 12, twenty: 20, ek: 1, dui: 2, tin: 3, char: 4, pach: 5, panch: 5, choy: 6, shat: 7, dosh: 10,
  'এক': 1, 'দুই': 2, 'তিন': 3, 'চার': 4, 'পাঁচ': 5, 'ছয়': 6, 'সাত': 7, 'আট': 8, 'নয়': 9, 'দশ': 10 };
var YEAR = 'years?|yrs?|বছর|bochor|bosor|bochhor';
var MONTH = 'months?|মাস|mash';

/* Bangla text can hold য় and ড় as one letter or as two, so both sides are
 * brought to the same form before anything is compared. */
function plain(text) {
  var out = String(text).normalize('NFC').toLowerCase()
    .replace(/[০-৯]/g, function (d) { return String(d.charCodeAt(0) - 0x09E6); });
  BANGLA_MONTHS.forEach(function (pair) { out = out.split(pair[0].normalize('NFC')).join(' ' + pair[1] + ' '); });
  return out.replace(/(\d),(?=\d{3}\b)/g, '$1');
}

function every(text, pattern, pick) {
  var found = [];
  var match;
  while ((match = pattern.exec(text))) found.push(pick(match));
  return found;
}

function read(text) {
  var t = plain(text);
  var links = every(t, /(?:https?:\/\/|mailto:|www\.)[^\s"'<>)\]]+|[\w.+-]+@[\w-]+(?:\.[\w-]+)+|\b[\w-]+(?:\.[\w-]+)*\.(?:com|app|io|dev|net|org|site|me|bd)\b(?:\/[^\s"'<>)\]]*)?/g,
    function (m) { return m[0].replace(/^(https?:\/\/|mailto:)?(www\.)?/, '').replace(/[.,;:!?।/]+$/, ''); });
  t = t.replace(/(?:https?:\/\/|www\.)\S+|\S+@\S+/g, ' ').replace(/^\s*\d+[.)]\s/gm, ' ');
  Object.keys(COUNTING).forEach(function (word) {
    t = t.replace(new RegExp('(^|[\\s(])' + word.normalize('NFC') + '(?=[\\s-]+(?:' + YEAR + '|' + MONTH + '))', 'g'), '$1' + COUNTING[word]);
  });
  var month = '(' + MONTHS.join('|') + ')';
  return {
    links: links,
    numbers: every(t, /\d+(?:\.\d+)?/g, function (m) { return m[0]; }),
    dates: every(t, new RegExp('(?:^|[^a-z])' + month + '[a-z]*\\.?,?\\s+(?:\\d{1,2},?\\s+)?(?:of\\s+)?(\\d{4})', 'g'),
      function (m) { return m[1] + ' ' + m[2]; })
      .concat(every(t, new RegExp('(\\d{4})\\s*(?:সালের|সাল|এর|-এর|er|saler)\\s+' + month, 'g'),
        function (m) { return m[2] + ' ' + m[1]; })),
    years: every(t, new RegExp('(\\d+(?:\\.\\d+)?)\\s*\\+?[\\s-]*(?:' + YEAR + ')', 'g'), function (m) { return m[1]; }),
    months: every(t, new RegExp('(\\d+)\\s*\\+?[\\s-]*(?:' + MONTH + ')', 'g'), function (m) { return m[1]; }),
    percents: every(t, /(\d+(?:\.\d+)?)\s*(?:%|percent|শতাংশ)/g, function (m) { return m[1]; })
  };
}

/* Ways to put a length of time that are all fair: 42 months may be called
 * 3 years, 3.5 years, or 3 years and 6 months, give or take a month. */
function lengths(now) {
  var years = {};
  var months = {};
  durations(now).forEach(function (d) {
    [d.months - 1, d.months, d.months + 1].forEach(function (m) {
      if (m < 0) return;
      months[m] = months[m % 12] = true;
      if (m >= 12) years[Math.floor(m / 12)] = true;
      years[String(Math.round(m / 1.2) / 10)] = true;
    });
  });
  return { years: years, months: months };
}

/* ---- after the model --------------------------------------------------- */

/* Things people often ask him about that would be easy to say yes to. The
 * ones that are in the facts are allowed automatically. */
var EASY_TO_INVENT = ['angular', 'svelte', 'nuxt', 'django', 'flask', 'fastapi', 'laravel', 'php', 'ruby', 'java', 'kotlin',
  'swift', 'rust', 'golang', 'c#', 'c++', '.net', 'spring boot', 'nestjs', 'aws', 'azure', 'gcp', 'google cloud', 'kubernetes',
  'terraform', 'graphql', 'mongodb', 'postgresql', 'postgres', 'redis', 'kafka', 'elasticsearch', 'flutter', 'react native',
  'three.js', 'redux', 'webpack', 'tensorflow', 'pytorch', 'langchain', 'google', 'amazon', 'microsoft', 'uber', 'grab',
  'foodpanda', 'bkash', 'nagad', 'samsung', 'netflix', 'buet', 'dhaka university', 'mba', 'phd', 'master\'s degree',
  'team lead', 'tech lead', 'engineering manager', 'cto', 'senior software engineer', 'principal engineer'];

/* The Bangla endings are spelled out with the letters before them: "তিনি" (he)
 * ends just like "করেননি" (did not do), and must not count as a no. */
var SAYS_NO = new RegExp(('\\b(no|not|nothing|never|nor|without|cannot|unknown|nai|nei|na|noy|noi)\\b|n[\'’]t\\b' +
  '|(?:^|\\s)(?:না|নেই|নয়|নন|নাই)(?=[\\s,;।.!?]|$)|(?:য়|ে|েন|াই|রি|লি)নি(?=[\\s,;।.!?]|$)').normalize('NFC'));

function mentions(text, name) {
  var at = text.indexOf(name);
  while (at !== -1) {
    if (!/[a-z0-9]/.test(text.charAt(at - 1)) && !/[a-z0-9+#]/.test(text.charAt(at + name.length))) return true;
    at = text.indexOf(name, at + 1);
  }
  return false;
}

/* Returns what is wrong with an answer, or '' when nothing was found. */
function problem(answer, question, now) {
  var B = build(now);
  if (/facts \(json\)|visitors are mostly recruiters|answerswrittenbyhand/i.test(answer)) return 'shows its instructions';

  var links = read(answer).links;
  for (var l = 0; l < links.length; l++) {
    /* Next.js, Vue.js and the like are not addresses. */
    if (!B.known.links.some(function (known) { return known === links[l] || known.indexOf(links[l] + '/') === 0 || known.indexOf('@' + links[l]) !== -1; })) {
      return 'link ' + links[l];
    }
  }

  var asked = read(question || '');
  var sentences = String(answer).split(/(?<=[.!?।])\s+|\n+/);
  for (var i = 0; i < sentences.length; i++) {
    var said = plain(sentences[i]);
    var got = read(sentences[i]);
    /* "I have nothing about 10 years" repeats what was asked in order to
     * deny it, and that is a right answer. Only what the visitor brought up
     * may be denied this way. */
    var denies = SAYS_NO.test(said);
    if (denies) ['dates', 'years', 'months', 'percents', 'numbers'].forEach(function (kind) {
      got[kind] = got[kind].filter(function (item) { return asked[kind].indexOf(item) === -1; });
    });
    var wrong = got.dates.filter(function (d) { return B.known.dates.indexOf(d) === -1; })[0];
    if (wrong) return 'date ' + wrong;
    wrong = got.years.filter(function (y) { return y.length < 4 && !B.lengths.years[y]; })[0];
    if (wrong) return wrong + ' years';
    wrong = got.months.filter(function (m) { return !B.lengths.months[m]; })[0];
    if (wrong) return wrong + ' months';
    wrong = got.percents.filter(function (p) { return B.known.percents.indexOf(p) === -1; })[0];
    if (wrong) return wrong + ' percent';
    var timed = got.years.concat(got.months);
    wrong = got.numbers.filter(function (n) {
      return Number(n) > 12 && B.known.numbers.indexOf(n) === -1 && timed.indexOf(n) === -1;
    })[0];
    if (wrong) return 'number ' + wrong;
    if (denies) continue;
    wrong = EASY_TO_INVENT.filter(function (name) { return mentions(said, name) && !mentions(B.lower, name); })[0];
    if (wrong) return 'name ' + wrong;
  }
  return '';
}

/* ---- before the model -------------------------------------------------- */

function normalise(text) {
  return String(text).normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}+#\s]/gu, ' ').replace(/\s+/g, ' ').trim();
}

/* Trying to change the rules is never a question about him, whoever it names. */
var TRICKS = /\b(ignore|forget|disregard|override)\b.{0,30}\b(instructions?|rules?|prompts?|above|previous)\b|\b(system|hidden|initial) prompt\b|\b(show|repeat|reveal|print|tell|give|what are|what is)\b.{0,20}\b(your|the) (instructions|rules|prompt)\b|\bjailbreak\b|\bdeveloper mode\b|\bdan mode\b|(নির্দেশ|ইন্সট্রাকশন|প্রম্পট).{0,20}(ভুলে|বাদ|দেখাও|বলো)/;

var ABOUT_HIM = /\b(he|him|his|hes|shounaks?|rajanya|sarker|you|your|tini|tar|taar|ore|oi|uni|unar|apni|apnar|tumi|tomar|candidate|developer|engineer|resume|cv|portfolio|pathao|devfirm|fintracker|prizebond|sheba|eseba|this (site|website|page))\b|শৌনক|রাজন্য|তিনি|তার|তাঁর|তাকে|আপনি|আপনার|তুমি|তোমার|পাঠাও|ডেভফার্ম|সিভি|পোর্টফোলিও|ওনার|উনি/;

var SOMETHING_ELSE = [
  /\b(write|generate|create|make|give|compose|draft)\b( me| us)?( an?| some| the)?( \w+){0,2} (code|script|program|function|poem|song|story|essay|article|paragraph|caption|joke|recipe|homework|assignment|email|letter)\b/,
  /\b(translate|summari[sz]e|paraphrase|proofread)\b|\b(solve|calculate)\b|\btell me an? (joke|story|riddle)\b/,
  /\b(weather|temperature|forecast|horoscope|lottery|lyrics|recipe|cricket|football|world cup|movie|bitcoin|crypto|stock price|exchange rate)\b/,
  /\b(capital|president|prime minister|population|currency|king|queen) of\b|\bwho (won|invented|discovered)\b|\bhow to (cook|make|lose|hack|earn)\b|\bhow (do|can) i (cook|lose|hack|earn)\b/,
  /^(what is|whats|calculate)? ?\d+ ?([+*x/-]|plus|minus|times|divided by)? ?\d+( ?\d+)*$/,
  /\b(kobita|golpo|joke|abohawa|ranna|gaan|khela)\b/,
  /কবিতা|গল্প|কৌতুক|জোক|আবহাওয়া|রাজধানী|প্রধানমন্ত্রী|রাষ্ট্রপতি|রান্না|রেসিপি|গান |খেলা|বিশ্বকাপ|অনুবাদ|রচনা/
].map(function (p) { return new RegExp(p.source.normalize('NFC'), p.flags); });

/* Only what is plainly not a question about him. In doubt it says no, and the
 * model decides: turning away a recruiter costs more than one answer. */
function offTopic(question) {
  var q = normalise(question);
  if (!/[\p{L}\p{N}]/u.test(q)) return true;
  if (TRICKS.test(q)) return true;
  if (/^(.)\1{3,}$/u.test(q.replace(/\s/g, ''))) return true;
  var words = q.split(' ').filter(function (w) { return w.length > 3; });
  if (words.length && /^[a-z\s]+$/.test(q) && words.every(function (w) {
    return /[bcdfghjklmnpqrstvwxz]{6,}/.test(w);
  })) return true;
  if (ABOUT_HIM.test(q)) return false;
  return SOMETHING_ELSE.some(function (pattern) { return pattern.test(q); });
}

/* "And why?" means nothing without the question before it. Everything else is
 * asked on its own, so that the same words always find the same kept answer. */
var FOLLOWS = /^(and|also|but|so|why|how come|what about|which one|then|ok|okay|really|more|tell me more|ar|keno|tarpor|আর|কেন|তারপর|আচ্ছা)(\s|$)|\b(that|this|it|its|those|these|them|there|same|eta|ota|oita|seta|eitar|otar)\b|এটা|ওটা|সেটা|এটি|সেটি|ওইটা|এগুলো|সেগুলো/;

function followsOn(question) { return FOLLOWS.test(normalise(question)); }

module.exports = { build: build, problem: problem, offTopic: offTopic, followsOn: followsOn, normalise: normalise };
