/* =============================================================================
   jarvis.js — Ask Shounak (Jarvis)
   -----------------------------------------------------------------------------
   Two ways to answer:
     1. A typed question goes to /api/ask, a small function on this site's own
        server. It passes the question to an AI model together with the facts
        in public-content.js, checks the answer against them, and sends it.
     2. The suggested questions, and any question the AI cannot take, are
        answered from window.PUBLIC_CONTENT.jarvis.answers. Keyword sets for
        English, Bangla and Banglish pick an answer that was written by hand.

   So Jarvis always works: with no server, no key or no allowance left, the
   second way simply answers everything.

   NO EVAL, and no key in this file. If neither way knows, Jarvis says so.

   Voice:
     - speechSynthesis is only ever started by a user gesture (a click).
     - SpeechRecognition (mic) is opt-in behind an explicit consent checkbox
       and a clear disclosure of what the browser will do.
     - Every voice feature degrades to plain text if unsupported.
   ========================================================================== */

(function (global) {
  'use strict';

  var content = global.PUBLIC_CONTENT;
  var JC = content.jarvis;

  /* ==================================================================== */
  /* Intent table                                                         */
  /* --------------------------------------------------------------------
   * Each intent has one or more keyword groups. A group is a list of
   * synonyms; if ANY keyword in the group appears in the question, that
   * group counts as a hit. The intent with the most hit groups wins.
   * Ties break toward the earlier intent in this table.
   *
   * Keywords are deliberately lowercase and stripped of punctuation.
   * ================================================================== */

  var INTENTS = [
    {
      id: 'who',
      groups: [
        ['who is', 'who are', 'about him', 'about shounak', 'introduce', 'introduce yourself', 'who is he', 'who r u', 'who is this'],
        ['shounak', 'rajanya', 'rajanya sarker shounak', 'শৌনক', 'রাজন্য'],
        ['who', 'কে', 'পরিচয়']
      ]
    },
    {
      id: 'pathao',
      groups: [
        ['pathao', 'পাঠাও'],
        ['software engineer ii', 'software engineer 2', 'current job', 'current role', 'currently', 'present', 'সফটওয়্যার ইঞ্জিনিয়ার'],
        ['what does he do', 'what do you do', 'kaj', 'কাজ', 'কি কাজ']
      ]
    },
    {
      id: 'migration',
      groups: [
        ['migration', 'migrate', 'migrated', 'vue to react', 'vue theke react', 'react migration', 'মাইগ্রেশন'],
        ['vue', 'react', 'next.js', 'nextjs', 'ভিউ', 'রিঅ্যাক্ট'],
        ['rewrite', 'port', 'migrate', 'সরানো', 'বদলানো']
      ]
    },
    {
      id: 'ssr',
      groups: [
        ['ssr', 'server side rendering', 'server-side rendering', 'bff', 'backend for frontend', 'সার্ভার সাইড'],
        ['render', 'rendering', 'hydration', 'রেন্ডার']
      ]
    },
    {
      id: 'standards',
      groups: [
        ['standard', 'standards', 'guideline', 'guidelines', 'convention', 'conventions', 'review checklist', 'style guide', 'স্ট্যান্ডার্ড'],
        ['frontend standard', 'coding standard', 'নিয়ম']
      ]
    },
    {
      id: 'workload',
      groups: [
        ['workload', 'work load', 'load report', 'capacity', 'reporting', 'report', 'ওয়ার্কলোড', 'লোড'],
        ['usage', 'utilisation', 'utilization', 'সেভ করা', 'সাভ']
      ]
    },
    {
      id: 'handoff',
      groups: [
        ['handoff', 'hand off', 'handover', 'hand over', 'escalation', 'support', 'সাপোর্ট'],
        ['ticket', 'context', 'টিকেট', 'ইতিহাস']
      ]
    },
    {
      id: 'se1',
      groups: [
        ['software engineer i', 'software engineer 1', 'se i', 'se-i', 'se1', 'এস ই'],
        ['onboarding', 'android bridge', 'js bridge', 'gps', 'interpolation', 'bnpl', 'pathao points', 'points', 'অনবোর্ডিং', 'ব্রিজ'],
        ['driver', 'nepal', 'ড্রাইভার', 'নেপাল']
      ]
    },
    {
      id: 'ase',
      groups: [
        ['associate software engineer', 'associate engineer', 'ase', 'অ্যাসোসিয়েট'],
        ['bike', 'car ride', 'refactor', 'refactoring', 'বাইক', 'রিফ্যাক্টর']
      ]
    },
    {
      id: 'intern',
      groups: [
        ['intern', 'internship', 'ইন্টার্ন'],
        ['vuex', 'dashboard', 'intern', 'ড্যাশবোর্ড']
      ]
    },
    {
      id: 'devfirm',
      groups: [
        ['devfirm', 'ডেভফার্ম'],
        ['ecommerce', 'e-commerce', 'cart', 'admin dashboard', 'firebase', 'responsive', 'ই-কমার্স', 'কার্ট'],
        ['shop', 'shopping', 'দোকান']
      ]
    },
    {
      id: 'fintracker',
      groups: [
        ['fintracker', 'fin tracker', 'ফিনট্র্যাকার'],
        ['finance', 'income', 'expense', 'tracker', 'chart', 'আয়', 'ব্যয়', 'চার্ট']
      ]
    },
    {
      id: 'prizebond',
      groups: [
        ['prizebond', 'prize bond', 'prizebond checker', 'প্রাইজবন্ড', 'bond'],
        ['draw', 'result', 'mySQL', 'indexed', 'ফলাফল', 'ড্র']
      ]
    },
    {
      id: 'eseba',
      groups: [
        ['eseba', 'e-sheba', 'ই-শেবা', 'e sheba'],
        ['councillor', 'councilor', 'ward', 'mayor', 'certificate system', 'কাউন্সিলর', 'ওয়ার্ড'],
        ['what is eseba', 'what is e-sheba', 'eseba kivabe', 'what did he show', 'what was shown']
      ]
    },
    {
      id: 'education',
      groups: [
        ['education', 'study', 'studied', 'studies', 'university', 'college', 'degree', 'bsc', 'b.sc', 'ইনস্টিটিউট'],
        ['institute of science', 'istechno', 'iist', 'national university', 'ece', 'electronics', 'ইলেকট্রনিক্স', 'বিএসসি'],
        ['where did he study', 'where did he go', 'which university', 'which college', 'his degree', 'graduated', 'alma mater', 'পড়াশোনা', 'কোথায় পড়']
      ]
    },
    {
      id: 'skills',
      groups: [
        ['skill', 'skills', 'skillset', 'stack', 'technology', 'technologies', 'tech', 'দক্ষতা'],
        ['react', 'vue', 'node', 'express', 'mysql', 'docker', 'typescript'],
        ['what skills', 'which technologies', 'what tech', 'skill set', 'tech stack', 'কী কী', 'কি কোরে পারে', 'করতে পারে']
      ]
    },
    {
      id: 'contact',
      groups: [
        ['contact', 'email', 'mail', 'reach', 'hire', 'get in touch', 'যোগাযোগ', 'ইমেইল'],
        ['linkedin', 'github', 'recruiter', 'recruitment'],
        ['how do i contact', 'contact him', 'contact her', 'email him', 'reach him', 'reach out', 'kivabe', 'কিভাবে']
      ]
    },
    {
      id: 'projects',
      groups: [
        ['project', 'projects', 'portfolio', 'work', 'did he build', 'built', 'প্রজেক্ট'],
        ['what has he built', 'show me', 'list'],
        ['what is fintracker', 'what is prizebond', 'what is eseba', 'tell me about a project', 'ki ki banay']
      ]
    },
    {
      id: 'terminal',
      groups: [
        ['terminal', 'shell', 'command', 'commands', 'টার্মিনাল'],
        ['read only', 'allowlist', 'allow list', 'safe']
      ]
    },
    {
      id: 'readme',
      groups: [
        ['readme', 'readme.txt', 'cat', 'রিডমি'],
        ['jarvis', 'cat', 'robot', 'বিড়াল']
      ]
    },
    {
      id: 'museum',
      groups: [
        ['museum', 'gallery', 'exhibit', 'certificate', 'সার্টিফিকেট', 'মিউজিয়াম', 'গ্যালারি', 'প্রদর্শনী'],
        ['certificate', 'certificates', 'সার্টিফিকেট', 'cert'],
        ['javascript', 'react basics', 'front-end', 'frontend development', 'git and github',
         'programming for everybody', 'python', 'award', 'awards', 'recognition',
         'পুরস্কার', 'স্বীকৃতি', 'কী আছে', 'কি আছে', 'ki ache', 'ki ki ache',
         'kemon', 'কেমন']
      ]
    },
    {
      id: 'cv',
      groups: [
        ['cv', 'resume', 'résumé', 'সিভি', 'রেজুমে'],
        ['download', 'pdf']
      ]
    },
    {
      id: 'availability',
      groups: [
        ['available', 'availability', 'hiring', 'open to work', 'looking for', 'new role', 'fresher', 'প্রাপ্যতা'],
        ['when can', 'free', 'switch']
      ]
    },
    {
      id: 'thanks',
      groups: [
        ['thanks', 'thank you', 'thx', 'thanks a lot', 'ধন্যবাদ', 'shukriya']
      ]
    },
    {
      id: 'greeting',
      groups: [
        ['hello', 'hi', 'hey', 'salam', 'assalamu alaikum', 'হ্যালো', 'সালাম'],
        ['greetings', 'good morning', 'good evening']
      ]
    }
  ];

  /* ==================================================================== */
  /* Language detection                                                   */
  /* --------------------------------------------------------------------
   * We detect Bangla script characters. If present -> Bangla.
   * If absent but the text contains romanised Bengali markers -> Banglish.
   * Otherwise English.
   *
   * Banglish markers are romanised Bengali words that appear in the
   * question. This is a heuristic, not a language model, and it is
   * intentionally conservative.
   *
   * Proper nouns are deliberately NOT markers: "shounak" and "pathao" are
   * names that appear in English questions too, so counting them would
   * mislabel plain English as Banglish.
   * ================================================================== */

  var BANGLISH_MARKERS = [
    'kaj', 'korte', 'kora', 'ki', 'amar', 'amr', 'korche', 'koreche',
    'bhai', 'apni', 'tumi', 'kemon', 'bolo', 'deno', 'dano', 'chay',
    'ase', 'niyechilo', 'kore', 'korechen', 'korechilo', 'korechilen',
    'thik', 'vai', 'shesh', 'prothom', 'porer', 'tader', 'roj', 'niyom',
    'dorkar', 'shasto', 'purono', 'notun', 'ekta', 'eta', 'shei', 'sotti',
    'bhalo', 'khub', 'parbe', 'parbo', 'kivabe', 'porasona', 'poreche',
    'porechilo', 'korechilo', 'parbo', 'bachche', 'thakte',
    'tini', 'tar', 'onar', 'koren', 'korben', 'kothay', 'koto', 'theke', 'ache', 'achen',
    'pare', 'paren', 'jane', 'janen', 'kobe', 'keno', 'kon', 'niye', 'jonno', 'den', 'dao', 'bolun'
  ];

  /* Markers that only count as Banglish on their own, in a short question.
   * They are also common in English, so they need corroboration. */
  var WEAK_BANGLISH_MARKERS = ['ki', 'eta', 'ei', 'oi', 'amar', 'amr'];

  function detectLanguage(text) {
    var t = String(text || '');
    if (/[ঀ-৿]/.test(t)) return 'bn';

    var words = t.toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/);
    var hits = 0;
    var weakHits = 0;
    for (var i = 0; i < words.length; i++) {
      if (!words[i]) continue;
      if (WEAK_BANGLISH_MARKERS.indexOf(words[i]) !== -1) weakHits++;
      else if (BANGLISH_MARKERS.indexOf(words[i]) !== -1) hits++;
    }
    /* One strong marker, or two weak ones, reads as Banglish. */
    if (hits >= 1) return 'bl';
    if (weakHits >= 2) return 'bl';
    return 'en';
  }

  /* ==================================================================== */
  /* Normalisation + matching                                             */
  /* ================================================================== */

  function normalise(text) {
    return String(text || '')
      .toLowerCase()
      /* \p{M} keeps Bangla vowel signs and the nukta, which are combining
       * marks rather than letters. Dropping them would turn "মিউজিয়াম"
       * into "মউজযম", so no Bangla keyword could ever match. */
      .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Does the normalised question contain the keyword?
   *
   * Short keywords (1-3 characters) are matched on WORD boundaries so that
   * "hi" does not match inside "korechilo", and so Bangla words are not
   * matched inside a longer word. Longer keywords use plain containment,
   * which is what lets multi-word phrases like "vue to react" match.
   */
  function hasKeyword(q, keyword) {
    var k = keyword.toLowerCase();
    if (k.length > 3) return q.indexOf(k) !== -1;

    /* Escape the keyword for use in a regex character class context. */
    var escaped = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    /* Bangla and Latin boundaries: start/end of string, whitespace, or the
     * common Bangla danda / question mark. */
    var re = new RegExp('(^|[\\s\\u0980-\\u09FF.,!?;।])\\b' + escaped + '\\b');
    return re.test(q);
  }

  /**
   * Score every intent by counting how many of its keyword groups appear.
   *
   * Returns { id, score, specific } for the best match, or null.
   *
   * Matching rules:
   *  - Two or more group hits is a strong match and always wins.
   *  - A single group hit can still answer the question, but only when the
   *    intent is not generic. Generic intents (skills, projects, contact)
   *    require two hits, because a lone "project" or "skill" word is too
   *    weak a signal to route on its own.
   *  - Between those two, a topic named outright ("devfirm", "ssr") wins,
   *    then the common ways of asking (COMMON_QUESTIONS).
   *  - Ties break toward the earlier intent in the table.
   */
  /* The ordinary ways people ask the basic questions, in the three languages.
   * Keyword groups need two hits, and "what does Shounak do at Pathao" gives
   * only one, so the plainest questions used to be the ones that failed.
   * Read top to bottom: how long and where he studied come before what he
   * does, because those questions mention Pathao and work too. */
  var COMMON_QUESTIONS = [
    ['experience', /\b(how long|how many years|since when|years of|experience|work history|career|when did (he|shounak) (join|start)|kotodin|koto (din|bochor)|kobe theke|obhiggota|ovigota)\b|অভিজ্ঞতা|কত (দিন|বছর)|কতদিন|কবে (থেকে|জয়েন|যোগ)|ক্যারিয়ার/],
    ['education', /\b(stud(y|ied|ies)|graduat\w*|degree|universit\w*|college|school|porasona|porashona|porashuna|poreche|porechen)\b|পড়াশোনা|পড়ালেখা|পড়েছ|ডিগ্রি|ইউনিভার্সিটি|বিশ্ববিদ্যালয়/],
    ['availability', /\b(available|notice period|(open|looking) (to|for) (a |new )*(work|jobs?|roles?|opportunit\w*))\b/],
    ['contact', /\b(contact|e ?mail|linkedin|github|hire (him|shounak)|(reach|message|call) (him|shounak|out)|phone|jogajog)\b|যোগাযোগ|ইমেইল|মেইল|লিংকডইন|গিটহাব|ফোন/],
    ['projects', /\b(projects?|side projects?|(has|did|have) (he|shounak) (built|build|made|make)|ki (ki )?(banaise|baniyeche|banieche))\b|প্রজেক্ট|প্রোজেক্ট|বানিয়েছ/],
    ['skills', /\b(skills?|tech stack|stack|technolog\w*|good (at|with)|how good|(does|can|is) (he|shounak) (know|use|code|work with|familiar)|ki (ki )?pare|jane)\b|দক্ষতা|স্কিল|পারে|পারেন|জানে|জানেন/],
    ['pathao', /\b((what|where) (does|do|is) (he|shounak|rajanya)( currently| now)? (do|does|work|doing|working)\w*|(his|shounaks?|shounak s) (current |present )?(job|role|position|title|work|company|employer)|(current|present) (job|role|position|company|employer)|(who|which company) does (he|shounak) work for|(ki|kothay) (kaj|job|chakri)|ki (kore|koren|korche|korchen)|pathao)\b|কী কর(ে|েন|ছে|ছেন)|কি কর(ে|েন|ছে|ছেন)|কাজ|চাকরি|পাঠাও/],
    ['who', /\b(who (is|s) (he|shounak|rajanya|this)|about (him|shounak|rajanya)|introduce|(shounak|rajanya|se) ke)\b|^(শৌনক|সে|তিনি|রাজন্য)( সরকার)? কে$|(শৌনক|তার|তাঁর)( সম্পর্কে| পরিচয়)/]
  ];

  /* These topics are only settled by their name once the common questions have
   * had their turn: "hi, where does he work" is not a greeting, and "ase" is
   * a job title in English but "is" in Banglish. */
  var YIELDING_INTENTS = { pathao: true, greeting: true, thanks: true, ase: true };

  var GENERIC_INTENTS = { skills: true, projects: true, contact: true, who: true };

  function matchIntent(question) {
    var q = normalise(question);
    if (!q) return null;
    var quick = JC.quickIntents || {};
    /* "Hello Jarvis" is a hello, not a question about the cat. */
    var toHim = q.replace(/\bjarvis\b|জার্ভিস/g, '').trim();
    for (var phrase of Object.keys(quick)) {
      if (normalise(phrase) === q || normalise(phrase) === toHim) return { id: quick[phrase], score: 3, words: [q] };
    }
    var best = null;
    var bestScore = 0;
    var bestWords = [];
    var named = null;      /* a specific topic, called by its own name */
    var single = null;     /* a specific topic, from one weaker word */

    for (var i = 0; i < INTENTS.length; i++) {
      var intent = INTENTS[i];
      var score = 0;
      var words = [];
      for (var g = 0; g < intent.groups.length; g++) {
        var group = intent.groups[g];
        for (var k = 0; k < group.length; k++) {
          /* Word-boundary aware containment: short keywords match whole
           * words only ("hi" must not match inside "korechilo"), while
           * longer phrases match as substrings ("vue to react").
           * The regex is built from the fixed keyword list, never from
           * user input, so nothing the user types is ever evaluated. */
          if (hasKeyword(q, group[k])) {
            score++;
            words.push(group[k]);
            break; /* one hit per group is enough */
          }
        }
      }
      if (score && !GENERIC_INTENTS[intent.id]) {
        var hit = { id: intent.id, score: score, words: words };
        var byName = intent.groups[0].indexOf(words[0]) !== -1;
        /* "react" or "python" alone says nothing about the migration or the
         * certificates, so those two need their own name. */
        if (!single && (byName || (intent.id !== 'migration' && intent.id !== 'museum'))) single = hit;
        if (!named && byName && !YIELDING_INTENTS[intent.id]) named = hit;
      }
      if (score > bestScore) {
        bestScore = score;
        best = intent.id;
        bestWords = words;
      }
    }

    /* Strong match: two or more independent keyword groups agreed. Pathao is
     * the exception, since "how long has he worked at Pathao" fits it too. */
    if (bestScore >= 2 && best !== 'pathao') {
      return { id: best, score: bestScore, words: bestWords };
    }
    if (named) return named;

    for (var c = 0; c < COMMON_QUESTIONS.length; c++) {
      var asked = q.match(COMMON_QUESTIONS[c][1]);
      if (asked) return { id: COMMON_QUESTIONS[c][0], score: 1, words: [asked[0].trim()] };
    }
    return single;
  }

  /* ==================================================================== */
  /* Answer selection                                                     */
  /* ================================================================== */

  /**
   * Produce the reply for a question.
   * @returns {{ text, lang, links, intent, known }}
   */
  function answerFor(question) {
    var lang = detectLanguage(question);
    var matched = matchIntent(question);

    if (!matched) {
      var unknown = JC.unknown;
      return {
        text: unknown[lang] || unknown.en,
        lang: lang,
        links: [],
        intent: null,
        known: false
      };
    }

    var entry = JC.answers[matched.id];
    if (!entry) {
      var fallback = JC.unknown;
      return {
        text: fallback[lang] || fallback.en,
        lang: lang,
        links: [],
        intent: null,
        known: false
      };
    }

    return {
      text: entry[lang] || entry.en,
      lang: lang,
      links: entry.links || [],
      intent: matched.id,
      words: matched.words,
      known: true
    };
  }

  /* ==================================================================== */
  /* Voice                                                                */
  /* ================================================================== */

  var Voice = {
    supported: ('speechSynthesis' in global),
    recognitionSupported: (!!(global.SpeechRecognition || global.webkitSpeechRecognition)),
    enabled: false,
    speaking: false,
    _recognition: null,
    _recording: false
  };

  /** Speak only ever happens from a user gesture. */
  Voice.speak = function (text, lang) {
    if (!Voice.enabled || !Voice.supported) return;
    try {
      global.speechSynthesis.cancel();
      var utter = new global.SpeechSynthesisUtterance(text);
      /* An English voice cannot read Bangla letters. */
      utter.lang = lang === 'bn' ? 'bn-BD' : 'en-US';
      utter.rate = 1.02;
      utter.pitch = 1;
      global.speechSynthesis.speak(utter);
    } catch (err) {
      /* Speech failed. The text is already on screen, so this is harmless. */
    }
  };

  Voice.stopSpeaking = function () {
    if (Voice.supported) {
      try { global.speechSynthesis.cancel(); } catch (err) { /* ignore */ }
    }
  };

  /** Start dictation. The transcript is placed in the text field for the
   *  user to review and send — Jarvis never submits on its own. */
  Voice.startRecognition = function (onText, onState) {
    if (!Voice.recognitionSupported) return false;

    var Ctor = global.SpeechRecognition || global.webkitSpeechRecognition;
    var rec = new Ctor();
    rec.lang = /^bn/i.test(global.navigator.language || '') ? 'bn-BD' : 'en-US';
    rec.interimResults = true;
    rec.continuous = false;

    rec.onresult = function (event) {
      var transcript = '';
      for (var i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
      }
      onText(transcript, event.results[event.results.length - 1].isFinal);
    };

    rec.onerror = function (event) {
      Voice._recording = false;
      if (onState) onState('error', event.error);
    };

    rec.onend = function () {
      Voice._recording = false;
      if (onState) onState('end');
    };

    try {
      rec.start();
    } catch (err) {
      return false;
    }

    Voice._recognition = rec;
    Voice._recording = true;
    return true;
  };

  Voice.stopRecognition = function () {
    if (Voice._recognition) {
      try { Voice._recognition.stop(); } catch (err) { /* ignore */ }
    }
    Voice._recording = false;
  };

  /* ==================================================================== */
  /* AI                                                                   */
  /* ================================================================== */

  /* The same number as MAX_QUESTION in api/ask.js. */
  var LONGEST = 1500;

  /* Off for a minute after a failure, then tried again. A page opened
   * straight from disk has no server to ask. */
  var AI = {
    on: 'fetch' in global && /^http/.test(global.location.protocol),
    rest: function () {
      AI.on = false;
      global.setTimeout(function () { AI.on = true; }, 60 * 1000);
    }
  };

  /* ==================================================================== */
  /* UI controller                                                        */
  /* ================================================================== */

  function Jarvis() {
    this.root = document.getElementById('ask');
    this.log = document.getElementById('askLog');
    this.form = document.getElementById('askForm');
    this.input = document.getElementById('askInput');
    this.suggestBox = document.getElementById('askSuggest');
    this.micBtn = document.getElementById('askMic');
    this.micLabel = document.getElementById('askMicLabel');
    this.speakBtn = document.getElementById('askSpeak');
    this.heard = document.getElementById('askHeard');
    this.voiceBar = document.getElementById('askVoiceBar');
    this.consent = document.getElementById('askConsent');
    this.privacyToggle = document.getElementById('askPrivacyToggle');
    this.privacyPanel = document.getElementById('askPrivacyPanel');
    this.closeBtn = document.getElementById('askClose');
    this.panel = this.root.querySelector('.ask__panel');
    this.minLight = document.getElementById('askLightMin');
    this.maxLight = document.getElementById('askLightMax');
    this.robot = document.getElementById('robot');
    this.lastFocused = null;
    this.greeted = false;
    this.busy = false;
    this.earlier = [];
  }

  Jarvis.prototype.init = function () {
    var self = this;

    /* Suggested questions */
    for (var i = 0; i < JC.suggested.length; i++) {
      (function (text) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = text;
        btn.addEventListener('click', function () {
          /* While an answer is on its way, the box may hold the next one. */
          if (self.busy) return;
          self.input.value = text;
          self.submit();
        });
        self.suggestBox.appendChild(btn);
      })(JC.suggested[i]);
    }

    /* A visitor should know where a typed question goes before typing it. */
    document.getElementById('askFormHint').textContent = JC.ai.notice;

    /* Privacy / disclosure copy */
    document.getElementById('askPrivacyBody').textContent = JC.voiceDisclosure.body;
    document.getElementById('askPrivacyFoot').textContent =
      JC.voiceDisclosure.privacy + ' ' + JC.voiceDisclosure.fallback;

    /* The disclosure is a toggle: click to open, click again to close. It
     * starts closed so the panel does not take up the whole dialog. */
    this.setPrivacyOpen(false);
    this.privacyToggle.addEventListener('click', function () {
      self.setPrivacyOpen(self.privacyToggle.getAttribute('aria-expanded') !== 'true');
    });

    /* Consent checkbox unlocks the voice bar */
    this.consent.addEventListener('change', function () {
      if (self.consent.checked) {
        self.voiceBar.hidden = false;
        self.speakBtn.disabled = !Voice.supported;
        if (!Voice.supported) {
          self.speakBtn.title = 'Spoken replies are not available in this browser.';
        }
        if (!Voice.recognitionSupported) {
          self.micBtn.disabled = true;
          self.micBtn.title =
            'This browser does not expose the Web Speech recognition API. ' +
            'Type your question instead — the answer is identical.';
        }
        self.setMicState('idle');
      } else {
        self.voiceBar.hidden = true;
        Voice.stopRecognition();
        Voice.stopSpeaking();
        self.setMicState('idle');
        self.speakBtn.setAttribute('aria-pressed', 'false');
        Voice.enabled = false;
      }
    });

    /* Microphone */
    this.micBtn.addEventListener('click', function () {
      if (Voice._recording) {
        Voice.stopRecognition();
        self.setMicState('idle');
        return;
      }
      var ok = Voice.startRecognition(
        function (text, isFinal) {
          self.input.value = text;
          self.heard.textContent = text;
          if (isFinal) self.setMicState('idle');
        },
        function (state, detail) {
          if (state === 'error') {
            self.setMicState('idle');
            self.heard.textContent =
              detail === 'not-allowed'
                ? 'Microphone permission was declined. You can type instead.'
                : 'Microphone stopped. You can type instead.';
          } else if (state === 'end') {
            self.setMicState('idle');
          }
        }
      );
      if (!ok) {
        self.heard.textContent = 'Microphone could not start. You can type instead.';
        self.setMicState('idle');
      } else {
        self.setMicState('listening');
      }
    });

    /* Spoken replies */
    this.speakBtn.addEventListener('click', function () {
      Voice.enabled = !Voice.enabled;
      self.speakBtn.setAttribute('aria-pressed', Voice.enabled ? 'true' : 'false');
      if (!Voice.enabled) Voice.stopSpeaking();
    });

    /* Submit */
    this.form.addEventListener('submit', function (e) {
      e.preventDefault();
      self.submit();
    });

    /* Close */
    this.closeBtn.addEventListener('click', function () { self.close(); });
    var backdrop = this.root.querySelector('[data-close-ask]');
    if (backdrop) backdrop.addEventListener('click', function () { self.close(); });

    /* The three lights work as they do on a Mac window. */
    document.getElementById('askLightClose').addEventListener('click', function () { self.close(); });
    this.minLight.addEventListener('click', function () {
      self.setSize(self.isMinimized() ? 'normal' : 'min');
    });
    this.maxLight.addEventListener('click', function () {
      self.setSize(self.isMinimized() || self.root.classList.contains('is-max') ? 'normal' : 'max');
    });
    /* Minimized, the whole bar is the way back. The buttons on it keep their
     * own jobs. */
    this.root.querySelector('.ask__head').addEventListener('click', function (e) {
      if (self.isMinimized() && !e.target.closest('button')) self.setSize('normal');
    });

    /* Escape closes */
    document.addEventListener('keydown', function (e) {
      /* While a Bangla or Japanese keyboard is composing a word, Escape
       * belongs to the keyboard. */
      if (e.key === 'Escape' && !e.isComposing && !self.root.hidden && !self.isMinimized()) {
        self.close();
      }
    });
  };

  /** Keep focus inside the dialog while it is open. */
  Jarvis.prototype.trapFocus = function (e) {
    if (this.root.hidden || this.isMinimized() || e.key !== 'Tab') return;
    var focusables = this.root.querySelectorAll(
      'button, input, [href], textarea, [tabindex]:not([tabindex="-1"])'
    );
    if (!focusables.length) return;
    var first = focusables[0];
    var last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  /** Open or close the voice disclosure, animating the panel. */
  Jarvis.prototype.setPrivacyOpen = function (open) {
    var toggle = this.privacyToggle;
    var panel = this.privacyPanel;
    if (!toggle || !panel) return;

    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');

    if (open) {
      /* Remove hidden first so the height transition has something to
       * animate, then let the class drive it open. */
      panel.hidden = false;
      /* Force a reflow so the browser registers the starting height. */
      void panel.offsetHeight;
      panel.classList.add('is-open');
    } else {
      panel.classList.remove('is-open');
      /* Wait for the collapse to finish before hiding, so it does not
       * disappear abruptly. */
      global.setTimeout(function () {
        if (toggle.getAttribute('aria-expanded') !== 'true') panel.hidden = true;
      }, 260);
    }
  };

  Jarvis.prototype.setMicState = function (state) {
    var isListening = state === 'listening';
    this.micBtn.setAttribute('aria-pressed', isListening ? 'true' : 'false');
    this.micLabel.textContent = isListening ? 'Listening…'
      : Voice.recognitionSupported ? 'Start microphone' : 'Microphone not supported here';
    if (this.robot) this.robot.classList.toggle('is-listening', isListening);
  };

  Jarvis.prototype.isMinimized = function () {
    return this.root.classList.contains('is-min');
  };

  /* While the window is up, the page behind it stays where it is. Minimized,
   * Jarvis is only a bar in the corner and the page is free again. */
  Jarvis.prototype.holdPage = function () {
    var on = !this.root.hidden && !this.isMinimized();
    var body = document.body;
    if (on === body.classList.contains('is-held')) return;
    /* Hiding the scrollbar would widen the page by its width. */
    var bar = global.innerWidth - document.documentElement.clientWidth;
    body.style.paddingRight = on && bar > 0 ? bar + 'px' : '';
    body.classList.toggle('is-held', on);
    if (global.Scenes) global.Scenes.hold(on);
    document.dispatchEvent(new CustomEvent('jarvis:front', { detail: on }));
  };

  /** 'normal', 'min' (a bar in the corner) or 'max' (the whole screen). */
  Jarvis.prototype.setSize = function (size) {
    var min = size === 'min';
    var max = size === 'max';
    var before = this.panel.getBoundingClientRect();
    this.root.classList.toggle('is-min', min);
    this.root.classList.toggle('is-max', max);
    this.root.setAttribute('aria-modal', min ? 'false' : 'true');
    this.minLight.setAttribute('aria-label', min ? 'Restore Jarvis' : 'Minimize Jarvis');
    this.maxLight.setAttribute('aria-label', min || max ? 'Restore Jarvis' : 'Enlarge Jarvis');
    this.holdPage();
    if (!min) {
      this.log.scrollTop = this.log.scrollHeight;
      if (!this.root.hidden) this.takeFocus();
    }

    /* The window travels from the place and width it had. */
    var after = this.panel.getBoundingClientRect();
    if (!before.width || !after.width || !this.panel.animate ||
        global.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.panel.animate([
      { transformOrigin: '0 0', opacity: .5,
        transform: 'translate(' + (before.left - after.left) + 'px,' + (before.top - after.top) + 'px) ' +
          'scale(' + before.width / after.width + ')' },
      { transformOrigin: '0 0', opacity: 1, transform: 'none' }
    ], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' });
  };

  /* On a touch screen the box would bring up the keyboard, over half of the
   * conversation, before the visitor has decided to type. */
  Jarvis.prototype.takeFocus = function () {
    var box = global.matchMedia('(hover: hover)').matches ? this.input : this.panel;
    box.focus({ preventScroll: true });
  };

  Jarvis.prototype.open = function () {
    if (!this.root.hidden) {
      if (this.isMinimized()) {
        this.lastFocused = document.activeElement;
        this.setSize('normal');
      }
      this.takeFocus();
      return;
    }
    this.lastFocused = document.activeElement;
    this.root.hidden = false;
    this.holdPage();
    this.askBtnExpanded(true);

    if (!this.greeted) {
      this.greeted = true;
      this.addMessage('jarvis', JC.greeting, 'en', [], false);
    }
    this.takeFocus();

    var self = this;
    if (!this._keyHandler) {
      this._keyHandler = function (e) { self.trapFocus(e); };
      document.addEventListener('keydown', this._keyHandler);
    }
  };

  Jarvis.prototype.close = function () {
    this.root.hidden = true;
    this.setSize('normal');
    this.askBtnExpanded(false);
    Voice.stopRecognition();
    Voice.stopSpeaking();
    this.setMicState('idle');
    if (this.lastFocused && this.lastFocused.focus) this.lastFocused.focus({ preventScroll: true });
  };

  Jarvis.prototype.askBtnExpanded = function (state) {
    var btn = document.getElementById('askBtn');
    if (btn) btn.setAttribute('aria-expanded', state ? 'true' : 'false');
  };

  /** The links under an answer. A link into the page minimizes the window, so
   *  the section can be seen and the conversation is one click away. */
  Jarvis.prototype.linkBox = function (links) {
    var self = this;
    var box = document.createElement('div');
    box.className = 'msg__links';
    links.forEach(function (link) {
      var a = document.createElement('a');
      a.textContent = link.label;
      a.href = link.target;
      if (link.target.charAt(0) !== '#') {
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
      } else {
        a.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          self.setSize('min');
          global.App.visit(link.target);
        });
      }
      box.appendChild(a);
    });
    return box;
  };

  /** Append a message bubble. */
  Jarvis.prototype.addMessage = function (who, text, lang, links, speak) {
    var wrap = document.createElement('div');
    wrap.className = 'msg msg--' + who;

    var whoEl = document.createElement('p');
    whoEl.className = 'msg__who';
    whoEl.textContent = who === 'user' ? 'you' : 'jarvis';
    wrap.appendChild(whoEl);

    var body = document.createElement('p');
    body.className = 'msg__body';
    /* A screen reader would spell Bangla out letter by letter in English. */
    if (/[\u0980-\u09FF]/.test(text)) body.lang = 'bn';
    if (who === 'jarvis') {
      /* Written out word by word. The whole answer is in the document at
       * once and only its paint is delayed, by a second at the most. */
      var parts = text.split(/(\s+)/);
      var pace = Math.min(28, 1000 / parts.length);
      for (var w = 0; w < parts.length; w++) {
        if (!/\S/.test(parts[w])) {
          body.appendChild(document.createTextNode(parts[w]));
          continue;
        }
        var word = document.createElement('span');
        word.className = 'msg__word';
        word.style.animationDelay = Math.round(w * pace) + 'ms';
        word.textContent = parts[w];
        body.appendChild(word);
      }
    } else {
      body.textContent = text;
    }
    wrap.appendChild(body);

    if (links && links.length) wrap.appendChild(this.linkBox(links));

    if (lang && lang !== 'en' && who === 'jarvis') {
      var langEl = document.createElement('p');
      langEl.className = 'msg__lang';
      langEl.textContent = lang === 'bn' ? 'answered in Bangla' : 'answered in Banglish';
      wrap.appendChild(langEl);
    }

    this.log.appendChild(wrap);
    this.log.scrollTop = this.log.scrollHeight;

    /* An answer can arrive after the window was closed. */
    if (speak && !this.root.hidden) Voice.speak(text, lang);
    return wrap;
  };

  /* How the answer was made, folded away under it. An assistant that shows
   * its working is easier to trust, and a reader should be able to tell an
   * AI's sentence from one written by hand. */
  Jarvis.prototype.addTrace = function (message, reply) {
    var names = { en: 'English', bn: 'Bangla', bl: 'Banglish' };
    var box = document.createElement('details');
    box.className = 'msg__trace';
    var title = document.createElement('summary');
    title.textContent = reply.ai ? 'Where this answer came from' : 'How I chose this answer';
    box.appendChild(title);
    var list = document.createElement('dl');
    var rows = reply.ai ? [
      ['Written by', reply.kept ? 'an AI model, when this was asked before' : 'an AI model, just now'],
      ['It was given', 'the facts on this page and your question'],
      ['Language', names[reply.lang]],
      ['Check it', 'AI can be wrong. The page itself is the record.']
    ] : [
      ['Language', names[reply.lang]],
      ['Words I matched', reply.offTopic ? 'none about him' : reply.known ? reply.words.join(', ') : 'none I was sure about'],
      ['Topic', reply.intent || 'unknown'],
      ['Source', reply.offTopic ? 'a fixed reply' : reply.known
        ? 'an answer written by hand, with no AI model involved'
        : 'I say so when I do not know']
    ];
    rows.forEach(function (row) {
      var line = document.createElement('div');
      var dt = document.createElement('dt');
      var dd = document.createElement('dd');
      dt.textContent = row[0];
      dd.textContent = row[1];
      line.appendChild(dt);
      line.appendChild(dd);
      list.appendChild(line);
    });
    box.appendChild(list);
    message.appendChild(box);
    box.addEventListener('toggle', function () {
      if (box.open) box.scrollIntoView({ block: 'nearest' });
    });
    this.log.scrollTop = this.log.scrollHeight;
  };

  /** Main entry: ask a question and render the reply. */
  Jarvis.prototype.submit = function () {
    var q = this.input.value.trim();
    if (!q || this.busy) return;
    /* Cutting a long text short would lose the question at its end, so the
     * visitor keeps the text and is told. */
    if (q.length > LONGEST) {
      this.addMessage('jarvis', JC.ai.tooLong[detectLanguage(q)], null, [], false);
      return;
    }
    this.input.value = '';
    this.busy = true;

    this.addMessage('user', q, null, [], false);

    /* A "thinking" beat so the robot visibly reacts. */
    var pending = this.addMessage('jarvis', '…', null, [], false);
    pending.classList.add('msg--pending');
    if (this.robot) this.robot.classList.add('is-thinking');

    /* The suggested questions already have a careful answer, and a hello or a
     * thank you needs no AI, so these are answered at once and cost nothing. */
    var topic = matchIntent(q);
    var small = topic && (topic.id === 'greeting' || topic.id === 'thanks');
    if (!AI.on || small || JC.suggested.indexOf(q) !== -1) {
      var self = this;
      global.setTimeout(function () { self.answerByHand(q, pending); }, 260);
      return;
    }
    this.answerWithAI(q, pending);
  };

  Jarvis.prototype.settle = function (pending) {
    this.busy = false;
    if (this.robot) this.robot.classList.remove('is-thinking');
    if (pending.parentNode) pending.parentNode.removeChild(pending);
    this.heard.textContent = '';
  };

  /* "And why?" needs the question before it. */
  Jarvis.prototype.remember = function (question) {
    this.earlier = this.earlier.concat(question.slice(0, 300)).slice(-3);
  };

  Jarvis.prototype.answerByHand = function (q, pending, note) {
    var reply = answerFor(q);
    this.settle(pending);
    if (note) this.addMessage('jarvis', note, null, [], false);
    var message = this.addMessage('jarvis', reply.text, reply.lang, reply.links, Voice.enabled);
    this.addTrace(message, reply);
    this.remember(q);
  };

  /* The whole answer arrives at once, because the server checks it against
   * the facts before it lets it go. When there is none, the answer written by
   * hand takes over. */
  Jarvis.prototype.answerWithAI = function (q, pending) {
    var self = this;
    var lang = detectLanguage(q);
    var status = 0;

    global.fetch('/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: q, earlier: self.earlier })
    }).then(function (response) {
      status = response.status;
      return response.json();
    }).then(function (reply) {
      if (reply.offTopic) {
        self.settle(pending);
        var note = self.addMessage('jarvis', JC.ai.offTopic[lang], lang, [], Voice.enabled);
        self.addTrace(note, { lang: lang, intent: 'not about Shounak', words: [], offTopic: true });
        return;
      }
      if (status !== 200 || !reply.answer) {
        /* 422 is one answer held back; 429 is this visitor's limit. Anything
         * else means there is no AI here, or its allowance is spent. Asking
         * again with every question would only make the visitor wait, so it
         * rests a minute. */
        if (status !== 422 && status !== 429 && status !== 400) AI.rest();
        self.answerByHand(q, pending, status !== 429 ? '' :
          (reply.error === 'paused' ? JC.ai.paused : JC.ai.limit)[lang]);
        return;
      }
      /* The same keywords that pick a written answer also know which section
       * the question is about, so the reader still gets a way there. */
      var topic = matchIntent(q);
      var entry = topic && JC.answers[topic.id];
      self.settle(pending);
      var message = self.addMessage('jarvis', reply.answer, lang, (entry && entry.links) || [], Voice.enabled);
      self.addTrace(message, { ai: true, kept: reply.kept, lang: lang });
      self.remember(q);
    }).catch(function () {
      if (!self.busy) return;
      AI.rest();
      self.answerByHand(q, pending, '');
    });
  };

  /** Called by the terminal's `ask` command. */
  Jarvis.prototype.ask = function (question) {
    this.open();
    if (question) {
      this.input.value = question;
      this.submit();
    }
  };

  /* ==================================================================== */
  /* Public API                                                           */
  /* ================================================================== */

  global.Jarvis = {
    instance: null,
    init: function () {
      var j = new Jarvis();
      j.init();
      this.instance = j;
      return j;
    },
    ask: function (question) {
      if (!this.instance) this.init();
      this.instance.ask(question);
    },
    open: function () {
      if (!this.instance) this.init();
      this.instance.open();
    },
    close: function () {
      if (this.instance) this.instance.close();
    },
    /* Exposed for testing/debugging in the console. */
    _answerFor: answerFor,
    _matchIntent: matchIntent,
    _detectLanguage: detectLanguage,
    _ai: AI
  };

})(window);
