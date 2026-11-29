'use strict';
// Wires up the page: input handling, buttons, uploads, downloads, import/export, then the first render.

// ---- Editing details ------------------------------------------------------------------------

let renderTimer;
/** After any edit: leave sample mode, save, and re-render shortly after typing stops. */
const onDetailsChanged = () => {
  state.sample = false;
  $('#sampleBar').hidden = true;
  saveState();
  clearTimeout(renderTimer);
  renderTimer = setTimeout(renderAll, 150);
};

document.addEventListener('input', e => {
  const el = e.target, key = el.dataset.f;
  if (!key) return;
  if (el.dataset.s) {
    state[el.dataset.s][key] = el.value;
  } else if (el.dataset.t) {
    const t = travellerById(el.dataset.t);
    if (t) t[key] = el.value;
  } else {
    return;
  }
  onDetailsChanged();
});

document.addEventListener('change', async e => {
  const el = e.target;
  if (el.dataset.up) {
    const files = Array.from(el.files || []);
    if (!files.length) return;
    await addUploads(el.dataset.up, files);
    state.checks[el.dataset.up] = true;
    saveState();
    renderProgress();
    toast(plural(files.length, 'file') + ' added');
  } else if (el.dataset.c) {
    state.checks[el.dataset.c] = el.checked;
    el.closest('li').classList.toggle('on', el.checked);
    saveState();
    renderProgress();
  } else if (el.dataset.t && el.dataset.f === 'name') {
    renderForms(); // the traveller card's heading shows the name
  }
});

$('#addT').addEventListener('click', () => {
  const t = blankTraveller(), first = state.travellers[0];
  if (first) {
    // A second traveller is usually the first one's partner at the same address
    t.address = first.address;
    t.relation = { Father: 'Mother', Mother: 'Father' }[first.relation] || first.relation;
  }
  state.travellers.push(t);
  onDetailsChanged();
  renderForms();
});

$('#travList').addEventListener('click', e => {
  const button = e.target.closest('[data-rm]');
  if (!button) return;
  state.travellers = state.travellers.filter(t => t.id !== button.dataset.rm);
  onDetailsChanged();
  renderForms();
});

$('#blankBtn').addEventListener('click', () => {
  replaceState(blankState());
  saveState();
  renderForms();
  renderAll();
  toast('Started with blank details');
});

// ---- Navigation -----------------------------------------------------------------------------

const goTo = view => {
  location.hash = view;
  showView();
};

window.addEventListener('hashchange', showView);

$('#tabs').addEventListener('click', e => {
  const tab = e.target.closest('button');
  if (tab) goTo(tab.dataset.v);
});

$('#stepnav').addEventListener('click', e => {
  const button = e.target.closest('[data-go]');
  if (!button) return;
  const view = button.dataset.go;
  goTo(view);
  const main = $('main');
  if (main.getBoundingClientRect && main.getBoundingClientRect().top < 0) main.scrollIntoView?.({ block: 'start' });
  document.querySelector(`#tabs button[data-v="${view}"]`)?.focus({ preventScroll: true });
});

// ---- Letters, forms and the package ---------------------------------------------------------

$('#doclist').addEventListener('click', e => {
  const button = e.target.closest('[data-doc]');
  if (!button) return;
  currentLetter = button.dataset.doc;
  renderLetters();
});

$('#copyDoc').addEventListener('click', () => copyText($('#sheet').innerText));

$('#dlDoc').addEventListener('click', async () => {
  if (!window.JSZip) {
    toast("The Word tool didn't load; check your connection and reload");
    return;
  }
  const letter = letterList().find(l => l.id === currentLetter);
  downloadFile(fileSlug(letter.title) + '.docx', await makeDocx(letter.html()));
});

/** Disables a button and shows `busyLabel` while `task` runs. */
const whileBusy = async (button, busyLabel, task) => {
  const label = button.textContent;
  button.disabled = true;
  button.textContent = busyLabel;
  try {
    await task();
  } finally {
    button.disabled = false;
    button.textContent = label;
  }
};

document.addEventListener('click', async e => {
  const fill = e.target.closest('[data-fill]');
  if (fill) {
    const t = travellerById(fill.dataset.tid), key = fill.dataset.fill;
    if (!t) return;
    await whileBusy(fill, 'Filling…', async () => {
      try {
        downloadFile(formFileName(key, t), await fillTravellerForm(key, t));
      } catch (err) {
        toast(err.message === 'form-unavailable' ? "The official form couldn't be loaded here. Use the GitHub Pages site, or the checklist link." : 'Could not fill the form');
      }
    });
    return;
  }

  const del = e.target.closest('[data-del]');
  if (del) {
    await removeUpload(del.dataset.del);
    renderChecklists();
    renderPackagePanel();
    toast('File removed');
    return;
  }

  const pkg = e.target.closest('#dlPkg');
  if (pkg) {
    if (!window.JSZip) {
      toast("The ZIP tool didn't load; check your connection and reload");
      return;
    }
    await whileBusy(pkg, 'Preparing package…', async () => {
      try {
        downloadFile(`Sweden-visa-package-${TODAY}.zip`, await buildPackage());
      } catch (err) {
        toast('Could not build the package');
      }
    });
    return;
  }

  const googleButton = e.target.closest('[data-g]');
  if (googleButton) {
    if (googleButton.dataset.g === 'in') driveSignIn();
    else driveSignOut();
  }
});

// ---- Save & sync ----------------------------------------------------------------------------

$('#exp').addEventListener('click', () => downloadFile('sweden-visa-data.json', JSON.stringify(state, null, 1), 'application/json'));
$('#copyData').addEventListener('click', () => copyText(JSON.stringify(state, null, 1)));

$('#imp').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (!isStateData(data)) throw new Error('not a data file');
      replaceState(data);
      saveState();
      renderForms();
      renderAll();
      toast('Data imported');
    } catch (err) {
      toast('That file is not a data file from this helper');
    }
  };
  reader.readAsText(file);
  e.target.value = '';
});

$('#wipe').addEventListener('click', () => { $('#wipeAsk').hidden = false; });
$('#wipeNo').addEventListener('click', () => { $('#wipeAsk').hidden = true; });
$('#wipeYes').addEventListener('click', async () => {
  if (gdrive.on) await driveSignOut();
  await clearUploads();
  replaceState(blankState());
  try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* storage blocked */ }
  $('#wipeAsk').hidden = true;
  renderForms();
  renderAll();
  toast('All details erased');
});

// ---- Start ----------------------------------------------------------------------------------

renderForms();
renderAll();
showView();
initUploads().then(renderProgress);
initGoogle();
$('#ver').textContent = CONFIG.version && CONFIG.version !== 'dev' ? `Sweden Visa Helper v${CONFIG.version}` : 'Sweden Visa Helper (development build)';
