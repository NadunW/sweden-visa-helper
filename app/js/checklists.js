'use strict';
// Checklist items for the host and each traveller, built from the Embassy of Sweden's
// Visiting Family/Friends checklist for Sri Lanka, plus progress and check keys.
//
// Each item is { id, title, note }. Ticks and uploads are stored under a check key:
// 'h:<id>' for the host and 't:<travellerId>:<id>' for a traveller.

const item = (id, title, note = '') => ({ id, title, note });

const HOST_PREFIX = 'h:';

/** The bank-statement note: how much money they should show for this stay. */
const fundsNote = perTraveller => {
  const f = requiredFunds();
  if (!f) return 'Add the travel dates under Trip & host to see how much money they should show.';
  const people = perTraveller ? 1 : f.n;
  return `Should show at least ${formatSek(perTraveller ? f.perPerson : f.total)} (${fundsSum(f, people)}), plus money for the return flights.`;
};
const travellerPrefix = t => `t:${t.id}:`;

const hostItems = () => {
  const n = state.travellers.length;
  const relations = state.travellers.map(t => t.relation);
  const items = [
    item('h241011', `Invitation form 241011 – ${n} ${n > 1 ? 'forms, one per traveller' : 'form'}`, 'Download it pre-filled under Letters, check it, then sign by hand. One per applicant.'),
    item('hpb', 'Personbevis "Inbjudan" from Skatteverket', 'Order by post first; must be no older than 3 months on the submission day. No stamp needed.'),
    item('hid', 'Copy of your passport or Swedish ID card', 'A residence permit card alone does not count as ID.')
  ];
  if (state.host.status !== 'citizen') {
    items.push(item('hrp', 'Copy of your residence permit card, front and back', 'Needed because you are not a Swedish citizen.'));
  }
  if (state.trip.payer !== 'self') {
    items.push(item('hpay', 'Your last 3 months of payslips (or pension statements)', 'Shows you can support the visit.'));
    items.push(item('hbank', 'Your last 3 months of bank statements', fundsNote(false)));
  }

  const kinship = [];
  if (relations.some(r => r === 'Father' || r === 'Mother')) kinship.push('your birth certificate naming your parents');
  if (relations.some(r => r.includes('in-law'))) kinship.push("your spouse's birth certificate and your marriage certificate");
  if (relations.some(r => r === 'Brother' || r === 'Sister')) kinship.push("your birth certificate and your sibling's, showing the same parents");
  if (relations.includes('Other relative')) kinship.push('certificates linking you through the family');
  if (kinship.length) {
    items.push(item('hkin', 'Kinship proof: ' + kinship.join('; '), 'Sri Lankan certificates in English, or with an English translation naming the translator and date.'));
  }

  items.push(
    item('hcov', 'Host cover letter, signed', 'Generated under Letters.'),
    item('hemp', 'Optional: employment certificate (anställningsintyg) and rental contract or deed', 'Strengthens the invitation.'),
    item('hsend', 'Pack sent to Sri Lanka (scans by email, originals by courier)', 'Keep a scanned copy yourself.')
  );
  return items;
};

const travellerItems = t => {
  const items = [
    item('pass', 'Current passport', 'Valid 3 months after the return date, issued within 10 years, 2 blank pages.'),
    item('old', 'All previous passports', 'Whatever their condition; a note if one is lost.'),
    item('photo', 'One photo, white background, 35–40 mm wide', 'Under 6 months old, no teeth showing, no tinted glasses.'),
    item('form', 'Application form 119031, typed, printed back-to-back, signed', 'Download it pre-filled under Letters, check every field, then sign.'),
    item('ins', 'Travel medical insurance, €30,000, whole trip, all Schengen countries', 'Credit-card insurance is not accepted.'),
    item('fly', 'Return flight reservation', 'A reservation only; buy tickets after the visa.'),
    item('bank', 'Bank statements for the last 3 months', 'Explain any large recent deposits.' + (state.trip.payer === 'self' ? ' ' + fundsNote(true) : '')),
    item('bal', 'Bank balance confirmation letter', 'From the same bank, recent date.')
  ];
  if (t.status === 'retired') {
    items.push(item('pen', 'Pension proof', '3 months of bank statements showing the pension, or the pensioner book.'));
  }
  if (t.status === 'employed') {
    items.push(
      item('pay', 'Payslips for the last 3 months'),
      item('con', 'Employment contract and EPF proof'),
      item('leave', 'Employer letter confirming approved leave', 'Paid or unpaid, with the travel dates.')
    );
  }
  if (t.status === 'self') {
    items.push(item('breg', 'Business registration'), item('bbank', 'Business bank statements for the last 3 months'));
  }
  if (t.status === 'other') {
    items.push(item('sup', 'Proof of who supports you financially', "For example a family member's bank statements and a letter."));
  }
  items.push(item('gn', 'Grama Niladhari letter certified by the Divisional Secretary', 'Proof of residence or property in Sri Lanka.'));
  if (isMinor(t)) {
    items.push(item('minor', 'Consent letter signed by both parents (or the absent parent)', 'Plus birth certificate; required for under-18s.'));
  }
  items.push(
    item('appt', 'VFS appointment booked', 'One slot per traveller; bring the appointment letter.'),
    item('copies', 'Copies of passport biodata page and all used pages', 'A4, unstapled.'),
    item('deeds', 'Optional: property deeds or other proof of ties', 'Helps show you will return.'),
    item('cov', 'Applicant cover letter, signed', 'Generated under Letters.'),
    item('hpack', 'Copy of the host pack (form 241011 and attachments)', 'From the host checklist.'),
    item('chk', 'Embassy checklist, ticked and signed', 'Goes on top of the file.')
  );
  return items;
};

/** Buttons shown next to an item: [href, label]. '#…' links switch section. */
const ITEM_LINKS = {
  h241011: [OFFICIAL_URLS.f241011, 'Get form 241011'],
  hpb: [OFFICIAL_URLS.personbevis, 'Order from Skatteverket'],
  hcov: ['#letters', 'Open letter'],
  form: [OFFICIAL_URLS.f119031, 'Get form 119031'],
  photo: [OFFICIAL_URLS.photo, 'Photo rules'],
  chk: [OFFICIAL_URLS.checklist, 'Get Embassy checklist'],
  appt: [OFFICIAL_URLS.booking, 'Book at VFS'],
  cov: ['#letters', 'Open letter'],
  hpack: ['#checklist', 'See host list']
};

/** Order of a traveller's documents in the file handed in at VFS. */
const SUBMISSION_ORDER = ['chk', 'appt', 'pass', 'old', 'photo', 'form', 'ins', 'fly', 'hpack', 'pen', 'pay', 'con', 'leave', 'breg', 'bbank', 'sup', 'gn', 'bank', 'bal', 'minor', 'copies', 'cov', 'deeds'];
const submissionRank = id => {
  const i = SUBMISSION_ORDER.indexOf(id);
  return i < 0 ? 99 : i;
};
const inSubmissionOrder = items => items.slice().sort((a, b) => submissionRank(a.id) - submissionRank(b.id));

/** Every check key, for the overall "documents ready" meter. */
const allCheckKeys = () => [
  ...hostItems().map(i => HOST_PREFIX + i.id),
  ...state.travellers.flatMap(t => travellerItems(t).map(i => travellerPrefix(t) + i.id))
];

/** [done, total] for a list of check keys. */
const progress = keys => [keys.filter(k => state.checks[k]).length, keys.length];

/** "Sunil Perera - Current passport", used to name uploads in Google Drive. */
const checkKeyLabel = key => {
  const parts = key.split(':');
  if (parts[0] === 'h') {
    const it = hostItems().find(i => i.id === parts[1]);
    return 'Host - ' + (it ? shortTitle(it.title) : parts[1]);
  }
  const t = travellerById(parts[1]);
  const it = t ? travellerItems(t).find(i => i.id === parts[2]) : null;
  return safeFileName((t && t.name) || 'Traveller') + ' - ' + (it ? shortTitle(it.title) : parts[2]);
};
