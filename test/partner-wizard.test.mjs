import assert from 'node:assert/strict';
import { test } from 'node:test';
import { documentFormat, documentProblem, locationFields, maxDocumentBytes, validPin } from '../lib/partner-wizard.mjs';

test('a submitted pin is a bounded coordinate pair and manual input stays unverified', () => {
  assert.deepEqual(locationFields('PIN','17.385','78.4867'),{locationMode:'PIN',latitude:17.385,longitude:78.4867});
  assert.deepEqual(locationFields('MANUAL',null,null),{locationMode:'MANUAL'});
  assert.equal(locationFields('MANUAL','17.385','78.4867'),null);
  assert.equal(locationFields('PIN','17.385',''),null);
  assert.equal(locationFields('PIN',' ','78.4867'),null);
  assert.equal(locationFields('PIN','NaN','78.4867'),null);
  assert.equal(locationFields('PIN','90.1','78.4867'),null);
  assert.equal(validPin(0,0),true);
});

test('optional files have per-kind formats and both individual and combined limits', () => {
  const file = (name,size = 200) => ({name,size});
  assert.equal(documentProblem('OWNER_DOCUMENT',file('test.pdf'),[]),'');
  assert.equal(documentProblem('OWNER_PHOTO',file('test.png'),[]),'');
  assert.equal(documentProblem('OWNER_PHOTO',file('test.pdf'),[]),'Choose a JPG or PNG.');
  assert.equal(documentProblem('OWNER_PHOTO',file('test.png',maxDocumentBytes + 1),[]),'Choose a file up to 512 KB.');
  assert.equal(documentProblem('OTHER_DOCUMENT',file('test.jpg'),[file('a.pdf',maxDocumentBytes),file('b.pdf',maxDocumentBytes)]),
    'Keep selected files under 1 MB in total.');
  assert.equal(documentProblem('OTHER_DOCUMENT',file('test.jpg'),Array.from({length:4},(_,i) => file(`${i}.png`))),
    'You can attach up to four files.');
  assert.equal(documentFormat(Buffer.from('%PDF-1.6')),'PDF');
  assert.equal(documentFormat(Uint8Array.from([137,80,78,71,13,10,26,10])),'PNG');
  assert.equal(documentFormat(Uint8Array.from([255,216,255])),'JPEG');
  assert.equal(documentFormat(Buffer.from('not a document')),'');
});
