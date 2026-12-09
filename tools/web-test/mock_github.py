#!/usr/bin/env python3
"""Serves ui/ and a tiny fake of the GitHub contents API (state.json on the `state` branch).

    python3 tools/web-test/mock_github.py [port]
then open http://127.0.0.1:8765/index.html?repo=me/timber&api=http://127.0.0.1:8765&poll=2
Writes need any `Authorization: Bearer ...` header except 'bad'. GET /_state shows the stored file.
"""
import base64, hashlib, json, os, sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

UI = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'ui')
PATH = '/repos/me/timber/contents/state.json'
store = {'text': None}
log = []

def sha(text):
    return hashlib.sha1(text.encode()).hexdigest()

class H(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=UI, **k)

    def log_message(self, *a):
        pass

    def end_headers(self):                         # CORS like api.github.com
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Expose-Headers', 'ETag, X-RateLimit-Remaining, X-RateLimit-Reset')
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header('Access-Control-Allow-Methods', 'GET, PUT')
        self.send_header('Access-Control-Allow-Headers', 'Authorization, Content-Type, Accept')
        self.end_headers()

    def send_json(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path, _, query = self.path.partition('?')
        if path == '/_state':
            return self.send_json(200, {'text': store['text'], 'log': log})
        if path == '/repos/me/timber/branches/state':
            return self.send_json(200, {'name': 'state'})
        if path == PATH:
            log.append(('GET', 'auth' if self.headers.get('Authorization') else 'anon'))
            if store['text'] is None:
                return self.send_json(404, {'message': 'Not Found'})
            return self.send_json(200, {'sha': sha(store['text']),
                                        'content': base64.encodebytes(store['text'].encode()).decode()})
        return super().do_GET()

    def do_PUT(self):
        if self.path != PATH:
            return self.send_json(404, {'message': 'Not Found'})
        auth = self.headers.get('Authorization', '')
        body = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        if not auth.startswith('Bearer ') or auth == 'Bearer bad':
            log.append(('PUT', 'rejected'))
            return self.send_json(401, {'message': 'Bad credentials'})
        if store['text'] is not None and body.get('sha') != sha(store['text']):
            log.append(('PUT', 'conflict'))
            return self.send_json(409, {'message': 'sha mismatch'})
        store['text'] = base64.b64decode(body['content']).decode()
        log.append(('PUT', body['message']))
        self.send_json(200, {'content': {'sha': sha(store['text'])}})

port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
ThreadingHTTPServer(('127.0.0.1', port), H).serve_forever()
