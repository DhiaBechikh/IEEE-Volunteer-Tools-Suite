// Rewrites relative `src="uploads/..."` paths inside templates to absolute URLs
// anchored at PUBLIC_ASSET_BASE, matching how sponsors.js and headerBg.js handle
// assets. That way both local preview AND copied HTML work inside external mail
// clients (Gmail, Outlook, Apple Mail) once deployed with PUBLIC_ASSET_BASE set.
function syncUploadUrls(html, baseUrl) {
  return html.replace(/src="uploads\/([^"]+)"/gi, `src="${baseUrl}/uploads/$1"`);
}

module.exports = { syncUploadUrls };
