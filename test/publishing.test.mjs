import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { canPublishView, publishingBody, scheduleFromIndia } from '../lib/publishing.mjs';
import { acceptingApplications, sectionsFromText, verificationChecklist, websiteValues } from '../lib/published-site.mjs';

const draft = {
  action:'DRAFT',revision:4, kind:'RULE', key:'platformFeePaise', scope:'KITCHEN:4', value:600,
  effectiveAt:'2026-12-15T12:00:00.000Z', expiresAt:null, reason:'Preview the pilot change.', requestId:randomUUID(),
};

test('requires a global publishing grant and forwards only fields for the requested action', () => {
  assert.equal(canPublishView([{ scope:{type:'KITCHEN'}, permissions:['publishing.read'] }]),false);
  assert.equal(canPublishView([{ scope:{type:'GLOBAL'}, permissions:['publishing.read'] }]),true);
  assert.deepEqual(publishingBody({ ...draft,actorId:'attempted override',status:'PUBLISHED' }),draft);
  assert.deepEqual(publishingBody({action:'RESOLVE',kitchenId:'unit-2',value:'ignored'}),
    {action:'RESOLVE',kitchenId:'unit-2'});
  const approval = {action:'APPROVE',id:randomUUID(),reason:'Approve this test change.',requestId:randomUUID()};
  assert.deepEqual(publishingBody({...approval,approver:'forged'}),approval);
  assert.equal(publishingBody({...approval,reason:'   short  '}),null);
});

test('parses valid Indian start times and checks order and scope before sending a draft', () => {
  assert.equal(scheduleFromIndia('2026-12-15T00:15'),'2026-12-14T18:45:00.000Z');
  assert.equal(scheduleFromIndia('2026-02-29T10:00'),undefined);
  assert.equal(scheduleFromIndia(''),null);
  assert.equal(publishingBody({...draft,expiresAt:'2026-12-15T11:00:00.000Z'}),null);
  assert.equal(publishingBody({...draft,kind:'CONTENT',key:'generalTerms'}),null);
  const notice = {...draft,kind:'CONTENT',key:'generalTerms',scope:'GLOBAL',value:'क'.repeat(16000)};
  assert.deepEqual(publishingBody(notice),notice);
  assert.equal(publishingBody({...notice,value:'क'.repeat(16001)}),null);
});

test('validates coupon amounts, campaign limits and destinations without forwarding provider data', () => {
  const coupon = {...draft,kind:'COUPON',key:'PICKUP1',expiresAt:'2026-12-16T12:00:00.000Z'};
  const value = {discountPaise:100,maxUses:10,maxUsesPerCustomer:1,budgetPaise:400,fulfillment:'COLLECTION'};
  assert.deepEqual(publishingBody({...coupon,value:{...value,account:'external'}}),{...coupon,value});
  assert.equal(publishingBody({...coupon,value:{...value,discountPaise:125}}),null);
  assert.equal(publishingBody({...coupon,value:{...value,maxUsesPerCustomer:11}}),null);
  const message = {...coupon,kind:'MESSAGE',scope:'GLOBAL'};
  const body = {title:'Qavoo notice',body:'Local launch update',audience:'customer',limit:20,destination:'HOME'};
  assert.deepEqual(publishingBody({...message,value:{...body,providerToken:'ignore'}}),{...message,value:body});
  assert.equal(publishingBody({...message,scope:'KITCHEN:4',value:body}),null);
  assert.equal(publishingBody({...message,value:{...body,destination:'https://test.example'}}),null);
});

test('shows only allowlisted effective values with validated destinations and plain text', () => {
  assert.deepEqual(websiteValues({values:{
    bannerTitle:' Announcements ',bannerLink:'javascript:alert(1)',contactEmail:'test@example.com?subject=value',
    customerIosUrl:'https://apps.apple.com.invalid/test',partnerIosUrl:'https://apps.apple.com/in/app/qavoo-partner/id123',
    registrationEnabled:false,cancelSeconds:45,privateDraft:'private',
  },versions:{privateDraft:'123'}}),{
    bannerTitle:'Announcements',partnerIosUrl:'https://apps.apple.com/in/app/qavoo-partner/id123',
    registrationEnabled:false,cancelSeconds:45,
  });
  assert.deepEqual(sectionsFromText('Question\nAnswer\n\nAnother question\nA second answer'),
    [['Question','Answer'],['Another question','A second answer']]);
  assert.deepEqual(sectionsFromText('Question with no answer'),[]);
  assert.deepEqual(verificationChecklist('Food licence, Business registration, Food licence'),
    ['Food licence','Business registration']);
  assert.equal(acceptingApplications({maintenanceEnabled:true}),false);
  assert.equal(acceptingApplications({registrationEnabled:false}),false);
  assert.equal(acceptingApplications({}),true);
});
