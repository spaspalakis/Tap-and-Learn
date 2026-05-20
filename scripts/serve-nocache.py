#!/usr/bin/env python3
"""
Στατικός server για το φάκελο web/ με Cache-Control: no-store.
Έτσι τα κινητά δεν κρατούν παλιό lesson.json (το python -m http.server δεν βάζει anti-cache headers).
"""
from http.server import HTTPServer, SimpleHTTPRequestHandler
import os

ROOT = os.path.join(os.path.dirname(__file__), "..", "web")


class NoCacheRequestHandler(SimpleHTTPRequestHandler):
    extensions_map = {
        **getattr(SimpleHTTPRequestHandler, "extensions_map", {}),
        ".m4a": "audio/mp4",
        ".mp3": "audio/mpeg",
        ".wav": "audio/wav",
        ".ogg": "audio/ogg",
    }

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()


def main() -> None:
    os.chdir(os.path.abspath(ROOT))
    host = "0.0.0.0"
    port = 8080
    print(f"Serving {ROOT} at http://{host}:{port}/ (no-store headers on)")
    HTTPServer((host, port), NoCacheRequestHandler).serve_forever()


if __name__ == "__main__":
    main()
