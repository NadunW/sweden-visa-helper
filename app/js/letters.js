'use strict';
// The generated letters as HTML: host cover letter, applicant cover letters, travel itinerary
// and each applicant's document index. Missing details show as highlighted [placeholders].

/** The escaped value, or a highlighted placeholder when it is empty. */
const val = (x, placeholder) => (x ? esc(x) : `<span class="hl">[${esc(placeholder)}]</span>`);
/** A formatted date, or a highlighted placeholder. */
const valDate = (x, placeholder) => (isDate(x) ? esc(formatDate(x)) : `<span class="hl">[${esc(placeholder)}]</span>`);

const signature = name => `<p>Yours faithfully,</p><p><br>______________________<br>${name}</p>`;

const hostLetter = () => {
  const h = state.host, trip = state.trip, travellers = state.travellers, n = stayLength();
  const guests = travellers.map(t => `my ${esc((t.relation || '').toLowerCase())}, ${val(t.name, 'name')} (passport ${val(t.passport, 'passport no.')})`);
  const costs = {
    host: 'I will cover all costs of the visit, including accommodation, food, local travel and any other expenses.',
    accom: 'They will pay for their own flights and travel insurance. I will provide accommodation and cover their daily expenses during the stay.',
    self: 'They will cover their own travel costs from their savings, and I will provide accommodation free of charge.'
  }[trip.payer];
  const income = trip.payer !== 'self'
    ? ` I work as ${val(h.job, 'job title')} at ${val(h.employer, 'employer')}, with a monthly gross salary of SEK ${val(formatAmount(h.salary), 'amount')}. My payslips and bank statements for the last three months are enclosed.`
    : '';
  const they = travellers.length > 1 ? 'They' : esc(travellers[0]?.name || 'My guest');
  return `<p>${val(h.name, 'your full name')}<br>${val(h.street, 'street address')}, ${val(h.city, 'postcode and city')}, Sweden<br>Personal identity number: ${val(h.pnr, 'YYYYMMDD-XXXX')} · Phone: ${val(h.phone, 'phone')} · Email: ${val(h.email, 'email')}</p>`
    + `<p>${esc(formatDate(TODAY))}</p>`
    + '<p>To: The Embassy of Sweden, New Delhi<br>Via: VFS Global Sweden Visa Application Centre, Colombo</p>'
    + `<p><b>Subject: Invitation for ${joinAnd(travellers.map(t => val(t.name, 'name')))} – Schengen visit visa</b></p>`
    + '<p>Dear Sir/Madam,</p>'
    + `<p>I, ${val(h.name, 'your name')}, am ${hostStatusText()} living in ${val(hostTown(), 'city')}. I invite ${joinAnd(guests)}, residing in Sri Lanka, to visit me in Sweden from ${valDate(trip.arrive, 'arrival date')} to ${valDate(trip.depart, 'departure date')}${n ? ` (${n} days)` : ''}.</p>`
    + `<p>The purpose of the visit is ${val(trip.purpose, 'purpose')}. ${they} will stay with me at my home at the address above for the whole visit.</p>`
    + `<p>${costs}${income}</p>`
    + `<p>${travellers.length > 1 ? 'My family members have' : 'My guest has'} strong ties to Sri Lanka and will return there at the end of the visit, on ${valDate(trip.depart, 'departure date')}.</p>`
    + `<p>Enclosed: invitation form 241011 for each applicant, personbevis "Inbjudan" from the Swedish Tax Agency, a copy of my ${h.status === 'citizen' ? 'passport' : 'passport and residence permit'}, proof of income, and documents showing our family relationship.</p>`
    + signature(val(h.name, 'your name'));
};

const applicantLetter = t => {
  const h = state.host, trip = state.trip, n = stayLength();
  const others = state.travellers.filter(o => o.id !== t.id);
  const hostName = esc(h.name || 'My host'), hostNameLower = esc(h.name || 'my host');
  const means = {
    retired: `I am retired${t.occupation ? ' after a career with ' + esc(t.occupation) : ''} and receive a monthly pension of LKR ${val(formatAmount(t.income), 'amount')}.`,
    employed: `I work at ${val(t.occupation, 'employer')} and earn LKR ${val(formatAmount(t.income), 'amount')} per month. My employer has approved leave for the travel period.`,
    self: `I run my own business, ${val(t.occupation, 'business name')}, with a monthly income of about LKR ${val(formatAmount(t.income), 'amount')}.`,
    other: `I am supported financially by my family${t.occupation ? ' (' + esc(t.occupation) + ')' : ''}.`
  }[t.status];
  const costs = {
    host: `${hostName} will cover my accommodation and expenses during the stay; I also have my own savings, as shown in my bank statements.`,
    accom: `I will pay for my flights and insurance, and ${hostNameLower} will provide accommodation and cover daily expenses.`,
    self: `I will pay for the trip from my own savings, as shown in my bank statements, and will stay free of charge with ${hostNameLower}.`
  }[trip.payer];
  const together = others.length
    ? ` I will travel together with ${joinAnd(others.map(o => val(o.name, 'name')))}, who ${others.length > 1 ? 'are' : 'is'} applying separately.`
    : '';
  return `<p>${val(t.name, 'full name as in passport')}<br>${val(t.address, 'address in Sri Lanka')}<br>Passport: ${val(t.passport, 'passport no.')} · NIC: ${val(t.nic, 'NIC no.')} · Phone: ${val(t.phone, 'phone')}</p>`
    + `<p>${esc(formatDate(TODAY))}</p>`
    + '<p>To: The Embassy of Sweden, New Delhi</p>'
    + `<p><b>Subject: Schengen visit visa – family visit to Sweden, ${valDate(trip.arrive, 'arrival')} to ${valDate(trip.depart, 'departure')}</b></p>`
    + '<p>Dear Sir/Madam,</p>'
    + `<p>I am applying for a short-stay Schengen visa to visit my ${esc(hostWord(t))}, ${val(h.name, 'host name')}, who lives in ${val(hostTown(), 'city')}, Sweden. I plan to arrive on ${valDate(trip.arrive, 'arrival date')} and return to Sri Lanka on ${valDate(trip.depart, 'departure date')}${n ? ` (${n} days)` : ''}.${together}</p>`
    + `<p>${means} ${t.ties ? esc(t.ties) : 'My home and family are in Sri Lanka.'} These ties require my return after the visit.</p>`
    + `<p>During the stay I will live with ${val(h.name, 'host name')} at ${val(h.street, 'street address')}, ${val(h.city, 'city')}. ${costs} I hold travel medical insurance for the whole trip.</p>`
    + "<p>I enclose all documents on the Embassy's checklist. Thank you for considering my application.</p>"
    + signature(val(t.name, 'name'));
};

const itinerary = () => {
  const trip = state.trip, h = state.host;
  const address = `${val(h.street, 'street')}, ${val(h.city, 'city')}`;
  const middle = isDate(trip.arrive) && isDate(trip.depart)
    ? `${esc(formatDate(addDays(trip.arrive, 1)))} – ${esc(formatDate(addDays(trip.depart, -1)))}`
    : '<span class="hl">[dates]</span>';
  const row = (date, plan, stay) => `<tr><td>${date}</td><td>${plan}</td><td>${stay}</td></tr>`;
  return `<h3>Travel itinerary – ${joinAnd(state.travellers.map(t => val(t.name, 'name')))}</h3>`
    + '<table><thead><tr><th>Date</th><th>Plan</th><th>Overnight address</th></tr></thead><tbody>'
    + row(valDate(trip.arrive, 'arrival'), `Fly ${esc(trip.from)} → ${esc(trip.to)}${trip.flightOut ? ' on ' + esc(trip.flightOut) : ''}`, address)
    + row(middle, `${val(trip.plans, 'plans during the stay')}${trip.other ? '<br>Also visiting: ' + esc(trip.other) : ''}`, address)
    + row(valDate(trip.depart, 'departure'), `Fly ${esc(trip.to)} → ${esc(trip.from)}${trip.flightBack ? ' on ' + esc(trip.flightBack) : ''}`, '–')
    + '</tbody></table>'
    + `<p style="margin-top:14px">Host in Sweden: ${val(h.name, 'host name')}, ${address}, phone ${val(h.phone, 'phone')}.</p>`;
};

/** Sections of an applicant's file, in the Embassy checklist's order, with the items in each. */
const INDEX_SECTIONS = [
  ['Embassy checklist, ticked and signed', ['chk']],
  ['Current and previous passports', ['pass', 'old']],
  ['Photo', ['photo']],
  ['Application form 119031', ['form']],
  ['Travel medical insurance', ['ins']],
  ['Flight reservation and itinerary', ['fly']],
  ['Invitation pack from the host', ['hpack']],
  ['Proof of means and status', ['pen', 'pay', 'con', 'leave', 'breg', 'bbank', 'sup', 'gn']],
  ['Bank statements and balance letter', ['bank', 'bal']],
  ['Consent for a minor', ['minor']],
  ['Passport page copies', ['copies']],
  ['Cover letter and extra documents', ['cov', 'deeds']]
];

const documentIndex = t => {
  const items = Object.fromEntries(travellerItems(t).map(i => [i.id, i]));
  const box = id => (state.checks[travellerPrefix(t) + id] ? '☑' : '☐');
  const rows = INDEX_SECTIONS
    .map(([section, ids]) => [section, ids.filter(id => items[id])])
    .filter(([, ids]) => ids.length)
    .map(([section, ids], i) => `<tr><td>${i + 1}</td><td><b>${esc(section)}</b><br>${ids.map(id => `${box(id)} ${esc(items[id].title)}`).join('<br>')}</td></tr>`)
    .join('');
  return `<h3>Document index – ${val(t.name, 'name')}, passport ${val(t.passport, 'no.')}</h3>`
    + '<p>Order of documents in the file, following the Embassy of Sweden checklist.</p>'
    + `<table><thead><tr><th>#</th><th>Documents</th></tr></thead><tbody>${rows}</tbody></table>`;
};

/** Every letter shown under Letters: { id, title, html() }. */
const letterList = () => [
  { id: 'host', title: 'Host cover letter', html: hostLetter },
  ...state.travellers.map((t, i) => ({ id: 'app-' + t.id, title: 'Cover letter – ' + travellerName(t, i), html: () => applicantLetter(t) })),
  { id: 'itin', title: 'Travel itinerary', html: itinerary },
  ...state.travellers.map((t, i) => ({ id: 'idx-' + t.id, title: 'Document index – ' + travellerName(t, i), html: () => documentIndex(t) }))
];
