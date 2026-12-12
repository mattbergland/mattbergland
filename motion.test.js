import test from 'node:test';
import assert from 'node:assert/strict';
import {rubberBand,shouldAdvance,coast} from './motion.js';
test('panoramas commit deliberate drags and flicks, not taps or reversals',()=>{
  assert.equal(shouldAdvance(85,.1,288),true);
  assert.equal(shouldAdvance(-20,-.8,288),true);
  assert.equal(shouldAdvance(7,2,288),false);
  assert.equal(shouldAdvance(20,-.8,288),false);
  assert.equal(shouldAdvance(40,.1,288),false);
  // Re-grabbing a settling pane uses the visible midpoint, not a new origin.
  assert.equal(shouldAdvance(-80,.1,317,.5),false);
  assert.equal(shouldAdvance(-219,0,317,.5),true);
});
test('edge resistance is symmetric, continuous, and bounded',()=>{
  assert.equal(rubberBand(0,288),0);
  let last=0;
  for(let x=1;x<3000;x+=17){
    const value=rubberBand(x,288);
    assert.ok(value>last && value<x && value<288);
    assert.equal(rubberBand(-x,288),-value);
    last=value;
  }
});
test('inertia decays by elapsed time, independently of frame rate',()=>{
  assert.ok(Math.abs(coast(coast(2,16),16)-coast(2,32))<1e-12);
  assert.equal(coast(0,100),0);
  assert.ok(Math.abs(coast(-2,1800))<.003);
});
