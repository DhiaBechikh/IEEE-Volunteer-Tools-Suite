// Field engine for the file-synced template editor.
//
// Every field is defined declaratively as one or more "slots" inside the
// actual template HTML, marked either with `<!--EDIT:id-->...<!--/EDIT-->`
// comments (text content) or a `data-edit="id"` attribute on a tag
// (element attributes like href). Extraction and replacement both work by
// locating these markers with regex and splicing the file string directly
// — never a full HTML reparse/reserialize — so anything outside a marked
// slot (MSO conditionals, VML, whitespace) survives a save byte-for-byte.
// This is what keeps the tool safe to use even when you hand-edit a
// template between sessions.
//
// Scope is deliberately narrow: the message content of the email, the
// button, and the contact name/position. Everything else — kicker, dates,
// social links, contact org/email, sponsor logos, colors, layout, legal
// footer — is fixed in the template file and not exposed here at all.
// Edit the HTML directly for that.
//
// Not every template variant has every field (e.g. speakers/generic-reply
// templates have no CTA button at all), so fieldDefs()/readFields() only
// report fields whose marker actually exists in the given file, and
// applyFields() silently skips any field whose marker is missing.

function findTextSlot(html, id) {
  const re = new RegExp(`<!--EDIT:${id}-->([\\s\\S]*?)<!--/EDIT-->`);
  const m = html.match(re);
  if (!m) return null;
  return { start: m.index, end: m.index + m[0].length, value: m[1] };
}

function replaceTextSlot(html, id, value) {
  const re = new RegExp(`<!--EDIT:${id}-->[\\s\\S]*?<!--/EDIT-->`);
  if (!re.test(html)) return html;
  return html.replace(re, `<!--EDIT:${id}-->${value}<!--/EDIT-->`);
}

// Locates the full opening tag (e.g. `<a ... data-edit="ctaLink" ...>`)
// carrying a given data-edit id, so a specific attribute inside it can be
// read or rewritten without touching the rest of the tag.
function findTag(html, id) {
  const re = new RegExp(`<[a-zA-Z][^>]*?data-edit="${id}"[^>]*?>`);
  const m = html.match(re);
  if (!m) return null;
  return { start: m.index, end: m.index + m[0].length, tag: m[0] };
}

function getAttr(tag, name) {
  const m = tag.match(new RegExp(`${name}="([^"]*)"`));
  return m ? m[1] : '';
}

function setAttr(tag, name, value) {
  const re = new RegExp(`${name}="[^"]*"`);
  if (re.test(tag)) return tag.replace(re, `${name}="${value}"`);
  return tag.replace(/\s*\/?>$/, (m) => ` ${name}="${value}"${m}`);
}

function replaceAttr(html, id, name, value) {
  const slot = findTag(html, id);
  if (!slot) return html;
  const nextTag = setAttr(slot.tag, name, value);
  return html.slice(0, slot.start) + nextTag + html.slice(slot.end);
}

// For text that lives inside an already-commented region (e.g. the
// Outlook-only <!--[if mso]>...<![endif]--> VML button), an
// `<!--EDIT:id-->` comment marker can't be used — HTML comments don't
// nest, so it would prematurely close the surrounding conditional comment
// and leak Outlook-only markup into every other mail client. Those spots
// use a `data-edit-text="id"` attribute on the element instead, and its
// full inner text (not an attribute) is the slot value.
function findTextTagSlot(html, id) {
  const re = new RegExp(`<([a-zA-Z][a-zA-Z0-9]*)([^>]*?)data-edit-text="${id}"([^>]*?)>([\\s\\S]*?)</\\1>`);
  const m = html.match(re);
  if (!m) return null;
  const innerStart = m.index + m[0].indexOf('>', m[0].indexOf(`data-edit-text="${id}"`)) + 1;
  const innerEnd = innerStart + m[4].length;
  return { start: innerStart, end: innerEnd, value: m[4] };
}

function replaceTextTagSlot(html, id, value) {
  const slot = findTextTagSlot(html, id);
  if (!slot) return html;
  return html.slice(0, slot.start) + value + html.slice(slot.end);
}

// --- Field definitions -----------------------------------------------
// type 'text'  -> plain single-line input, one EDIT marker
// type 'html'  -> single-line input, value may contain inline markup
// type 'rich'  -> rich-text editor (bold/italic/font/size/color/lists), one EDIT marker
// type 'link'  -> href on a data-edit tag (optionally mirrored to a VML tag)

const FIELDS = [
  { id: 'preheader', label: 'Preheader (inbox preview text)', type: 'text', group: 'Header' },

  { id: 'greeting', label: 'Greeting', type: 'text', group: 'Message' },
  { id: 'message', label: 'Message', type: 'rich', group: 'Message' },

  { id: 'ctaText', label: 'Button text', type: 'text', group: 'Button', textTagMirrors: ['ctaTextVml'] },
  { id: 'ctaUrl', label: 'Button link', type: 'link', group: 'Button', tags: ['ctaLink'], vmlTag: 'ctaVml' },
  { id: 'postCtaMessage', label: 'Note below button', type: 'rich', group: 'Button' },

  { id: 'contactName', label: 'Contact name', type: 'text', group: 'Footer' },
  { id: 'contactRole', label: 'Contact position', type: 'text', group: 'Footer' },
  { id: 'contactPhone', label: 'Contact phone', type: 'text', group: 'Footer' },
];

function fieldExists(html, f) {
  if (f.type === 'link') return !!findTag(html, f.tags[0]);
  return !!findTextSlot(html, f.id);
}

function readFields(html) {
  const values = {};
  for (const f of FIELDS) {
    if (!fieldExists(html, f)) continue;
    if (f.type === 'link') {
      const tag = findTag(html, f.tags[0]);
      values[f.id] = getAttr(tag.tag, 'href');
    } else {
      values[f.id] = findTextSlot(html, f.id).value;
    }
  }
  return values;
}

function fieldDefs(html) {
  return FIELDS.filter((f) => fieldExists(html, f)).map(({ id, label, type, group }) => ({ id, label, type, group }));
}

function applyFields(html, values) {
  let next = html;
  for (const f of FIELDS) {
    if (!(f.id in values)) continue;
    if (!fieldExists(next, f)) continue;
    const value = values[f.id];

    if (f.type === 'link') {
      for (const tagId of f.tags) next = replaceAttr(next, tagId, 'href', value ?? '');
      if (f.vmlTag) next = replaceAttr(next, f.vmlTag, 'href', value ?? '');
    } else {
      next = replaceTextSlot(next, f.id, value ?? '');
      for (const mirrorId of f.mirrors || []) next = replaceTextSlot(next, mirrorId, value ?? '');
      for (const mirrorId of f.textTagMirrors || []) next = replaceTextTagSlot(next, mirrorId, value ?? '');
      if (f.mirrorAttr) {
        next = replaceAttr(next, f.mirrorAttr.tag, f.mirrorAttr.attr, `${f.mirrorAttr.prefix || ''}${value ?? ''}`);
      }
    }
  }
  return next;
}

// Isomorphic: this same file is served as-is to the browser (see
// server.js) so field merging happens entirely client-side — no server
// round trip, nothing written anywhere. That's what makes two people
// editing the same template at the same time a non-issue: each browser
// only ever reads the template once and merges its own edits locally.
const EXPORTS = { FIELDS, fieldDefs, readFields, applyFields };
if (typeof module !== 'undefined' && module.exports) {
  module.exports = EXPORTS;
} else {
  window.EmailFields = EXPORTS;
}
