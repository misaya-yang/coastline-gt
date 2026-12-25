#!/usr/bin/env python3
"""Loopback-only static server for the packaged game; accepts concurrent asset loads."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from functools import partial
import argparse
class LocalServer(ThreadingHTTPServer):
    request_queue_size=128
    daemon_threads=True
if __name__ == '__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--port', type=int, default=8090)
    p.add_argument('--directory', default='dist')
    a=p.parse_args()
    root=Path(a.directory).resolve()
    if not (root/'index.html').is_file():p.error('Missing packaged index.html; run sh scripts/build-static.sh --package-only')
    with LocalServer(('127.0.0.1', a.port),partial(SimpleHTTPRequestHandler,directory=str(root))) as server:
        print(f'Coastline GT at http://127.0.0.1:{server.server_port}/',flush=True)
        server.serve_forever()
