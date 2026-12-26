#!/usr/bin/env python3
"""Test server: like serve.py plus /__delay/<ms> (holds the page 'loading' so a
headless screenshot is taken after async smoke steps finish)."""
import http.server, socketserver, sys, os, time

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8766
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
GIF = bytes.fromhex('47494638396101000100800000000000ffffff21f90401000000002c00000000010001000002024401003b')

class H(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript'}
    def log_message(self, *a): pass
    def do_GET(self):
        if self.path.startswith('/__delay/'):
            time.sleep(int(self.path.split('/')[2]) / 1000)
            self.send_response(200); self.send_header('Content-Type', 'image/gif'); self.end_headers(); self.wfile.write(GIF); return
        super().do_GET()
    def do_POST(self):
        if self.path == '/__result':
            body = self.rfile.read(int(self.headers.get('Content-Length', 0)))
            os.makedirs('.shots', exist_ok=True)
            open('.shots/smoke-result.txt', 'wb').write(body)
            self.send_response(204); self.end_headers(); return
        self.send_response(404); self.end_headers()
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store'); super().end_headers()

class T(socketserver.ThreadingMixIn, socketserver.TCPServer):
    allow_reuse_address = True; daemon_threads = True
T(('127.0.0.1', PORT), H).serve_forever()
