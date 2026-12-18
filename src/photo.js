/** A friendly, filesystem-safe file name such as "New-world-2-20261218-153045.png". */
export function photoFileName(worldName, date = new Date()) {
  const slug = String(worldName ?? '').normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').slice(0, 40) || 'Blockhaven';
  const pad = value => String(value).padStart(2, '0');
  const stamp = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
  return `${slug}-${stamp}.png`;
}

/**
 * Hands a photo to the player: the system share sheet when files can be shared
 * (iPad: "Save Image"), otherwise a normal download. Returns what happened.
 */
export async function deliverPhoto(blob, name, { nav = globalThis.navigator, doc = globalThis.document, urls = globalThis.URL } = {}) {
  const file = typeof File === 'function' ? new File([blob], name, { type: 'image/png' }) : null;
  if (file && nav?.canShare?.({ files: [file] }) && typeof nav.share === 'function') {
    try {
      await nav.share({ files: [file], title: 'My Blockhaven photo' });
      return 'shared';
    } catch (error) {
      if (error?.name === 'AbortError') return 'cancelled';
    }
  }
  const url = urls.createObjectURL(blob);
  const link = doc.createElement('a');
  link.href = url;
  link.download = name;
  doc.body?.append(link);
  link.click();
  link.remove?.();
  setTimeout(() => urls.revokeObjectURL(url), 4000);
  return 'downloaded';
}
