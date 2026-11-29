'use strict';
// Turns a generated letter (simple HTML: p, h3, table, b, br, .hl) into a Word .docx file.
// Uses JSZip, loaded from the CDN in index.html.

const xmlEsc = text => text.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Word text runs for a node's children; fmt carries bold, highlight and size (half-points). */
const docxRuns = (node, fmt) => {
  let out = '';
  node.childNodes.forEach(n => {
    if (n.nodeType === 3) {
      const text = n.textContent;
      if (!text) return;
      out += '<w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/>'
        + (fmt.bold ? '<w:b/>' : '')
        + (fmt.highlight ? '<w:highlight w:val="yellow"/>' : '')
        + `<w:sz w:val="${fmt.size || 22}"/></w:rPr><w:t xml:space="preserve">${xmlEsc(text)}</w:t></w:r>`;
    } else if (n.nodeName === 'BR') {
      out += '<w:r><w:br/></w:r>';
    } else if (n.nodeType === 1) {
      out += docxRuns(n, {
        ...fmt,
        bold: fmt.bold || ['B', 'STRONG', 'TH'].includes(n.nodeName),
        highlight: fmt.highlight || n.classList.contains('hl')
      });
    }
  });
  return out;
};

const docxPara = (runs, spaceAfter = 160) => `<w:p><w:pPr><w:spacing w:after="${spaceAfter}"/></w:pPr>${runs}</w:p>`;

const docxTable = table => {
  const rows = [...table.querySelectorAll('tr')];
  const cols = Math.max(1, ...rows.map(r => r.cells.length));
  const width = Math.floor(9638 / cols); // A4 text width in twentieths of a point
  const borders = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
    .map(side => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="999999"/>`).join('');
  const cell = c => `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/></w:tcPr>${docxPara(docxRuns(c, {}), 60)}</w:tc>`;
  return `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${borders}</w:tblBorders></w:tblPr>`
    + `<w:tblGrid>${`<w:gridCol w:w="${width}"/>`.repeat(cols)}</w:tblGrid>`
    + rows.map(r => `<w:tr>${[...r.cells].map(cell).join('')}</w:tr>`).join('')
    + '</w:tbl>'
    + docxPara('', 120);
};

const docxDocumentXml = html => {
  const box = document.createElement('div');
  box.innerHTML = html;
  let body = '';
  for (const el of box.children) {
    if (el.nodeName === 'P') body += docxPara(docxRuns(el, {}));
    else if (el.nodeName === 'H3') body += docxPara(docxRuns(el, { bold: true, size: 28 }), 200);
    else if (el.nodeName === 'TABLE') body += docxTable(el);
  }
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'
    + body
    + '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>'
    + '</w:body></w:document>';
};

const DOCX_CONTENT_TYPES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>';
const DOCX_RELS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>';

/** The .docx bytes (Uint8Array) for a letter's HTML. */
const makeDocx = async html => {
  const zip = new window.JSZip();
  zip.file('[Content_Types].xml', DOCX_CONTENT_TYPES);
  zip.file('_rels/.rels', DOCX_RELS);
  zip.file('word/document.xml', docxDocumentXml(html));
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
};
