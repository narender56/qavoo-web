import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {actionsFor,payoutBlock,settlementBody} from '../lib/settlements.mjs';

const requestId = randomUUID();
const kitchenId = 'kitchen-1';
const payout = {resource:'PAYOUT',kitchenId,requestId};
const refund = {...payout,resource:'REFUND'};
const snapshot = {cycle:'2026-03',expectedDestinationVersion:0,expectedTotalPaise:0,expectedOrderCount:1};
const reason = 'Simulated test reason';
const proof = {amountPaise:5020,reference:'demo-payment-01',evidenceId:'SIM/AB-123',occurredAt:'2026-02-13T23:19:00.000Z'};
const desk = {actorId:'checker',can:{approve:true,submit:true,reconcile:true,void:true},
  preview:{destination:{revision:1},orderCount:1,totalPaise:0}};
const row = {status:'DRAFT',destination:{revision:1},preparedBy:'maker'};

test('desk reads and payout drafts retain only allowed scope and expected snapshot values',()=>{
  assert.deepEqual(settlementBody({action:'DESK',kitchenId,actorId:'forged'}),{action:'DESK',kitchenId});
  assert.equal(settlementBody({action:'DESK',kitchenId:'../wrong'}),null);
  const input = {...payout,action:'PREPARE',...snapshot};
  assert.deepEqual(settlementBody({...input,status:'CONFIRMED',amountPaise:1000,actorId:'forged'}),
    {action:'PREPARE',type:'PAYOUT',kitchenId,requestId,...snapshot});
  for (const invalid of [{expectedDestinationVersion:-1},{expectedOrderCount:null},{expectedTotalPaise:12.3},
    {cycle:'2026-13'},{kitchenId:undefined},{requestId:'bad'},{action:'TRANSFER'}]) {
    assert.equal(settlementBody({...input,...invalid}),null);
  }
  assert.equal(payoutBlock(desk.preview,{status:'DUE'}),'');
  for(const partial of [{payoutHold:true},{heldAtCutoff:true},{destination:null},{orderCount:0},{activeBatchId:'other'}]) {
    assert.ok(payoutBlock({...desk.preview,...partial},{status:'DUE'}));
  }
  assert.ok(payoutBlock(desk.preview,{status:'PREPARED'}));
  assert.equal(payoutBlock({...desk.preview,orderCount:0,returnedCreditPaise:22},{status:'DUE'}),'');
});

test('only masked demo destinations and versioned, explained changes are accepted',()=>{
  const base = {...payout,action:'DESTINATION',method:'DEMO_BANK',masked:'•••• 1234',version:0,reason};
  assert.equal(settlementBody(base).method,'DEMO_BANK');
  assert.equal(settlementBody({...base,method:'DEMO_UPI',masked:'***@demo'}).method,'DEMO_UPI');
  for(const invalid of [{masked:'1234567890'},{method:'BANK'},{method:'DEMO_UPI',masked:'name@bank'},
    {resource:'REFUND'},{reason:'short'},{version:null}]) assert.equal(settlementBody({...base,...invalid}),null);
});

test('independent reviewer and destination hold checks gate approval and submission',()=>{
  assert.deepEqual(actionsFor(row,desk,true),['APPROVE','VOID']);
  assert.deepEqual(actionsFor(row,{...desk,actorId:'maker'},true),['VOID']);
  assert.deepEqual(actionsFor(row,{...desk,actorId:'maker'},false),['VOID']);
  assert.deepEqual(actionsFor(row,{...desk,can:{void:true}},false),[]);
  assert.deepEqual(actionsFor({...row,destination:{revision:0}},desk,true),['VOID']);
  const held = {...desk,preview:{...desk.preview,payoutHold:true}};
  assert.deepEqual(actionsFor({...row,status:'APPROVED'},held,true),['VOID']);
  assert.deepEqual(actionsFor({...row,status:'APPROVED'},desk,true),['SUBMIT','VOID']);
  assert.deepEqual(actionsFor({...row,status:'APPROVED',kind:'CHARGEBACK'},desk,false),['CONFIRM','VOID']);
});

test('uncertain attempts cannot be resubmitted and failed refunds can be retried',()=>{
  const steps = (status,isPayout) => actionsFor({...row,status},desk,isPayout);
  assert.deepEqual(steps('UNKNOWN',true),['CONFIRM','FAIL']);
  assert.deepEqual(steps('UNKNOWN',false),['ACKNOWLEDGE','CONFIRM','FAIL']);
  assert.deepEqual(steps('ACKNOWLEDGED',false),['CONFIRM','UNKNOWN','FAIL']);
  assert.deepEqual(steps('FAILED',true),[]);
  assert.deepEqual(steps('FAILED',false),['VOID','SUBMIT']);
  assert.deepEqual(steps('CONFIRMED',true),['RETURN']);
  assert.deepEqual(steps('CONFIRMED',false),[]);
  for(const status of ['OFFSET_ONLY','RETURNED','VOID']) assert.deepEqual(steps(status,true),[]);
});

test('manual recovery requires positive integer paise, order ID, evidence and reason',()=>{
  const input = {...refund,action:'PREPARE',kind:'REFUND',amountPaise:1,orderId:'existing',reason,evidenceId:'test/01'};
  for (const kind of ['REFUND','CHARGEBACK']) assert.equal(settlementBody({...input,kind}).kind,kind);
  for (const invalid of [{orderId:''},{evidenceId:'bad proof'},{reason:''},{kind:'PAYMENT'},{amountPaise:0},
    {amountPaise:-10},{amountPaise:1.55},{amountPaise:Number.MAX_SAFE_INTEGER+1}]) {
    assert.equal(settlementBody({...input,...invalid}),null);
  }
});

test('provider events use original references, timestamps, evidence and version',()=>{
  const batch = {...payout,id:'batch1',version:1,reason,...proof};
  for (const action of ['CONFIRM','FAIL','RETURN']) {
    assert.equal(settlementBody({...batch,action}).amountPaise,proof.amountPaise);
    for(const invalid of [{reference:''},{version:undefined},{occurredAt:'2026-02-30T00:00:00.000Z'},
      {amountPaise:0},{evidenceId:''}]) assert.equal(settlementBody({...batch,action,...invalid}),null);
  }
  assert.equal(settlementBody({...batch,action:'RETURN',reason:undefined}),null);
  assert.equal(settlementBody({...batch,action:'ACKNOWLEDGE'}),null);
  assert.equal(settlementBody({...batch,action:'UNKNOWN'}).reference,undefined);
  const claim = {...batch,resource:'REFUND'};
  assert.equal(settlementBody({...claim,action:'RETURN'}),null);
  for(const action of ['CONFIRM','FAIL','UNKNOWN','ACKNOWLEDGE']) {
    assert.equal(settlementBody({...claim,action}).occurredAt,undefined);
    assert.equal(settlementBody({...claim,action,reference:''}),null);
  }
  assert.equal(settlementBody({...claim,action:'APPROVE'}).reason,undefined);
});

test('hosted desk requires masked destinations and forwards provider references without demo fallback', () => {
  const request = {...payout,action:'DESTINATION',method:'BANK',masked:'•••• 1234',version:0,reason:'Matched provider receipt'};
  assert.equal(settlementBody(request,true).method,'BANK');
  assert.equal(settlementBody(request),null);
  assert.equal(settlementBody({...request,method:'DEMO_BANK'},true),null);
  assert.equal(settlementBody({...request,method:'UPI',masked:'***@bank'},true).method,'UPI');
  assert.equal(settlementBody({...request,method:'UPI',masked:'unmasked@bank'},true),null);
  const submit = {...payout,action:'SUBMIT',id:'batch',version:1,reference:'payout-123'};
  assert.equal(settlementBody(submit,true).reference,'payout-123');
  assert.equal(settlementBody({...submit,reference:' '},true),null);
});
