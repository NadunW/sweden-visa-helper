// Invitation form 241011: every input in the app that feeds the form, checked field by field in the filled PDF.
// Runs against the real official PDF when scripts/fetch-forms.sh has downloaded it (CI), else against a stand-in.
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { PDFLib, FIELDS, makeDom, wait, bytes, realForms, formFile, captureDownloads } = require('./helpers');

let w, d, errors, saved;
const fire = (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true }));

before(async () => {
  ({ w, d, errors } = makeDom(win => { saved = captureDownloads(win); }));
  await wait();
});

// ---- Helpers --------------------------------------------------------------------------------

/** Types a value into an input: where = 'trip' | 'host' | a traveller id. Selects must offer the value. */
async function set(where, key, value) {
  const attr = where === 'trip' || where === 'host' ? `data-s="${where}"` : `data-t="${where}"`;
  const el = d.querySelector(`[${attr}][data-f="${key}"]`);
  assert.ok(el, `input ${where}.${key} exists`);
  el.value = value;
  assert.equal(el.value, value, `input ${where}.${key} accepts "${value}"`);
  fire(el, 'input');
  await wait(200); // the page re-renders 150 ms after the last edit
}

/** Ticks or clears a traveller's checklist item, e.g. 'ins' for travel insurance. */
async function tick(tid, item, on) {
  const el = d.querySelector(`[data-c="t:${tid}:${item}"]`);
  assert.ok(el, `checklist item ${item} exists for ${tid}`);
  el.checked = on;
  fire(el, 'change');
  await wait(50);
}

/** Downloads the filled 241011 for a traveller and returns its form. Every mapped field must exist in the PDF. */
async function fill(tid = 't1') {
  const sel = `[data-fill="f241011"][data-tid="${tid}"]`;
  const before = saved.length;
  d.querySelector(sel).click();
  for (let i = 0; i < 100 && (saved.length === before || d.querySelector(sel).disabled); i++) await wait(50);
  assert.ok(saved.length > before, 'the form was downloaded');
  assert.equal(d.querySelector('#official').dataset.issues, '', 'every mapped field exists in the PDF with the right type and option');
  return (await PDFLib.PDFDocument.load(await bytes(saved.at(-1).data))).getForm();
}

const txt = (form, name) => form.getTextField(name).getText() ?? '';
const box = (form, name) => form.getCheckBox(name).isChecked();

/**
 * The option a radio group shows as chosen. Checks both the field value (/V) and what a PDF reader draws
 * (each button's /AS), so a value that is set but not visible still fails.
 */
function radio(form, name) {
  const group = form.getRadioGroup(name);
  const selected = group.getSelected();
  const value = group.acroField.getValue();
  const shown = group.acroField.getWidgets().filter(wd => {
    const as = wd.getAppearanceState();
    return as && as !== PDFLib.PDFName.of('Off');
  });
  if (selected === undefined) {
    assert.equal(shown.length, 0, `${name}: no button is drawn as chosen`);
  } else {
    assert.ok(shown.length > 0, `${name}: "${selected}" is set but no button is drawn as chosen`);
    for (const wd of shown) assert.equal(wd.getAppearanceState(), value, `${name}: the drawn button matches the value`);
  }
  return selected;
}

/** Asserts { text, radio, check } expectations; '' / undefined mean the field must stay empty. */
function expectFields(form, { text = {}, radios = {}, check = {} }) {
  for (const [n, v] of Object.entries(text)) {
    if (v instanceof RegExp) assert.match(txt(form, n), v, n); else assert.equal(txt(form, n), v, n);
  }
  for (const [n, v] of Object.entries(radios)) assert.equal(radio(form, n), v, n);
  for (const [n, v] of Object.entries(check)) assert.equal(box(form, n), v, n);
}

// Field names, for readability below
const F = {
  hostSur: 'Surname of the person who lives in Sweden',
  hostGiven: 'First name  of the person who lives in Sweden',
  hostDob: 'Date of birth of the person who lives in Sweden',
  hostCit: 'Citizenship of the person who lives in Sweden',
  hostAddr: 'Address of the person who lives in Sweden',
  hostSex: 'Sex of the person who lives in Sweden',
  hostPhone: 'Daytime telephone number of the person who lives in Sweden',
  hostEmail: 'Email address of the person who lives in Sweden',
  hostJob: 'Your profession or occupation',
  hostEmployer: 'Your employer',
  hostOther: 'Other income pension maintenance etc',
  hostSince: 'Employed since - the person who lives in Sweden',
  hostIncome: 'Annual income',
  sur: 'Surname Family name of the applicant',
  given: 'First names of the applicant',
  prev: 'Previous surnames of the applicant',
  dob: 'Date of birth of the applicant',
  cit: 'Citizenship of the applicant',
  sex: 'Sex of the applicant',
  residence: 'Present place of residence of the applicant',
  country: 'Country of the applicant',
  phone: 'Daytime telephone number of the applicant',
  email: 'Email address of the applicant',
  when: 'When and for how long will the applicant be visiting you in Sweden?',
  purpose: 'What is the purpose of the visit?',
  living: 'Where will the applicant be living during the visit?',
  others: 'Are any other persons applying for visa at the same time as the applicant?',
  othersWho: 'If yes state names and dates of birth',
  payApplicant: 'The applicant is paying for the upkeep during the visit',
  payMe: 'Me, I am paying for the upkeep during the visit',
  related: 'Are you related to the applicant?',
  relatedHow: 'If yes state in what way',
  known: 'How long have you known one another',
  marital: 'Marital status of the applicant',
  spouse: 'State the name of the applicants husband or wife or partner',
  support: 'How does the applicant support him or herself in his or her home country',
  job: 'Profession or occupation',
  employer: 'Employer',
  since: 'Employed since - the applicant',
  leave: 'Type of leave from work',
  leaveOther: 'Specify type of leave from work',
  sweden: 'Has the applicant been in Sweden during the last five-year period?',
  swedenWhen: 'If yes state when the applicant was in Sweden',
  relatives: 'Does the applicant have relatives who live in Sweden?',
  relativesWho: 'If yes state name age citizenship and in what way he or she is related to these persons',
  insurance: 'Does the applicant have travel medical insurance for the journey and stay in Sweden?',
  after: 'Where will he or she travel after visiting Sweden',
  permission: 'Has he or she permission to travel into that country'
};

// ---- The PDF itself -------------------------------------------------------------------------

test(`241011 has the fields, types and options the app expects (${realForms ? 'real official PDF' : 'stand-in PDF'})`, async t => {
  const form = (await PDFLib.PDFDocument.load(await formFile('241011'))).getForm();
  const kind = f => (f instanceof PDFLib.PDFTextField ? 'T' : f instanceof PDFLib.PDFCheckBox ? 'C' : f instanceof PDFLib.PDFRadioGroup ? 'R' : f.constructor.name);
  const inPdf = new Map(form.getFields().map(f => [f.getName(), f]));
  if (realForms) {
    // Printed in the CI log, so a changed form can be compared with test/form-fields.js
    const radios = form.getFields().filter(f => kind(f) === 'R').map(f => ({ name: f.getName(), options: f.getOptions() }));
    t.diagnostic('241011 radio groups: ' + JSON.stringify(radios));
  }
  for (const [type, name, options] of FIELDS.f241011) {
    const f = inPdf.get(name);
    assert.ok(f, `the PDF has field "${name}"`);
    assert.equal(kind(f), type, `"${name}" is the expected type`);
    if (type === 'R') assert.deepEqual(f.getOptions(), options, `"${name}" has the expected options`);
  }
});

test('every radio value the app can choose is an option in 241011', () => {
  const options = Object.fromEntries(FIELDS.f241011.filter(([type]) => type === 'R').map(([, n, o]) => [n, o]));
  const values = w.eval(`(() => {
    const keep = clone(state), out = [];
    for (const status of ['retired', 'employed', 'self', 'other'])
      for (const leave of [undefined, '', ...TRAVELLER_FIELDS.find(f => f[0] === 'leave')[3].map(o => o[0])])
        for (const marital of ['', 'Single', 'Married', 'Separated', 'Divorced', 'Widow(er)'])
          for (const relation of RELATIONS) {
            Object.assign(state.travellers[0], { status, leave, marital, relation });
            out.push(values241011(state.travellers[0]).radio);
          }
    state = keep;
    return JSON.stringify(out);
  })()`);
  for (const radios of JSON.parse(values)) {
    for (const [name, value] of Object.entries(radios)) {
      if (!value) continue;
      assert.ok(options[name], `"${name}" is a radio group in 241011`);
      assert.ok(options[name].includes(value), `"${value}" is an option of "${name}" (${options[name].join(' | ')})`);
    }
  }
});

// ---- Section 7: the applicant's occupation and leave from work -------------------------------

test('section 7: employed traveller, leave "Holiday"', async () => {
  await set('t1', 'status', 'employed');
  await set('t1', 'jobTitle', 'Electrical engineer');
  await set('t1', 'occupation', 'Ceylon Electricity Board, Colombo');
  await set('t1', 'employedSince', '1990');
  await set('t1', 'leave', 'Holiday');
  expectFields(await fill('t1'), {
    text: {
      [F.support]: 'Salary from employment',
      [F.job]: 'Electrical engineer',
      [F.employer]: 'Ceylon Electricity Board, Colombo',
      [F.since]: '1990'
    },
    radios: { [F.leave]: 'Holiday' }
  });
});

test('section 7: employed traveller, leave "Leave of absence"', async () => {
  await set('t1', 'leave', 'Leave of absence');
  expectFields(await fill('t1'), { radios: { [F.leave]: 'Leave of absence' } });
});

test('section 7: an employed traveller who never chose a leave type gets "Holiday"', async () => {
  w.eval("delete travellerById('t1').leave");
  expectFields(await fill('t1'), { radios: { [F.leave]: 'Holiday' } });
  await set('t1', 'leave', '');
  expectFields(await fill('t1'), { radios: { [F.leave]: 'Holiday' } });
});

test('section 7: the leave dropdown starts empty, so "Holiday" is only shown when chosen', async () => {
  await set('t1', 'leave', '');
  const el = d.querySelector('[data-t="t1"][data-f="leave"]');
  assert.equal(el.value, '');
  assert.equal(el.options[el.selectedIndex].textContent, 'Not working / not chosen');
  w.eval("delete travellerById('t1').leave; renderForms()");
  assert.equal(d.querySelector('[data-t="t1"][data-f="leave"]').value, '', 'nothing saved shows as empty, not as Holiday');
});

test('section 7: self-employed traveller, leave defaults to "Holiday"', async () => {
  await set('t1', 'status', 'self');
  await set('t1', 'jobTitle', 'Shop owner');
  await set('t1', 'occupation', 'Perera Stores, Kandy');
  await set('t1', 'leave', '');
  expectFields(await fill('t1'), {
    text: { [F.support]: 'Income from own business', [F.job]: 'Shop owner', [F.employer]: 'Perera Stores, Kandy', [F.since]: '' },
    radios: { [F.leave]: 'Holiday' }
  });
  await set('t1', 'leave', 'Leave of absence');
  expectFields(await fill('t1'), { radios: { [F.leave]: 'Leave of absence' } });
});

test('section 7: work status "Other" with leave "Holiday" chosen', async () => {
  await set('t1', 'status', 'other');
  await set('t1', 'leave', 'Holiday');
  expectFields(await fill('t1'), { text: { [F.support]: 'Supported by family' }, radios: { [F.leave]: 'Holiday' } });
  await set('t1', 'leave', 'Leave of absence');
  expectFields(await fill('t1'), { radios: { [F.leave]: 'Leave of absence' } });
});

test('section 7: retired traveller has no employer or leave', async () => {
  await set('t1', 'status', 'retired');
  await set('t1', 'leave', '');
  expectFields(await fill('t1'), {
    text: { [F.support]: 'Pension', [F.job]: 'Retired', [F.employer]: '', [F.since]: '', [F.leaveOther]: '' },
    radios: { [F.leave]: undefined }
  });
});

test('section 7: work status "Other" with no leave chosen', async () => {
  await set('t1', 'status', 'other');
  await set('t1', 'leave', '');
  await set('t1', 'jobTitle', '');
  expectFields(await fill('t1'), {
    text: { [F.support]: 'Supported by family', [F.job]: '', [F.employer]: '' },
    radios: { [F.leave]: undefined }
  });
  await set('t1', 'status', 'retired');
});

// ---- Section 1: the host ------------------------------------------------------------------

test('host full name → surname and first names', async () => {
  await set('host', 'name', 'Anil Kumara Silva');
  expectFields(await fill(), { text: { [F.hostSur]: 'Silva', [F.hostGiven]: 'Anil Kumara' } });
});

test('host surname overrides the last word of the name', async () => {
  await set('host', 'surname', 'Kumara Silva');
  expectFields(await fill(), { text: { [F.hostSur]: 'Kumara Silva', [F.hostGiven]: 'Anil' } });
  await set('host', 'surname', '');
  await set('host', 'name', 'Kasun Perera');
});

test('host personal identity number → date of birth field', async () => {
  await set('host', 'pnr', '19850704-5678');
  expectFields(await fill(), { text: { [F.hostDob]: '19850704-5678' } });
});

test('host gender → sex', async () => {
  await set('host', 'gender', 'female');
  expectFields(await fill(), { radios: { [F.hostSex]: 'Female' }, text: { [F.relativesWho]: /, my daughter$/ } });
  await set('host', 'gender', 'male');
  expectFields(await fill(), { radios: { [F.hostSex]: 'Male' }, text: { [F.relativesWho]: /, my son$/ } });
});

test('host citizenship, or "Swedish" from the status when empty', async () => {
  await set('host', 'citizenship', 'Swedish and Sri Lankan');
  expectFields(await fill(), { text: { [F.hostCit]: 'Swedish and Sri Lankan' } });
  await set('host', 'citizenship', '');
  expectFields(await fill(), { text: { [F.hostCit]: 'Swedish' } });
  await set('host', 'status', 'permanent');
  expectFields(await fill(), { text: { [F.hostCit]: '' } });
  await set('host', 'status', 'citizen');
  await set('host', 'citizenship', 'Swedish');
});

test('host street and city → address and where the applicant will live', async () => {
  await set('host', 'street', 'Storgatan 1');
  await set('host', 'city', '111 22 Stockholm');
  expectFields(await fill(), {
    text: { [F.hostAddr]: 'Storgatan 1, 111 22 Stockholm', [F.living]: 'With me at my home: Storgatan 1, 111 22 Stockholm' }
  });
});

test('host phone and email', async () => {
  await set('host', 'phone', '+46 70 999 88 77');
  await set('host', 'email', 'host@example.com');
  expectFields(await fill(), { text: { [F.hostPhone]: '+46 70 999 88 77', [F.hostEmail]: 'host@example.com' } });
});

test('host job, employer, employed since and other income', async () => {
  await set('host', 'job', 'Nurse');
  await set('host', 'employer', 'Region Uppsala');
  await set('host', 'employedSince', '2019');
  await set('host', 'otherIncome', 'Rental income SEK 3,000 a month');
  expectFields(await fill(), {
    text: { [F.hostJob]: 'Nurse', [F.hostEmployer]: 'Region Uppsala', [F.hostSince]: '2019', [F.hostOther]: 'Rental income SEK 3,000 a month' }
  });
});

test('host monthly salary → annual income', async () => {
  await set('host', 'salary', '45 000');
  expectFields(await fill(), { text: { [F.hostIncome]: 'SEK 540,000' } });
  await set('host', 'salary', '');
  expectFields(await fill(), { text: { [F.hostIncome]: '' } });
});

// ---- Section 2: the applicant -------------------------------------------------------------

test('applicant full name → surname and first names', async () => {
  await set('t1', 'name', 'Sunil Bandara Perera');
  expectFields(await fill(), { text: { [F.sur]: 'Perera', [F.given]: 'Sunil Bandara' } });
});

test('applicant surname overrides the last word of the name', async () => {
  await set('t1', 'surname', 'Bandara Perera');
  expectFields(await fill(), { text: { [F.sur]: 'Bandara Perera', [F.given]: 'Sunil' } });
  await set('t1', 'surname', '');
});

test('applicant previous surname', async () => {
  await set('t1', 'prevSurname', 'Bandara');
  expectFields(await fill(), { text: { [F.prev]: 'Bandara' } });
});

test('applicant date of birth → YYYYMMDD', async () => {
  await set('t1', 'dob', '1957-01-09');
  expectFields(await fill(), { text: { [F.dob]: '19570109' } });
});

test('applicant sex', async () => {
  await set('t1', 'sex', 'Female');
  expectFields(await fill(), { radios: { [F.sex]: 'Female' } });
  await set('t1', 'sex', 'Male');
  expectFields(await fill(), { radios: { [F.sex]: 'Male' } });
});

test('applicant address, country and citizenship', async () => {
  await set('t1', 'address', 'No. 5, Lake Road, Kandy');
  expectFields(await fill(), {
    text: { [F.residence]: 'No. 5, Lake Road, Kandy', [F.country]: 'Sri Lanka', [F.cit]: 'Sri Lankan' }
  });
});

test('applicant phone and email', async () => {
  await set('t1', 'phone', '+94 71 000 1111');
  await set('t1', 'email', 'applicant@example.com');
  expectFields(await fill(), { text: { [F.phone]: '+94 71 000 1111', [F.email]: 'applicant@example.com' } });
});

// ---- Sections 3–4: the visit and who pays ---------------------------------------------------

test('trip dates → when and for how long', async () => {
  await set('trip', 'arrive', '2027-05-01');
  await set('trip', 'depart', '2027-06-30');
  expectFields(await fill(), { text: { [F.when]: '1 May 2027 to 30 Jun 2027 (61 days)' } });
});

test('trip purpose', async () => {
  await set('trip', 'purpose', 'to meet their new grandchild');
  expectFields(await fill(), { text: { [F.purpose]: 'Family visit: to meet their new grandchild' } });
});

test('who pays → upkeep boxes', async () => {
  await set('trip', 'payer', 'host');
  expectFields(await fill(), { check: { [F.payMe]: true, [F.payApplicant]: false } });
  await set('trip', 'payer', 'self');
  expectFields(await fill(), { check: { [F.payMe]: false, [F.payApplicant]: true } });
  await set('trip', 'payer', 'accom');
  expectFields(await fill(), { check: { [F.payMe]: true, [F.payApplicant]: true } });
  await set('trip', 'payer', 'host');
});

// ---- Sections 5–6: relationship and family --------------------------------------------------

test('relationship "Father" → related, in what way, known all my life, relatives in Sweden', async () => {
  await set('t1', 'relation', 'Father');
  expectFields(await fill(), {
    radios: { [F.related]: 'Yes', [F.relatives]: 'Yes' },
    text: { [F.relatedHow]: 'The applicant is my father', [F.known]: 'All my life', [F.relativesWho]: /^Kasun Perera, \d+, Swedish, my son$/ }
  });
});

test('relationship "Father-in-law" leaves how long known for the host to write', async () => {
  await set('t1', 'relation', 'Father-in-law');
  expectFields(await fill(), { text: { [F.relatedHow]: 'The applicant is my father-in-law', [F.known]: '' } });
});

test('relationship "Friend" → not related, nothing about relatives', async () => {
  await set('t1', 'relation', 'Friend');
  expectFields(await fill(), {
    radios: { [F.related]: 'No', [F.relatives]: undefined },
    text: { [F.relatedHow]: '', [F.known]: '', [F.relativesWho]: '' }
  });
  await set('t1', 'relation', 'Father');
});

test('civil status → marital status', async () => {
  for (const [app, pdf] of [['Single', 'Unmarried'], ['Divorced', 'Divorced'], ['Widow(er)', 'Widowed'], ['Separated', undefined], ['Married', 'Married']]) {
    await set('t1', 'marital', app);
    expectFields(await fill(), { radios: { [F.marital]: pdf } });
  }
});

test('spouse name, typed or from the other traveller', async () => {
  expectFields(await fill(), { text: { [F.spouse]: 'Kamala Perera' } });
  await set('t1', 'spouse', 'Kamala Devi Perera');
  expectFields(await fill(), { text: { [F.spouse]: 'Kamala Devi Perera' } });
  await set('t1', 'marital', 'Single');
  expectFields(await fill(), { text: { [F.spouse]: '' } });
  await set('t1', 'marital', 'Married');
});

// ---- Section 8: earlier visits, insurance, onward travel ------------------------------------

test('in Sweden during the last five years', async () => {
  await set('t1', 'sweden5y', 'Yes');
  await set('t1', 'swedenWhen', 'June–August 2023');
  expectFields(await fill(), { radios: { [F.sweden]: 'Yes' }, text: { [F.swedenWhen]: 'June–August 2023' } });
  await set('t1', 'sweden5y', 'No');
  expectFields(await fill(), { radios: { [F.sweden]: 'No' }, text: { [F.swedenWhen]: '' } });
});

test('travel insurance ticked on the checklist', async () => {
  await tick('t1', 'ins', true);
  expectFields(await fill(), { radios: { [F.insurance]: 'Yes' } });
  await tick('t1', 'ins', false);
  expectFields(await fill(), { radios: { [F.insurance]: undefined } });
});

test('onward travel and permission are always filled', async () => {
  expectFields(await fill(), {
    text: { [F.after]: 'Return home to Sri Lanka', [F.permission]: 'Yes, Sri Lankan citizen' }
  });
});

// Last: removes a traveller
test('other travellers applying at the same time', async () => {
  expectFields(await fill('t1'), { radios: { [F.others]: 'Yes' }, text: { [F.othersWho]: 'Kamala Perera, born 20 Nov 1959' } });
  d.querySelector('[data-rm="t2"]').click();
  await wait(200);
  expectFields(await fill('t1'), { radios: { [F.others]: 'No' }, text: { [F.othersWho]: '' } });
  assert.deepEqual(errors, []);
});
