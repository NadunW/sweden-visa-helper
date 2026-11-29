// Google OAuth brand verification needs a public home page that names the app,
// describes it and links to a privacy policy on the same domain, plus a 120x120 logo.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const app = path.join(__dirname, '..', 'app');
const page = name => new JSDOM(fs.readFileSync(path.join(app, name), 'utf8')).window.document;
const hrefs = doc => [...doc.querySelectorAll('a')].map(a => a.getAttribute('href'));

test('home page names the app and links to privacy policy and terms', () => {
  const d = page('index.html');
  assert.equal(d.title, 'Sweden Visa Helper');
  assert.equal(d.querySelector('h1').textContent, 'Sweden Visa Helper');
  const foot = hrefs(d.querySelector('footer'));
  assert.ok(foot.includes('privacy.html'));
  assert.ok(foot.includes('terms.html'));
  assert.ok(d.querySelector('footer #ver'), 'version text keeps its own element');
});

test('privacy policy covers the Google scopes the app requests', () => {
  const drive = fs.readFileSync(path.join(app, 'js', 'drive.js'), 'utf8');
  const scopes = drive.match(/GOOGLE_SCOPES = '([^']+)'/)[1].split(' ');
  const text = page('privacy.html').body.textContent;
  for (const s of scopes) assert.ok(text.includes(s.replace('https://www.googleapis.com/auth/', '')), `mentions ${s}`);
  assert.match(text, /Limited Use/);
  assert.ok(hrefs(page('privacy.html')).includes('./'), 'links back to the home page');
});

test('terms page links to the privacy policy and home page', () => {
  const links = hrefs(page('terms.html'));
  assert.ok(links.includes('privacy.html'));
  assert.ok(links.includes('./'));
});

test('logo PNG is 120x120 and under 1 MB', () => {
  const png = fs.readFileSync(path.join(app, 'logo.png'));
  assert.equal(png.toString('ascii', 1, 4), 'PNG');
  assert.equal(png.readUInt32BE(16), 120);
  assert.equal(png.readUInt32BE(20), 120);
  assert.ok(png.length < 1024 * 1024);
});
