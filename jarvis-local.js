/* Runs api/ask.js on this machine, the way Vercel runs it on the live site.
 * Started by start-jarvis.sh. serve.py passes /api/ask on to it. */
'use strict';
var http = require('http');
var ask = require('./api/ask.js');
var port = Number(process.env.JARVIS_PORT || 5501);
http.createServer(function (req, res) {
  if (req.url !== '/api/ask') { res.statusCode = 404; return res.end(); }
  ask(req, res);
}).listen(port, '127.0.0.1', function () {
  console.log('Jarvis is ready. Ask at http://localhost:5500/ and press Ctrl+C here to stop.');
});
