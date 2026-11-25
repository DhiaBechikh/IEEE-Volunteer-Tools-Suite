// Sponsor-logo row: fully generated from whatever image files sit in
// editor/sponsors, so adding/removing a file there is the only thing needed
// to add/remove a logo from every template. Width per logo is computed
// to fit any count into one row without overflowing the 600px template,
// so 2 logos and 20 logos both just fit.

const fs = require('fs');
const path = require('path');

const IMAGE_EXT = /\.(png|jpe?g|gif|webp)$/i;

const CONTENT_WIDTH = 520; // usable width inside the template's padding
const GAP = 14; // matches the existing .logo-cell padding
const MAX_LOGO_WIDTH = 80; // shrunk down from the old fixed 92-110px
const MIN_LOGO_WIDTH = 32;

const KNOWN_ACRONYMS = ['ieee', 'acm', 'aws', 'gcp', 'mit', 'vts'];

function humanizeName(filename) {
  const base = filename.replace(IMAGE_EXT, '');
  return base
    .replace(/[-_]+/g, ' ')
    .split(' ')
    .map((word) => (KNOWN_ACRONYMS.includes(word.toLowerCase()) ? word.toUpperCase() : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(' ');
}

// `baseUrl` is the public origin these images are actually reachable at
// (e.g. the deployed Vercel URL). Image src values must be absolute: this
// HTML gets copied out of the editor into a real email, where there's no
// server left to resolve a relative "sponsors/..." path against — mail
// clients need a real, public URL for every image.
function listSponsorLogos(sponsorsDir, baseUrl) {
  if (!fs.existsSync(sponsorsDir)) return [];
  return fs
    .readdirSync(sponsorsDir)
    .filter((f) => IMAGE_EXT.test(f))
    .sort((a, b) => a.localeCompare(b))
    .map((filename) => ({
      filename,
      // Percent-encode: a raw space or other reserved character in the
      // filename (e.g. "new logo.png") is invalid inside a URL, and some
      // mail clients' stricter parsers choke on it.
      src: `${baseUrl}/sponsors/${encodeURIComponent(filename)}`,
      alt: humanizeName(filename),
    }));
}

function logoWidthFor(count) {
  if (count <= 0) return 0;
  const width = Math.floor((CONTENT_WIDTH - (count - 1) * GAP) / count);
  return Math.max(MIN_LOGO_WIDTH, Math.min(MAX_LOGO_WIDTH, width));
}

function renderSponsorLogosBlock(logos) {
  if (!logos.length) return '';
  const width = logoWidthFor(logos.length);
  const cells = logos
    .map(
      (logo) => `          <td class="logo-cell" align="center" valign="middle" style="padding:0 ${GAP / 2}px;">
            <img src="${logo.src}" width="${width}" alt="${logo.alt}" style="display:block; width:${width}px; max-width:${width}px; height:auto; max-height:48px; object-fit:contain;">
          </td>`
    )
    .join('\n');
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center">
        <tr>
${cells}
        </tr>
      </table>`;
}

// Regenerates the sponsor-logo table between the SPONSOR-LOGOS markers
// from the current contents of the sponsors folder, and splices it back
// into the given html. Returns the html unchanged if the template has no
// SPONSOR-LOGOS markers (e.g. a variant that doesn't show sponsor logos).
function syncSponsorLogos(html, sponsorsDir, baseUrl) {
  // The whitespace between the markers is fully regenerated (not
  // preserved from what was captured) — preserving it let each sync add
  // another blank line on top of the last, growing without bound.
  const re = /<!-- SPONSOR-LOGOS:START -->[\s\S]*?<!-- SPONSOR-LOGOS:END -->/;
  const m = html.match(re);
  if (!m) return html;
  const logos = listSponsorLogos(sponsorsDir, baseUrl);
  const block = renderSponsorLogosBlock(logos);
  const body = block ? `\n      ${block}\n` : '';
  const next = `<!-- SPONSOR-LOGOS:START -->${body}      <!-- SPONSOR-LOGOS:END -->`;
  return html.replace(re, next);
}

module.exports = { listSponsorLogos, renderSponsorLogosBlock, syncSponsorLogos, MAX_LOGO_WIDTH };
