import QtQuick
import "build/all.js" as T
Item { Component.onCompleted: { try { console.log("\n" + T.run()) } catch (e) { console.log("ERROR " + e + "\n" + e.stack) } Qt.quit() } }
