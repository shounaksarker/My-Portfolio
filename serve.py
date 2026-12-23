#!/usr/bin/env python3
"""
serve.py — a tiny static server with a strict allowlist.

WHY THIS EXISTS
---------------
`python3 -m http.server` serves EVERY file in the directory it is pointed
at. That would make this repository's private review notes
(LOCAL_CONTENT_REVIEW.md) readable at http://localhost:5500/... — which is
exactly what must not happen.

This server instead:
  1. Serves files ONLY from the `public/` subdirectory.
  2. Serves ONLY the exact filenames listed in ALLOWED_FILES.
  3. Refuses everything else with 404, including any dotfile, any
     directory traversal, and any file that happens to sit in the
     repository root.

Nothing outside `public/` is reachable, so private notes, the CV, the
verification harness and the review files can never be fetched.

Usage:
    python3 serve.py [--port 5500] [--host 127.0.0.1]

Binds to loopback only by default.
"""

import argparse
import http.client
import http.server
import os
import socketserver
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PUBLIC_DIR = ROOT / "public"

# The only files this server will ever return.
ALLOWED_FILES = {
    "/",
    "/index.html",
    "/styles.css",
    # The two optional themes: the violet "dusk" skin and the light one.
    "/theme-dusk.css",
    "/theme-light.css",
    "/public-content.js",
    "/app.js",
    # The scenes, the page-wide motion layer, and the libraries they use.
    "/scenes.js",
    "/scenes.css",
    "/motion.css",
    "/vendor/gsap.min.js",
    "/vendor/ScrollTrigger.min.js",
    "/vendor/lenis.min.js",
    "/terminal.js",
    "/jarvis.js",
    "/favicon.ico",
    # Project cards: screenshots of the live apps, and one illustration.
    "/assets/shot-fintracker.jpg",
    "/assets/shot-prizebond.jpg",
    "/assets/project-fintracker.svg",
    "/assets/project-prizebond.svg",
    "/assets/project-eseba.svg",
    # The real certificates, shown as framed exhibits in the Museum.
    "/assets/cert-javascript.jpg",
    "/assets/cert-react.jpg",
    "/assets/cert-frontend.jpg",
    "/assets/cert-git.jpg",
    "/assets/cert-python.jpg",
    # The résumé, linked from the terminal's `cv` command and Last Call.
    "/assets/CV.pdf",
}

CONTENT_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".ico": "image/x-icon",
    ".txt": "text/plain; charset=utf-8",
    ".md": "text/markdown; charset=utf-8",
    ".pdf": "application/pdf",
}


# Jarvis's server function, when start-jarvis.sh is running.
JARVIS_PORT = int(os.environ.get("JARVIS_PORT", "5501"))
MAX_QUESTION_BYTES = 20000


class AllowlistHandler(http.server.SimpleHTTPRequestHandler):
    """Serves only allowlisted files from public/."""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(PUBLIC_DIR), **kwargs)

    def _resolve(self):
        """Map the request path to an allowlisted file, or return None."""
        # Normalise and strip the query string.
        path = self.path.split("?", 1)[0].split("#", 1)[0]

        if path == "/":
            path = "/index.html"

        # Reject anything not exactly allowlisted. This check happens
        # BEFORE touching the filesystem, so traversal never gets a chance.
        if path not in ALLOWED_FILES:
            return None

        # Resolve inside PUBLIC_DIR and confirm it did not escape.
        candidate = (PUBLIC_DIR / path.lstrip("/")).resolve()
        try:
            candidate.relative_to(PUBLIC_DIR.resolve())
        except ValueError:
            return None

        if not candidate.is_file():
            return None
        return candidate

    def do_POST(self):
        """Pass a question for Jarvis to jarvis-local.js, and nothing else."""
        length = self.headers.get("Content-Length", "")
        if self.path != "/api/ask" or not length.isdigit():
            self.send_error(404, "Not Found")
            return
        if int(length) > MAX_QUESTION_BYTES:
            self.send_error(413, "Too long")
            return
        body = self.rfile.read(int(length))
        link = http.client.HTTPConnection("127.0.0.1", JARVIS_PORT, timeout=40)
        try:
            link.request("POST", "/api/ask", body, {
                "Content-Type": "application/json",
                "Host": self.headers.get("Host", ""),
                "Origin": self.headers.get("Origin", ""),
            })
            reply = link.getresponse()
        except OSError:
            # Not running. The page answers from its own content instead.
            self.send_error(503, "Jarvis has no AI here")
            return
        self.send_response(reply.status)
        self.send_header("Content-Type", reply.getheader("Content-Type", "text/plain"))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        # Handed on piece by piece, so the answer appears as it is written.
        try:
            while True:
                part = reply.read1(4096)
                if not part:
                    break
                self.wfile.write(part)
                self.wfile.flush()
        except OSError:
            pass
        finally:
            link.close()

    def do_GET(self):
        target = self._resolve()
        if target is None:
            self.send_error(404, "Not Found")
            return

        self.send_response(200)
        self.send_header(
            "Content-Type",
            CONTENT_TYPES.get(target.suffix, "application/octet-stream"),
        )
        self.send_header("Content-Length", str(target.stat().st_size))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.end_headers()
        with target.open("rb") as handle:
            self.wfile.write(handle.read())

    def do_HEAD(self):
        target = self._resolve()
        if target is None:
            self.send_error(404, "Not Found")
            return
        self.send_response(200)
        self.send_header(
            "Content-Type",
            CONTENT_TYPES.get(target.suffix, "application/octet-stream"),
        )
        self.send_header("Content-Length", str(target.stat().st_size))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()

    def log_message(self, fmt, *args):
        sys.stderr.write(
            "%s - %s\n" % (self.address_string(), fmt % args)
        )


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=5500)
    parser.add_argument("--host", default="127.0.0.1")
    args = parser.parse_args()

    if not PUBLIC_DIR.is_dir():
        print(f"error: {PUBLIC_DIR} does not exist", file=sys.stderr)
        return 1

    # Fail fast if an allowlisted file is missing.
    missing = [
        name
        for name in ALLOWED_FILES
        if name not in ("/", "/favicon.ico") and not (PUBLIC_DIR / name.lstrip("/")).is_file()
    ]
    if missing:
        print(f"error: missing allowlisted files: {', '.join(missing)}", file=sys.stderr)
        return 1

    with Server((args.host, args.port), AllowlistHandler) as httpd:
        print(
            f"serving {PUBLIC_DIR} on http://{args.host}:{args.port} "
            f"(allowlist: {len(ALLOWED_FILES)} paths)",
            flush=True,
        )
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nstopped", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
