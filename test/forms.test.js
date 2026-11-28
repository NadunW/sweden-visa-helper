const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { JSZip, PDFLib, makeDom, wait, until, bytes, realForms } = require('./helpers');

let w, d, errors;
const saved = [];
const fire = (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true }));

before(async () => {
  ({ w, d, errors } = makeDom(win => {
    win.claude = { use: async name => name === 'downloads'
      ? { save: async req => { saved.push(req); return { status: 'saved' }; } }
      : null };
  }));
  await wait();
});

// Adobe Reader locks every field of a changed PDF that still carries usage rights (/Perms /UR3) or SigFlags
function assertEditable(doc) {
  assert.equal(doc.catalog.get(PDFLib.PDFName.of('Perms')), undefined, 'no stale usage-rights signature');
  assert.equal(doc.getForm().acroForm.dict.get(PDFLib.PDFName.of('SigFlags')), undefined, 'no append-only flag');
  assert.deepEqual(doc.getForm().getFields().filter(f => f.isReadOnly()).map(f => f.getName()), [], 'no read-only fields');
}

async function download(form, traveller) {
  d.querySelector(`[data-fill="${form}"][data-tid="${traveller}"]`).click();
  for (let i = 0; i < 40 && d.querySelector(`[data-fill="${form}"][data-tid="${traveller}"]`).disabled; i++) await wait(100);
  const req = saved.at(-1);
  assert.equal(d.querySelector('#official').dataset.issues, '', 'every mapped field exists in the PDF');
  const doc = await PDFLib.PDFDocument.load(await bytes(req.data));
  assertEditable(doc);
  return { name: req.filename, form: doc.getForm() };
}

test(`forms panel lists each traveller (${realForms ? 'real official PDFs' : 'stand-in PDFs'})`, () => {
  assert.deepEqual(errors, []);
  assert.equal(d.querySelectorAll('#official [data-fill]').length, 4);
  assert.match(d.querySelector('#official').textContent, /Still empty: email/);
});

test('fills invitation form 241011 for Sunil from the host and trip details', async () => {
  const { name, form } = await download('f241011', 't1');
  assert.equal(name, 'Form 241011 - Sunil Perera.pdf');
  const txt = n => form.getTextField(n).getText();
  assert.equal(txt('Surname of the person who lives in Sweden'), 'Perera');
  assert.equal(txt('First name  of the person who lives in Sweden'), 'Kasun');
  assert.equal(txt('Date of birth of the person who lives in Sweden'), '19880312-1234');
  assert.equal(txt('Citizenship of the person who lives in Sweden'), 'Swedish');
  assert.equal(txt('Annual income'), 'SEK 624,000');
  assert.equal(txt('Surname Family name of the applicant'), 'Perera');
  assert.equal(txt('First names of the applicant'), 'Sunil');
  assert.equal(txt('Date of birth of the applicant'), '19560602');
  assert.equal(txt('When and for how long will the applicant be visiting you in Sweden?'), '15 Apr 2027 to 28 Jun 2027 (75 days)');
  assert.match(txt('If yes state names and dates of birth'), /Kamala Perera, born 20 Nov 1959/);
  assert.equal(txt('If yes state in what way'), 'The applicant is my father');
  assert.equal(txt('State the name of the applicants husband or wife or partner'), 'Kamala Perera');
  assert.equal(txt('How does the applicant support him or herself in his or her home country'), 'Pension');
  assert.match(txt('If yes state name age citizenship and in what way he or she is related to these persons'), /^Kasun Perera, \d+, Swedish, my son$/);
  assert.equal(form.getRadioGroup('Sex of the applicant').getSelected(), 'Male');
  assert.equal(form.getRadioGroup('Marital status of the applicant').getSelected(), 'Married');
  assert.equal(form.getRadioGroup('Are any other persons applying for visa at the same time as the applicant?').getSelected(), 'Yes');
  assert.equal(form.getCheckBox('Me, I am paying for the upkeep during the visit').isChecked(), true);
  assert.equal(form.getCheckBox('The applicant is paying for the upkeep during the visit').isChecked(), false);
});

test('fills Schengen application form 119031 for Kamala', async () => {
  const { name, form } = await download('f119031', 't2');
  assert.equal(name, 'Form 119031 - Kamala Perera.pdf');
  const txt = n => form.getTextField(n).getText();
  assert.equal(txt('1 Surname'), 'Perera');
  assert.equal(txt('3 First names'), 'Kamala');
  assert.equal(txt('4 Date of birth'), '20-11-1959');
  assert.equal(txt('5 Place of birth'), 'Matale');
  // Field 19 'Telephone no' is stored upside down in the official PDF: it must be straightened so the number shows
  assert.equal(txt('19 Telephone no'), '+94 77 765 4321');
  const box = form.getTextField('19 Telephone no').acroField.getWidgets()[0].getRectangle();
  assert.ok(box.height > 0 && box.width > 0, 'phone box is the right way up');
  assert.match(txt('19 Applicants home address and email address'), /^No\. 24, Temple Road, Kandy/);
  assert.equal(txt('13 Number of travel document'), 'N7654321');
  assert.equal(txt('15 Valid until'), '04-08-2031');
  assert.equal(txt('25 Member State of main destination'), 'Sweden');
  assert.equal(txt('27 Intended date of arrival of the first intended stay in the Schengen area'), '15-04-2027');
  assert.equal(txt('30 Surname and first name of the inviting persons'), 'Perera, Kasun');
  assert.equal(txt('24 Additional information on purpose of stay'), 'Visiting my son Kasun Perera in Uppsala, Sweden');
  assert.equal(form.getRadioGroup('8 Sex').getSelected(), 'Female');
  assert.equal(form.getRadioGroup('9 Civil status').getSelected(), 'Married');
  assert.equal(form.getRadioGroup('12 Type of travel document').getSelected(), 'Ordinary passport');
  assert.equal(form.getRadioGroup('27 Number of entries requested').getSelected(), 'Single entry');
  assert.equal(form.getCheckBox('23 Purpose(s) of the journey - Visiting family or friends').isChecked(), true);
  assert.equal(form.getCheckBox('32 Means of support by a sponsor - All expenses covered during the stay').isChecked(), true);
});

test('names that the standard PDF font cannot show do not break filling', async () => {
  const place = d.querySelector('[data-t="t1"][data-f="placeOfBirth"]');
  place.value = 'Kandy මහනුවර'; fire(place, 'input');
  await wait();
  const { form } = await download('f119031', 't1');
  assert.equal(form.getTextField('5 Place of birth').getText(), 'Kandy ??????');
});

test('the ZIP package includes the pre-filled forms', async () => {
  const before = saved.length;
  d.querySelector('#dlPkg').click();
  await until(() => saved.length > before && !d.querySelector('#dlPkg').disabled);
  const req = saved.at(-1);
  assert.match(req.filename, /\.zip$/);
  const names = Object.keys((await JSZip.loadAsync(await bytes(req.data))).files);
  assert.ok(names.some(n => n.includes('/1 Host - Kasun Perera/Form 241011 - Sunil Perera (pre-filled).pdf')));
  assert.ok(names.some(n => n.includes('/1 Host - Kasun Perera/Form 241011 - Kamala Perera (pre-filled).pdf')));
  assert.ok(names.some(n => n.includes('/3 Kamala Perera/Form 119031 - Kamala Perera (pre-filled).pdf')));
});
