"""Quiet dev server for tests: python tools/devserver.py [port]

Serves the SpaceFox folder with caching switched off, so a test page always runs the code on disk,
and forces ?mute=1 onto every page it serves: the game then never opens an audio device, so a test
can not make sound whatever it clicks. A page asked for with ?silent=1 is let through instead: there the
whole sound engine runs, at zero volume, which is how the music player is tested. Close the tab and stop the server when the test is done.
"""
import http.server, os, re, sys
from urllib.parse import urlsplit, parse_qs

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)
    def do_GET(self):
        u = urlsplit(self.path)
        page = u.path == '/' or u.path.endswith('.html')
        q = parse_qs(u.query)
        if page and q.get('mute') != ['1'] and q.get('silent') != ['1']:
            q = (u.query + '&' if u.query else '') + 'mute=1'
            self.send_response(302); self.send_header('Location', u.path + '?' + q); self.end_headers(); return
        r = re.match(r'bytes=(\d+)-(\d*)$', self.headers.get('Range', '')); fn = self.translate_path(self.path)
        if r and os.path.isfile(fn):                            # part of a file, as GitHub Pages does: music needs it to jump
            n = os.path.getsize(fn); a = int(r[1]); b = min(int(r[2] or n - 1), n - 1)
            if a > b: self.send_error(416); return
            self.send_response(206); self.send_header('Content-Type', self.guess_type(fn)); self.send_header('Accept-Ranges', 'bytes')
            self.send_header('Content-Range', f'bytes {a}-{b}/{n}'); self.send_header('Content-Length', str(b - a + 1)); self.end_headers()
            with open(fn, 'rb') as f:
                f.seek(a); left = b - a + 1
                try:
                    while left > 0 and (d := f.read(min(65536, left))): self.wfile.write(d); left -= len(d)
                except ConnectionError: pass                    # the page stopped listening
            return
        super().do_GET()
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, max-age=0')
        super().end_headers()
    def log_message(self, *a):
        pass

if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8193
    http.server.ThreadingHTTPServer(('127.0.0.1', port), Handler).serve_forever()
