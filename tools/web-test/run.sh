#!/bin/sh
# Web-version sync test: mock GitHub API + two headless Chromium pages (controller and viewer).
# usage: tools/web-test/run.sh <output dir for screenshots>
cd "$(dirname "$0")"
OUT=${1:-/tmp/timber-web-test}; mkdir -p "$OUT"
python3 mock_github.py 8765 & SRV=$!
sleep 1
QT_FORCE_STDERR_LOGGING=1 QT_QPA_PLATFORM=${QT_QPA_PLATFORM:-offscreen} qml6 sync_test.qml -- "$OUT" 2>&1 | grep -v '^$' | sed 's/^qml: //'
curl -s http://127.0.0.1:8765/_state | python3 -c "import json,sys; d=json.load(sys.stdin); print('server log:', d['log'])"
kill $SRV
