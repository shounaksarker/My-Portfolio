/* =============================================================================
   api/ask.js — the small server behind Jarvis
   -----------------------------------------------------------------------------
   Vercel runs this file when the page posts a question to /api/ask. It exists
   for one reason: the API key must never reach the browser.

   In:   POST { question, history: [{ role: 'user' | 'assistant', content }] }
   Out:  the answer as plain text, streamed as it is written.
         Any other status means "no AI answer", and the page then uses the
         answers written by hand in public-content.js.

   Settings (environment variables):
     TOKENHARBOR_API_KEY   required. Without it this always answers 503.
     JARVIS_MODEL          optional, a model id covered by the pass.
   ========================================================================== */
'use strict';

var BASE = process.env.JARVIS_API_BASE || 'https://tokenharbor.ai/v1';
var MODEL = process.env.JARVIS_MODEL || 'deepseek-v4-flash';

var MAX_QUESTION = 500;     /* characters */
var MAX_HISTORY = 6;        /* earlier messages sent along, for follow-ups */
var MAX_TOKENS = 900;
var WAIT_MS = 20000;        /* silence longer than this counts as no answer */

/* One visitor may ask this many questions in an hour, and everyone together
 * this many in a day. The counts live in memory, so each copy of the function
 * Vercel starts keeps its own. They stop a visitor who holds the button
 * down; the hard limit on money is the spend cap set on the key itself. */
var PER_VISITOR = 20;
var VISITOR_WINDOW = 60 * 60 * 1000;
var PER_DAY = 400;
var DAY = 24 * 60 * 60 * 1000;
var visitors = new Map();
var day = { start: 0, count: 0 };

function allowed(ip, now) {
  if (now - day.start > DAY) day = { start: now, count: 0 };
  visitors.forEach(function (times, key) {
    if (now - times[times.length - 1] > VISITOR_WINDOW) visitors.delete(key);
  });
  var recent = (visitors.get(ip) || []).filter(function (t) { return now - t < VISITOR_WINDOW; });
  if (recent.length >= PER_VISITOR || day.count >= PER_DAY) return false;
  recent.push(now);
  visitors.set(ip, recent);
  day.count += 1;
  return true;
}

/* The facts are the page's own content, so an edit there reaches Jarvis too.
 * The file is written for the browser and hangs its object on `window`. */
var prompt = null;
function systemPrompt() {
  if (prompt) return prompt;
  var had = global.window;
  global.window = {};
  require('../public/public-content.js');
  var C = global.window.PUBLIC_CONTENT;
  if (had === undefined) delete global.window; else global.window = had;

  var written = {};
  Object.keys(C.jarvis.answers).forEach(function (id) { written[id] = C.jarvis.answers[id].en; });
  var facts = {
    identity: C.identity, links: C.links, experience: C.experience,
    projects: C.projects, skills: C.skills, skillNotes: C.keyboard,
    education: C.education, certificates: C.museum, answersWrittenByHand: written
  };
  prompt = C.jarvis.ai.instructions.join('\n') + '\n\nFACTS (JSON):\n' + JSON.stringify(facts);
  return prompt;
}

function readBody(req) {
  /* Vercel has already parsed the body; a plain Node server has not. */
  if (req.body !== undefined) {
    return Promise.resolve(typeof req.body === 'string' ? JSON.parse(req.body) : req.body);
  }
  return new Promise(function (resolve, reject) {
    var text = '';
    req.setEncoding('utf8');
    req.on('data', function (part) {
      text += part;
      if (text.length > 20000) { reject(new Error('too large')); req.destroy(); }
    });
    req.on('end', function () { try { resolve(JSON.parse(text)); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}

function refuse(res, status, reason) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify({ error: reason }));
}

/* Only this site's own pages may ask. A script can fake the header, so this
 * keeps other websites out and leaves the rest to the limits above. */
function sameSite(req) {
  var origin = req.headers.origin;
  if (!origin) return false;
  try {
    return new URL(origin).host === (req.headers['x-forwarded-host'] || req.headers.host);
  } catch (e) { return false; }
}

module.exports = async function ask(req, res) {
  if (req.method !== 'POST') return refuse(res, 405, 'post only');
  if (!process.env.TOKENHARBOR_API_KEY) return refuse(res, 503, 'not set up');
  if (!sameSite(req)) return refuse(res, 403, 'other site');

  var body;
  try { body = await readBody(req); } catch (e) { return refuse(res, 400, 'bad request'); }
  var question = body && typeof body.question === 'string' ? body.question.trim() : '';
  if (!question || question.length > MAX_QUESTION) return refuse(res, 400, 'bad question');

  var history = (Array.isArray(body.history) ? body.history : []).filter(function (m) {
    return m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string';
  }).slice(-MAX_HISTORY).map(function (m) {
    return { role: m.role, content: m.content.slice(0, 1200) };
  });

  var ip = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] ||
    (req.socket && req.socket.remoteAddress) || 'unknown').split(',')[0].trim();
  if (!allowed(ip, Date.now())) return refuse(res, 429, 'too many questions');

  var stop = new AbortController();
  var timer = setTimeout(function () { stop.abort(); }, WAIT_MS);
  res.on('close', function () { stop.abort(); });

  var started = false;
  try {
    var upstream = await fetch(BASE + '/chat/completions', {
      method: 'POST',
      signal: stop.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + process.env.TOKENHARBOR_API_KEY
      },
      body: JSON.stringify({
        model: MODEL, stream: true, max_tokens: MAX_TOKENS, temperature: 0.3,
        messages: [{ role: 'system', content: systemPrompt() }]
          .concat(history, [{ role: 'user', content: question }])
      })
    });
    if (!upstream.ok) {
      /* The status is enough to tell a spent allowance from a wrong key. The
       * question itself is never logged. */
      console.error('jarvis: the model service answered ' + upstream.status);
      return refuse(res, 503, 'no answer');
    }

    var decoder = new TextDecoder();
    var pending = '';
    for await (var chunk of upstream.body) {
      clearTimeout(timer);
      timer = setTimeout(function () { stop.abort(); }, WAIT_MS);
      pending += decoder.decode(chunk, { stream: true });
      var lines = pending.split('\n');
      pending = lines.pop();
      for (var i = 0; i < lines.length; i++) {
        var line = lines[i].trim();
        if (line.indexOf('data:') !== 0 || line === 'data: [DONE]') continue;
        var part;
        try { part = JSON.parse(line.slice(5)); } catch (e) { continue; }
        /* Only `content` is passed on. Some models also send their private
         * reasoning in a field of its own, and that stays here. */
        var text = part.choices && part.choices[0] && part.choices[0].delta &&
          part.choices[0].delta.content;
        if (!text) continue;
        if (!started) {
          started = true;
          res.statusCode = 200;
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.setHeader('X-Content-Type-Options', 'nosniff');
        }
        res.write(text);
      }
    }
    if (!started) return refuse(res, 503, 'empty answer');
    res.end();
  } catch (e) {
    if (started) return res.end();
    if (!res.writableEnded && !res.destroyed) refuse(res, 503, 'no answer');
  } finally {
    clearTimeout(timer);
  }
};

module.exports.systemPrompt = systemPrompt;
