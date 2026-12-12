import test from 'node:test';
import assert from 'node:assert/strict';
import {projects,parseRoute,filteredProjects,togglePin,addRecent} from './collection.js';
test('routes support deep links and safely fall back for unknown paths',()=>{
  assert.deepEqual(parseRoute(''),{page:'home',id:null});
  assert.deepEqual(parseRoute('#/projects/earthquake'),{page:'projects',id:'earthquake'});
  assert.deepEqual(parseRoute('#/projects/not-real'),{page:'projects',id:null});
  assert.deepEqual(parseRoute('#/events'),{page:'events',id:null});
  assert.deepEqual(parseRoute('#blog'),{page:'writing',id:null});
  assert.deepEqual(parseRoute('#/quickplay'),{page:'quickplay',id:null});
  assert.deepEqual(parseRoute('#/not-real'),{page:'home',id:null});
});
test('all project pivots partition the collection',()=>{
  assert.equal(filteredProjects('all').length,5);
  assert.equal(filteredProjects('useful').length,3);
  assert.equal(filteredProjects('playful').length,2);
  assert.equal(new Set([...filteredProjects('useful'),...filteredProjects('playful')]).size,projects.length);
});
test('pins toggle without mutating existing pins or accepting unknown projects',()=>{
  const pins=['earthquake'];
  assert.deepEqual(togglePin(pins,'bufopedia'),['earthquake','bufopedia']);
  assert.deepEqual(togglePin(pins,'earthquake'),[]);
  assert.deepEqual(togglePin(pins,'unknown'),pins);
  assert.deepEqual(pins,['earthquake']);
});
test('history deduplicates, moves revisits first, and rejects unknown projects',()=>{
  const recent=['earthquake','bufopedia'];
  assert.deepEqual(addRecent(recent,'bufopedia'),['bufopedia','earthquake']);
  assert.deepEqual(addRecent(recent,'unknown'),recent);
  assert.deepEqual(recent,['earthquake','bufopedia']);
});
