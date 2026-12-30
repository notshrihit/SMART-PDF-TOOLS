/* ═══════════════════════════════════════════════════════
   Smart PDF Tools  –  script.js
   Uses pdf-lib (loaded via CDN in index.html)
   ═══════════════════════════════════════════════════════ */

'use strict';

/* ── Navbar scroll effect & hamburger ──────────────────── */
const navbar    = document.getElementById('navbar');
const navToggle = document.getElementById('navToggle');
const navLinks  = document.getElementById('navLinks');

window.addEventListener('scroll', () => {
  navbar.style.boxShadow = window.scrollY > 10 ? '0 2px 20px rgba(0,0,0,.08)' : '';
});

navToggle.addEventListener('click', () => {
  navLinks.classList.toggle('open');
});

/* Close mobile menu when a link is clicked */
navLinks.querySelectorAll('a').forEach(a =>
  a.addEventListener('click', () => navLinks.classList.remove('open'))
);

/* ── Page switching ────────────────────────────────────── */
const homePage      = document.getElementById('homePage');
const toolPage      = document.getElementById('toolPage');
const toolPageTitle = document.getElementById('toolPageTitle');
const toolPageBody  = document.getElementById('toolPageBody');

function showHome() {
  homePage.classList.remove('hidden');
  toolPage.classList.add('hidden');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function openTool(id) {
  homePage.classList.add('hidden');
  toolPage.classList.remove('hidden');
  window.scrollTo({ top: 0, behavior: 'instant' });
  renderTool(id);
}

/* ── Utility helpers ───────────────────────────────────── */
function fmtSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / 1048576).toFixed(2) + ' MB';
}

function triggerDownload(bytes, filename) {
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 2000);
}

function readFileAsArrayBuffer(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload  = e => resolve(e.target.result);
    reader.onerror = () => reject(new Error('Failed to read ' + file.name));
    reader.readAsArrayBuffer(file);
  });
}

function readFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload  = e => resolve(e.target.result);
    reader.onerror = () => reject(new Error('Failed to read ' + file.name));
    reader.readAsDataURL(file);
  });
}

function statusBox(type, iconHTML, message) {
  return `<div class="status-box ${type}">${iconHTML}<span>${message}</span></div>`;
}

function spinnerBox(message) {
  return `<div class="status-box info"><div class="spinner"></div><span>${message}</span></div>`;
}

/* ── Drop-zone builder ─────────────────────────────────── */
function buildDropZone({ id, accept, multiple, icon, title, sub }) {
  return `
  <div class="drop-zone" id="dz-${id}" onclick="document.getElementById('fi-${id}').click()">
    <input type="file" id="fi-${id}" accept="${accept}" ${multiple ? 'multiple' : ''} />
    <span class="dz-icon">${icon}</span>
    <div class="dz-title">${title}</div>
    <div class="dz-sub">${sub}</div>
  </div>`;
}

function attachDropZone(id, onFiles) {
  const dz    = document.getElementById('dz-' + id);
  const input = document.getElementById('fi-' + id);
  if (!dz || !input) return;

  input.addEventListener('change', () => onFiles(Array.from(input.files)));

  dz.addEventListener('dragover', e => {
    e.preventDefault();
    dz.classList.add('drag-over');
  });
  dz.addEventListener('dragleave', () => dz.classList.remove('drag-over'));
  dz.addEventListener('drop', e => {
    e.preventDefault();
    dz.classList.remove('drag-over');
    if (e.dataTransfer.files.length) onFiles(Array.from(e.dataTransfer.files));
  });
}

/* ════════════════════════════════════════════════════════
   TOOL ROUTER
   ════════════════════════════════════════════════════════ */
function renderTool(id) {
  const titles = {
    merge:    'Merge PDF',
    split:    'Split PDF',
    image2pdf:'Image to PDF',
    rotate:   'Rotate PDF',
    delete:   'Delete Pages',
  };
  toolPageTitle.textContent = titles[id] || '';
  toolPageBody.innerHTML = '';

  switch (id) {
    case 'merge':     renderMerge();     break;
    case 'split':     renderSplit();     break;
    case 'image2pdf': renderImage2PDF(); break;
    case 'rotate':    renderRotate();    break;
    case 'delete':    renderDelete();    break;
  }
}

/* ════════════════════════════════════════════════════════
   1. MERGE PDF
   ════════════════════════════════════════════════════════ */
function renderMerge() {
  toolPageBody.innerHTML = `
    ${buildDropZone({ id:'merge', accept:'.pdf,application/pdf', multiple:true,
        icon:'📂', title:'Drop PDF files here or click to browse',
        sub:'Select two or more PDF files to merge' })}
    <div class="file-list" id="mergeList"></div>
    <p class="order-hint" id="mergeHint" style="display:none">Files will be merged in the order listed above.</p>
    <div class="action-bar" id="mergeActions" style="display:none">
      <button class="btn btn-primary" id="mergeBtn">⚡ Merge PDFs</button>
      <button class="btn btn-outline btn-sm" onclick="clearMerge()">🗑 Clear All</button>
    </div>
    <div id="mergeStatus"></div>
  `;

  let mergeFiles = [];

  function refresh() {
    const list    = document.getElementById('mergeList');
    const actions = document.getElementById('mergeActions');
    const hint    = document.getElementById('mergeHint');

    list.innerHTML = mergeFiles.length
      ? '<h4>Files to merge (' + mergeFiles.length + ')</h4>' +
          mergeFiles.map((f, i) => `
            <div class="file-item">
              <span class="fi-icon">📄</span>
              <span class="fi-name">${escHtml(f.name)}</span>
              <span class="fi-size">${fmtSize(f.size)}</span>
              <button class="fi-remove" onclick="mergRemoveFile(${i})" title="Remove">✕</button>
            </div>`).join('')
      : '';

    actions.style.display = mergeFiles.length >= 2 ? '' : 'none';
    hint.style.display    = mergeFiles.length >= 2 ? '' : 'none';
  }

  window.mergRemoveFile = i => { mergeFiles.splice(i, 1); refresh(); };
  window.clearMerge     = () => { mergeFiles = []; refresh(); document.getElementById('mergeStatus').innerHTML = ''; };

  attachDropZone('merge', files => {
    const pdfs = files.filter(f => f.type === 'application/pdf' || f.name.endsWith('.pdf'));
    if (pdfs.length !== files.length)
      document.getElementById('mergeStatus').innerHTML = statusBox('warning','⚠️','Some non-PDF files were ignored.');
    mergeFiles = [...mergeFiles, ...pdfs];
    refresh();
  });

  document.getElementById('mergeBtn').addEventListener('click', async () => {
    if (mergeFiles.length < 2) return;
    const statusEl = document.getElementById('mergeStatus');
    statusEl.innerHTML = spinnerBox('Merging PDFs…');
    document.getElementById('mergeBtn').disabled = true;

    try {
      const { PDFDocument } = PDFLib;
      const merged = await PDFDocument.create();

      for (const file of mergeFiles) {
        const ab  = await readFileAsArrayBuffer(file);
        const src = await PDFDocument.load(ab);
        const pages = await merged.copyPages(src, src.getPageIndices());
        pages.forEach(p => merged.addPage(p));
      }

      const bytes = await merged.save();
      statusEl.innerHTML = `
        <div class="download-card">
          <div class="dc-icon">✅</div>
          <h3>Merge complete!</h3>
          <p>${mergeFiles.length} files merged → ${merged.getPageCount()} total pages</p>
          <button class="btn btn-success" onclick="triggerDownload(window._mergeBytes,'merged.pdf')">
            ⬇ Download merged.pdf
          </button>
        </div>`;
      window._mergeBytes = bytes;
    } catch (err) {
      statusEl.innerHTML = statusBox('error','❌', 'Error: ' + escHtml(err.message));
    } finally {
      document.getElementById('mergeBtn').disabled = false;
    }
  });
}

/* ════════════════════════════════════════════════════════
   2. SPLIT PDF
   ════════════════════════════════════════════════════════ */
function renderSplit() {
  toolPageBody.innerHTML = `
    ${buildDropZone({ id:'split', accept:'.pdf,application/pdf', multiple:false,
        icon:'✂️', title:'Drop a PDF here or click to browse',
        sub:'Select the PDF you want to split' })}
    <div id="splitControls"></div>
    <div id="splitStatus"></div>
  `;

  attachDropZone('split', files => {
    const f = files.find(f => f.type === 'application/pdf' || f.name.endsWith('.pdf'));
    if (!f) { document.getElementById('splitStatus').innerHTML = statusBox('error','❌','Please select a PDF file.'); return; }
    loadSplitFile(f);
  });

  async function loadSplitFile(file) {
    const ctrl   = document.getElementById('splitControls');
    const status = document.getElementById('splitStatus');
    status.innerHTML = spinnerBox('Loading PDF…');
    ctrl.innerHTML   = '';

    try {
      const { PDFDocument } = PDFLib;
      const ab  = await readFileAsArrayBuffer(file);
      const doc = await PDFDocument.load(ab);
      const n   = doc.getPageCount();

      status.innerHTML = `<div class="status-box info">📄 <span><strong>${escHtml(file.name)}</strong> — ${n} page${n!==1?'s':''}</span></div>`;

      ctrl.innerHTML = `
        <div class="page-selector-section">
          <h4>Select pages to extract</h4>
          <p class="ps-hint">Click pages to select/deselect them. You can also type a range below.</p>
          <div class="page-grid" id="splitGrid">${pageGrid(n, 'split')}</div>
          <div class="form-group">
            <label class="form-label">Or enter page range (e.g. 1-3, 5, 7-9)</label>
            <input type="text" class="form-input" id="splitRange" placeholder="e.g. 1-3, 5" />
          </div>
          <div class="action-bar">
            <button class="btn btn-primary" id="splitBtn">✂️ Extract Pages</button>
            <button class="btn btn-outline btn-sm" onclick="splitSelectAll(${n})">Select All</button>
            <button class="btn btn-outline btn-sm" onclick="splitClearSel()">Clear</button>
          </div>
        </div>`;

      attachPageGrid('split', n);

      window.splitSelectAll = count => {
        for (let i = 1; i <= count; i++) {
          document.querySelector(`.page-thumb[data-page="${i}"][data-tool="split"]`)?.classList.add('selected');
        }
      };
      window.splitClearSel = () => {
        document.querySelectorAll('.page-thumb[data-tool="split"]').forEach(el => el.classList.remove('selected'));
        document.getElementById('splitRange').value = '';
      };

      document.getElementById('splitBtn').addEventListener('click', async () => {
        const pages = getSelectedPages('split', n, document.getElementById('splitRange').value);
        if (!pages.length) {
          status.innerHTML = statusBox('warning','⚠️','Select at least one page to extract.');
          return;
        }

        status.innerHTML = spinnerBox('Extracting pages…');
        document.getElementById('splitBtn').disabled = true;

        try {
          const out    = await PDFDocument.create();
          const copied = await out.copyPages(doc, pages.map(p => p - 1));
          copied.forEach(p => out.addPage(p));
          const bytes = await out.save();
          const name  = file.name.replace('.pdf','') + '_extracted.pdf';
          status.innerHTML = `
            <div class="download-card">
              <div class="dc-icon">✅</div>
              <h3>Extraction complete!</h3>
              <p>${pages.length} page(s) extracted: ${pages.join(', ')}</p>
              <button class="btn btn-success" onclick="triggerDownload(window._splitBytes,'${escHtml(name)}')">
                ⬇ Download ${escHtml(name)}
              </button>
            </div>`;
          window._splitBytes = bytes;
        } catch (err) {
          status.innerHTML = statusBox('error','❌','Error: ' + escHtml(err.message));
        } finally {
          document.getElementById('splitBtn').disabled = false;
        }
      });

    } catch (err) {
      status.innerHTML = statusBox('error','❌','Could not load PDF: ' + escHtml(err.message));
    }
  }
}

/* ════════════════════════════════════════════════════════
   3. IMAGE TO PDF
   ════════════════════════════════════════════════════════ */
function renderImage2PDF() {
  toolPageBody.innerHTML = `
    ${buildDropZone({ id:'img', accept:'image/jpeg,image/png,.jpg,.jpeg,.png', multiple:true,
        icon:'🖼️', title:'Drop images here or click to browse',
        sub:'Accepts JPG and PNG files' })}
    <div class="file-list" id="imgList"></div>
    <div class="action-bar" id="imgActions" style="display:none">
      <button class="btn btn-primary" id="imgBtn">🖼️ Convert to PDF</button>
      <button class="btn btn-outline btn-sm" onclick="clearImgList()">🗑 Clear All</button>
    </div>
    <div id="imgStatus"></div>
  `;

  let imgFiles = [];

  function refreshImg() {
    const list    = document.getElementById('imgList');
    const actions = document.getElementById('imgActions');

    list.innerHTML = imgFiles.length
      ? '<h4>Images to convert (' + imgFiles.length + ')</h4>' +
          imgFiles.map((f, i) => `
            <div class="file-item">
              <span class="fi-icon">🖼️</span>
              <span class="fi-name">${escHtml(f.name)}</span>
              <span class="fi-size">${fmtSize(f.size)}</span>
              <button class="fi-remove" onclick="imgRemove(${i})" title="Remove">✕</button>
            </div>`).join('')
      : '';

    actions.style.display = imgFiles.length ? '' : 'none';
  }

  window.imgRemove    = i  => { imgFiles.splice(i, 1); refreshImg(); };
  window.clearImgList = () => { imgFiles = []; refreshImg(); document.getElementById('imgStatus').innerHTML = ''; };

  attachDropZone('img', files => {
    const imgs = files.filter(f => /image\/(jpeg|png)/.test(f.type) || /\.(jpg|jpeg|png)$/i.test(f.name));
    if (imgs.length !== files.length)
      document.getElementById('imgStatus').innerHTML = statusBox('warning','⚠️','Only JPG/PNG files are supported. Others were ignored.');
    imgFiles = [...imgFiles, ...imgs];
    refreshImg();
  });

  document.getElementById('imgBtn').addEventListener('click', async () => {
    if (!imgFiles.length) return;
    const statusEl = document.getElementById('imgStatus');
    statusEl.innerHTML = spinnerBox('Converting images to PDF…');
    document.getElementById('imgBtn').disabled = true;

    try {
      const { PDFDocument } = PDFLib;
      const pdf = await PDFDocument.create();

      for (const file of imgFiles) {
        const dataUrl = await readFileAsDataURL(file);
        const base64  = dataUrl.split(',')[1];
        const bytes   = Uint8Array.from(atob(base64), c => c.charCodeAt(0));

        let img;
        if (/image\/jpeg|\.jpe?g$/i.test(file.type + file.name)) {
          img = await pdf.embedJpg(bytes);
        } else {
          img = await pdf.embedPng(bytes);
        }

        const page = pdf.addPage([img.width, img.height]);
        page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
      }

      const pdfBytes = await pdf.save();
      statusEl.innerHTML = `
        <div class="download-card">
          <div class="dc-icon">✅</div>
          <h3>Conversion complete!</h3>
          <p>${imgFiles.length} image(s) converted into a ${pdf.getPageCount()}-page PDF</p>
          <button class="btn btn-success" onclick="triggerDownload(window._imgBytes,'images.pdf')">
            ⬇ Download images.pdf
          </button>
        </div>`;
      window._imgBytes = pdfBytes;
    } catch (err) {
      statusEl.innerHTML = statusBox('error','❌','Error: ' + escHtml(err.message));
    } finally {
      document.getElementById('imgBtn').disabled = false;
    }
  });
}

/* ════════════════════════════════════════════════════════
   4. ROTATE PDF
   ════════════════════════════════════════════════════════ */
function renderRotate() {
  toolPageBody.innerHTML = `
    ${buildDropZone({ id:'rotate', accept:'.pdf,application/pdf', multiple:false,
        icon:'🔄', title:'Drop a PDF here or click to browse',
        sub:'Select the PDF whose pages you want to rotate' })}
    <div id="rotateControls"></div>
    <div id="rotateStatus"></div>
  `;

  attachDropZone('rotate', files => {
    const f = files.find(f => f.type === 'application/pdf' || f.name.endsWith('.pdf'));
    if (!f) { document.getElementById('rotateStatus').innerHTML = statusBox('error','❌','Please select a PDF file.'); return; }
    loadRotateFile(f);
  });

  async function loadRotateFile(file) {
    const ctrl   = document.getElementById('rotateControls');
    const status = document.getElementById('rotateStatus');
    status.innerHTML = spinnerBox('Loading PDF…');
    ctrl.innerHTML   = '';

    try {
      const { PDFDocument, degrees } = PDFLib;
      const ab  = await readFileAsArrayBuffer(file);
      const doc = await PDFDocument.load(ab);
      const n   = doc.getPageCount();

      status.innerHTML = `<div class="status-box info">📄 <span><strong>${escHtml(file.name)}</strong> — ${n} page${n!==1?'s':''}</span></div>`;

      ctrl.innerHTML = `
        <div class="page-selector-section">
          <h4>Select pages to rotate</h4>
          <p class="ps-hint">Click pages to select them, then choose a rotation amount below.</p>
          <div class="page-grid" id="rotateGrid">${pageGrid(n, 'rotate')}</div>
          <div class="rotate-controls">
            <button class="btn btn-outline btn-sm" onclick="rotSelectAll(${n})">Select All</button>
            <button class="btn btn-outline btn-sm" onclick="rotClearSel()">Clear</button>
          </div>
          <div class="form-group">
            <label class="form-label">Rotation angle</label>
            <select class="form-select" id="rotAngle">
              <option value="90">90° clockwise</option>
              <option value="180">180°</option>
              <option value="270">270° clockwise (90° counter-clockwise)</option>
            </select>
          </div>
          <div class="action-bar">
            <button class="btn btn-primary" id="rotateBtn">🔄 Rotate Pages</button>
          </div>
        </div>`;

      attachPageGrid('rotate', n);

      window.rotSelectAll = count => {
        for (let i = 1; i <= count; i++)
          document.querySelector(`.page-thumb[data-page="${i}"][data-tool="rotate"]`)?.classList.add('selected');
      };
      window.rotClearSel = () =>
        document.querySelectorAll('.page-thumb[data-tool="rotate"]').forEach(el => el.classList.remove('selected'));

      document.getElementById('rotateBtn').addEventListener('click', async () => {
        const pages = getSelectedPages('rotate', n, '');
        if (!pages.length) {
          status.innerHTML = statusBox('warning','⚠️','Select at least one page to rotate.');
          return;
        }

        const angle = parseInt(document.getElementById('rotAngle').value, 10);
        status.innerHTML = spinnerBox('Rotating pages…');
        document.getElementById('rotateBtn').disabled = true;

        try {
          const freshDoc = await PDFDocument.load(ab);
          pages.forEach(pageNum => {
            const page    = freshDoc.getPage(pageNum - 1);
            const current = page.getRotation().angle;
            page.setRotation(degrees((current + angle) % 360));
          });

          const pdfBytes = await freshDoc.save();
          const name = file.name.replace('.pdf','') + '_rotated.pdf';
          status.innerHTML = `
            <div class="download-card">
              <div class="dc-icon">✅</div>
              <h3>Rotation complete!</h3>
              <p>${pages.length} page(s) rotated by ${angle}°</p>
              <button class="btn btn-success" onclick="triggerDownload(window._rotBytes,'${escHtml(name)}')">
                ⬇ Download ${escHtml(name)}
              </button>
            </div>`;
          window._rotBytes = pdfBytes;
        } catch (err) {
          status.innerHTML = statusBox('error','❌','Error: ' + escHtml(err.message));
        } finally {
          document.getElementById('rotateBtn').disabled = false;
        }
      });

    } catch (err) {
      status.innerHTML = statusBox('error','❌','Could not load PDF: ' + escHtml(err.message));
    }
  }
}

/* ════════════════════════════════════════════════════════
   5. DELETE PAGES
   ════════════════════════════════════════════════════════ */
function renderDelete() {
  toolPageBody.innerHTML = `
    ${buildDropZone({ id:'del', accept:'.pdf,application/pdf', multiple:false,
        icon:'🗑️', title:'Drop a PDF here or click to browse',
        sub:'Select the PDF you want to remove pages from' })}
    <div id="delControls"></div>
    <div id="delStatus"></div>
  `;

  attachDropZone('del', files => {
    const f = files.find(f => f.type === 'application/pdf' || f.name.endsWith('.pdf'));
    if (!f) { document.getElementById('delStatus').innerHTML = statusBox('error','❌','Please select a PDF file.'); return; }
    loadDelFile(f);
  });

  async function loadDelFile(file) {
    const ctrl   = document.getElementById('delControls');
    const status = document.getElementById('delStatus');
    status.innerHTML = spinnerBox('Loading PDF…');
    ctrl.innerHTML   = '';

    try {
      const { PDFDocument } = PDFLib;
      const ab  = await readFileAsArrayBuffer(file);
      const doc = await PDFDocument.load(ab);
      const n   = doc.getPageCount();

      status.innerHTML = `<div class="status-box info">📄 <span><strong>${escHtml(file.name)}</strong> — ${n} page${n!==1?'s':''}</span></div>`;

      ctrl.innerHTML = `
        <div class="page-selector-section">
          <h4>Select pages to delete</h4>
          <p class="ps-hint">Click pages to mark them for deletion. Selected (highlighted) pages will be removed.</p>
          <div class="page-grid" id="delGrid">${pageGrid(n, 'del')}</div>
          <div class="form-group" style="margin-top:.8rem">
            <label class="form-label">Or enter page numbers / ranges to delete (e.g. 1, 3-5)</label>
            <input type="text" class="form-input" id="delRange" placeholder="e.g. 2, 4-6" />
          </div>
          <div class="rotate-controls">
            <button class="btn btn-outline btn-sm" onclick="delSelectAll(${n})">Select All</button>
            <button class="btn btn-outline btn-sm" onclick="delClearSel()">Clear</button>
          </div>
          <div class="action-bar">
            <button class="btn btn-danger" id="delBtn">🗑 Delete Selected Pages</button>
          </div>
        </div>`;

      attachPageGrid('del', n);

      window.delSelectAll = count => {
        for (let i = 1; i <= count; i++)
          document.querySelector(`.page-thumb[data-page="${i}"][data-tool="del"]`)?.classList.add('selected');
      };
      window.delClearSel = () => {
        document.querySelectorAll('.page-thumb[data-tool="del"]').forEach(el => el.classList.remove('selected'));
        document.getElementById('delRange').value = '';
      };

      document.getElementById('delBtn').addEventListener('click', async () => {
        const toDelete = getSelectedPages('del', n, document.getElementById('delRange').value);
        if (!toDelete.length) {
          status.innerHTML = statusBox('warning','⚠️','Select at least one page to delete.');
          return;
        }
        if (toDelete.length >= n) {
          status.innerHTML = statusBox('error','❌','You cannot delete all pages. At least one page must remain.');
          return;
        }

        status.innerHTML = spinnerBox('Deleting pages…');
        document.getElementById('delBtn').disabled = true;

        try {
          const keepPages = [];
          for (let i = 1; i <= n; i++) {
            if (!toDelete.includes(i)) keepPages.push(i);
          }

          const freshDoc = await PDFDocument.load(ab);
          const out      = await PDFDocument.create();
          const copied   = await out.copyPages(freshDoc, keepPages.map(p => p - 1));
          copied.forEach(p => out.addPage(p));

          const pdfBytes = await out.save();
          const name = file.name.replace('.pdf','') + '_cleaned.pdf';
          status.innerHTML = `
            <div class="download-card">
              <div class="dc-icon">✅</div>
              <h3>Pages deleted!</h3>
              <p>Removed ${toDelete.length} page(s). ${keepPages.length} page(s) remain.</p>
              <button class="btn btn-success" onclick="triggerDownload(window._delBytes,'${escHtml(name)}')">
                ⬇ Download ${escHtml(name)}
              </button>
            </div>`;
          window._delBytes = pdfBytes;
        } catch (err) {
          status.innerHTML = statusBox('error','❌','Error: ' + escHtml(err.message));
        } finally {
          document.getElementById('delBtn').disabled = false;
        }
      });

    } catch (err) {
      status.innerHTML = statusBox('error','❌','Could not load PDF: ' + escHtml(err.message));
    }
  }
}

/* ════════════════════════════════════════════════════════
   PAGE GRID HELPERS
   ════════════════════════════════════════════════════════ */
function pageGrid(count, tool) {
  let html = '';
  for (let i = 1; i <= count; i++) {
    html += `<div class="page-thumb" data-page="${i}" data-tool="${tool}">
               <span class="pt-icon">📄</span>${i}
             </div>`;
  }
  return html;
}

function attachPageGrid(tool, count) {
  for (let i = 1; i <= count; i++) {
    const el = document.querySelector(`.page-thumb[data-page="${i}"][data-tool="${tool}"]`);
    if (el) el.addEventListener('click', () => el.classList.toggle('selected'));
  }
}

/**
 * Returns sorted unique page numbers from both the grid selection
 * and the range string input.
 */
function getSelectedPages(tool, totalPages, rangeStr) {
  const selected = new Set();

  /* From grid clicks */
  document.querySelectorAll(`.page-thumb[data-tool="${tool}"].selected`)
    .forEach(el => selected.add(parseInt(el.dataset.page, 10)));

  /* From range text input */
  if (rangeStr && rangeStr.trim()) {
    rangeStr.split(',').forEach(part => {
      part = part.trim();
      if (!part) return;
      const dash = part.indexOf('-');
      if (dash > 0) {
        const from = parseInt(part.slice(0, dash), 10);
        const to   = parseInt(part.slice(dash + 1), 10);
        if (!isNaN(from) && !isNaN(to)) {
          for (let i = Math.min(from, to); i <= Math.max(from, to); i++) {
            if (i >= 1 && i <= totalPages) selected.add(i);
          }
        }
      } else {
        const num = parseInt(part, 10);
        if (!isNaN(num) && num >= 1 && num <= totalPages) selected.add(num);
      }
    });
  }

  return Array.from(selected).sort((a, b) => a - b);
}

/* ── XSS guard ─────────────────────────────────────────── */
function escHtml(str) {
  return String(str)
    .replace(/&/g,'&amp;')
    .replace(/</g,'&lt;')
    .replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;')
    .replace(/'/g,'&#039;');
}
