/* =============================================================================
   jarvis.js — Ask Shounak (Jarvis)
   -----------------------------------------------------------------------------
   Everything Jarvis knows comes from window.PUBLIC_CONTENT.jarvis.answers.
   It matches a typed or spoken question against an intent table using
   keyword sets for English, Bangla and Banglish, then answers in the
   language the question was asked in.

   NO API CALLS. NO NETWORK. NO EVAL. The intent matcher is a plain loop over
   keyword arrays — a matched keyword selects an answer string that was
   written by hand in public-content.js.

   If nothing matches, Jarvis returns the "unknown" answer. It never invents
   a fact, and it says plainly that it does not know.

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
        ['museum', 'gallery', 'exhibit', 'মিউজিয়াম', 'গ্যালারি', 'প্রদর্শনী'],
        ['certificate', 'certificates', 'সার্টিফিকেট', 'cert'],
        ['javascript', 'react basics', 'front-end', 'frontend development', 'git and github',
         'programming for everybody', 'python', 'award', 'awards', 'recognition',
         'পুরস্কার', 'স্বীকৃতি', 'কী আছে', 'কি আছে', 'ki ache', 'ki ki ache',
         'kemon', 'কেমন']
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
    'porechilo', 'korechilo', 'parbo', 'bachche', 'thakte'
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
   *  - Ties break toward the earlier intent in the table.
   */
  var GENERIC_INTENTS = { skills: true, projects: true, contact: true, who: true };

  function matchIntent(question) {
    var q = normalise(question);
    if (!q) return null;
    var quick = JC.quickIntents || {};
    for (var phrase of Object.keys(quick)) {
      if (normalise(phrase) === q) return { id: quick[phrase], score: 3 };
    }
    var best = null;
    var bestScore = 0;

    for (var i = 0; i < INTENTS.length; i++) {
      var intent = INTENTS[i];
      var score = 0;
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
            break; /* one hit per group is enough */
          }
        }
      }
      if (score > bestScore) {
        bestScore = score;
        best = intent.id;
      }
    }

    if (!best) return null;

    /* Strong match: two or more independent keyword groups agreed. */
    if (bestScore >= 2) return { id: best, score: bestScore };

    /* Weak match: a single group hit. Accept it only for a specific
     * intent, where one unambiguous keyword is enough to route. */
    if (bestScore === 1 && !GENERIC_INTENTS[best]) {
      return { id: best, score: bestScore };
    }

    return null;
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
  Voice.speak = function (text) {
    if (!Voice.enabled || !Voice.supported) return;
    try {
      global.speechSynthesis.cancel();
      var utter = new global.SpeechSynthesisUtterance(text);
      utter.lang = 'en-US';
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
    rec.lang = 'en-US';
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
    this.robot = document.getElementById('robot');
    this.lastFocused = null;
    this.greeted = false;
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
          self.input.value = text;
          self.submit();
        });
        self.suggestBox.appendChild(btn);
      })(JC.suggested[i]);
    }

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
          self.micLabel.textContent = 'Microphone not supported here';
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

    /* Escape closes */
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !self.root.hidden) {
        self.close();
      }
    });
  };

  /** Keep focus inside the dialog while it is open. */
  Jarvis.prototype.trapFocus = function (e) {
    if (this.root.hidden || e.key !== 'Tab') return;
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
    this.micLabel.textContent = isListening ? 'Listening…' : 'Start microphone';
    if (this.robot) this.robot.classList.toggle('is-listening', isListening);
  };

  Jarvis.prototype.open = function () {
    this.lastFocused = document.activeElement;
    this.root.hidden = false;
    this.askBtnExpanded(true);

    if (!this.greeted) {
      this.greeted = true;
      this.addMessage('jarvis', JC.greeting, 'en', [], false);
    }
    this.input.focus();

    var self = this;
    if (!this._keyHandler) {
      this._keyHandler = function (e) { self.trapFocus(e); };
      document.addEventListener('keydown', this._keyHandler);
    }
  };

  Jarvis.prototype.close = function () {
    this.root.hidden = true;
    this.askBtnExpanded(false);
    Voice.stopRecognition();
    Voice.stopSpeaking();
    this.setMicState('idle');
    if (this.lastFocused && this.lastFocused.focus) this.lastFocused.focus();
  };

  Jarvis.prototype.askBtnExpanded = function (state) {
    var btn = document.getElementById('askBtn');
    if (btn) btn.setAttribute('aria-expanded', state ? 'true' : 'false');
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
    body.textContent = text;
    wrap.appendChild(body);

    if (links && links.length) {
      var linkBox = document.createElement('div');
      linkBox.className = 'msg__links';
      for (var i = 0; i < links.length; i++) {
        (function (link) {
          var a = document.createElement('a');
          a.textContent = link.label;
          a.href = link.target;
          if (link.target.charAt(0) !== '#') {
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
          } else {
            a.addEventListener('click', function (e) {
              e.preventDefault();
              var t = document.querySelector(link.target);
              if (t) {
                t.scrollIntoView({ behavior: 'smooth', block: 'start' });
                self_close();
              }
            });
            function self_close() { /* the dialog stays open so the user can keep asking */ }
          }
          linkBox.appendChild(a);
        })(links[i]);
      }
      wrap.appendChild(linkBox);
    }

    if (lang && lang !== 'en' && who === 'jarvis') {
      var langEl = document.createElement('p');
      langEl.className = 'msg__lang';
      langEl.textContent = lang === 'bn' ? 'answered in Bangla' : 'answered in Banglish';
      wrap.appendChild(langEl);
    }

    this.log.appendChild(wrap);
    this.log.scrollTop = this.log.scrollHeight;

    if (speak) Voice.speak(text);
    return wrap;
  };

  /** Main entry: ask a question and render the reply. */
  Jarvis.prototype.submit = function () {
    var q = this.input.value.trim();
    if (!q) return;
    this.input.value = '';

    this.addMessage('user', q, null, [], false);

    /* A brief "thinking" beat so the robot visibly reacts. The delay is
     * short and the reply is already computed — nothing is fetched. */
    var pending = this.addMessage('jarvis', '…', null, [], false);
    pending.classList.add('msg--pending');
    if (this.robot) this.robot.classList.add('is-thinking');

    var self = this;
    var reply = answerFor(q);

    global.setTimeout(function () {
      if (self.robot) self.robot.classList.remove('is-thinking');
      if (pending.parentNode) pending.parentNode.removeChild(pending);
      self.addMessage('jarvis', reply.text, reply.lang, reply.links, Voice.enabled);
      self.heard.textContent = '';
    }, 260);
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
    _detectLanguage: detectLanguage
  };

})(window);
