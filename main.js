const { app, BrowserWindow, Menu, session, shell, ipcMain } = require('electron');
const path = require('path');
const { Updater } = require('./updater');

// Let a MIDI keyboard make sound right after launch, before any click.
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.setName('Piano');

// Opening the app again just brings the existing window forward.
// app.exit, not app.quit: quit would still let this copy open a window first.
if (!app.requestSingleInstanceLock()) app.exit(0);
app.on('second-instance', () => {
  if (!win) return createWindow();
  if (win.isMinimized()) win.restore();
  win.focus();
});

let win;
let updater;
const send = (cmd) => win && win.webContents.send('cmd', cmd);
const sendUpdate = (state) => win && win.webContents.send('update', state);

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
  win.webContents.on('did-finish-load', () => updater && updater.resend());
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
    {
      label: app.name,
      submenu: [
        { role: 'about' },
        { type: 'separator' },
        { label: 'Check for Updates…', enabled: app.isPackaged, click: () => updater.check(true) },
        {
          label: 'Check for Updates Automatically',
          type: 'checkbox',
          enabled: app.isPackaged,
          checked: updater.auto,
          click: (item) => (updater.auto = item.checked),
        },
        { type: 'separator' },
        { role: 'services' },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit' },
      ],
    },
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
    {
      // the standard Window menu, plus Close (⌘W), which Electron leaves out on a Mac
      role: 'windowMenu',
      submenu: [{ role: 'close' }, { role: 'minimize' }, { role: 'zoom' }, { type: 'separator' }, { role: 'front' }],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.whenReady().then(() => {
  const ok = (p) => p === 'midi' || p === 'midiSysex';
  session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(ok(perm)));
  session.defaultSession.setPermissionCheckHandler((_wc, perm) => ok(perm));
  updater = new Updater(sendUpdate);
  app.setAboutPanelOptions({
    applicationName: 'Piano',
    applicationVersion: app.getVersion(),
    version: updater.build ? `build ${updater.build}` : 'development build',
    credits: 'Concert grand sound: Salamander Grand Piano by Alexander Holm, licensed CC-BY 3.0.',
  });
  ipcMain.on('update-action', (e, action) => {
    if (!win || e.sender !== win.webContents) return;
    if (action === 'install') updater.install();
    else if (action === 'later') updater.dismiss();
    else if (action === 'check') updater.check(true);
    else if (action === 'notes' && updater.release) shell.openExternal(updater.release.url);
  });
  buildMenu();
  createWindow();
  if (app.isPackaged) updater.start();
  app.on('activate', () => {
    if (!win) createWindow();
  });
});

app.on('will-quit', () => updater && updater.cleanup());

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
