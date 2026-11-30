const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const JSZip = require('jszip');
const PDFLib = require('pdf-lib');
const FIELDS = require('./form-fields');

// Test-only shim: jsdom's ArrayBuffers come from another JS realm, which Node's JSZip
// doesn't recognise. Browsers load JSZip in the page itself, so they don't need this.
const origFile = JSZip.prototype.file;
JSZip.prototype.file = function (name, data, opts) {
  if (data && typeof data === 'object' && typeof data.byteLength === 'number' && !(data instanceof ArrayBuffer) && !ArrayBuffer.isView(data)) {
    data = Buffer.from(new Uint8Array(data));
  }
  return arguments.length === 1 ? origFile.call(this, name) : origFile.call(this, name, data, opts);
};

const appDir = path.join(__dirname, '..', 'app');
// jsdom doesn't fetch sub-resources here, so the app's own scripts are inlined in their page order.
// config.js is left out: tests set window.APP_CONFIG themselves.
const html = fs.readFileSync(path.join(appDir, 'index.html'), 'utf8')
  .replace(/<script src="(js\/[\w-]+\.js)"><\/script>/g, (tag, src) => `<script>\n${fs.readFileSync(path.join(appDir, src), 'utf8')}\n</script>`);
const wait = (ms = 250) => new Promise(r => setTimeout(r, ms));
// Wait until fn() is truthy (polls every 50 ms, up to 15 s)
const until = async (fn, ms = 15000) => { const end = Date.now() + ms; while (!fn()) { if (Date.now() > end) throw new Error('timed out waiting'); await wait(50); } };
// Accepts bytes, a Blob with arrayBuffer(), or a promise of either (captureDownloads entries)
const bytes = async data => { data = await data; return data && typeof data.arrayBuffer === 'function' ? Buffer.from(await data.arrayBuffer()) : data; };

// Official PDFs: the real downloaded forms when present (CI runs scripts/fetch-forms.sh),
// otherwise stand-ins with the same field names and types.
const formsDir = path.join(appDir, 'forms');
const realForms = ['241011', '119031'].every(n => fs.existsSync(path.join(formsDir, n + '.pdf')));
async function buildStandIn(fields) {
  const doc = await PDFLib.PDFDocument.create();
  const pages = [doc.addPage(), doc.addPage(), doc.addPage()];
  const form = doc.getForm();
  fields.forEach(([type, name, options], i) => {
    const page = pages[Math.floor(i / 30)], y = 780 - (i % 30) * 25;
    if (type === 'T') {
      const f = form.createTextField(name); f.enableMultiline(); f.addToPage(page, { x: 40, y, width: 300, height: 18 });
      // Like the real 119031: field 19 'Telephone no' has its box stored upside down
      if (name === '19 Telephone no') f.acroField.getWidgets()[0].dict.set(PDFLib.PDFName.of('Rect'), doc.context.obj([40, y + 18, 340, y]));
    }
    if (type === 'C') form.createCheckBox(name).addToPage(page, { x: 40, y, width: 12, height: 12 });
    if (type === 'R') { const g = form.createRadioGroup(name); options.forEach((o, j) => g.addOptionToPage(o, page, { x: 40 + j * 20, y, width: 12, height: 12 })); }
  });
  // Like the real forms: Adobe 'extended features' usage rights and append-only signature flags
  doc.catalog.set(PDFLib.PDFName.of('Perms'), doc.context.obj({ UR3: doc.context.obj({ Type: 'Sig', Filter: 'Adobe.PPKLite', SubFilter: 'adbe.pkcs7.detached' }) }));
  form.acroForm.dict.set(PDFLib.PDFName.of('SigFlags'), PDFLib.PDFNumber.of(2));
  return doc.save();
}
const formCache = {};
async function formFile(n) {
  if (!formCache[n]) {
    formCache[n] = realForms ? fs.readFileSync(path.join(formsDir, n + '.pdf')) : Buffer.from(await buildStandIn(FIELDS['f' + n]));
  }
  return formCache[n];
}
// fetch() for the page: serves forms/*.pdf, everything else goes to win.__fetch (e.g. a fake Drive) or 404
function pageFetch(win) {
  return async (url, opt) => {
    const m = String(url).match(/(?:^|\/)forms\/(\d+)\.pdf$/);
    if (m) {
      const b = await formFile(m[1]);
      return { ok: true, status: 200, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) };
    }
    if (win.__fetch) return win.__fetch(url, opt);
    return { ok: false, status: 404 };
  };
}

function makeDom(setup) {
  const errors = [];
  const dom = new JSDOM(html, {
    runScripts: 'dangerously',
    url: 'https://example.test/',
    beforeParse(win) {
      win.JSZip = JSZip;
      win.PDFLib = PDFLib;
      win.fetch = pageFetch(win);
      win.addEventListener('error', e => errors.push(e.message));
      if (setup) setup(win);
    }
  });
  const w = dom.window;
  return {
    w, d: w.document, errors,
    fire: (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true })),
    text: sel => w.document.querySelector(sel).textContent.replace(/\s+/g, ' ')
  };
}

const readBlob = (w, b) => new Promise((res, rej) => {
  const r = new w.FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsText(b);
});

// Records the app's downloads (a temporary blob: link that gets clicked) as { filename, blob, data },
// where data is a promise of the file's bytes. Call it from makeDom's setup.
function captureDownloads(win) {
  const saved = [], blobs = new Map();
  win.URL.createObjectURL = blob => { const url = 'blob:test/' + blobs.size; blobs.set(url, blob); return url; };
  win.URL.revokeObjectURL = () => {};
  win.HTMLAnchorElement.prototype.click = function () {
    const blob = blobs.get(this.getAttribute('href'));
    const data = new Promise((res, rej) => {
      const r = new win.FileReader(); r.onload = () => res(Buffer.from(new Uint8Array(r.result))); r.onerror = () => rej(r.error); r.readAsArrayBuffer(blob);
    });
    saved.push({ filename: this.download, blob, data });
  };
  return saved;
}

module.exports = { JSZip, PDFLib, FIELDS, makeDom, wait, until, bytes, readBlob, realForms, formFile, captureDownloads };
