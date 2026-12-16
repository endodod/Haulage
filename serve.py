"""Plays Haulage at http://localhost:8765 (point 124). Windows: double-click start.bat.

The address never changes, so the browser keeps the same saves after every update.
Files are sent with no-store, so a reload always gets the current version.
"""
import http.server
import os
import sys
import urllib.request
import webbrowser

PORT = 8765
URL = f'http://localhost:{PORT}/'


class Handler(http.server.SimpleHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'  # keep connections open: one per file can run the computer out of sockets
    timeout = 60

    def do_GET(self):
        # 127.0.0.1 is a different address to the browser, with its own saves: send it to localhost
        if self.headers.get('Host', '').startswith('127.0.0.1'):
            self.send_response(302)
            self.send_header('Location', URL.rstrip('/') + '/' + self.path.lstrip('/'))
            self.send_header('Content-Length', '0')
            self.end_headers()
        else:
            super().do_GET()

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def log_message(self, *args):
        pass


class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128
    daemon_threads = True
    allow_reuse_address = os.name != 'nt'  # on Windows this would let two servers share the port


def already_running():
    try:
        with urllib.request.urlopen(URL, timeout=3) as r:
            return b'Little Haulage' in r.read()
    except OSError:
        return False


def main():
    folder = os.path.dirname(os.path.abspath(__file__))
    show = '--no-browser' not in sys.argv
    try:
        server = Server(('127.0.0.1', PORT), lambda *a: Handler(*a, directory=folder))
    except OSError:
        if not already_running():
            sys.exit(f'Port {PORT} is used by another program. Close it and start again '
                     '(another port would not have your saves).')
        print(f'Haulage is already running at {URL}')
        if show:
            webbrowser.open(URL)
        return
    print(f'Haulage is running at {URL}\nServing {folder}\nKeep this window open while you play.', flush=True)
    if show:
        webbrowser.open(URL)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == '__main__':
    main()
