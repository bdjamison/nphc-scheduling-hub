import { test } from 'node:test';
import assert from 'node:assert/strict';
import {capacityFor,hoursIssue,isUnavailable,legacyInput,legacyConflicts,orgKey} from '../src/functions/resource-policy.js';
test('all approved capacities',()=>assert.deepEqual(['201','202','202 A','250','255','256','257','258','259','260','261'].map(x=>capacityFor(x+' - test')).concat(capacityFor('The Melissa Jones Holley - Grand Courtyard')),[70,15,31,75,30,20,24,24,30,20,30,100]));
test('Room 258 time boundaries and unavailable rooms',()=>{
 assert.equal(hoursIssue('258 - room','2027-01-04','18:00','22:00'),'');
 assert.ok(hoursIssue('258 - room','2027-01-04','17:30','22:00'));
 assert.ok(hoursIssue('258 - room','2027-01-04','18:00','22:30'));
 for(const d of ['2027-01-02','2027-01-03']){assert.equal(hoursIssue('258 - room',d,'08:00','18:00'),'');assert.ok(hoursIssue('258 - room',d,'08:00','18:30'))}
 assert.ok(isUnavailable('259 - room'));assert.ok(isUnavailable('261 - room'));assert.ok(!isUnavailable('258 - room'));
});
const room='250 - Dr. Calvin Ball Legacy Lounge',org='Alpha Phi Alpha Fraternity, Inc.';
test('required description and acknowledgement, admin exception',()=>{
 assert.throws(()=>legacyInput({resource:room,organization:org},false),/Describe/);
 assert.throws(()=>legacyInput({resource:room,organization:org,seniorActivity:'Chess'},false),/Acknowledge/);
 assert.equal(legacyInput({resource:room,organization:org},true).legacyAdminExempt,true);
 assert.equal(legacyInput({resource:room,organization:org,seniorActivity:'Chess',legacyAcknowledged:true},false).seniorActivity,'Chess');
 assert.notEqual(orgKey('Alpha Kappa Alpha — Omega Eta Omega'),orgKey('Alpha Kappa Alpha — Iota Lambda Omega'));
});
test('per event month, not submitter; pending and active historical count, admin exception',()=>{
 const rows=[{resource:room,date:'2027-01-04',organization:'ΑΦΑ',status:'approved'},{resource:room,date:'2027-02-04',organization:org,status:'revoked'},{resource:room,date:'2027-03-04',organization:org,status:'approved',legacyAdminExempt:true},{resource:room,date:'2027-04-04',organization:org,status:'pending',expiresAt:'2027-01-01T12:00:00Z'}];
 const plan=['2027-01-20','2027-02-02','2027-02-10','2027-03-01','2027-04-01'].map(date=>({date}));
 assert.deepEqual(legacyConflicts(plan,org,rows,Date.parse('2026-12-29T12:00:00Z')).map(x=>x.date),['2027-01-20','2027-02-10','2027-04-01']);
});
