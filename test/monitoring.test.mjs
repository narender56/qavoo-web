import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { canMonitor, formatAge, intakeBody, oppositeIntake } from '../lib/monitoring.mjs';

const requestId = randomUUID();

test('monitoring permission is explicit and global', () => {
  const grant = (type,permission) => [{scope:{type},permissions:[permission]}];
  assert.equal(canMonitor(grant('KITCHEN','monitoring.read')),false);
  assert.equal(canMonitor(grant('GLOBAL','operations.read')),false);
  assert.equal(canMonitor(grant('GLOBAL','monitoring.intake')),false);
  assert.equal(canMonitor(grant('GLOBAL','monitoring.read')),true);
});

test('intake changes are versioned, idempotent and strictly allowlisted', () => {
  const pause = {action:'PAUSE',reason:'Rehearse the local service outage.',version:0,requestId};
  assert.deepEqual(intakeBody({...pause,actorId:'attempted override',scope:'one-kitchen',maintenance:true}),pause);
  assert.deepEqual(intakeBody({...pause,action:'RESUME',version:7}),{...pause,action:'RESUME',version:7});
  for (const invalid of [{action:'DISABLE_SERVICE'}, {reason:'No'}, {reason:'hidden\0 control character'},
    {reason:'e'.repeat(301)}, {version:-1}, {requestId:'old key'}]) {
    assert.equal(intakeBody({...pause,...invalid}),null);
  }
});

test('unknown intake and queue data remain distinct from open intake and zero age', () => {
  assert.equal(oppositeIntake('OPEN'),'PAUSE');
  assert.equal(oppositeIntake('PAUSED'),'RESUME');
  assert.equal(oppositeIntake('unknown'),undefined);
  assert.equal(formatAge(0),'Under 1 min');
  assert.equal(formatAge(60),'1 min');
  assert.equal(formatAge(3660),'1 h 1 min');
  assert.equal(formatAge(undefined),'Unavailable');
  assert.equal(formatAge(-1),'Unavailable');
});
