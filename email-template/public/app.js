// No save, no server-side state. On template switch or page close,
// whatever's in the fields is just gone — that's intentional, not a bug.
// The only way anything leaves this tab is the Copy HTML button.

let templates = [];
let currentId = null;
let state = { html: '', fields: {}, fieldDefs: [] };

const $ = (sel) => document.querySelector(sel);
const statusEl = $('#status');

function setStatus(text, kind) {
  statusEl.textContent = text;
  statusEl.className = 'status' + (kind ? ' ' + kind : '');
}

// Debounced so a burst of keystrokes doesn't re-render on every
// character — the preview settles ~150ms after you stop typing. This is
// a pure in-memory string merge (lib/fields.js's applyFields, loaded
// as-is from /shared/fields.js), so there's no network round trip to
// wait on — the delay is purely to avoid re-rendering the iframe on
// every keystroke.
let livePreviewTimer = null;
function scheduleLivePreview() {
  clearTimeout(livePreviewTimer);
  livePreviewTimer = setTimeout(refreshPreview, 150);
}

async function loadTemplateList() {
  const res = await fetch('/api/templates');
  templates = await res.json();
  const select = $('#templateSelect');
  select.innerHTML = '';
  for (const t of templates) {
    const opt = document.createElement('option');
    opt.value = t.id;
    opt.textContent = t.label;
    select.appendChild(opt);
  }
  currentId = templates[0]?.id || null;
  select.value = currentId;
}

async function loadTemplate(id) {
  const res = await fetch('/api/template?id=' + encodeURIComponent(id));
  const data = await res.json();
  state = data;
  currentId = id;
  renderFields();
  $('#rawHtml').value = data.html;
  setStatus('Loaded');
  refreshPreview();
}

function groupFields(defs) {
  const groups = {};
  for (const f of defs) {
    (groups[f.group] ||= []).push(f);
  }
  return groups;
}

function renderFields() {
  const container = $('#fieldGroups');
  container.innerHTML = '';
  const groups = groupFields(state.fieldDefs);
  for (const [groupName, defs] of Object.entries(groups)) {
    const section = document.createElement('div');
    const title = document.createElement('div');
    title.className = 'field-group-title';
    title.textContent = groupName;
    section.appendChild(title);
    for (const def of defs) section.appendChild(renderField(def));
    container.appendChild(section);
  }
}

function renderField(def) {
  const wrap = document.createElement('div');
  wrap.className = 'field';
  const label = document.createElement('label');
  label.textContent = def.label;
  wrap.appendChild(label);

  const value = state.fields[def.id];

  if (def.type === 'rich') {
    wrap.appendChild(renderRichField(def, value));
  } else if (def.type === 'link') {
    const el = document.createElement('input');
    el.type = 'url';
    el.placeholder = 'https://...';
    el.value = value || '';
    el.addEventListener('input', () => { state.fields[def.id] = el.value; scheduleLivePreview(); });
    wrap.appendChild(el);
  } else {
    const el = document.createElement('input');
    el.type = 'text';
    el.value = value || '';
    el.addEventListener('input', () => { state.fields[def.id] = el.value; scheduleLivePreview(); });
    wrap.appendChild(el);
  }

  return wrap;
}

// --- Rich text editor -------------------------------------------------
// A WYSIWYG toolbar (undo/redo, bold/italic/underline/strikethrough, font
// family, font size, text color, links, alignment, lists, blockquote)
// built on document.execCommand over a contenteditable div. Deliberately
// not a heavy editor library — the commands below all emit old-school
// tags (<b>, <i>, <u>, <strike>, <font>, <a>, <ol>/<li>, <blockquote>)
// which happen to be exactly what survives in Outlook and other mail
// clients, unlike modern CSS.

const FONT_FAMILIES = ['Arial', 'Georgia', 'Times New Roman', 'Verdana', 'Courier New', 'Tahoma'];
const FONT_SIZES = [
  { label: 'Small', value: '2' },
  { label: 'Normal', value: '3' },
  { label: 'Large', value: '5' },
  { label: 'X-Large', value: '7' },
];

function toolbarButton(label, title, onActivate) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'rt-btn';
  btn.textContent = label;
  btn.title = title;
  // mousedown (not click) + preventDefault keeps the editor's text
  // selection intact so execCommand has something to act on.
  btn.addEventListener('mousedown', (e) => { e.preventDefault(); onActivate(); });
  return btn;
}

function renderRichField(def, initialValue) {
  const box = document.createElement('div');
  box.className = 'rich-field';

  const toolbar = document.createElement('div');
  toolbar.className = 'rt-toolbar';

  const editable = document.createElement('div');
  editable.className = 'rt-editable';
  editable.contentEditable = 'true';
  editable.innerHTML = initialValue || '';
  // Makes Enter start a new <p> (a real paragraph break) instead of the
  // browser default of a bare <div>, so typing multiple paragraphs here
  // produces the same markup this field already stores on disk.
  editable.addEventListener('focus', () => {
    document.execCommand('defaultParagraphSeparator', false, 'p');
  });

  function onChange() {
    state.fields[def.id] = editable.innerHTML;
    scheduleLivePreview();
  }

  const fontSelect = document.createElement('select');
  fontSelect.className = 'rt-select';
  for (const font of FONT_FAMILIES) {
    const opt = document.createElement('option');
    opt.value = font;
    opt.textContent = font;
    fontSelect.appendChild(opt);
  }
  fontSelect.addEventListener('mousedown', (e) => e.stopPropagation());
  fontSelect.addEventListener('change', () => {
    editable.focus();
    document.execCommand('fontName', false, fontSelect.value);
    onChange();
  });

  const sizeSelect = document.createElement('select');
  sizeSelect.className = 'rt-select';
  for (const size of FONT_SIZES) {
    const opt = document.createElement('option');
    opt.value = size.value;
    opt.textContent = size.label;
    if (size.value === '3') opt.selected = true;
    sizeSelect.appendChild(opt);
  }
  sizeSelect.addEventListener('mousedown', (e) => e.stopPropagation());
  sizeSelect.addEventListener('change', () => {
    editable.focus();
    document.execCommand('fontSize', false, sizeSelect.value);
    onChange();
  });

  const colorInput = document.createElement('input');
  colorInput.type = 'color';
  colorInput.className = 'rt-color';
  colorInput.title = 'Text color';
  colorInput.value = '#000000';
  colorInput.addEventListener('mousedown', (e) => e.stopPropagation());
  colorInput.addEventListener('input', () => {
    editable.focus();
    document.execCommand('foreColor', false, colorInput.value);
    onChange();
  });

  function insertLink() {
    editable.focus();
    const existing = document.queryCommandValue('createLink');
    const url = window.prompt('Link URL', existing || 'https://');
    if (!url) return;
    document.execCommand('createLink', false, url);
    onChange();
  }

  toolbar.append(
    toolbarButton('↶', 'Undo', () => { document.execCommand('undo'); onChange(); }),
    toolbarButton('↷', 'Redo', () => { document.execCommand('redo'); onChange(); }),
    toolbarButton('B', 'Bold', () => { document.execCommand('bold'); onChange(); }),
    toolbarButton('I', 'Italic', () => { document.execCommand('italic'); onChange(); }),
    toolbarButton('U', 'Underline', () => { document.execCommand('underline'); onChange(); }),
    toolbarButton('S', 'Strikethrough', () => { document.execCommand('strikeThrough'); onChange(); }),
    fontSelect,
    sizeSelect,
    colorInput,
    toolbarButton('🔗', 'Insert link', insertLink),
    toolbarButton('🔗✕', 'Remove link', () => { document.execCommand('unlink'); onChange(); }),
    toolbarButton('⟵', 'Align left', () => { document.execCommand('justifyLeft'); onChange(); }),
    toolbarButton('⟷', 'Align center', () => { document.execCommand('justifyCenter'); onChange(); }),
    toolbarButton('⟶', 'Align right', () => { document.execCommand('justifyRight'); onChange(); }),
    toolbarButton('1.', 'Numbered list', () => { document.execCommand('insertOrderedList'); onChange(); }),
    toolbarButton('•', 'Bulleted list', () => { document.execCommand('insertUnorderedList'); onChange(); }),
    toolbarButton('“ ”', 'Blockquote', () => { document.execCommand('formatBlock', false, 'blockquote'); onChange(); }),
    toolbarButton('✕', 'Clear formatting', () => { document.execCommand('removeFormat'); document.execCommand('unlink'); onChange(); }),
  );

  editable.addEventListener('input', onChange);

  box.append(toolbar, editable);
  return box;
}

// Computes the HTML that reflects what's currently in the editor right
// now, purely client-side — no network call. Quick Edit fields are
// merged via the same applyFields the server uses (loaded from
// /shared/fields.js); the Raw HTML tab is already exactly that HTML.
function computeLiveHtml() {
  if (activeTab() === 'raw') return $('#rawHtml').value;
  return window.EmailFields.applyFields(state.html, state.fields);
}

// Injects a <base> tag so the template's relative "uploads/..." /
// "sponsors/..." image paths resolve against this server even though the
// preview is loaded via srcdoc (which otherwise has no base URL of its
// own to resolve relative paths against).
function withBase(html) {
  const base = `<base href="${location.origin}/">`;
  if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, (m) => `${m}${base}`);
  return base + html;
}

function refreshPreview() {
  try {
    $('#previewFrame').srcdoc = withBase(computeLiveHtml());
  } catch (err) {
    setStatus(err.message, 'error');
  }
}

function activeTab() {
  return document.querySelector('.tab.active').dataset.tab;
}

$('#copyBtn').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(computeLiveHtml());
    setStatus('HTML copied to clipboard', 'ok');
  } catch (err) {
    setStatus('Copy failed: ' + err.message, 'error');
  }
});

$('#reloadPreview').addEventListener('click', refreshPreview);
$('#rawHtml').addEventListener('input', scheduleLivePreview);

$('#templateSelect').addEventListener('change', async (e) => {
  await loadTemplate(e.target.value);
});

document.querySelectorAll('.tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
    document.querySelectorAll('.panel').forEach((p) => p.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById('panel-' + tab.dataset.tab).classList.add('active');
    // Switching into Raw HTML shows the current live-merged result so you
    // can keep refining from there; switching back to Quick Edit doesn't
    // try to parse raw edits back into fields.
    // Must merge fields directly (not via computeLiveHtml()) — by this point
    // the tab is already marked active, so computeLiveHtml()'s raw-tab check
    // would just echo the textarea's own stale value instead of picking up
    // whatever was just edited in Quick Edit.
    if (tab.dataset.tab === 'raw') $('#rawHtml').value = window.EmailFields.applyFields(state.html, state.fields);
    refreshPreview();
  });
});

(async function init() {
  await loadTemplateList();
  if (currentId) await loadTemplate(currentId);
})();
