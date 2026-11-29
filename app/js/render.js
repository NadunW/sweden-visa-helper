'use strict';
// Draws each part of the page from `state`. Rendering is plain innerHTML; every value that came
// from the user goes through esc() (or val()/valDate() in letters.js).

// ---- Trip, host and traveller forms ---------------------------------------------------------

const WIDE_FIELDS = ['address', 'purpose', 'ties'];

/** One labelled input. `attrs` says where the value lives: data-s="trip|host" or data-t="<id>". */
const fieldHtml = ([key, label, type = 'text', extra], value, attrs) => {
  if (type === 'heading') return `<h3 class="fh">${esc(label)}</h3>`;
  const id = attrs.replace(/\W/g, '') + key;
  const common = `${attrs} data-f="${key}"`;
  let control;
  if (type === 'select') {
    const opts = extra.map(([v, l]) => `<option value="${esc(v)}"${v === value ? ' selected' : ''}>${esc(l)}</option>`).join('');
    control = `<select id="${id}" ${common}>${opts}</select>`;
  } else if (type === 'textarea') {
    control = `<textarea id="${id}" ${common} placeholder="${esc(extra || '')}">${esc(value)}</textarea>`;
  } else {
    control = `<input id="${id}" type="${type}" ${common} value="${esc(value)}" placeholder="${esc(type === 'text' ? extra || '' : '')}">`;
  }
  const wide = type === 'textarea' || WIDE_FIELDS.includes(key) ? ' class="wide"' : '';
  return `<div${wide}><label for="${id}">${esc(label)}</label>${control}</div>`;
};

const renderForms = () => {
  $('#tripF').innerHTML = TRIP_FIELDS.map(f => fieldHtml(f, state.trip[f[0]], 'data-s="trip"')).join('');
  $('#hostF').innerHTML = HOST_FIELDS.map(f => fieldHtml(f, state.host[f[0]], 'data-s="host"')).join('');
  $('#travList').innerHTML = state.travellers.map((t, i) => {
    const remove = state.travellers.length > 1 ? `<button type="button" class="btn del" data-rm="${esc(t.id)}">Remove</button>` : '';
    const fields = TRAVELLER_FIELDS.map(f => fieldHtml(f, t[f[0]], `data-t="${esc(t.id)}"`)).join('');
    return `<div class="panel tcard"><div class="row"><h2>Traveller ${i + 1}${t.name ? ': ' + esc(t.name) : ''}</h2>${remove}</div><div class="grid">${fields}</div></div>`;
  }).join('');
  $('#sampleBar').hidden = !state.sample;
};

// ---- Header: money to show, countdown, timeline track, documents meter -------------------------------------

/** The recommended submission day: six weeks before arrival. */
const submitBy = arrive => addDays(arrive, -42);
const percent = (done, total) => (total ? (done / total) * 100 : 0);

const renderHero = () => {
  const arrive = state.trip.arrive, hasDate = isDate(arrive);
  const left = hasDate ? daysBetween(TODAY, arrive) : null;
  $('#count').innerHTML = !hasDate ? '<b>–</b><span>add your travel dates</span>'
    : left >= 0 ? `<b>${left}</b><span>days until arrival on ${esc(formatDate(arrive))}</span>`
      : '<b>–</b><span>arrival date has passed</span>';

  const f = requiredFunds();
  $('#funds').innerHTML = !f ? '<b>SEK –</b><span>money to show: add your travel dates</span>'
    : `<b>${esc(formatSek(f.total))}</b><span>money ${f.byHost ? 'the host' : 'the travellers'} should show: ${esc(fundsSum(f))}</span>`;

  const [done, total] = progress(allCheckKeys());
  const n = state.travellers.length;
  $('#meter').innerHTML = `<b>${done} of ${total}</b> documents ready<div class="bar"><i style="width:${percent(done, total)}%"></i></div><span>${plural(n, 'traveller')}</span>`;

  if (!hasDate) {
    $('#track').innerHTML = '<div class="rail"></div>';
    return;
  }
  const submit = submitBy(arrive);
  // Today, then milestones still ahead; arrival is always shown
  const points = [[TODAY, 'Today'], [addDays(arrive, -84), 'Order personbevis'], [submit, 'Submit at VFS'], [addDays(submit, 30), 'Decision back'], [arrive, 'Arrival']]
    .filter(([day], i) => i === 0 || i === 4 || !isBefore(day, TODAY));
  const times = points.map(([day]) => dayValue(day));
  const lo = Math.min(...times), hi = Math.max(...times);
  const x = day => (hi > lo ? ((dayValue(day) - lo) / (hi - lo)) * 100 : 0);
  $('#track').innerHTML = `<div class="rail"><i style="width:${x(TODAY)}%"></i></div>` + points.map(([day, label], i) => {
    const pos = x(day);
    const cls = (i === 0 ? 'done ' : '')
      + (label === 'Arrival' || label === 'Submit at VFS' ? 'key ' : '')
      + (pos < 8 ? 'edgeL' : pos > 92 ? 'edgeR' : '');
    return `<div class="ms ${cls}" style="left:${pos}%"><span class="lab">${esc(label)}</span><span class="dot"></span><span class="dt">${esc(i === 0 ? '' : formatDate(day))}</span></div>`;
  }).join('');
};

// ---- Alerts ---------------------------------------------------------------------------------

/** [level, html] warnings about dates and passports. Levels: err, warn, ok. */
const alertList = () => {
  const alerts = [], { arrive, depart } = state.trip;
  if (!isDate(arrive) || !isDate(depart)) {
    return [['warn', 'Add arrival and departure dates under Trip &amp; host to unlock the timeline.']];
  }
  const length = daysBetween(arrive, depart) + 1;
  if (length > 90) alerts.push(['err', `The stay is ${length} days. A Schengen visa allows at most 90 days in any 180; shorten it or apply for a visitor's residence permit instead.`]);
  if (length < 1) alerts.push(['err', 'Departure is before arrival.']);

  const left = daysBetween(TODAY, arrive);
  if (left < 15) alerts.push(['err', 'Arrival is less than 15 days away; the Embassy requires submission at least 15 days before the visit.']);
  else if (left < 42) alerts.push(['warn', `Only ${left} days to arrival. Book the earliest VFS slot; processing plus courier usually takes 3–5 weeks.`]);

  const opens = addMonths(arrive, -6);
  if (isBefore(TODAY, opens)) alerts.push(['ok', `Applications open on ${formatDate(opens)} (6 months before arrival). Prepare documents now.`]);

  const validUntil = addMonths(depart, 3), tenYearsAgo = addMonths(TODAY, -120);
  state.travellers.forEach((t, i) => {
    const name = esc(travellerName(t, i));
    if (isDate(t.expiry) && isBefore(t.expiry, validUntil)) {
      alerts.push(['err', `${name}'s passport expires ${esc(formatDate(t.expiry))}; it must be valid until at least ${esc(formatDate(validUntil))}. Renew it before applying.`]);
    }
    if (isDate(t.issued) && isBefore(t.issued, tenYearsAgo)) {
      alerts.push(['err', `${name}'s passport was issued more than 10 years ago; it is not accepted.`]);
    }
  });
  return alerts;
};

const renderAlerts = () => {
  $('#alerts').innerHTML = alertList().map(([level, html]) => `<div class="al ${level}">${html}</div>`).join('');
};

// ---- Checklists -----------------------------------------------------------------------------

const progressHtml = (done, total) => `<div class="prog"><div class="bar"><i style="width:${percent(done, total)}%"></i></div><span>${done} of ${total} ready</span></div>`;

const itemLinkHtml = id => {
  const link = ITEM_LINKS[id];
  if (!link) return '';
  const [href, label] = link, external = href[0] !== '#';
  return `<a class="mini go" href="${esc(href)}"${external ? ' rel="noopener"' : ''}>${esc(label)}${external ? ' ↗' : ''}</a>`;
};

const uploadChipHtml = f => `<span class="chip"><span class="fn" title="${esc(f.name)}">${esc(f.name)}</span><span class="n">${formatBytes(f.size)}</span><button type="button" class="x" data-del="${esc(f.id)}" aria-label="Remove ${esc(f.name)}">×</button></span>`;

const checklistHtml = (items, prefix) => `<ul class="cl">${items.map(({ id, title, note }) => {
  const key = prefix + id, on = !!state.checks[key], k = esc(key);
  return `<li class="${on ? 'on' : ''}"><input type="checkbox" id="c-${k}" data-c="${k}"${on ? ' checked' : ''}><div>`
    + `<label for="c-${k}"><span class="t">${esc(title)}</span>${note ? `<br><span class="n">${esc(note)}</span>` : ''}</label>`
    + `<div class="up">${itemLinkHtml(id)}<label class="mini">Upload scan<input class="sr" type="file" multiple accept="application/pdf,image/*" data-up="${k}"></label>${uploadsFor(key).map(uploadChipHtml).join('')}</div>`
    + '</div></li>';
}).join('')}</ul>`;

const checklistPanel = (heading, items, prefix) =>
  `<div class="panel"><h2>${heading}</h2>${progressHtml(...progress(items.map(i => prefix + i.id)))}${checklistHtml(items, prefix)}</div>`;

const renderChecklists = () => {
  $('#checks').innerHTML = checklistPanel(`Host in Sweden${state.host.name ? ' – ' + esc(state.host.name) : ''}`, hostItems(), HOST_PREFIX)
    + state.travellers.map((t, i) => checklistPanel(esc(travellerName(t, i)), travellerItems(t), travellerPrefix(t))).join('');
};

const renderPackagePanel = () => {
  const n = uploads.list.length, bytes = uploads.list.reduce((sum, f) => sum + f.size, 0);
  const [done, total] = progress(allCheckKeys());
  const memoryWarning = uploads.memoryOnly && !gdrive.on
    ? '<div class="al warn" style="margin-top:12px">This browser can\'t store files, so uploads last only until you close the page. Download the package before leaving.</div>'
    : '';
  $('#pkg').innerHTML = '<div class="row"><div><h2>Your document package</h2>'
    + `<p class="lead" style="margin:0">${plural(n, 'file')} uploaded (${formatBytes(bytes)}), ${done} of ${total} items ready. Use <b>Get form</b> for official forms and <b>Upload scan</b> for each document. The ZIP puts every upload in Embassy order, one folder per person, plus all letters as Word files.</p></div>`
    + '<button type="button" class="btn pri" id="dlPkg">Download complete package (.zip)</button></div>'
    + memoryWarning;
};

// ---- Letters and official forms -------------------------------------------------------------

/** The letter shown on the sheet under Letters. */
let currentLetter = 'host';

const renderLetters = () => {
  const letters = letterList();
  if (!letters.some(l => l.id === currentLetter)) currentLetter = 'host';
  $('#doclist').innerHTML = letters.map(l => `<button type="button" data-doc="${esc(l.id)}" aria-pressed="${l.id === currentLetter}">${esc(l.title)}</button>`).join('');
  $('#sheet').innerHTML = letters.find(l => l.id === currentLetter).html();
};

const renderOfficialForms = () => {
  const rows = state.travellers.map(t => {
    const gaps = formGaps(t);
    const buttons = Object.entries(PDF_FORMS).map(([key, f]) => `<button type="button" class="btn" data-fill="${key}" data-tid="${esc(t.id)}">${esc(f.title)} (PDF)</button>`).join('');
    return `<div class="frow"><div><b>${esc(t.name || 'Traveller')}</b><br><span class="n">${gaps.length ? 'Still empty: ' + esc(gaps.join(', ')) : 'All key details filled in'}</span></div><div class="row">${buttons}</div></div>`;
  }).join('');
  $('#official').innerHTML = '<h2>Official forms, pre-filled</h2>'
    + '<p class="lead" style="margin:0">Filled in from your details. The PDFs stay editable: check every field, correct anything in a PDF reader if needed, then print and sign by hand. Invitation 241011 is signed by the host; application 119031 by the traveller.</p>'
    + rows;
};

// ---- Plan and fees --------------------------------------------------------------------------

/** [day, title, note, kind] milestones worked back from arrival; kind is 'key', 'hard' or 'info'. */
const timeline = () => {
  const arrive = state.trip.arrive;
  if (!isDate(arrive)) return [];
  const submit = submitBy(arrive);
  const steps = [
    [addDays(arrive, -84), 'Host orders personbevis "Inbjudan"', 'By post from Skatteverket; it must be under 3 months old at submission.'],
    [addDays(arrive, -77), 'Host completes form 241011 and cover letter', 'One form per traveller.'],
    [addDays(arrive, -70), 'Host pack sent to Sri Lanka', 'Scans by email, originals by courier.'],
    [addDays(arrive, -56), 'Book VFS appointments; Sri Lankan documents ready', 'Bank letter, Grama Niladhari letter, translations.'],
    [addDays(arrive, -49), 'Buy insurance; make flight reservation', 'Do not pay for tickets yet.'],
    [addMonths(arrive, -6), 'Earliest day to submit', 'No more than 6 months before travel.', 'info'],
    [submit, 'Target: submit at VFS Colombo', 'Leaves time for 15 days processing plus 6–10 days courier each way.', 'key'],
    [addDays(submit, 30), 'Expected: passports back with decision', 'Usually 3–5 weeks after submission.'],
    [addDays(arrive, -15), 'Last day the Embassy accepts the application', 'Later than this risks rejection.', 'hard'],
    [arrive, 'Arrival in Sweden', 'Buy tickets once the visa is in the passport.', 'key']
  ];
  if (isDate(state.trip.depart)) steps.push([state.trip.depart, 'Departure from Sweden', '']);
  return steps.sort((a, b) => dayValue(a[0]) - dayValue(b[0]));
};

/** Visa fee by age on the day: adults 12+, children 6–11, under 6 free. Unknown age pays the adult fee. */
const visaFee = age => (age === null || age >= 12 ? FEES.adult : age >= 6 ? FEES.child : 0);

const renderPlanAndFees = () => {
  const steps = timeline();
  $('#plan').innerHTML = steps.length
    ? steps.map(([day, title, note, kind]) => `<li class="${isBefore(day, TODAY) ? 'past' : ''} ${kind === 'hard' ? 'hard' : ''}"><span class="d">${esc(formatDate(day))}</span><span><b>${esc(title)}</b>${note ? `<br><span class="w">${esc(note)}</span>` : ''}</span></li>`).join('')
    : '<li><span class="d">–</span><span>Add an arrival date under Trip &amp; host.</span></li>';

  let total = 0;
  const rows = state.travellers.map((t, i) => {
    const age = ageOn(t.dob, TODAY), fee = visaFee(age);
    total += fee + FEES.vfs;
    return `<tr><td>${esc(travellerName(t, i))}${age === null ? ' <small>(age unknown, adult fee)</small>' : ''}</td><td class="n">${formatLkr(fee)}</td><td class="n">${formatLkr(FEES.vfs)}</td><td class="n">${formatLkr(fee + FEES.vfs)}</td></tr>`;
  }).join('');
  $('#fees').innerHTML = '<thead><tr><th>Traveller</th><th class="n">Visa fee</th><th class="n">VFS fee</th><th class="n">Total</th></tr></thead>'
    + `<tbody>${rows}<tr class="tot"><td>Total</td><td></td><td></td><td class="n">${formatLkr(total)}</td></tr></tbody>`;
};

/** Everything that depends on the details, ticks or uploads (not the input forms themselves). */
const renderAll = () => {
  renderHero();
  renderAlerts();
  renderChecklists();
  renderPackagePanel();
  renderPlanAndFees();
  renderLetters();
  renderOfficialForms();
};

/** After a tick or upload: the parts that show progress or upload lists. */
const renderProgress = () => {
  renderHero();
  renderChecklists();
  renderPackagePanel();
  if (currentLetter.startsWith('idx')) renderLetters();
};

// ---- Sections and step navigation -----------------------------------------------------------

const VIEWS = ['trip', 'travellers', 'checklist', 'letters', 'plan', 'data'];

const tabName = view => {
  const tab = document.querySelector(`#tabs button[data-v="${view}"]`);
  return tab ? tab.textContent.replace(/^\d+\.\s*/, '') : view;
};

const renderStepNav = view => {
  const i = VIEWS.indexOf(view), prev = VIEWS[i - 1], next = VIEWS[i + 1];
  $('#stepnav').innerHTML = (prev ? `<button type="button" class="btn" data-go="${prev}">← Back: ${esc(tabName(prev))}</button>` : '')
    + (next ? `<button type="button" class="btn pri" data-go="${next}">Next: ${esc(tabName(next))} →</button>` : '');
};

/** Shows the section named in the URL hash (default: trip). */
const showView = () => {
  const hash = location.hash.slice(1), view = VIEWS.includes(hash) ? hash : 'trip';
  document.querySelectorAll('[data-view]').forEach(s => { s.hidden = s.dataset.view !== view; });
  document.querySelectorAll('#tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.v === view));
  renderStepNav(view);
};
