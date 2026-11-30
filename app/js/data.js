'use strict';
// The data model: official links, fees, the sample family, the form field definitions,
// the saved state (`state`) and helpers that read it.

const STORAGE_KEY = 'sweden-visa-helper-v1';

/** Fees at VFS Colombo in LKR, as listed on 27 Nov 2026 (visa fee: adult 12+, child 6–11, under 6 free). */
const FEES = { adult: 34532, child: 17266, vfs: 24440 };

/**
 * Money each visitor must have for every day in Sweden (SEK), on top of the return journey.
 * Migrationsverket's reference amount, SEK 700 since 15 April 2026 (SFS 2026:92; was SEK 450).
 * The host may cover it, and then shows it with their own payslips and bank statements.
 */
const DAILY_FUNDS_SEK = 700;

const OFFICIAL_URLS = {
  f241011: 'https://www.migrationsverket.se/download/18.2cd2e409193b84c506a3624e/1738228006294/241011_Inbjudan_en.pdf',
  f119031: 'https://assets.ctfassets.net/xxg4p8gt3sg6/1bgBfBR18DvGYHd9bhvFpE/de669d6afd5657f806bbbcce23209f86/sweden-visa-application-form-english.pdf',
  checklist: 'https://assets.ctfassets.net/xxg4p8gt3sg6/4t6pINDUK6VbiEThiQgoTJ/1388464ec236abd28beea855a18f7212/Visiting_Relatives_And_Friends_Visa.pdf',
  personbevis: 'https://www.skatteverket.se/privat/folkbokforing/personbevis/personbevisen/invitationinbjudan.5.361dc8c15312eff6fd15ea3.html',
  booking: 'https://visa.vfsglobal.com/lka/en/swe/book-an-appointment',
  photo: 'https://visa.vfsglobal.com/lka/en/swe/visa-type#visitingrelativesandfriendsvisa'
};

// ---- Sample and blank data ------------------------------------------------------------------

/** A fictional family shown on first visit so every screen has something to look at. */
const SAMPLE = {
  sample: true,
  checks: {},
  trip: {
    arrive: '2027-04-15', depart: '2027-06-28', from: 'Colombo (CMB)', to: 'Stockholm Arlanda (ARN)', flightOut: '', flightBack: '',
    purpose: 'a family visit, to spend time with us and their grandchildren', payer: 'host',
    plans: 'Family time at home in Uppsala, day trips to Stockholm', other: ''
  },
  host: {
    name: 'Kasun Perera', gender: 'male', pnr: '19880312-1234', street: 'Svartbäcksgatan 10', city: '753 20 Uppsala',
    phone: '+46 70 123 45 67', email: 'kasun.perera@example.com', status: 'citizen', job: 'Software engineer',
    employer: 'Example Tech AB', salary: '52000', citizenship: 'Swedish', employedSince: '2016'
  },
  travellers: [
    {
      id: 't1', name: 'Sunil Perera', relation: 'Father', dob: '1956-06-02', sex: 'Male', placeOfBirth: 'Kandy', marital: 'Married',
      email: 'sunil.perera@example.com', nic: '195615400123', passport: 'N1234567', issued: '2022-03-10', expiry: '2032-03-09',
      address: 'No. 24, Temple Road, Kandy', phone: '+94 77 123 4567', status: 'retired', occupation: 'Ceylon Electricity Board',
      income: '85000', ties: 'I own our family home in Kandy, and our younger daughter and her family live near us.'
    },
    {
      id: 't2', name: 'Kamala Perera', relation: 'Mother', dob: '1959-11-20', sex: 'Female', placeOfBirth: 'Matale', marital: 'Married',
      email: '', nic: '195982500456', passport: 'N7654321', issued: '2021-08-05', expiry: '2031-08-04',
      address: 'No. 24, Temple Road, Kandy', phone: '+94 77 765 4321', status: 'retired', occupation: 'teaching (Government school)',
      income: '60000', ties: 'Our home in Kandy is jointly owned with my husband, and our younger daughter lives nearby.'
    }
  ]
};

const blankTraveller = () => ({
  id: uid(), name: '', relation: 'Father', dob: '', nic: '', passport: '', issued: '', expiry: '',
  address: '', phone: '', status: 'retired', occupation: '', income: '', ties: ''
});

const blankState = () => ({
  sample: false,
  checks: {},
  trip: { arrive: '', depart: '', from: 'Colombo (CMB)', to: 'Stockholm Arlanda (ARN)', flightOut: '', flightBack: '', purpose: 'a family visit', payer: 'host', plans: '', other: '' },
  host: { name: '', gender: 'male', pnr: '', street: '', city: '', phone: '', email: '', status: 'citizen', job: '', employer: '', salary: '' },
  travellers: [blankTraveller()]
});

const clone = x => JSON.parse(JSON.stringify(x));

/** True for data saved by this helper (export file, Drive copy, browser storage). */
const isStateData = d => !!(d && d.trip && d.host && Array.isArray(d.travellers));

// ---- Saved state ----------------------------------------------------------------------------

const loadState = () => {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); } catch (e) { /* storage blocked */ }
  return saved && saved.trip ? saved : clone(SAMPLE);
};

/** The family's details. Reassigned when starting blank, importing or loading from Drive. */
let state = loadState();

const writeLocal = () => {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* storage blocked */ }
};

/** Saves after a change: stamps the time, keeps a browser copy and queues a Drive save. */
const saveState = () => {
  state.updatedAt = Date.now();
  writeLocal();
  scheduleDriveSave();
};

/** Replaces the whole state (blank, import, Drive); the caller decides how to save it. */
const replaceState = next => {
  next.checks = next.checks || {};
  state = next;
};

// ---- Form fields ----------------------------------------------------------------------------
// [key, label, type = 'text', options or placeholder]. Type 'heading' starts a sub-section.

const selectOptions = values => values.map(x => [x, x]);

const TRIP_FIELDS = [
  ['arrive', 'Arrival in Sweden', 'date'],
  ['depart', 'Departure from Sweden', 'date'],
  ['from', 'Flying from'],
  ['to', 'Arriving at'],
  ['flightOut', 'Outbound flight', 'text', 'e.g. UL 503 via Doha'],
  ['flightBack', 'Return flight', 'text'],
  ['payer', 'Who pays', 'select', [
    ['host', 'Host pays everything'],
    ['accom', 'Travellers pay flights; host pays stay and daily costs'],
    ['self', 'Travellers pay; host gives free accommodation']
  ]],
  ['purpose', 'Purpose of the visit', 'text'],
  ['plans', 'Plans during the stay (for the itinerary)', 'textarea'],
  ['other', 'Other Schengen countries, if any', 'text', 'Sweden must be the main destination'],
  ['entries', 'Entries requested', 'select', selectOptions(['Single entry', 'Two entries', 'Multiple entries'])],
  ['firstEntry', 'Schengen country of first entry', 'text', 'Sweden']
];

const HOST_FIELDS = [
  ['name', 'Full name'],
  ['gender', 'You are their', 'select', [['male', 'Son / brother (male)'], ['female', 'Daughter / sister (female)']]],
  ['pnr', 'Personal identity number', 'text', 'YYYYMMDD-XXXX'],
  ['status', 'Status in Sweden', 'select', [['citizen', 'Swedish citizen'], ['permanent', 'Permanent residence permit'], ['temporary', 'Temporary residence permit']]],
  ['street', 'Street address'],
  ['city', 'Postcode and city'],
  ['phone', 'Phone'],
  ['email', 'Email'],
  ['job', 'Job title'],
  ['employer', 'Employer'],
  ['salary', 'Monthly gross salary (SEK)', 'text'],
  ['_h', 'For the official forms', 'heading'],
  ['surname', 'Surname (family name)', 'text', 'Leave empty to use your last name'],
  ['citizenship', 'Citizenship', 'text', 'e.g. Swedish'],
  ['employedSince', 'Employed since', 'text', 'e.g. 2016'],
  ['otherIncome', 'Other income (pension, etc.)', 'text']
];

const RELATIONS = ['Father', 'Mother', 'Father-in-law', 'Mother-in-law', 'Brother', 'Sister', 'Other relative', 'Friend'];

const TRAVELLER_FIELDS = [
  ['name', 'Full name exactly as in passport'],
  ['relation', 'Relationship to the host', 'select', selectOptions(RELATIONS)],
  ['dob', 'Date of birth', 'date'],
  ['nic', 'NIC number'],
  ['passport', 'Passport number'],
  ['issued', 'Passport issued', 'date'],
  ['expiry', 'Passport expires', 'date'],
  ['phone', 'Phone'],
  ['address', 'Home address in Sri Lanka', 'text'],
  ['status', 'Work status', 'select', [['retired', 'Retired / pensioner'], ['employed', 'Employed'], ['self', 'Self-employed'], ['other', 'Other (supported by family)']]],
  ['occupation', 'Employer, business or former employer'],
  ['income', 'Monthly pension or income (LKR)'],
  ['ties', 'Ties to Sri Lanka (for the cover letter)', 'textarea', 'Home, family staying behind, responsibilities'],
  ['_h', 'For the official forms', 'heading'],
  ['surname', 'Surname (family name)', 'text', 'Leave empty to use the last name'],
  ['prevSurname', 'Previous surname(s), if any'],
  ['sex', 'Sex', 'select', [['', 'Choose'], ['Male', 'Male'], ['Female', 'Female']]],
  ['placeOfBirth', 'Place of birth'],
  ['marital', 'Civil status', 'select', [['', 'Choose'], ['Single', 'Single'], ['Married', 'Married'], ['Separated', 'Separated'], ['Divorced', 'Divorced'], ['Widow(er)', 'Widow / widower']]],
  ['spouse', 'Spouse name, if married', 'text', 'Taken from the other traveller if empty'],
  ['email', 'Email'],
  ['issuedBy', 'Passport issued by (country)', 'text', 'Sri Lanka'],
  ['jobTitle', 'Job title, if working'],
  ['employedSince', 'Employed since, if working', 'text', 'e.g. 2015'],
  ['leave', 'Leave from work, if working', 'select', [['', 'Not working / not chosen'], ...selectOptions(['Holiday', 'Leave of absence'])]],
  ['sweden5y', 'In Sweden during the last 5 years?', 'select', selectOptions(['No', 'Yes'])],
  ['swedenWhen', 'If yes, when'],
  ['fingerprints', 'Fingerprints taken for a Schengen visa before?', 'select', selectOptions(['No', 'Yes'])],
  ['fpDate', 'If yes, date', 'date'],
  ['prevVisa', 'Previous visa number, if known']
];

// ---- Reading the state ----------------------------------------------------------------------

const travellerById = id => state.travellers.find(t => t.id === id);
const travellerName = (t, i) => t.name || 'Traveller ' + (i + 1);
const isMinor = t => {
  const age = ageOn(t.dob, TODAY);
  return age !== null && age < 18;
};

/** What the host is to this traveller: "son", "daughter-in-law", "sister"… */
const hostWord = t => {
  const male = state.host.gender === 'male';
  const words = {
    Father: male ? 'son' : 'daughter',
    Mother: male ? 'son' : 'daughter',
    'Father-in-law': male ? 'son-in-law' : 'daughter-in-law',
    'Mother-in-law': male ? 'son-in-law' : 'daughter-in-law',
    Brother: male ? 'brother' : 'sister',
    Sister: male ? 'brother' : 'sister',
    'Other relative': 'relative',
    Friend: 'friend'
  };
  return words[t.relation] || 'relative';
};

/** Length of the stay in days, counting both the arrival and departure day. */
const stayLength = () => (isDate(state.trip.arrive) && isDate(state.trip.depart) ? daysBetween(state.trip.arrive, state.trip.depart) + 1 : null);

/**
 * Money to show for the visit: SEK 700 per traveller per day of the stay, or null without dates.
 * `byHost` says whose bank statements should show it, from "Who pays".
 */
const requiredFunds = () => {
  const days = stayLength();
  if (!days || days < 1) return null;
  const n = state.travellers.length, perPerson = days * DAILY_FUNDS_SEK;
  return { days, n, perPerson, total: perPerson * n, byHost: state.trip.payer !== 'self' };
};

/** "SEK 700 a day × 75 days × 2 travellers" */
const fundsSum = (f, people = f.n) => `SEK ${DAILY_FUNDS_SEK} a day × ${plural(f.days, 'day')}${people > 1 ? ' × ' + plural(people, 'traveller') : ''}`;

/** "Uppsala" from "753 20 Uppsala" */
const hostTown = () => (state.host.city || '').replace(/^\s*\d[\d\s]*/, '').trim();
const hostAddress = () => [state.host.street, state.host.city].filter(Boolean).join(', ');
const hostStatusText = () => ({
  citizen: 'a Swedish citizen',
  permanent: 'a resident of Sweden with a permanent residence permit',
  temporary: 'a resident of Sweden with a residence permit'
})[state.host.status];

/** Splits a full name into surname and given names; the surname defaults to the last word. */
const nameParts = (full, surname) => {
  const name = String(full || '').trim().replace(/\s+/g, ' ');
  let sur = String(surname || '').trim();
  if (!sur) {
    const words = name.split(' ');
    sur = words.length > 1 ? words.at(-1) : name;
  }
  const given = name.toLowerCase().endsWith(sur.toLowerCase()) ? name.slice(0, name.length - sur.length).trim() : name;
  return { sur, given };
};

const PARTNER_RELATION = { Father: 'Mother', Mother: 'Father', 'Father-in-law': 'Mother-in-law', 'Mother-in-law': 'Father-in-law' };
/** The spouse's name as entered, or the traveller with the partner relation (Father ↔ Mother). */
const spouseOf = t => t.spouse || (state.travellers.find(o => o.id !== t.id && o.relation === PARTNER_RELATION[t.relation]) || {}).name || '';
