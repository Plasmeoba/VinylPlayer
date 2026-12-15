const { app, BrowserWindow } = require("electron");
const { spawn } = require("node:child_process");
const path = require("node:path");

let bridgeProc;

function createWidget() {
  // Automatically start media-bridge.mjs when the widget opens
  bridgeProc = spawn(
    process.execPath,
    [path.join(__dirname, "media-bridge.mjs")],
    {
      cwd: __dirname,
      stdio: "ignore",
      env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
    },
  );

  const win = new BrowserWindow({
    width: 660,
    height: 520,
    frame: false,
    transparent: true,
    resizable: false,
    hasShadow: false,
    skipTaskbar: false,
    webPreferences: {
      contextIsolation: true,
    },
  });

  win.loadFile(path.join(__dirname, "dist", "index.html"));
}

app.whenReady().then(createWidget);

app.on("window-all-closed", () => {
  if (bridgeProc) bridgeProc.kill();
  app.quit();
});
