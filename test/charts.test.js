import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const context=vm.createContext({window:{}});
vm.runInContext(readFileSync(new URL('../public/charts.js',import.meta.url),'utf8'),context);
const summarize=context.window.RosterCharts.summarize;
const user=(enabled,state,groups=[])=>({enabled,enrollment:state?{state}:null,groups});

test('enrollment segments are exclusive and percentages use all tracked accounts',()=>{
 const s=summarize({connected:true,employees:[user(true,'enrolled',['rf-operations']),user(true,'invited',['rf-engineering']),user(false,'enrolled'),user(true,null)]});
 assert.equal(s.total,4);assert.equal(s.enabled,3);assert.equal(s.enrolled,1);assert.equal(s.pending,1);assert.equal(s.disabled,1);assert.equal(s.unknown,1);assert.equal(s.percent,25);
 assert.equal(s.enrolled+s.pending+s.disabled+s.unknown,s.total);
});
test('unavailable and empty data never imply completed enrollment',()=>{
 assert.equal(summarize(null),null);assert.equal(summarize({connected:false,employees:[user(true,'enrolled')]}),null);
 const empty=summarize({connected:true,employees:[]});assert.equal(empty.percent,null);assert.equal(empty.total,0);
});
test('department memberships allow overlap and distinguish accounts without a managed group',()=>{
 const s=summarize({connected:true,employees:[user(true,'enrolled',['rf-operations','rf-finance']),user(false,'disabled',['book-club'])]});
 assert.equal(s.departments[0].count,1);assert.equal(s.departments[2].count,1);assert.equal(s.departments[3].count,1);
});
