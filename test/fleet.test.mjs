import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { adminFleetBody, canViewFleet, intakeBody, rateFields, riderAuth, riderJobBody, trackerBody } from '../lib/fleet.mjs';

const requestId = randomUUID();
const phone = '+919876500001';
const zone = 'test-hyderabad';

test('rider access is separate from application lookup and proof fields', () => {
  const credentials = {phone,password:'A simulated password',code:'a'.repeat(64),token:'forged'};
  assert.deepEqual(riderAuth('ACTIVATE',credentials),{phone,password:credentials.password,code:credentials.code});
  assert.deepEqual(riderAuth('LOGIN',credentials),{phone,password:credentials.password});
  assert.equal(riderAuth('ACTIVATE',{...credentials,code:'123456'}),null);
  const fields = {requestId,phone,zoneId:zone,vehicle:'BICYCLE',name:'Test Rider',consent:true};
  assert.deepEqual(intakeBody({...fields,status:'APPROVED'}),fields);
  assert.equal(intakeBody({...fields,consent:false}),null);
  assert.equal(trackerBody({action:'STATUS',id:'case',phone}),null);
  assert.deepEqual(trackerBody({action:'STATUS',id:'case',phone,intakeKey:requestId}),
    {id:'case',phone,intakeKey:requestId});
});

test('rider can report or submit a PIN only to the scoped job with its version', () => {
  const base = {id:'demo-order',version:2,requestId};
  assert.deepEqual(riderJobBody({...base,action:'DELIVER',code:'008911',destination:'not forwarded'}),
    {...base,action:'DELIVER',code:'008911'});
  assert.equal(riderJobBody({...base,action:'DELIVER',code:8911}),null);
  assert.equal(riderJobBody({...base,action:'CONFIRM_PICKUP'}),null);
  assert.equal(riderJobBody({...base,action:'ASSIGN',riderId:'someone-else'}),null);
  assert.equal(riderJobBody({...base,action:'LOCATION',lat:91,lng:78.5,observedAt:'2026-12-16T00:00:00.000Z'}),null);
  const sample = {...base,action:'LOCATION',lat:17.1,lng:78.5,observedAt:'2026-12-16T00:00:00.000Z'};
  assert.deepEqual(riderJobBody(sample),sample);
  assert.deepEqual(riderJobBody({...base,action:'LOCATION_OFF'}),{...base,action:'LOCATION_OFF'});
  assert.deepEqual(riderJobBody({action:'LOGOUT',token:'hidden'}),{action:'LOGOUT'});
});

test('fleet actions require scope, version and explicit zone, review or payout evidence', () => {
  const grant = (type,permission) => [{scope:{type},permissions:[permission]}];
  assert.equal(canViewFleet(grant('KITCHEN','fleet.read')),false);
  assert.equal(canViewFleet(grant('ZONE','fleet.read')),true);
  assert.equal(canViewFleet(grant('GLOBAL','fleet.payoutRead')),true);
  const base = {id:zone,version:2,requestId};
  const fee = {...base,action:'SAVE_ZONE',name:'Hyderabad',cityCode:'IN/TS/HYDERABAD',enabled:true,
    deliveryFeePaise:2500,kitchenIds:['demo-kitchen'],rates:Object.fromEntries(Object.keys(rateFields).map(key => [key,100]))};
  assert.deepEqual(adminFleetBody({...fee,approvedBy:'forged'}),fee);
  assert.equal(adminFleetBody({...fee,kitchenIds:[]}),null);
  assert.equal(adminFleetBody({...base,action:'REVIEW_APPLICATION',decision:'APPROVE',reason:'Verified at our office.'}),null);
  assert.deepEqual(adminFleetBody({...base,action:'PAYOUT_RESULT',result:'UNKNOWN'}),{...base,action:'PAYOUT_RESULT',result:'UNKNOWN'});
  assert.equal(adminFleetBody({...base,action:'MATCH_PAYOUT',amountPaise:2500}),null);
  assert.deepEqual(adminFleetBody({...base,action:'MATCH_PAYOUT',amountPaise:2500,evidenceRef:'SIM-BANK/24'}),
    {...base,action:'MATCH_PAYOUT',amountPaise:2500,evidenceRef:'SIM-BANK/24'});
});
