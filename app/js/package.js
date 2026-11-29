'use strict';
// Builds the complete document package: one ZIP with a folder per person, every upload in
// Embassy order, all letters as Word files, the pre-filled forms and a README of what's missing.

const buildPackage = async () => {
  const JSZip = window.JSZip;
  if (!JSZip) throw new Error('nozip');
  const zip = new JSZip();
  const root = zip.folder(`Sweden visa package ${TODAY}`);
  const readme = [
    'Sweden visit visa - document package',
    'Generated ' + formatDate(TODAY),
    'Embassy of Sweden, New Delhi - submit at VFS Global Sweden, Colombo',
    ''
  ];

  /** One numbered sub-folder per item that has uploads; every item gets a README line. */
  const addItems = async (folder, items, prefix, heading) => {
    readme.push(heading);
    for (const [i, it] of items.entries()) {
      const key = prefix + it.id;
      const files = uploadsFor(key);
      const name = `${pad2(i + 1)} ${shortTitle(it.title)}`;
      readme.push(`  ${state.checks[key] ? '[x]' : '[ ]'} ${name}${files.length ? ` (${plural(files.length, 'file')})` : ' (no upload)'}`);
      if (!files.length) continue;
      const sub = folder.folder(name);
      const used = new Set();
      for (const f of files) {
        const base = safeFileName(f.name) || 'scan';
        let fileName = base;
        for (let k = 2; used.has(fileName); k++) fileName = `${k} ${base}`;
        used.add(fileName);
        sub.file(fileName, await uploadBytes(f));
      }
    }
    readme.push('');
  };

  const hostName = safeFileName(state.host.name || 'Host');
  const hostFolder = root.folder(`1 Host - ${hostName}`);
  await addItems(hostFolder, hostItems(), HOST_PREFIX, 'HOST IN SWEDEN - ' + hostName);
  hostFolder.file('Host cover letter.docx', await makeDocx(hostLetter()));

  for (const [i, t] of state.travellers.entries()) {
    const name = safeFileName(travellerName(t, i));
    const folder = root.folder(`${i + 2} ${name}`);
    await addItems(folder, inSubmissionOrder(travellerItems(t)), travellerPrefix(t), name.toUpperCase());
    folder.file(`Cover letter - ${name}.docx`, await makeDocx(applicantLetter(t)));
    folder.file(`Document index - ${name}.docx`, await makeDocx(documentIndex(t)));
    folder.file('Travel itinerary.docx', await makeDocx(itinerary()));
    for (const key of Object.keys(PDF_FORMS)) {
      const fileName = formFileName(key, t).replace('.pdf', ' (pre-filled).pdf');
      try {
        // The invitation is signed by the host, so it goes in the host's folder
        (key === 'f241011' ? hostFolder : folder).file(fileName, await fillTravellerForm(key, t));
        readme.push(`  + ${fileName}`);
      } catch (e) {
        readme.push(`  ! ${PDF_FORMS[key].title} could not be pre-filled here`);
      }
    }
  }

  readme.push(
    'Print the host documents once for each traveller: every applicant needs a full set.',
    'Bring originals plus one A4 copy of each, unstapled, to the VFS appointment.'
  );
  root.file('README.txt', readme.join('\r\n'));
  return zip.generateAsync({ type: 'uint8array' });
};
