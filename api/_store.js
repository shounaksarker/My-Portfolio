/* =============================================================================
   api/_store.js — where Jarvis keeps counts and answers
   -----------------------------------------------------------------------------
   Vercel may run several copies of a function at once, and stops them when
   nobody is asking. Numbers held in one copy's memory are therefore neither
   shared nor kept, so on the live site they live in a small Redis database at
   Upstash, reached over plain HTTPS.

   Settings, from Upstash or from its Vercel integration:
     UPSTASH_REDIS_REST_URL    or  KV_REST_API_URL
     UPSTASH_REDIS_REST_TOKEN  or  KV_REST_API_TOKEN

   Without them, or while Upstash is not answering, this copy's memory takes
   over. The limits are then looser, but they never disappear.
   (The underscore in the name tells Vercel that this is not an endpoint.)
   ========================================================================== */
'use strict';

var memory = new Map();
var MOST = 2000;
/* After Upstash fails to answer, it is left alone for a moment. One question
 * needs it about five times, and waiting out each of them adds up. */
var REST_MS = 10 * 1000;
var restUntil = 0;

function local(command, now) {
  var name = command[0];
  var key = command[1];
  var kept = memory.get(key);
  if (kept && kept.until <= now) { memory.delete(key); kept = null; }
  if (name === 'GET') return kept ? kept.value : null;
  if (name === 'SET') {
    if (command.indexOf('NX') !== -1 && kept) return null;
    if (memory.size >= MOST) memory.delete(memory.keys().next().value);
    memory.set(key, { value: String(command[2]), until: now + command[4] * 1000 });
    return 'OK';
  }
  if (name === 'INCR' && kept) {
    kept.value = String(Number(kept.value) + 1);
    return Number(kept.value);
  }
  return name === 'INCR' ? 1 : null;
}

/* Runs a list of Redis commands and gives back a list of results. */
async function run(commands) {
  var url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  var token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (url && token && Date.now() >= restUntil) {
    try {
      var response = await fetch(url.replace(/\/$/, '') + '/pipeline', {
        method: 'POST',
        signal: AbortSignal.timeout(1500),
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify(commands)
      });
      var results = await response.json();
      if (response.ok && Array.isArray(results) && results.length === commands.length &&
          results.every(function (r) { return !r.error; })) {
        return results.map(function (r) { return r.result; });
      }
      console.error('jarvis: the store answered ' + response.status);
    } catch (e) {
      console.error('jarvis: the store did not answer');
    }
    restUntil = Date.now() + REST_MS;
  }
  var now = Date.now();
  return commands.map(function (command) { return local(command, now); });
}

/* Counts one more under `key` and returns the count. The first one starts the
 * clock, and the count is forgotten when `seconds` have passed. */
async function count(key, seconds) {
  var results = await run([['SET', key, 0, 'EX', seconds, 'NX'], ['INCR', key]]);
  /* The old count ran out between the two commands, so this one was started
   * by INCR and has no clock. It would never be forgotten. */
  if (results[0] !== 'OK' && Number(results[1]) === 1) await run([['EXPIRE', key, seconds]]);
  return Number(results[1]);
}

module.exports = { run: run, count: count, shared: function () {
  return !!((process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL) &&
    (process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN));
} };
