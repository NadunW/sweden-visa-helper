'use strict';
// Pre-fills the official PDF forms in the browser with pdf-lib:
//  - 241011 Invitation (Migrationsverket), one per traveller, signed by the host
//  - 119031 Schengen visa application, one per traveller, signed by the traveller
// The field names below must match the PDFs exactly; test/form-fields.js records them.

const pdfCache = {};

const loadPdfLib = async () => {
  if (!window.PDFLib) await loadScript('https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js');
  return window.PDFLib;
};

/** The blank form: the copy downloaded at build time (forms/*.pdf), else the official URL. */
const formBytes = async key => {
  if (pdfCache[key]) return pdfCache[key];
  for (const url of [PDF_FORMS[key].file, OFFICIAL_URLS[key]]) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const bytes = await res.arrayBuffer();
      if (bytes.byteLength > 1000) return (pdfCache[key] = bytes);
    } catch (e) { /* try the next source */ }
  }
  throw new Error('form-unavailable');
};

/** Replaces characters the standard Helvetica font can't draw. */
const pdfSafe = x => String(x ?? '').normalize('NFC').replace(/[^\n\x20-\x7E\xA0-\xFF–—‘’“”•€]/g, '?');

/**
 * Fills form `key` with { text, check, radio } values (empty values are skipped).
 * Returns { bytes, missing } where missing lists field names not found in the PDF.
 */
const fillPdf = async (key, values) => {
  const P = await loadPdfLib();
  const doc = await P.PDFDocument.load((await formBytes(key)).slice(0));
  const form = doc.getForm();
  const missing = [];
  const set = (fields, apply) => {
    for (const [name, value] of Object.entries(fields)) {
      if (!value) continue;
      try { apply(name, value); } catch (e) { missing.push(name); }
    }
  };
  set(values.text, (n, v) => form.getTextField(n).setText(pdfSafe(v)));
  set(values.check, n => form.getCheckBox(n).check());
  set(values.radio, (n, v) => form.getRadioGroup(n).select(v));

  // The official PDFs carry Adobe 'extended features' rights (/Perms /UR3) and SigFlags=2 (append only). Any change breaks
  // that signature, and Adobe Reader then locks every field. Drop them so the filled form stays editable in all readers.
  doc.catalog.delete(P.PDFName.of('Perms'));
  form.acroForm.dict.delete(P.PDFName.of('SigFlags'));

  // Some official PDFs store a field box upside down (e.g. 119031 field 19 'Telephone no'); the text would then be drawn outside it
  for (const field of form.getFields()) {
    for (const widget of field.acroField.getWidgets()) {
      const r = widget.getRectangle();
      if (r.width < 0 || r.height < 0) {
        widget.setRectangle({ x: Math.min(r.x, r.x + r.width), y: Math.min(r.y, r.y + r.height), width: Math.abs(r.width), height: Math.abs(r.height) });
      }
    }
  }
  try { form.updateFieldAppearances(await doc.embedFont(P.StandardFonts.Helvetica)); } catch (e) { /* keep the reader's defaults */ }
  return { bytes: await doc.save(), missing };
};

// ---- Field values ---------------------------------------------------------------------------

const yyyymmdd = iso => (isDate(iso) ? iso.replace(/-/g, '') : '');

const values241011 = t => {
  const h = state.host, trip = state.trip;
  const hp = nameParts(h.name, h.surname), tp = nameParts(t.name, t.surname);
  const others = state.travellers.filter(o => o.id !== t.id);
  const n = stayLength(), pay = trip.payer, related = t.relation !== 'Friend';
  const hostDob = /^\d{8}/.test(h.pnr || '') ? `${h.pnr.slice(0, 4)}-${h.pnr.slice(4, 6)}-${h.pnr.slice(6, 8)}` : '';
  const hostAge = hostDob ? ageOn(hostDob, TODAY) : null;
  const citizenship = h.citizenship || (h.status === 'citizen' ? 'Swedish' : '');
  const salary = Number(String(h.salary || '').replace(/\D/g, ''));
  return {
    text: {
      'Surname of the person who lives in Sweden': hp.sur,
      'First name  of the person who lives in Sweden': hp.given,
      'Date of birth of the person who lives in Sweden': h.pnr,
      'Citizenship of the person who lives in Sweden': citizenship,
      'Address of the person who lives in Sweden': hostAddress(),
      'Daytime telephone number of the person who lives in Sweden': h.phone,
      'Email address of the person who lives in Sweden': h.email,
      'Your profession or occupation': h.job,
      'Your employer': h.employer,
      'Other income pension maintenance etc': h.otherIncome,
      'Employed since - the person who lives in Sweden': h.employedSince,
      'Annual income': salary ? `SEK ${(salary * 12).toLocaleString('en-US')}` : '',
      'Surname Family name of the applicant': tp.sur,
      'First names of the applicant': tp.given,
      'Previous surnames of the applicant': t.prevSurname,
      'Date of birth of the applicant': yyyymmdd(t.dob),
      'Citizenship of the applicant': 'Sri Lankan',
      'Present place of residence of the applicant': t.address,
      'Country of the applicant': 'Sri Lanka',
      'Daytime telephone number of the applicant': t.phone,
      'Email address of the applicant': t.email,
      'When and for how long will the applicant be visiting you in Sweden?': n ? `${formatDate(trip.arrive)} to ${formatDate(trip.depart)} (${n} days)` : '',
      'What is the purpose of the visit?': `${related ? 'Family visit' : 'Visit'}: ${trip.purpose || ''}`,
      'Where will the applicant be living during the visit?': hostAddress() ? `With me at my home: ${hostAddress()}` : '',
      'If yes state names and dates of birth': others.map(o => `${o.name}${isDate(o.dob) ? ', born ' + formatDate(o.dob) : ''}`).join('\n'),
      'If yes state in what way': related ? `The applicant is my ${(t.relation || '').toLowerCase()}` : '',
      'How long have you known one another': ['Father', 'Mother', 'Brother', 'Sister'].includes(t.relation) ? 'All my life' : '',
      'State the name of the applicants husband or wife or partner': t.marital === 'Married' ? spouseOf(t) : '',
      'How does the applicant support him or herself in his or her home country': {
        retired: 'Pension', employed: 'Salary from employment', self: 'Income from own business', other: 'Supported by family'
      }[t.status],
      'Profession or occupation': t.status === 'retired' ? 'Retired' : t.jobTitle,
      'Employer': t.status === 'employed' || t.status === 'self' ? t.occupation : '',
      'Employed since - the applicant': t.status === 'employed' ? t.employedSince : '',
      'If yes state when the applicant was in Sweden': t.sweden5y === 'Yes' ? t.swedenWhen : '',
      'If yes state name age citizenship and in what way he or she is related to these persons': related && h.name
        ? [h.name, hostAge, citizenship, `my ${hostWord(t)}`].filter(x => x !== null && x !== '').join(', ')
        : '',
      'Where will he or she travel after visiting Sweden': 'Return home to Sri Lanka',
      'Has he or she permission to travel into that country': 'Yes, Sri Lankan citizen'
    },
    check: {
      'The applicant is paying for the upkeep during the visit': pay !== 'host',
      'Me, I am paying for the upkeep during the visit': pay !== 'self'
    },
    radio: {
      'Sex of the person who lives in Sweden': h.gender === 'female' ? 'Female' : 'Male',
      'Sex of the applicant': t.sex,
      'Are any other persons applying for visa at the same time as the applicant?': others.length ? 'Yes' : 'No',
      'Are you related to the applicant?': related ? 'Yes' : 'No',
      'Marital status of the applicant': { Single: 'Unmarried', Married: 'Married', Divorced: 'Divorced', 'Widow(er)': 'Widowed' }[t.marital],
      // A leave type the user chose is always used; employed and self-employed travellers default to holiday
      'Type of leave from work': t.leave || (t.status === 'employed' || t.status === 'self' ? 'Holiday' : ''),
      'Has the applicant been in Sweden during the last five-year period?': t.sweden5y || 'No',
      'Does the applicant have relatives who live in Sweden?': related ? 'Yes' : '',
      'Does the applicant have travel medical insurance for the journey and stay in Sweden?': state.checks[travellerPrefix(t) + 'ins'] ? 'Yes' : ''
    }
  };
};

const values119031 = t => {
  const h = state.host, trip = state.trip;
  const hp = nameParts(h.name, h.surname), tp = nameParts(t.name, t.surname);
  const pay = trip.payer, fingerprints = t.fingerprints === 'Yes';
  return {
    text: {
      '1 Surname': tp.sur,
      '2 Surname at birth': t.prevSurname,
      '3 First names': tp.given,
      '4 Date of birth': formatDmy(t.dob),
      '5 Place of birth': t.placeOfBirth,
      '6 Country of birth': 'Sri Lanka',
      '7 Current nationality': 'Sri Lankan',
      '11 National identity number': t.nic,
      '13 Number of travel document': t.passport,
      '14 Date of issue': formatDmy(t.issued),
      '15 Valid until': formatDmy(t.expiry),
      '16 Issued by country': t.issuedBy || 'Sri Lanka',
      '19 Applicants home address and email address': [t.address, t.email].filter(Boolean).join('\n'),
      '19 Telephone no': t.phone,
      '21 Current occupation': { retired: 'Retired', employed: t.jobTitle || 'Employed', self: t.jobTitle || 'Self-employed', other: 'Not employed' }[t.status],
      '22 Employer and employers address and telephone number': t.status === 'employed' || t.status === 'self' ? t.occupation : '',
      '24 Additional information on purpose of stay': h.name ? `Visiting my ${hostWord(t)} ${h.name}${hostTown() ? ' in ' + hostTown() : ''}, Sweden` : '',
      '25 Member State of main destination': 'Sweden',
      '26 Member State of first entry': trip.firstEntry || 'Sweden',
      '27 Intended date of arrival of the first intended stay in the Schengen area': formatDmy(trip.arrive),
      '27 Intended date of departure from the Schengen area after the first intended stay': formatDmy(trip.depart),
      '28 Date fingerprints previously were collected': fingerprints ? formatDmy(t.fpDate) : '',
      '28 Number of the visa, if known': fingerprints ? t.prevVisa : '',
      '30 Surname and first name of the inviting persons': h.name ? `${hp.sur}, ${hp.given}` : '',
      '30 Address and email address of inviting persons': [hostAddress() ? hostAddress() + ', Sweden' : '', h.email].filter(Boolean).join('\n'),
      '30 Telephone no. of inviting persons': h.phone
    },
    check: {
      '23 Purpose(s) of the journey - Visiting family or friends': true,
      '32 Cost of travelling and living during the applicant’s stay is covered by the applicant himself or herself': pay !== 'host',
      '32 Cost of travelling and living during the applicant’s stay is covered by a sponsor': true,
      '32 Cost is covered by a sponsor referred to in field 31 or 32': true,
      '32 Means of support by the applicant - Cash': pay !== 'host',
      '32 Means of support by the applicant - Prepaid transport': pay !== 'host',
      '32 Means of support by a sponsor - Accommodation provided': true,
      '32 Means of support by a sponsor - All expenses covered during the stay': pay === 'host',
      '32 Means of support by a sponsor - Prepaid transport': pay === 'host'
    },
    radio: {
      '8 Sex': t.sex,
      '9 Civil status': t.marital,
      '12 Type of travel document': 'Ordinary passport',
      '20 Residence in a country other than the country of current nationality': 'No',
      '27 Number of entries requested': trip.entries || 'Single entry',
      '28 Fingerprints collected previously for the purpose of applying for a Schengen visa': t.fingerprints || 'No'
    }
  };
};

const PDF_FORMS = {
  f241011: { file: 'forms/241011.pdf', title: 'Invitation 241011', values: values241011 },
  f119031: { file: 'forms/119031.pdf', title: 'Application 119031', values: values119031 }
};

/** Fills a traveller's form; the names of fields missing from the PDF go on #official for checking. */
const fillTravellerForm = async (key, t) => {
  const { bytes, missing } = await fillPdf(key, PDF_FORMS[key].values(t));
  $('#official').dataset.issues = missing.join('|');
  return bytes;
};

const formFileName = (key, t) => `Form ${key.slice(1)} - ${safeFileName(t.name || 'traveller')}.pdf`;

/** Key details the forms need that are still empty, for the "Still empty" note. */
const formGaps = t => {
  const h = state.host;
  const needed = [
    [t.name, 'name'], [t.dob, 'date of birth'], [t.sex, 'sex'], [t.placeOfBirth, 'place of birth'], [t.marital, 'civil status'],
    [t.nic, 'NIC'], [t.passport, 'passport number'], [t.issued, 'passport issue date'], [t.expiry, 'passport expiry'],
    [t.address, 'address'], [t.phone, 'phone'], [t.email, 'email'],
    [state.trip.arrive && state.trip.depart, 'travel dates'],
    [h.name, "host's name"], [h.pnr, "host's personal number"], [h.street, "host's address"], [h.phone, "host's phone"]
  ];
  return needed.filter(([value]) => !value).map(([, label]) => label);
};
