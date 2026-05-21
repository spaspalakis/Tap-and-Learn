#!/usr/bin/env python3
"""
Στατικός server για το φάκελο web/ με Cache-Control: no-store.
Έτσι τα κινητά δεν κρατούν παλιό lesson.json (το python -m http.server δεν βάζει anti-cache headers).
"""
from http.server import HTTPServer, SimpleHTTPRequestHandler
import os
import socket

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


def lan_ips():
    """Διευθύνσεις LAN για πρόσβαση από κινητό (όχι localhost)."""
    found = []
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        found.append(s.getsockname()[0])
        s.close()
    except OSError:
        pass
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ip = info[4][0]
            if not ip.startswith("127.") and ip not in found:
                found.append(ip)
    except OSError:
        pass
    return found


def main() -> None:
    os.chdir(os.path.abspath(ROOT))
    host = "0.0.0.0"
    port = 8080
    print(f"Serving {ROOT}")
    print(f"  PC:      http://localhost:{port}/")
    ips = lan_ips()
    if ips:
        print("  Κινητό (ίδιο Wi‑Fi):")
        for ip in ips:
            print(f"           http://{ip}:{port}/")
    else:
        print("  Κινητό: βρες IP με  hostname -I  και άνοιξε  http://IP:8080/")
    print("(Ctrl+C για stop)")
    HTTPServer((host, port), NoCacheRequestHandler).serve_forever()


if __name__ == "__main__":
    main()
