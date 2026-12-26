#!/usr/bin/env python3
"""Tiny offline server for Low End Lab. Usage: python3 serve.py [port]"""
import http.server, socketserver, sys, os, webbrowser, threading

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
os.chdir(os.path.dirname(os.path.abspath(__file__)))

class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".mjs": "text/javascript"}
    def log_message(self, *args):
        pass
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

socketserver.TCPServer.allow_reuse_address = True

def open_server(port):
    # If the port is busy (e.g. the app is already running), try the next few.
    for p in range(port, port + 20):
        try:
            return socketserver.TCPServer(("127.0.0.1", p), Handler), p
        except OSError:
            print(f"Port {p} is in use, trying {p + 1}...")
    sys.exit("No free port found. Try: python3 serve.py 9000")

httpd, PORT = open_server(PORT)
with httpd:
    url = f"http://localhost:{PORT}/"
    print(f"Low End Lab running at {url}  (Ctrl+C to stop)")
    if "--no-browser" not in sys.argv:
        threading.Timer(0.6, lambda: webbrowser.open(url)).start()
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nbye!")
