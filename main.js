const { app, BrowserWindow, Menu, session, shell } = require('electron');
const path = require('path');

// Let a MIDI keyboard make sound right after launch, before any click.
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.setName('Piano');

// Opening the app again just brings the existing window forward.
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.focus();
});

let win;
const send = (cmd) => win && win.webContents.send('cmd', cmd);

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 720,
    minHeight: 460,
    title: 'Piano',
    backgroundColor: '#0c0c0d',
    titleBarStyle: 'hiddenInset',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: false,
    },
  });
  win.loadFile(path.join(__dirname, 'index.html'));
  // Never navigate away from the piano; open any outside link in the browser.
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.on('closed', () => (win = null));
}

function buildMenu() {
  const template = [
    { role: 'appMenu' },
    { role: 'editMenu' },
    {
      label: 'Play',
      submenu: [
        { label: 'Record / Stop', accelerator: 'CmdOrCtrl+R', click: () => send('record') },
        { label: 'Play / Stop Recording', accelerator: 'CmdOrCtrl+P', click: () => send('play') },
        { type: 'separator' },
        { label: 'Metronome', accelerator: 'CmdOrCtrl+K', click: () => send('metronome') },
        { label: 'Sustain Pedal (Latch)', accelerator: 'CmdOrCtrl+L', click: () => send('sustain') },
        { type: 'separator' },
        { label: 'Octave Up', accelerator: 'CmdOrCtrl+Up', click: () => send('octUp') },
        { label: 'Octave Down', accelerator: 'CmdOrCtrl+Down', click: () => send('octDown') },
        { type: 'separator' },
        { label: 'All Notes Off', accelerator: 'CmdOrCtrl+.', click: () => send('panic') },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'togglefullscreen' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
      ],
    },
    { role: 'windowMenu' },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.whenReady().then(() => {
  const ok = (p) => p === 'midi' || p === 'midiSysex';
  session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(ok(perm)));
  session.defaultSession.setPermissionCheckHandler((_wc, perm) => ok(perm));
  buildMenu();
  createWindow();
  app.on('activate', () => {
    if (!win) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
