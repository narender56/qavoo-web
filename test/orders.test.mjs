import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { allowedTopics, canViewOrders, orderBody, queues, nextDeadline } from '../lib/orders.mjs';

const grant = (permission,id) => ({ permissions:[permission], scope:id ? { type:'KITCHEN',id } : { type:'GLOBAL' } });
test('an order link requires both grants in the same kitchen', () => {
  const local = grant('orders.read','k1');
  const ops = grant('operations.read','k1');
  assert.equal(canViewOrders([local]),false);
  assert.equal(canViewOrders([ops]),false);
  assert.equal(canViewOrders([local,grant('operations.read','k2')]),false);
  assert.equal(canViewOrders([local,ops]),true);
  assert.equal(canViewOrders([local,grant('operations.read')],'k1'),true);
  assert.equal(canViewOrders([local,grant('operations.read')],'k2'),false);
  assert.equal(canViewOrders([ops,grant('orders.read')],'k1'),true);
  assert.equal(canViewOrders([grant('orders.read'),grant('operations.read')],'k2'),true);
});

const order = { id:'order-abc', kitchenId:'k1', kitchen:'Sample Kitchen', status:'ACCEPTED', canReport:true,
  fulfillment:'COLLECTION', paymentStatus:'PAID', alerts:['Late'], references:['reference-1'] };
test('an exception is specific to the payment, stage and fulfilment method', () => {
  assert.deepEqual(allowedTopics({...order, canReport:false}),[]);
  assert.deepEqual(allowedTopics({...order, paymentStatus:'FAILED'}),['ORDER']);
  assert.deepEqual(allowedTopics({...order, status:'CANCELLED'}),['ORDER']);
  assert.deepEqual(allowedTopics({...order, status:'DELIVERED'}),['ORDER','DISPUTED_COMPLETION']);
  assert.deepEqual(allowedTopics({...order, status:'COLLECTED'}),['ORDER','DISPUTED_COMPLETION']);
  assert.deepEqual(allowedTopics(order),['ORDER','UNREACHABLE','HANDOFF_FAILED','NO_SHOW']);
  assert.deepEqual(allowedTopics({...order, fulfillment:'DELIVERY'}),['ORDER','UNREACHABLE','HANDOFF_FAILED','DELIVERY','WRONG_ADDRESS']);
});

test('order proxy permits detail and idempotent internal exception reports only', () => {
  const report = { id:order.id, action:'REPORT', requestId:randomUUID(), message:'Example report', topic:'ORDER' };
  const forged = {...report, customer:'other', paidPaise:50, orderStatus:'DELIVERED', code:'forged', staffId:'x' };
  assert.deepEqual(orderBody(forged),report);
  assert.deepEqual(orderBody({...forged,action:'DETAIL'}),{action:'DETAIL',id:order.id});
  for(const action of ['CANCEL','REFUND','DELIVER','CONFIRM','CAPTURE','STATUS']) assert.equal(orderBody({...report,action}),null);
  for (const invalid of [{message:'too short'},{message:' '.repeat(11)},{message:'x'.repeat(1601)},{topic:'toString'},
    {topic:'CANCEL'}, {requestId:'malformed'}, {id:'../secret'}, {id:null}]) assert.equal(orderBody({...report,...invalid}),null);
});

test('exact search and overlapping alerts retain the correct order identity', () => {
  const completed = {...order,id:'other',kitchenId:'k2',kitchen:'Other',status:'DELIVERED',fulfillment:'DELIVERY',alerts:[],references:[]};
  const unpaid = {...completed,id:'new',status:'AWAITING_PAYMENT',paymentStatus:'PENDING'};
  const cancelled = {...completed,id:'cancelled',status:'CANCELLED'};
  const rows = [order,completed,unpaid,cancelled];
  for(const query of ['ORDER-ABC',' Reference-1 ','sample kitchen','k1']) assert.deepEqual(queues(rows,query).all.rows,[order]);
  assert.deepEqual(queues(rows,'order-ab').all.rows,[]);
  assert.deepEqual(queues(rows,'','k1','DELIVERY').all.rows,[]);
  const groups = queues(rows,'');
  assert.deepEqual(groups.alerts.rows,[order]);
  assert.deepEqual(groups.active.rows,[order]);
  assert.deepEqual(groups.checkout.rows,[unpaid]);
  assert.deepEqual(groups.completed.rows,[completed]);
  assert.deepEqual(groups.cancelled.rows,[cancelled]);
});

test('server time controls deadline labels and terminal orders have no active ETA', () => {
  const now = '2026-03-05T05:30:00Z';
  const after = '2026-03-05T05:33:15Z';
  const earlier = '2026-03-05T04:24:00Z';
  assert.equal(nextDeadline({...order,etaAt:after},now),'ETA in 4m');
  assert.equal(nextDeadline({...order,etaAt:earlier,status:'REQUESTED',decisionUntil:after},now),'Kitchen decision in 4m');
  assert.equal(nextDeadline({...order,etaAt:earlier,status:'CANCELLED',refundDueAt:earlier},now),'Refund overdue by 1h 6m');
  assert.equal(nextDeadline({...order,etaAt:earlier,status:'CANCELLED',refundStatus:'REFUNDED',refundDueAt:earlier},now),'');
  assert.equal(nextDeadline({...order,etaAt:earlier,status:'COLLECTED'},now),'');
});

test('returned deliveries and uncollected pickups have a separate terminal queue', () => {
  const returned = {...order,id:'returned',status:'RETURNED',fulfillment:'DELIVERY'};
  const uncollected = {...order,id:'uncollected',status:'NOT_COLLECTED'};
  const rows = queues([order,returned,uncollected],'');
  assert.deepEqual(rows.unfulfilled.rows,[returned,uncollected]);
  assert.deepEqual(rows.active.rows,[order]);
  assert.deepEqual(rows.completed.rows,[]);
  assert.deepEqual(rows.checkout.rows,[]);
  assert.deepEqual(allowedTopics(returned),['ORDER']);
  assert.equal(nextDeadline({...returned,etaAt:'2026-03-05T05:33:15Z'},'2026-03-05T05:30:00Z'),'');
});
