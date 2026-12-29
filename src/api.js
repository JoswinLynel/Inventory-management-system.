// Talks to the server.
export const preview = false;
async function send(path, body) {
  const reading = path === 'state' || path === 'status';
  let r;
  try {
    r = await fetch('/api/' + path, { method: reading ? 'GET' : 'POST', credentials: 'same-origin',
      headers: reading ? {} : { 'Content-Type': 'application/json', 'X-Stockroom': '1' }, body: reading ? undefined : JSON.stringify(body || {}) });
  } catch { return { status: 0, error: "Can't reach the stockroom. Check your internet connection." }; }
  const data = await r.json().catch(() => ({ error: 'The server gave an unreadable answer.' }));
  return { status: r.status, ...data };
}
export const call = send;
export const photoUrl = p => `/api/photos/${p.id}/file?v=${p.v || 1}`;
export async function saveFile(name, buffer, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buffer], { type })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30e3); return true;
}
