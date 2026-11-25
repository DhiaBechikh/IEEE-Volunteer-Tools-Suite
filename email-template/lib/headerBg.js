// Header background image: drop an image into editor/header-bg and it gets
// wired into the dark header banner of every template automatically, the
// same way sponsor logos work. Remove the image and the header reverts to
// its plain solid-color background.

const fs = require('fs');
const path = require('path');

const IMAGE_EXT = /\.(png|jpe?g|gif|webp)$/i;

function firstHeaderBgImage(headerBgDir) {
  if (!fs.existsSync(headerBgDir)) return null;
  const files = fs
    .readdirSync(headerBgDir)
    .filter((f) => IMAGE_EXT.test(f))
    .sort((a, b) => a.localeCompare(b));
  return files[0] || null;
}

// Only the background-image-related style properties are ever touched —
// everything else already on the tag (background-color, padding,
// border-radius, and any future tweak to those) is preserved verbatim,
// so editing the header's spacing/size directly in the template file
// keeps working even with an image wired in.
const BG_IMAGE_PROPS = /\s*background-(image|size|position|repeat)\s*:[^;]*;?/gi;

// Gmail's actual delivered-mail renderer (not the compose window, which
// is just an unsanitized browser render) strips background-image when
// it's only inline on the element, but honors it when it's defined via a
// CSS class in a <style> block. So the same rule gets emitted twice: once
// inline (for Apple Mail, Outlook.com, Yahoo, and anything else that
// wants it inline) and once as a class in the <style> block purely for
// Gmail. Belt and suspenders — everything else about the element (inline
// background-color/padding/border-radius fallback) still works even for
// clients that honor neither.
function bgRuleFor(src) {
  return `background-image:url('${src}'); background-size:cover; background-position:center center; background-repeat:no-repeat;`;
}

// `baseUrl` is the public origin this image is actually reachable at
// (e.g. the deployed Vercel URL) — same reasoning as sponsors.js: this
// HTML ends up in a real email with no server to resolve a relative path
// against, so it has to be an absolute URL.
function syncHeaderBg(html, headerBgDir, baseUrl) {
  const tagRe = /<td([^>]*?)data-header-bg="true"([^>]*?)>/;
  const tagMatch = html.match(tagRe);
  if (!tagMatch) return html;

  const image = firstHeaderBgImage(headerBgDir);
  // Filenames with spaces or other reserved characters (e.g. "letter
  // header 3.jpg") must be percent-encoded in the URL — a raw space is
  // invalid and some mail clients' stricter CSS/HTML parsers choke on it.
  const src = image ? `${baseUrl}/header-bg/${encodeURIComponent(image)}` : null;

  let tag = tagMatch[0];
  const styleMatch = tag.match(/style="([^"]*)"/);
  const baseStyle = (styleMatch ? styleMatch[1] : '').replace(BG_IMAGE_PROPS, '').trim();

  tag = tag.replace(/\s*style="[^"]*"/, '');
  tag = tag.replace(/\s*background="[^"]*"/, '');

  const style = src ? `${baseStyle} ${bgRuleFor(src)}` : baseStyle;
  const nextTag = tag.replace(/\s*\/?>$/, (end) => ` style="${style}"${src ? ` background="${src}"` : ''}${end}`);
  let next = html.slice(0, tagMatch.index) + nextTag + html.slice(tagMatch.index + tagMatch[0].length);

  const styleBlockRe = /\/\* HEADER-BG:START \*\/[\s\S]*?\/\* HEADER-BG:END \*\//;
  const cssRule = src ? `.email-header-bg { ${bgRuleFor(src)} }` : '';
  next = next.replace(styleBlockRe, `/* HEADER-BG:START */\n  ${cssRule}\n  /* HEADER-BG:END */`);

  return next;
}

module.exports = { syncHeaderBg, firstHeaderBgImage };
