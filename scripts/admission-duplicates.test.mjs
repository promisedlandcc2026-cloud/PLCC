import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findDuplicates, nameKey, similarEmail, phoneKey } from '../lib/admissionDuplicates.ts';

test('names in either order match; single names do not', () => {
  assert.equal(nameKey('NANJIIBWA John'), nameKey('John Nanjiibwa'));
  assert.equal(nameKey('Doreen Turyahebwa'), nameKey('Turyahebwa Doreen'));
  assert.equal(nameKey('Marion🙏🏼🙏🏼'), '');
});
test('typo emails match, different people do not', () => {
  assert.ok(similarEmail('nanjjibwajohn@gmail.com', 'nanjiibwajohn@gmail.com'));
  assert.ok(!similarEmail('susan@gmail.com', 'susie@gmail.com'));
  assert.ok(!similarEmail('nanjjibwajohn@gmail.com', 'nanjjibwajohn@yahoo.com'));
});
test('phone sign-in email and phone field compare by digits', () => {
  assert.equal(phoneKey('', '256788148767@phone.awcvault.invalid'), phoneKey('+256 788 148767'));
});
test('finds the member copy first', () => {
  const me = { id: 'a', name: 'Nanjiibwa John', email: 'nanjjibwajohn@gmail.com', phone: '', role: 'PENDING' };
  const all = [me,
    { id: 'b', name: 'NANJIIBWA John', email: 'nanjiibwajohn@gmail.com', phone: '', role: 'MEMBER' },
    { id: 'c', name: 'Someone Else', email: 'x@gmail.com', phone: '', role: 'MEMBER' }];
  const d = findDuplicates(me, all, () => false);
  assert.equal(d.length, 1);
  assert.equal(d[0].id, 'b');
  assert.equal(d[0].status, 'member');
});
test('two unverified waiting copies point at each other', () => {
  const a = { id: 'a', name: 'Doreen Turyahebwa', email: 'dorenturyahebwa@gmail.com', phone: '', role: 'PENDING' };
  const b = { id: 'b', name: 'Turyahebwa Doreen', email: '256788148767@phone.awcvault.invalid', phone: '+256788148767', role: 'PENDING' };
  const d = findDuplicates(a, [a, b], () => false);
  assert.equal(d[0].status, 'waiting');
  assert.equal(d[0].verified, false);
});
