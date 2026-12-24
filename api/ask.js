/* =============================================================================
   api/ask.js — the small server behind Jarvis
   -----------------------------------------------------------------------------
   Vercel runs this file when the page posts a question to /api/ask. It exists
   so that the API key never reaches the browser, and so that nobody can spend
   the allowance behind it on anything but questions about Shounak.

   In:   POST { question, earlier: ['the questions asked before it'] }
   Out:  { answer, kept }    kept: true when it cost nothing
         { offTopic: true }  not about Shounak
         { error }           no AI answer. The page then uses the answers
                             written by hand in public-content.js.

   A question goes through these steps, the cheapest first:
     1. from this site, and well formed
     2. plainly about something else?      no model
     3. answered before, or refused?       no model
     4. within the visitor's and the day's limits
     5. the model
     6. every date, number, link and name checked against the facts

   Settings (environment variables):
     TOKENHARBOR_API_KEY   required. Without it this always answers 503.
     JARVIS_MODEL          optional, a model id covered by the pass.
     UPSTASH_REDIS_REST_*  the shared store, see _store.js.
   ========================================================================== */
'use strict';

var crypto = require('crypto');
var facts = require('./_facts.js');
var store = require('./_store.js');

var BASE = process.env.JARVIS_API_BASE || 'https://tokenharbor.ai/v1';
var DEFAULT_MODEL = 'deepseek-v4-flash';

var MAX_QUESTION = 1500;    /* characters: room for a pasted job description */
var MAX_BODY = 8000;
var MAX_TOKENS = 700;
var WAIT_MS = 20000;

var HOUR = 60 * 60;         /* seconds, as the store counts */
var DAY = 24 * HOUR;
var PER_HOUR = 10;          /* AI answers for one visitor */
var PER_DAY = 20;
var EVERYONE = 150;         /* AI answers for all visitors in a day */
var STRIKES = 3;            /* off-topic questions the model had to read, before an hour without AI */
var KEEP = 7 * DAY;         /* how long an answer is kept */
var PER_MINUTE = 30;        /* requests of any kind, to spare the store */

/* A script that fires without pause is stopped here, before the store is
 * asked anything. Memory is enough: such a burst lands on one copy. */
var recent = new Map();
function tooFast(who, now) {
  var minute = Math.floor(now / 60000);
  var seen = recent.get(who);
  if (!seen || seen.minute !== minute) {
    if (recent.size > 5000) recent.clear();
    recent.set(who, seen = { minute: minute, count: 0 });
  }
  seen.count += 1;
  return seen.count > PER_MINUTE;
}

/* The address itself is never stored. What is stored cannot be turned back
 * into it without the key. A home or phone gets a whole block of IPv6
 * addresses, so the block counts as one visitor. */
function visitor(req) {
  var ip = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] ||
    (req.socket && req.socket.remoteAddress) || 'unknown').split(',')[0].trim().toLowerCase();
  if (ip.indexOf(':') !== -1 && ip.indexOf('.') === -1) {
    var sides = ip.split('::');
    var head = sides[0] ? sides[0].split(':') : [];
    var tail = sides[1] ? sides[1].split(':') : [];
    while (sides.length > 1 && head.length + tail.length < 8) head.push('0');
    ip = head.concat(tail).slice(0, 4).map(function (part) { return part.replace(/^0+(?=.)/, ''); }).join(':');
  } else {
    ip = ip.replace(/^::ffff:/, '');
  }
  return crypto.createHmac('sha256', process.env.TOKENHARBOR_API_KEY).update(ip).digest('hex').slice(0, 20);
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
      if (text.length <= MAX_BODY) text += part;
    });
    req.on('end', function () {
      try {
        if (text.length > MAX_BODY) throw new Error('too large');
        resolve(JSON.parse(text));
      } catch (e) { reject(e); }
    });
    req.on('error', reject);
  });
}

function send(res, status, body) {
  if (res.writableEnded || res.destroyed) return;
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(body));
}

/* Only this site's own pages may ask. A script can fake these headers, so
 * this keeps other websites out and leaves the rest to the limits. */
function sameSite(req) {
  var from = req.headers['sec-fetch-site'];
  if (from && from !== 'same-origin') return false;
  if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) return false;
  try {
    return new URL(req.headers.origin).host === (req.headers['x-forwarded-host'] || req.headers.host);
  } catch (e) { return false; }
}

/* Asks the model. Returns its text, '' when there is nothing whole to show,
 * or throws. */
async function askModel(model, question, before) {
  var asked = before.length
    ? 'Earlier questions from the same visitor, only to understand this one:\n' +
      before.map(function (q) { return '- ' + q; }).join('\n') + '\n\nThe question now:\n' + question
    : question;
  /* Said right beside the question, because Banglish otherwise tends to be
   * answered in Bangla letters, whatever the rules above it say. */
  if (!/[\u0980-\u09FF]/.test(question)) asked += '\n\n(Answer in Latin letters only.)';
  var response = await fetch(BASE + '/chat/completions', {
    method: 'POST',
    signal: AbortSignal.timeout(WAIT_MS),
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + process.env.TOKENHARBOR_API_KEY
    },
    body: JSON.stringify({
      model: model, max_tokens: MAX_TOKENS, temperature: 0,
      messages: [{ role: 'system', content: facts.build().prompt }, { role: 'user', content: asked }]
    })
  });
  /* The status is enough to tell a spent allowance from a wrong key. */
  if (!response.ok) throw new Error('the model service answered ' + response.status);
  var reply = await response.json();
  var choice = reply.choices && reply.choices[0];
  /* Only `content` is used. Some models also send their private reasoning in
   * a field of its own, and that stays here. */
  var text = choice && choice.message && typeof choice.message.content === 'string' ? choice.message.content.trim() : '';
  /* The caller treats both as an answer that cannot be shown. */
  return choice && choice.finish_reason === 'length' ? '' : text;
}

/* One more question about something else that had to be paid for. Enough of
 * them, and this visitor gets the hand-written answers only, for an hour.
 * What step 2 turns away costs nothing, and it can be mistaken, so it does
 * not count. */
async function strike(who) {
  if (await store.count('jarvis:strikes:' + who, HOUR) >= STRIKES) {
    await store.run([['SET', 'jarvis:paused:' + who, 1, 'EX', HOUR]]);
  }
}

module.exports = async function ask(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'post only' });
  if (!process.env.TOKENHARBOR_API_KEY) return send(res, 503, { error: 'not set up' });
  if (!sameSite(req)) return send(res, 403, { error: 'other site' });

  var who = visitor(req);
  if (tooFast(who, Date.now())) return send(res, 429, { error: 'limit' });

  var body;
  try { body = await readBody(req); } catch (e) { return send(res, 400, { error: 'bad request' }); }
  var question = body && typeof body.question === 'string' ? body.question.trim() : '';
  if (!question || question.length > MAX_QUESTION) return send(res, 400, { error: 'bad question' });

  try {
    var past = Array.isArray(body.earlier) ? body.earlier.slice(-6) : [];
    if (facts.offTopic(question, past.length > 0)) return send(res, 200, { offTopic: true });

    /* Only the visitor's own earlier questions are used. The answers the page
     * remembers are not, because anyone could send an answer Jarvis never
     * gave and have him carry on from it. */
    var same = facts.normalise(question);
    var before = !facts.followsOn(question) ? [] : past
      .filter(function (q) { return typeof q === 'string' && q.trim(); })
      .map(function (q) { return q.trim().slice(0, 300); })
      .filter(function (q) { return facts.normalise(q) !== same && !facts.offTopic(q); })
      .slice(-2);

    var model = process.env.JARVIS_MODEL || DEFAULT_MODEL;
    var key = 'jarvis:answer:' + crypto.createHash('sha256')
      .update(JSON.stringify([facts.build().version, model, same, before.map(facts.normalise)])).digest('hex').slice(0, 40);
    var found = await store.run([['GET', key], ['GET', 'jarvis:paused:' + who]]);
    if (found[0] === '[OFFTOPIC]') return send(res, 200, { offTopic: true });
    if (found[0] === '[UNSURE]') return send(res, 422, { error: 'unsure' });
    if (found[0]) return send(res, 200, { answer: found[0], kept: true });
    if (found[1]) return send(res, 429, { error: 'paused' });

    /* The visitor's own limits come first, so that one person who keeps
     * asking cannot use up the day for everyone else. */
    if (await store.count('jarvis:hour:' + who, HOUR) > PER_HOUR ||
        await store.count('jarvis:day:' + who, DAY) > PER_DAY ||
        await store.count('jarvis:everyone', DAY) > EVERYONE) return send(res, 429, { error: 'limit' });

    var answer = await askModel(model, question, before);
    if (answer.indexOf('[OFFTOPIC]') !== -1) {
      await store.run([['SET', key, '[OFFTOPIC]', 'EX', KEEP]]);
      await strike(who);
      return send(res, 200, { offTopic: true });
    }
    var wrong = answer ? facts.problem(answer, question) : 'unfinished';
    if (wrong) {
      /* Only the kind is logged: the detail can be a visitor's own words,
       * said back by the model. The question is remembered as one the model
       * cannot answer, or everybody who asks it again would be paid for. */
      console.error('jarvis: an answer was held back (' + wrong.split(' ')[0] + ')');
      await store.run([['SET', key, '[UNSURE]', 'EX', answer ? DAY : HOUR]]);
      return send(res, 422, { error: 'unsure' });
    }
    await store.run([['SET', key, answer, 'EX', KEEP]]);
    return send(res, 200, { answer: answer, kept: false });
  } catch (e) {
    console.error('jarvis: ' + e.message);
    return send(res, 503, { error: 'no answer' });
  }
};

/* For verify.js. */
module.exports.facts = facts;
module.exports.store = store;
