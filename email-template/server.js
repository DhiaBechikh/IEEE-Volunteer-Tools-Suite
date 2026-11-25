// Read-only visual editor server for event email templates. Self-contained —
// templates/, sponsors/, header-bg/, and uploads/ all live inside this
// folder, so the whole thing deploys as one standalone project.
//
// There is no save, no database, no write endpoint of any kind. The
// workflow this is built for: open a template, edit the text fields,
// copy the merged HTML out, paste it into your email tool, done. Field
// merging happens entirely client-side (lib/fields.js is served as-is to
// the browser — see the /shared/fields.js route below) — the server's
// only job is handing over the template HTML once. That's what makes two
// people editing the same template at the same time a non-issue: nothing
// is shared, nothing is written, so there's nothing to conflict over.
//
// Sponsor logos and the header background image are still auto-detected
// from ./sponsors and ./header-bg on every request — drop a file in
// either folder locally and it shows up on the next reload — but that's
// computed fresh each time, never written back to the template file.
//
// Scope is deliberately narrow: the message content of the email, the
// button, and the contact name/position. Everything else — kicker, dates,
// social links, contact org/email, sponsor logos, colors, layout, legal
// footer — is fixed in the template files and not editable from here.

const path = require('path');
const fs = require('fs');
const express = require('express');
const { fieldDefs, readFields } = require('./lib/fields');
const { syncSponsorLogos } = require('./lib/sponsors');
const { syncHeaderBg } = require('./lib/headerBg');
const { syncUploadUrls } = require('./lib/uploads');

const ROOT = __dirname;
const TEMPLATES_DIR = path.join(ROOT, 'templates');
const UPLOADS_DIR = path.join(ROOT, 'uploads');
const SPONSORS_DIR = path.join(ROOT, 'sponsors');
const HEADER_BG_DIR = path.join(ROOT, 'header-bg');

const PORT = process.env.PORT || 4300;

// Sponsor logos and the header background image are always rendered with
// this as their base URL — never a relative path, and never the request's
// own origin (which would be localhost while developing). The whole point
// of these is that the copied HTML keeps working after it leaves this
// tool and gets pasted into an actual email, so they need to point at
// wherever these images are durably, publicly hosted: this deployment.
// Override via the PUBLIC_ASSET_BASE env var if the production domain
// ever changes (e.g. a custom domain is added).
const PUBLIC_ASSET_BASE = process.env.PUBLIC_ASSET_BASE || `http://localhost:${PORT}`;

const TEMPLATE_LABELS = {
  'sponsoring-fr': 'Sponsoring (FR)',
  'custom-en': 'Custom (eng)',
  'funding-en': 'Funding (EN)',
  'speakers-fr': 'Speakers (FR)',
  'speakers-en': 'Speakers (EN)',
  'generic-reply-fr': 'Generic reply (FR)',
  'generic-reply-en': 'Generic reply (EN)',
};

const app = express();

// Still served so preview images (fixed, not editable here) render.
app.use('/uploads', express.static(UPLOADS_DIR));
app.use('/sponsors', express.static(SPONSORS_DIR));
app.use('/header-bg', express.static(HEADER_BG_DIR));
app.use(express.static(path.join(__dirname, 'public')));
// The exact same field-merge module the server would use, handed to the
// browser unmodified — see lib/fields.js's isomorphic export at the
// bottom of that file.
app.use('/shared', express.static(path.join(__dirname, 'lib')));

function listTemplateIds() {
  return fs
    .readdirSync(TEMPLATES_DIR)
    .filter((f) => f.endsWith('.html'))
    .map((f) => f.slice(0, -5));
}

// Templates are only ever addressed by an id resolved against the actual
// directory listing (never by a path built from client input), so there's
// nothing to traverse out of.
function resolveTemplatePath(id) {
  const ids = listTemplateIds();
  if (!ids.includes(id)) return null;
  return path.join(TEMPLATES_DIR, `${id}.html`);
}

// Reads a template and freshly computes its sponsor-logo block and header
// background from whatever is currently in ./sponsors and ./header-bg.
// Purely in-memory — never written back to the file — so this route has
// no side effects no matter how many people hit it at once.
function readTemplateSynced(templatePath) {
  const html = fs.readFileSync(templatePath, 'utf8');
  let synced = syncSponsorLogos(html, SPONSORS_DIR, PUBLIC_ASSET_BASE);
  synced = syncHeaderBg(synced, HEADER_BG_DIR, PUBLIC_ASSET_BASE);
  synced = syncUploadUrls(synced, PUBLIC_ASSET_BASE);
  return synced;
}

app.get('/api/templates', (req, res) => {
  const ids = listTemplateIds();
  res.json(ids.map((id) => ({ id, label: TEMPLATE_LABELS[id] || id })));
});

app.get('/api/template', (req, res) => {
  const templatePath = resolveTemplatePath(req.query.id);
  if (!templatePath) return res.status(404).json({ error: 'Unknown template' });
  const html = readTemplateSynced(templatePath);
  res.json({ html, fields: readFields(html), fieldDefs: fieldDefs(html) });
});

// A plain, unedited view of the template — useful for opening directly
// in a tab. The in-app live preview does its own client-side merge and
// doesn't use this route.
app.get('/preview', (req, res) => {
  const templatePath = resolveTemplatePath(req.query.id);
  if (!templatePath) return res.status(404).send('Unknown template');
  res.set('Content-Type', 'text/html');
  res.send(readTemplateSynced(templatePath));
});

// Only start a persistent listener when run directly (`node server.js` /
// `npm start`). When Vercel imports this file as a serverless function it
// requires the module and uses the exported app directly — calling
// listen() here as well would be harmless but pointless.
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`IEEE VTS email template editor running at http://localhost:${PORT}`);
    console.log(`Templates dir: ${TEMPLATES_DIR}`);
    console.log(`Sponsors dir: ${SPONSORS_DIR}`);
  });
}

module.exports = app;
