import test from 'node:test';
import assert from 'node:assert/strict';
import { deliverPhoto, photoFileName } from '../src/photo.js';

const fakeDocument = () => {
  const created = [];
  return {
    created,
    body: { append(node) { node.attached = true; } },
    createElement(tag) {
      const node = { tag, clicked: false, click() { this.clicked = true; }, remove() { this.attached = false; } };
      created.push(node);
      return node;
    },
  };
};
const fakeUrls = () => ({ made: [], revoked: [], createObjectURL(blob) { this.made.push(blob); return 'blob:photo'; }, revokeObjectURL(url) { this.revoked.push(url); } });

test('photo file names are friendly, safe and stamped', () => {
  const date = new Date(2026, 11, 18, 9, 5, 7);
  assert.equal(photoFileName('New world 2', date), 'New-world-2-20261218-090507.png');
  assert.equal(photoFileName('  ../../etc/passwd <script>  ', date), 'etcpasswd-script-20261218-090507.png');
  assert.equal(photoFileName('', date), 'Blockhaven-20261218-090507.png');
  assert.equal(photoFileName(undefined, date), 'Blockhaven-20261218-090507.png');
  assert.equal(photoFileName('Café Ünïcode ✨', date), 'Cafe-Unicode-20261218-090507.png');
  assert.ok(photoFileName('x'.repeat(200), date).length < 70);
});

test('photos use the share sheet when files can be shared', async () => {
  const shared = [];
  const nav = { canShare: ({ files }) => files.length === 1, share: async data => { shared.push(data); } };
  const result = await deliverPhoto(new Blob(['png']), 'a.png', { nav, doc: fakeDocument(), urls: fakeUrls() });
  assert.equal(result, 'shared');
  assert.equal(shared[0].files[0].name, 'a.png');
  assert.equal(shared[0].files[0].type, 'image/png');
});

test('cancelling the share sheet is not an error and does not download', async () => {
  const doc = fakeDocument();
  const nav = { canShare: () => true, share: async () => { throw Object.assign(new Error('cancelled'), { name: 'AbortError' }); } };
  assert.equal(await deliverPhoto(new Blob(['png']), 'a.png', { nav, doc, urls: fakeUrls() }), 'cancelled');
  assert.equal(doc.created.length, 0);
});

test('without sharing, or if sharing fails, the photo downloads instead', async () => {
  for (const nav of [{}, { canShare: () => false }, { canShare: () => true, share: async () => { throw new Error('boom'); } }]) {
    const doc = fakeDocument(), urls = fakeUrls();
    assert.equal(await deliverPhoto(new Blob(['png']), 'pic.png', { nav, doc, urls }), 'downloaded');
    assert.equal(doc.created.length, 1);
    assert.equal(doc.created[0].download, 'pic.png');
    assert.equal(doc.created[0].href, 'blob:photo');
    assert.equal(doc.created[0].clicked, true);
    assert.equal(doc.created[0].attached, false, 'the temporary link is removed');
    assert.equal(urls.made.length, 1);
  }
});
