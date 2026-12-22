"""Quiet dev server for tests: python tools/devserver.py [port]

Serves the SpaceFox folder with caching switched off, so a test page always runs the code on disk,
and forces ?mute=1 onto every page it serves: the game then never opens an audio device, so a test
can not make sound whatever it clicks. Close the tab and stop the server when the test is done.
"""
import http.server, os, sys
from urllib.parse import urlsplit, parse_qs

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)
    def do_GET(self):
        u = urlsplit(self.path)
        page = u.path == '/' or u.path.endswith('.html')
        if page and parse_qs(u.query).get('mute') != ['1']:
            q = (u.query + '&' if u.query else '') + 'mute=1'
            self.send_response(302); self.send_header('Location', u.path + '?' + q); self.end_headers(); return
        super().do_GET()
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, max-age=0')
        super().end_headers()
    def log_message(self, *a):
        pass

if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8193
    http.server.ThreadingHTTPServer(('127.0.0.1', port), Handler).serve_forever()
