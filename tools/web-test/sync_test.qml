// End-to-end sync test: a controller and a viewer page against mock_github.py.
// QT_FORCE_STDERR_LOGGING=1 qml6 tools/web-test/sync_test.qml  (see run.sh)
import QtQuick
import QtQuick.Window
import QtWebEngine

Window {
    id: win
    width: 1600; height: 1000; visible: true
    property string base: "index.html?repo=me/timber&api=http://127.0.0.1:8765&poll=2"
    property string out: Qt.application.arguments[Qt.application.arguments.length - 1]
    property int step: 0
    property var steps: []

    WebEngineProfile { id: pc; offTheRecord: true; storageName: "controller" }
    WebEngineProfile { id: pv; offTheRecord: true; storageName: "viewer" }
    Row {
        WebEngineView { id: c; width: 800; height: 1000; profile: pc; url: "http://127.0.0.1:8765/" + win.base
            onJavaScriptConsoleMessage: (level, msg, line, src) => console.log("C js:", msg, src + ":" + line)
            onJavaScriptDialogRequested: req => { req.accepted = true; req.dialogAccept() } }
        WebEngineView { id: v; width: 800; height: 1000; profile: pv; url: "http://localhost:8765/" + win.base
            onJavaScriptConsoleMessage: (level, msg, line, src) => console.log("V js:", msg, src + ":" + line)
            onJavaScriptDialogRequested: req => { req.accepted = true; req.dialogAccept() } }
    }

    function js(view, code, label) {
        view.runJavaScript(code, r => console.log(label + ":", JSON.stringify(r)))
    }
    function shot(view, name) {
        view.grabToImage(r => { r.saveToFile(out + "/" + name + ".png"); console.log("saved", name) })
    }
    readonly property string probe: "JSON.stringify({cls: document.body.className, sync: document.getElementById('syncLine').textContent, " +
                  "st: Timer.state.timerState, mode: Timer.state.mode, trees: Timer.state.sessions, built: Timer.state.built, " +
                  "plan: !!Timer.state.plan, status: document.getElementById('status').textContent, " +
                  "driverShown: getComputedStyle(document.getElementById('driver')).display !== 'none'})"

    Timer {
        interval: 3000; running: true; repeat: true
        onTriggered: {
            const s = win.step++
            if (s === 0) js(c, "localStorage.setItem('timber.token', 'test'); location.reload(); 'token set'", "C")
            else if (s === 1) { js(c, probe, "C start"); js(v, probe, "V start") }
            else if (s === 2) js(c, "document.querySelector('[data-start=\"work:25\"]').click(); 'clicked work 25'", "C")
            else if (s === 3) { js(c, probe, "C work"); js(v, probe, "V work"); shot(c, "web-controller-work"); shot(v, "web-viewer-work") }
            else if (s === 4) js(v, "window.dispatchEvent(new KeyboardEvent('keydown', {code: 'Space'})); Timer.state.timerState", "V space (should stay running)")
            else if (s === 5) js(c, "Timer.state.sessions = 4; Timer.state.built = 3; Timer.state.treeGrown = true; Timer.start('break', 5); 'break'", "C")
            else if (s === 6) { js(v, probe, "V break"); shot(v, "web-viewer-break") }
            else if (s === 7) js(c, "document.getElementById('resetBtn').click(); Timer.state.sessions", "C reset")
            else if (s === 8) { js(v, probe, "V after reset"); js(c, probe, "C after reset") }
            else if (s === 9) js(v, "Sync.setToken('bad'); 'bad token'", "V")
            else if (s === 10) js(v, "document.querySelector('[data-start=\"break:5\"]').click(); 'click'", "V")
            else if (s === 11) { shot(v, "web-viewer-badtoken"); js(v, probe, "V bad token"); js(c, probe, "C unaffected") }
            else if (s === 12) Qt.quit()
        }
    }
}
