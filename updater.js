// In-app updates from this project's GitHub Releases.
//
// Checks the latest release, and when its build number is newer than this
// app's, offers to download it. The download is checked against GitHub's
// SHA-256 digest and the app's code signature, then swapped in for the
// running app by a small script that waits for Piano to quit and reopens it.
const { app, net } = require('electron');
const fs = require('fs');
const fsp = fs.promises;
// Electron's fs treats .asar files as folders, so it can't delete a folder holding
// the downloaded app (its Resources/app.asar). The original fs can.
const rawfs = require('original-fs');
const path = require('path');
const crypto = require('crypto');
const { spawn, execFile } = require('child_process');

const REPO = 'BlueMoon1337/personal-piano';
const BUNDLE_ID = 'local.personal.piano';
const ASSET = process.arch === 'arm64' ? 'Piano-mac-apple-silicon.zip' : 'Piano-mac-intel.zip';
const BUSY = ['checking', 'downloading', 'installing'];
const STALL_MS = 30000; // give up on a check or download that gets no data for this long

function localBuild() {
  try {
    return JSON.parse(fs.readFileSync(path.join(__dirname, 'build-info.json'), 'utf8')).build | 0;
  } catch {
    return 0; // a development copy, not made by the GitHub build
  }
}
const buildOf = (tag) => +(/build\.(\d+)$/.exec(tag || '') || [0, 0])[1];
const whatsNew = (body) => (/\*\*What's new:\*\*\s*(.+)/.exec(body || '') || [])[1]?.trim() || '';

function run(cmd, args) {
  return new Promise((resolve, reject) =>
    execFile(cmd, args, (err, stdout, stderr) =>
      err ? reject(new Error(`${cmd} failed: ${(stderr || err.message).trim()}`)) : resolve(stdout)));
}
async function sha256(file) {
  const h = crypto.createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) h.update(chunk);
  return h.digest('hex');
}

class Updater {
  constructor(send) {
    this.send = send;
    this.build = localBuild();
    this.state = { status: 'idle' };
    this.release = null;
    this.dir = null; // the temporary folder of a download in progress
    this.dismissed = 0;
    this.file = path.join(app.getPath('userData'), 'updates.json');
    this.settings = { auto: true };
    try { Object.assign(this.settings, JSON.parse(fs.readFileSync(this.file, 'utf8'))); } catch {}
  }

  get auto() { return this.settings.auto !== false; }
  set auto(on) {
    this.settings.auto = !!on;
    try { fs.writeFileSync(this.file, JSON.stringify(this.settings)); } catch {}
  }

  set(state) { this.state = state; this.send(state); }
  resend() { if (this.state.status !== 'idle') this.send(this.state); }
  fail(message) { this.set({ status: 'error', message }); }

  start() {
    const tick = () => this.auto && this.check(false);
    setTimeout(tick, 4000);
    setInterval(tick, 6 * 60 * 60 * 1000);
  }

  async check(manual) {
    if (BUSY.includes(this.state.status)) return;
    if (manual) this.set({ status: 'checking' });
    try {
      const res = await net.fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Piano-app' },
        cache: 'no-store',
        signal: AbortSignal.timeout(STALL_MS),
      });
      if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
      const rel = await res.json();
      // An update was started while this (automatic) check waited for GitHub: leave its progress alone.
      if (this.state.status === 'downloading' || this.state.status === 'installing') return;
      const latest = buildOf(rel.tag_name);
      const asset = (rel.assets || []).find((a) => a.name === ASSET);
      if (latest > this.build && asset) {
        this.release = { build: latest, url: rel.html_url, notes: whatsNew(rel.body), asset };
        if (manual || this.dismissed !== latest)
          this.set({ status: 'available', build: latest, current: this.build, notes: this.release.notes });
      } else if (manual) {
        this.set({ status: 'current', build: this.build });
      }
    } catch {
      if (manual) this.fail("Couldn't reach GitHub to check for updates. Check your internet connection and try again.");
    }
  }

  dismiss() {
    if (this.release) this.dismissed = this.release.build;
    this.set({ status: 'idle' });
  }

  async install() {
    const r = this.release;
    if (!r || BUSY.includes(this.state.status)) return;
    // Claim the install at once, so a second click can't start a second download.
    this.set({ status: 'downloading', build: r.build, progress: 0 });
    const bundle = path.resolve(process.execPath, '..', '..', '..');
    if (process.platform !== 'darwin' || !bundle.endsWith('.app'))
      return this.fail('Updates can only be installed in the Mac app.');
    if (bundle.includes('/AppTranslocation/'))
      return this.fail('Move Piano into your Applications folder, open it from there, then try again.');
    try {
      await fsp.access(path.dirname(bundle), fs.constants.W_OK);
    } catch {
      return this.fail("Piano can't update itself in its current folder. Move it into Applications and try again.");
    }

    try {
      const dir = this.dir = await fsp.mkdtemp(path.join(app.getPath('temp'), 'piano-update-'));
      const zip = path.join(dir, ASSET);
      await this.download(r.asset.browser_download_url, zip, r.asset.size, r.build);

      const want = (r.asset.digest || '').replace(/^sha256:/, '');
      if (want && (await sha256(zip)) !== want) throw new Error('The download was damaged (checksum mismatch). Please try again.');

      this.set({ status: 'installing', build: r.build });
      const out = path.join(dir, 'new');
      await run('/usr/bin/ditto', ['-x', '-k', zip, out]);
      const fresh = path.join(out, 'Piano.app');
      const plist = await fsp.readFile(path.join(fresh, 'Contents', 'Info.plist'), 'utf8');
      if (!plist.includes(`<string>${BUNDLE_ID}</string>`)) throw new Error("The download isn't a Piano app.");
      await run('/usr/bin/codesign', ['--verify', '--deep', '--strict', fresh]);

      const script = path.join(dir, 'swap.sh');
      await fsp.copyFile(path.join(__dirname, 'swap.sh'), script);
      this.dir = null; // from here on the script looks after the folder
      const child = spawn('/bin/sh', [script, String(process.pid), bundle, fresh, dir], { detached: true, stdio: 'ignore' });
      child.on('error', (e) => {
        this.dir = dir;
        this.cleanup();
        this.fail(`Couldn't start the installer: ${e.message}`);
      });
      child.on('spawn', () => setTimeout(() => app.quit(), 300));
      child.unref();
    } catch (e) {
      this.cleanup();
      this.fail(e.message || 'The update failed. Please try again.');
    }
  }

  // Remove an unfinished download (also when Piano quits partway through one).
  cleanup() {
    const dir = this.dir;
    this.dir = null;
    try { if (dir) rawfs.rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 }); } catch {}
  }

  async download(url, file, size, build) {
    // A stalled connection is aborted, so the update can't hang on "Downloading" forever.
    const ctl = new AbortController();
    let stall;
    const watch = () => { clearTimeout(stall); stall = setTimeout(() => ctl.abort(), STALL_MS); };
    watch();
    const outStream = fs.createWriteStream(file);
    let failed = null;
    const done = new Promise((resolve, reject) => {
      outStream.on('finish', resolve);
      outStream.on('error', (e) => { failed = e; ctl.abort(); reject(e); });
    });
    done.catch(() => {}); // handled below; this only stops an "unhandled rejection"
    let got = 0, last = -1;
    try {
      const res = await net.fetch(url, { headers: { 'User-Agent': 'Piano-app' }, signal: ctl.signal });
      if (!res.ok || !res.body) throw new Error(`Download failed (GitHub answered ${res.status}).`);
      const total = size || +res.headers.get('content-length') || 0;
      this.set({ status: 'downloading', build, progress: 0 });
      for await (const chunk of res.body) {
        watch();
        got += chunk.length;
        if (!outStream.write(chunk)) {
          await new Promise((r) => { outStream.once('drain', r); outStream.once('error', r); });
        }
        if (failed) break;
        const pct = total ? Math.floor((got / total) * 100) : 0;
        if (pct !== last) { last = pct; this.set({ status: 'downloading', build, progress: pct }); }
      }
      if (total && got !== total && !failed) throw new Error('The download was interrupted. Please try again.');
    } catch (e) {
      outStream.destroy();
      if (failed) throw new Error(`Couldn't save the download: ${failed.message}`);
      if (ctl.signal.aborted) throw new Error('The download stopped responding. Please try again.');
      throw e;
    } finally {
      clearTimeout(stall);
    }
    if (failed) throw new Error(`Couldn't save the download: ${failed.message}`);
    outStream.end();
    await done;
  }
}

module.exports = { Updater };
