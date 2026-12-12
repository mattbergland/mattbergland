import test from 'node:test';
import assert from 'node:assert/strict';
import {projects,parseRoute,filteredProjects,togglePin,addRecent} from './collection.js';
const fixture=[{id:'sample-a',category:'useful'},{id:'sample-b',category:'playful'},{id:'sample-c',category:'useful'}];
function withProjects(items,run) {
  const previous=projects.splice(0,projects.length,...items);
  try{run();}finally{projects.splice(0,projects.length,...previous);}
}
test('routes support deep links and safely fall back for unknown paths',()=>{
  assert.deepEqual(parseRoute(''),{page:'home',id:null});
  withProjects(fixture,()=>assert.deepEqual(parseRoute('#/projects/sample-a'),{page:'projects',id:'sample-a'}));
  assert.deepEqual(parseRoute('#/projects/not-real'),{page:'projects',id:null});
  assert.deepEqual(parseRoute('#/events'),{page:'events',id:null});
  assert.deepEqual(parseRoute('#blog'),{page:'writing',id:null});
  assert.deepEqual(parseRoute('#/quickplay'),{page:'quickplay',id:null});
  assert.deepEqual(parseRoute('#/not-real'),{page:'home',id:null});
});
test('all project pivots partition the collection',()=>withProjects(fixture,()=>{
  assert.equal(filteredProjects('all').length,3);
  assert.equal(filteredProjects('useful').length,2);
  assert.equal(filteredProjects('playful').length,1);
  assert.equal(new Set([...filteredProjects('useful'),...filteredProjects('playful')]).size,projects.length);
}));
test('pins toggle without mutating existing pins or accepting unknown projects',()=>withProjects(fixture,()=>{
  const pins=['sample-a'];
  assert.deepEqual(togglePin(pins,'sample-b'),['sample-a','sample-b']);
  assert.deepEqual(togglePin(pins,'sample-a'),[]);
  assert.deepEqual(togglePin(pins,'unknown'),pins);
  assert.deepEqual(pins,['sample-a']);
}));
test('history deduplicates, moves revisits first, and rejects unknown projects',()=>withProjects(fixture,()=>{
  const recent=['sample-a','sample-b'];
  assert.deepEqual(addRecent(recent,'sample-b'),['sample-b','sample-a']);
  assert.deepEqual(addRecent(recent,'unknown'),recent);
  assert.deepEqual(recent,['sample-a','sample-b']);
}));
test('removed work deep links and empty collections stay usable',()=>withProjects([],()=>{
  assert.deepEqual(parseRoute('#/projects/earthquake'),{page:'projects',id:null});
  assert.deepEqual(filteredProjects('all'),[]);
  assert.deepEqual(togglePin([],'earthquake'),[]);
  assert.deepEqual(addRecent([],'earthquake'),[]);
}));
