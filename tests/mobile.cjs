// Run from the repository root with node --test tests/*.cjs.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const assert=require('node:assert/strict'),test=require('node:test');
const src=name=>fs.readFileSync(path.join(__dirname,'../src',name+'.js'),'utf8');
const {Round}=new Function(['levels','flow','round'].map(src).join('\n')+'\nreturn BalloonPop;')();
const game=()=>new Round(2,()=>{},()=>.95);
const load=s=>Round.restore(structuredClone(s),()=>true,()=>{});

test('Gold targets stay round and tappable on short portrait and landscape fields',()=>{
  for(const [w,h] of [[320,320],[320,438],[360,500],[568,155],[640,185],[750,204],[844,285]]){
    const g=game();
    g.resize(w,h);
    const b=g.ball('gold',g.w/2,g.h/2);
    assert.ok(2*b.r*h/g.h>=35.99);
    assert.ok(Math.abs((w/g.w)/(h/g.h)-1)<.01);
    g.balls.push(b);
    g.input(b.x,b.y+16*g.h/h);
    assert.equal(g.counters.gold,1);
  }
});

test('Large landscape targets and their coordinates survive a checkpoint and rotation',()=>{
  let g=game();
  g.resize(568,155);
  const ball=g.ball('normal',g.w/2,g.h/2);
  assert.ok(ball.r>100);
  g.balls.push(ball);
  for(const [w,h] of [[320,438],[844,245],[568,155],[360,500],[568,155]]){
    g=load(g.snapshot());
    assert.ok(g);
    g.resize(w,h);
    const [b]=g.balls;
    assert.ok(Math.abs(b.x/g.w-.5)<1e-6);
    assert.ok(Math.abs(b.r/g.scale-33.8)<1e-6);
  }
  const bad=g.snapshot();
  bad.balls[0].r=500;
  assert.equal(load(bad),null);
});

test('Near misses never extend the hit area of a skull or override direct contact',()=>{
  const g=game();g.resize(568,155);
  const gold=g.ball('gold',320,320),bomb=g.ball('bomb',320+gold.r*1.12,320);
  g.balls.push(bomb);
  g.input(bomb.x+bomb.r*1.04,bomb.y);
  assert.equal(g.bombHits,0);
  g.balls.push(gold);
  g.input(bomb.x,bomb.y);
  assert.equal(g.bombHits,1);
  assert.equal(g.counters.gold,0);
});
