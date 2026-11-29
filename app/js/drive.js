'use strict';
// Optional Google sign-in: keeps the details (visa-helper-data.json) and uploads in a
// "Sweden Visa Helper" folder in the user's own Google Drive. Uses the drive.file scope,
// so the app only ever sees files it created. Without a client ID in config.js this stays off.

const GOOGLE_SCOPES = 'https://www.googleapis.com/auth/drive.file openid email';
const DRIVE_FILES = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const DRIVE_FOLDER = 'Sweden Visa Helper';
const DRIVE_DATA_FILE = 'visa-helper-data.json';
/** Remembers that the user signed in before, so the button says "Continue with Google Drive". */
const DRIVE_FLAG_KEY = STORAGE_KEY + '-drive';

const canUseDrive = !!CONFIG.googleClientId;

const gdrive = {
  on: false,        // signed in with a valid token
  busy: false,      // first sync running
  pending: false,   // a save is queued
  token: null,
  expires: 0,
  email: '',
  folderId: null,
  dataId: null,
  client: null,     // Google Identity Services token client
  error: ''
};

const signedInBefore = () => {
  try { return localStorage.getItem(DRIVE_FLAG_KEY) === '1'; } catch (e) { return false; }
};

// ---- REST helpers ---------------------------------------------------------------------------

/** Authorised fetch; on a missing or expired token it signs out and throws Error('auth'). */
const driveFetch = async (url, opt = {}) => {
  if (!gdrive.token || Date.now() > gdrive.expires) {
    gdrive.on = false;
    renderDriveBar();
    throw new Error('auth');
  }
  const res = await fetch(url, { ...opt, headers: { ...(opt.headers || {}), Authorization: 'Bearer ' + gdrive.token } });
  if (res.status === 401) {
    gdrive.token = null;
    gdrive.on = false;
    renderDriveBar();
    throw new Error('auth');
  }
  if (!res.ok) throw new Error('Drive error ' + res.status);
  return res;
};

const driveJson = async (url, opt) => (await driveFetch(url, opt)).json();
const driveQuery = q => encodeURIComponent(q);
const jsonBody = (method, body) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

/** Multipart upload: creates a file, or replaces the content of file `id`. */
const driveUpload = async (meta, blob, id) => {
  const body = new FormData();
  body.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }));
  body.append('file', blob);
  const url = `${DRIVE_UPLOAD}${id ? '/' + id : ''}?uploadType=multipart&fields=id,name,size,mimeType,appProperties`;
  return driveJson(url, { method: id ? 'PATCH' : 'POST', body });
};

const driveTrash = id => driveJson(`${DRIVE_FILES}/${id}?fields=id`, jsonBody('PATCH', { trashed: true }));

/** Uploads a scan to the Drive folder, named "<person> - <item> - <original name>". */
const driveAddUpload = async (key, file) => {
  const orig = String(file.name || 'scan').slice(0, 100);
  const up = await driveUpload(
    { name: checkKeyLabel(key) + ' - ' + orig, parents: [gdrive.folderId], appProperties: { svh: 'file', key, orig } },
    file
  );
  return { id: 'd' + up.id, driveId: up.id, key, name: orig, type: file.type, size: file.size || Number(up.size || 0), blob: null };
};

const driveSaveData = async () => {
  if (!gdrive.on || !gdrive.folderId) return;
  const meta = gdrive.dataId ? {} : { name: DRIVE_DATA_FILE, parents: [gdrive.folderId], appProperties: { svh: 'data' } };
  const res = await driveUpload(meta, new Blob([JSON.stringify(state)], { type: 'application/json' }), gdrive.dataId);
  gdrive.dataId = res.id;
};

let driveSaveTimer;
/** Saves the details to Drive shortly after the last change. */
const scheduleDriveSave = () => {
  if (!gdrive.on) return;
  clearTimeout(driveSaveTimer);
  gdrive.pending = true;
  renderDriveBar();
  driveSaveTimer = setTimeout(async () => {
    try {
      await driveSaveData();
      gdrive.pending = false;
      gdrive.error = '';
    } catch (e) {
      gdrive.error = e.message === 'auth' ? '' : 'Not saved to Drive yet';
    }
    renderDriveBar();
  }, 1200);
};

// ---- Sync -----------------------------------------------------------------------------------

const findOrCreateFolder = async () => {
  const q = `mimeType='application/vnd.google-apps.folder' and name='${DRIVE_FOLDER}' and trashed=false`;
  const found = await driveJson(`${DRIVE_FILES}?q=${driveQuery(q)}&fields=files(id)&spaces=drive`);
  if (found.files && found.files.length) return found.files[0].id;
  return (await driveJson(`${DRIVE_FILES}?fields=id`, jsonBody('POST', { name: DRIVE_FOLDER, mimeType: 'application/vnd.google-apps.folder' }))).id;
};

/** Loads the Drive copy if it is newer (or the browser only has the sample), else saves ours. */
const syncDetails = async dataFile => {
  if (!dataFile) return driveSaveData();
  gdrive.dataId = dataFile.id;
  const remote = await driveJson(`${DRIVE_FILES}/${dataFile.id}?alt=media`);
  const remoteIsNewer = state.sample || !state.updatedAt || (remote.updatedAt || 0) >= state.updatedAt;
  if (!isStateData(remote) || !remoteIsNewer) return driveSaveData();
  replaceState(remote);
  writeLocal();
  renderForms();
};

/** After sign-in: finds the folder, syncs the details and moves browser uploads into Drive. */
const driveSync = async () => {
  try {
    gdrive.email = (await driveJson('https://www.googleapis.com/oauth2/v3/userinfo')).email || '';
  } catch (e) {
    if (e.message === 'auth') throw e;
  }
  gdrive.folderId = await findOrCreateFolder();
  const q = `'${gdrive.folderId}' in parents and trashed=false`;
  const listing = await driveJson(`${DRIVE_FILES}?q=${driveQuery(q)}&fields=files(id,name,size,mimeType,appProperties)&pageSize=1000&spaces=drive`);
  const files = listing.files || [];
  const tagged = tag => files.filter(x => x.appProperties && x.appProperties.svh === tag);

  await syncDetails(tagged('data')[0]);

  const local = uploads.list.filter(x => !x.driveId);
  uploads.list = tagged('file').map(x => ({
    id: 'd' + x.id, driveId: x.id, key: x.appProperties.key, name: x.appProperties.orig || x.name,
    type: x.mimeType, size: Number(x.size || 0), blob: null
  }));
  let moved = 0;
  for (const x of local) {
    try {
      uploads.list.push(await driveAddUpload(x.key, x.blob));
      moved++;
      await deleteBrowserUpload(x.id);
    } catch (e) {
      uploads.list.push(x);
    }
  }
  if (moved) toast(`Moved ${plural(moved, 'upload')} to Google Drive`);
  renderAll();
};

// ---- Sign-in and sign-out -------------------------------------------------------------------

const onGoogleToken = async resp => {
  if (!resp || resp.error) {
    toast('Google sign-in was cancelled');
    return;
  }
  Object.assign(gdrive, {
    token: resp.access_token,
    expires: Date.now() + (Number(resp.expires_in || 3600) - 60) * 1000,
    on: true,
    error: '',
    busy: true
  });
  try { localStorage.setItem(DRIVE_FLAG_KEY, '1'); } catch (e) { /* storage blocked */ }
  renderDriveBar();
  try {
    await driveSync();
  } catch (e) {
    gdrive.error = e.message === 'auth' ? '' : 'Could not reach Google Drive';
    if (e.message !== 'auth') toast('Google Drive sync failed');
  }
  gdrive.busy = false;
  renderDriveBar();
};

const driveSignIn = () => {
  if (!gdrive.client) {
    toast('Google sign-in is still loading');
    return;
  }
  gdrive.client.requestAccessToken({ prompt: signedInBefore() ? '' : 'consent' });
};

const driveSignOut = async () => {
  try {
    if (gdrive.token && window.google?.accounts?.oauth2?.revoke) google.accounts.oauth2.revoke(gdrive.token, () => {});
  } catch (e) { /* revoking is best effort */ }
  Object.assign(gdrive, { on: false, token: null, expires: 0, email: '', folderId: null, dataId: null, pending: false, error: '' });
  try { localStorage.removeItem(DRIVE_FLAG_KEY); } catch (e) { /* storage blocked */ }
  // Back to what this browser has stored
  try {
    uploads.list = uploads.db ? await browserUploads() : uploads.list.filter(x => !x.driveId);
  } catch (e) {
    uploads.list = [];
  }
  renderAll();
  renderDriveBar();
  toast('Signed out of Google');
};

const initGoogle = () => {
  if (!canUseDrive) return;
  const setup = () => {
    try {
      gdrive.client = google.accounts.oauth2.initTokenClient({
        client_id: CONFIG.googleClientId,
        scope: GOOGLE_SCOPES,
        callback: onGoogleToken,
        error_callback: () => toast('Google sign-in was closed')
      });
    } catch (e) {
      gdrive.error = 'Google sign-in is unavailable';
    }
    renderDriveBar();
  };
  if (window.google?.accounts?.oauth2) {
    setup();
  } else {
    loadScript('https://accounts.google.com/gsi/client').then(setup, () => {
      gdrive.error = 'Google sign-in could not load';
      renderDriveBar();
    });
  }
  renderDriveBar();
};

// ---- Status bar in the header ---------------------------------------------------------------

const GOOGLE_ICON = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.8 6C12.4 13.7 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-16.6z"/><path fill="#FBBC05" d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.8-6C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.8-6z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.8 6C6.6 42.6 14.6 48 24 48z"/></svg>';

const renderDriveBar = () => {
  const bar = $('#gbar');
  if (!bar) return;
  bar.hidden = !canUseDrive;
  if (!canUseDrive) return;

  const email = gdrive.email ? ' · ' + esc(gdrive.email) : '';
  if (gdrive.busy) {
    bar.innerHTML = '<span><span class="gdot"></span>Syncing with Google Drive…</span>';
  } else if (gdrive.on) {
    const status = gdrive.error ? esc(gdrive.error) : gdrive.pending ? 'Saving to Google Drive…' : 'Saved in your Google Drive';
    bar.innerHTML = `<span><span class="gdot"></span>${status}${email}</span><button type="button" class="glink" data-g="out">Sign out</button>`;
  } else {
    const again = signedInBefore();
    bar.innerHTML = `<button type="button" class="gbtn" data-g="in">${GOOGLE_ICON}${again ? 'Continue with Google Drive' : 'Sign in with Google'}</button>`
      + `<span>${again ? 'Reconnect to load your saved details and uploads.' : 'Save your details and uploads in your own Google Drive.'}</span>`
      + (gdrive.error ? `<span>${esc(gdrive.error)}</span>` : '');
  }

  const lead = $('#dataLead');
  if (lead) {
    lead.textContent = gdrive.on
      ? `Your details and uploads are saved in the "${DRIVE_FOLDER}" folder of your Google Drive${gdrive.email ? ' (' + gdrive.email + ')' : ''}, and a copy of your details stays in this browser. Sign in with the same Google account on any device to continue.`
      : 'Everything you type stays in this browser on this device; nothing is sent to a server. To continue on another device, sign in with Google (when available) or export a file and import it there.';
  }
};
