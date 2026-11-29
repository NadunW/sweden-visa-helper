'use strict';
// Shared helpers: config, DOM lookup, escaping, dates, formatting, toasts, copy and download.
// The app's scripts are plain (non-module) scripts that share one global scope and load in the
// order listed in index.html, so later files can use everything declared here.

const CONFIG = window.APP_CONFIG || {};

const $ = selector => document.querySelector(selector);

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => HTML_ESCAPES[c]);

const loadScript = src => new Promise((resolve, reject) => {
  const script = document.createElement('script');
  script.src = src;
  script.onload = resolve;
  script.onerror = () => reject(new Error('script'));
  document.head.appendChild(script);
});

// ---- Dates ----------------------------------------------------------------------------------
// Dates are ISO day strings (YYYY-MM-DD), compared as UTC midnights so time zones never shift them.

const DAY_MS = 864e5;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad2 = n => String(n).padStart(2, '0');

/** UTC timestamp of an ISO day, or null if the string is not a YYYY-MM-DD date. */
const dayValue = iso => {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};
const isDate = iso => dayValue(iso) !== null;
const isoDay = timestamp => new Date(timestamp).toISOString().slice(0, 10);
const addDays = (iso, n) => isoDay(dayValue(iso) + n * DAY_MS);
const addMonths = (iso, n) => {
  const [y, m, d] = iso.split('-').map(Number);
  return isoDay(Date.UTC(y, m - 1 + n, d));
};
const daysBetween = (from, to) => Math.round((dayValue(to) - dayValue(from)) / DAY_MS);
const isBefore = (a, b) => dayValue(a) < dayValue(b);

/** "15 Apr 2027" */
const formatDate = iso => {
  if (!isDate(iso)) return '';
  const d = new Date(dayValue(iso));
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};
/** "15-04-2027", the format the Schengen form asks for */
const formatDmy = iso => (isDate(iso) ? `${iso.slice(8, 10)}-${iso.slice(5, 7)}-${iso.slice(0, 4)}` : '');

/** Age in whole years on the reference day, or null without a valid date of birth. */
const ageOn = (dob, ref) => {
  if (!isDate(dob)) return null;
  const [y, m, d] = dob.split('-').map(Number);
  const [Y, M, D] = ref.split('-').map(Number);
  return Y - y - (M < m || (M === m && D < d) ? 1 : 0);
};

const TODAY = (() => {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
})();

// ---- Text and numbers -----------------------------------------------------------------------

const uid = () => Math.random().toString(36).slice(2, 9);
const formatLkr = n => 'LKR ' + n.toLocaleString('en-US');
const formatSek = n => 'SEK ' + n.toLocaleString('en-US');
const formatBytes = b => (b < 1024 ? b + ' B' : b < 1048576 ? Math.round(b / 1024) + ' KB' : (b / 1048576).toFixed(1) + ' MB');
/** Adds thousands separators to plain numbers ("85000" → "85,000"); leaves anything else as typed. */
const formatAmount = x => (/^\d{4,}$/.test(String(x || '').trim()) ? Number(x).toLocaleString('en-US') : x);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** "A", "A and B", "A, B and C" */
const joinAnd = items => (items.length < 2 ? items.join('') : items.slice(0, -1).join(', ') + ' and ' + items.at(-1));

/** Safe for file and folder names on every OS, at most 70 characters. */
const safeFileName = x => String(x)
  .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()
  .slice(0, 70)
  .trim();

/** "Current passport" from "Current passport – valid …"; marks optional items. */
const shortTitle = title => {
  const optional = /^Optional: /.test(title);
  const head = title.replace(/^Optional: /, '').split(/ – |, |: | \(/)[0];
  return safeFileName(head) + (optional ? ' (optional)' : '');
};

/** "Cover letter – Sunil" → "Cover-letter-Sunil" */
const fileSlug = s => s.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'document';

// ---- Toast, clipboard, downloads ------------------------------------------------------------

let toastTimer;
const toast = message => {
  const el = $('#toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
};

const copyText = async text => {
  try {
    await navigator.clipboard.writeText(text);
    toast('Copied');
  } catch (e) {
    toast('Copy was blocked; select the text and copy it manually');
  }
};

/** Saves data (Blob, Uint8Array or string) as a file through a temporary download link. */
const downloadFile = (filename, data, type) => {
  try {
    const blob = data instanceof Blob ? data : new Blob([data], type ? { type } : {});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    toast('Saved ' + filename);
  } catch (e) {
    toast('The download was not saved');
  }
};
