#!/bin/bash
# Runs the timer + break-timeline logic tests in Qt's JS engine (qml6), no browser needed.
set -e
cd "$(dirname "$0")"
mkdir -p build
{ cat shim.js; for f in core house progress scene timer aachen; do sed "s/^'use strict';//" ../../ui/$f.js; done; cat tests.js; } > build/all.js
QT_FORCE_STDERR_LOGGING=1 QT_QPA_PLATFORM=offscreen qml6 main.qml 2>&1 | sed 's/^qml: //' | grep -v '^$' | tee build/result.txt
! grep -q '^FAIL\|^ERROR' build/result.txt && grep -q '^ok' build/result.txt
