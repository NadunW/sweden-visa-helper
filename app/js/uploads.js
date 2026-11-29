'use strict';
// Scans attached to checklist items. Without Google sign-in they live in the browser's IndexedDB;
// when signed in they live in the user's Google Drive (see drive.js).
//
// Each upload is { id, key, name, type, size, blob } for browser copies, or
// { id: 'd<driveId>', driveId, key, name, type, size, blob: null } for Drive copies.

const uploads = {
  db: null,
  list: [],
  /** True when IndexedDB is unavailable, so uploads last only until the page closes. */
  memoryOnly: false
};

const openUploadDb = () => new Promise((resolve, reject) => {
  try {
    const req = indexedDB.open('sweden-visa-helper-files', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('files', { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  } catch (e) {
    reject(e);
  }
});

/** Runs fn(store) in a transaction and resolves with the request's result once it commits. */
const withUploadStore = (mode, fn) => new Promise((resolve, reject) => {
  if (!uploads.db) return resolve(null);
  try {
    const tx = uploads.db.transaction('files', mode);
    const req = fn(tx.objectStore('files'));
    tx.oncomplete = () => resolve(req && req.result);
    tx.onerror = () => reject(tx.error);
  } catch (e) {
    reject(e);
  }
});

const browserUploads = async () => (await withUploadStore('readonly', store => store.getAll())) || [];

/** Opens IndexedDB and loads uploads saved in this browser. */
const initUploads = async () => {
  try {
    if (!window.indexedDB) throw new Error('no IndexedDB');
    uploads.db = await openUploadDb();
    uploads.list = await browserUploads();
  } catch (e) {
    uploads.db = null;
    uploads.memoryOnly = true;
  }
};

const uploadsFor = key => uploads.list.filter(f => f.key === key);

/** Stores files for a check key: in Drive when signed in, otherwise in this browser. */
const addUploads = async (key, files) => {
  for (const file of files) {
    if (gdrive.on) {
      try {
        uploads.list.push(await driveAddUpload(key, file));
        continue;
      } catch (e) {
        toast('Could not upload to Google Drive; kept in this browser');
      }
    }
    const record = { id: uid() + uid(), key, name: file.name || 'scan', type: file.type, size: file.size, added: Date.now(), blob: file };
    try {
      await withUploadStore('readwrite', store => store.put(record));
    } catch (e) {
      uploads.memoryOnly = true;
    }
    uploads.list.push(record);
  }
};

/** Removes an upload; Drive copies go to the Drive trash. */
const removeUpload = async id => {
  const f = uploads.list.find(x => x.id === id);
  if (f && f.driveId) await driveTrash(f.driveId);
  else await deleteBrowserUpload(id);
  uploads.list = uploads.list.filter(x => x.id !== id);
};

const deleteBrowserUpload = async id => {
  try { await withUploadStore('readwrite', store => store.delete(id)); } catch (e) { /* already gone */ }
};

const clearUploads = async () => {
  try { await withUploadStore('readwrite', store => store.clear()); } catch (e) { /* nothing stored */ }
  uploads.list = [];
};

/** The bytes of an upload, fetched from Drive when needed. */
const uploadBytes = async f => {
  const blob = f.blob || (await (await driveFetch(`${DRIVE_FILES}/${f.driveId}?alt=media`)).blob());
  return blob.arrayBuffer ? blob.arrayBuffer() : readAsArrayBuffer(blob);
};

const readAsArrayBuffer = blob => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(reader.error);
  reader.readAsArrayBuffer(blob);
});
