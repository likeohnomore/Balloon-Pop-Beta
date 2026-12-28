'use strict';
const fs=require('node:fs'),path=require('node:path');
const assert=require('node:assert/strict'),test=require('node:test');
const src=name=>fs.readFileSync(path.join(__dirname,'../src',name+'.js'),'utf8');
const lib=new Function('window',['levels','flow','round','graphics','menu-motion','art']
  .map(src).join('\n')+'\nreturn BalloonPop;')({matchMedia:()=>({matches:false}),devicePixelRatio:3});
const {Graphics,Round,Art,MenuMotion}=lib;
function feed(g,frames,ms){
  for(let i=0;i<frames;i++)g.observe(ms);
  return g.level;
}

test('Adjust detail under sustained load, ignore isolated delays and recover gradually',()=>{
  const g=new Graphics();
  g.observe(580);
  assert.equal(feed(g,60,16),0);
  assert.equal(feed(g,24,40),1);
  assert.equal(feed(g,4,70),2);
  assert.equal(feed(g,600,16),2);
  assert.equal(feed(g,42,16),1);
  assert.equal(feed(g,650,16),0);
  feed(g,3,100);
  g.reset();
  assert.equal(g.observe(100),0);
});

test('Forced light graphics survive pauses and fast frames',()=>{
  const g=new Graphics();
  g.prefer(true);
  g.reset();
  assert.equal(feed(g,2000,16),2);
  g.prefer(false);
  assert.equal(g.level,0);
  assert.equal(feed(g,4,60),1);
});

test('Resolution changes do not resize the logical field or shift a tap',()=>{
  for(const [width,height] of [[360,495],[568,167]]){
    const game=new Round(0,()=>{},()=>.4);
    const transforms=[];
    const canvas={getBoundingClientRect:()=>({width,height}),
      getContext:()=>({setTransform:(...a)=>transforms.push(a)})};
    const field=new Art.Field(canvas);
    field.size(game);
    const ball=game.ball('gold',game.w*.51,game.h*.4);
    game.balls.push(ball);
    const initial=structuredClone(game.snapshot());
    Object.defineProperty(game,'resize',{value:()=>assert.fail('layout changed during play')});
    for(const mode of [1,2,1,0,2]){
      field.quality(game,mode);
      const ratio=[2,1.5,1][mode];
      assert.equal(canvas.width,Math.round(width*ratio));
      assert.equal(canvas.height,Math.round(height*ratio));
      assert.deepEqual(transforms.at(-1),[canvas.width/game.w,0,0,canvas.height/game.h,0,0]);
      assert.deepEqual(game.snapshot(),initial);
    }
    game.input(game.w*.51,game.h*.4);
    assert.equal(game.counters.gold,1);
  }
});

test('The same touches and wave changes produce the same score and targets with or without string animation',()=>{
  function make(){
    let seed=701;
    const g=Round.endless(()=>{},0,()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296),3);
    g.resize(360,492);
    return g;
  }
  const a=make(),b=make();
  let taps=0;
  for(let i=0;i<120*65;i++){
    a.step(1/120,true);
    b.step(1/120,false);
    if(i%18===0){
      const target=a.balls.filter(x=>x.type!=='bomb'&&x.y+x.r<a.h).sort((x,y)=>x.y-y.y)[0];
      if(target){
        const {x,y}=target;
        a.input(x,y);
        b.input(x,y);
        taps++;
      }
    }
    if(i%120===0)assert.deepEqual(a.snapshot(),b.snapshot());
  }
  assert.ok(taps>50&&a.score>0&&a.wave>=5);
  assert.deepEqual(a.snapshot(),b.snapshot());
});

test('Endless scenery swaps reuse two canvases and release the old backing store after the fade',()=>{
  function layer(id){
    return {id,width:720,hidden:id!=='sky',style:{},before(el){this.previous=el;},
      animate(){return {cancel(){}};},getContext(){assert.fail('unexpected image copy');}};
  }
  const a=layer('sky'),b=layer('fadeSky'),m=new MenuMotion(b,false);
  m.swap(a,'beach',1350);
  assert.equal(b.id,'sky');
  assert.equal(b.hidden,false);
  assert.equal(m.layer,a);
  assert.equal(a.previous,b);
  assert.equal(a.width,720);
  m.fade.onfinish();
  assert.equal(a.hidden,true);
  assert.equal(a.width,1);
  a.width=720;
  m.swap(b,'city',0);
  assert.equal(a.id,'sky');
  assert.equal(a.hidden,false);
  assert.equal(b.width,1);
  assert.equal(b.hidden,true);
  assert.equal(m.fade,null);
});

test('Keep the decoded sheet for repeated transitions, without pinning a fourth landscape',()=>{
  const copied=[],images=[];
  const ctx={drawImage:image=>copied.push(image.src)};
  const document={createElement:()=>({getContext:()=>ctx})};
  class Image {
    constructor(){this.naturalWidth=1983;this.naturalHeight=793;images.push(this);}
  }
  const api=new Function('BalloonPop','document','Image',src('backgrounds')+'\nreturn BalloonPop;')({},document,Image);
  let ready=0;
  assert.equal(api.sceneryImage('A.png',()=>ready++),null);
  api.prepareSheet('A.png');
  assert.equal(copied.length,0);
  images[0].onload();
  assert.equal(ready,1);
  api.prepareSheet('A.png');
  const sheet=api.sceneryImage('A.png');
  assert.equal(sheet.width,1983);
  assert.equal(sheet.height,793);
  api.prepareSheet('A.png');
  assert.equal(sheet,api.sceneryImage('A.png'));
  assert.equal(copied.length,1);
  for(const name of ['winter-1.webp','B.png','C.png']){
    api.sceneryImage(name);
    images.at(-1).onload();
  }
  api.prepareSheet('winter-1.webp');
  assert.equal(copied.length,1);
  assert.equal(api.sceneryImage('A.png'),null);
  images.at(-1).naturalWidth=0;
  images.at(-1).onerror();
  assert.equal(api.sceneryImage('A.png'),false);
});
