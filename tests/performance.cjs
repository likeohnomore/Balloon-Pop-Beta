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
    constructor(){this.naturalWidth=397;this.naturalHeight=793;images.push(this);}
  }
  const api=new Function('BalloonPop','document','Image',src('backgrounds')+'\nreturn BalloonPop;')({},document,Image);
  let ready=0;
  assert.equal(api.sceneryImage('A-0.webp',()=>ready++),null);
  api.prepareSheet('A-0.webp');
  assert.equal(copied.length,0);
  images[0].onload();
  assert.equal(ready,1);
  api.prepareSheet('A-0.webp');
  const sheet=api.sceneryImage('A-0.webp');
  assert.equal(sheet.width,397);
  assert.equal(sheet.height,793);
  api.prepareSheet('A-0.webp');
  assert.equal(sheet,api.sceneryImage('A-0.webp'));
  assert.equal(copied.length,1);
  for(const name of ['winter-1.webp','B-0.webp','C-0.webp']){
    api.sceneryImage(name);
    images.at(-1).onload();
  }
  api.prepareSheet('winter-1.webp');
  assert.equal(copied.length,1);
  assert.equal(api.sceneryImage('A-0.webp'),null);
  images.at(-1).naturalWidth=0;
  images.at(-1).onerror();
  assert.equal(api.sceneryImage('A-0.webp'),false);
});


test('Pacing skips paint only, wakes for input, and keeps its deadlines at 60/90/120 Hz',()=>{
  for(const hz of [60,90,120]){
    const g=new Graphics();
    feed(g,8,90);
    assert.equal(g.level,2);
    assert(g.paced);
    let count=0;
    for(let i=0;i<hz*4;i++)if(g.paintDue(i*1000/hz))count++;
    assert.equal(count,120);
    assert(g.paintDue(4000));
    assert(!g.paintDue(4005));
    g.pendingInput=true;
    assert(g.paintDue(4010));
    assert(!g.paintDue(4017));
    assert(g.paintDue(4033));
    assert(g.paintDue(4038,true));
    assert(g.paintDue(8000));
    assert(!g.paintDue(8005));
    feed(g,800,16);
    assert(!g.paced);
    assert(g.paintDue(8010));
  }
});
test('Manual light quality does not throttle a fast browser and recovers after overload',()=>{
  const g=new Graphics();
  g.prefer(true);
  feed(g,150,16);
  assert(!g.paced);
  assert.equal(feed(g,4,50),2);
  assert(g.paced);
  feed(g,750,16);
  assert(!g.paced);
  assert.equal(g.level,2);
  g.prefer(false);
  assert.equal(g.level,0);
});
test('Splitting the six atlases preserves integer bounds, projection and a lossless VP8L stream',()=>{
  const images=[];
  class Image {
    constructor(){images.push(this)}
    set src(url){
      const b=fs.readFileSync(path.resolve(__dirname,'..',url));
      assert.equal(b.toString('ascii',12,16),'VP8L');
      const n=b.readUInt32LE(21);
      this.width=this.naturalWidth=1+(n&16383);
      this.height=this.naturalHeight=1+((n>>>14)&16383);
    }
  }
  const api=new Function('BalloonPop','Image',src('backgrounds')+'\nreturn BalloonPop;')({},Image);
  for(const [w,h] of [[360,720],[1366,768],[320,620],[740,360]]){
    const wide=w>=h;
    for(let style=0;style<3;style++)for(let world=0;world<5;world++){
      const name=api.sceneryFile(style,world,wide,false);
      assert.equal(name,'ABC'[style]+(wide?'-wide':'')+'-'+world+'.webp');
      api.sceneryImage(name);
      images.at(-1).onload();
      const a=Math.round(1983*world/5),len=Math.round(1983*(world+1)/5)-a;
      const sw=wide?793:len-6,sh=wide?len-6:793;
      const scale=Math.max(w/sw,h/sh),dw=w/scale,dh=h/scale;
      const x=(wide?0:3)+(sw-dw)*(world===3?.85:.15),y=(wide?3:0)+(sh-dh)*.92;
      let crop;
      const art=api.backgrounds(style,w,h,world,{drawImage(img,...args){crop=args}});
      assert.deepEqual(crop,[x,y,dw,dh,0,0,w,h]);
      assert.equal(art.width,sw*scale);assert.equal(art.height,sh*scale);
      assert.equal(art.left,((wide?0:3)-x)*scale);
      assert.equal(art.top,((wide?3:0)-y)*scale);
    }
  }
});
test('Fetching dictionaries is bounded, deduplicated and retryable',async()=>{
  const scripts=[];
  const doc={createElement:()=>({}),head:{appendChild:s=>scripts.push(s)}};
  const bp=new Function('BalloonPop','document',src('lang')+'\nreturn BalloonPop;')({},doc);
  await assert.rejects(bp.language.load('../de'));
  assert.equal(scripts.length,0);
  const a=bp.language.load('ko'),b=bp.language.load('ko');
  assert.equal(scripts.length,1);assert.equal(scripts[0].src,'src/locales/ko.js');
  scripts[0].onerror();
  await Promise.all([assert.rejects(a),assert.rejects(b)]);
  const c=bp.language.load('ko');
  new Function('BalloonPop',src('locales/ko'))(bp);
  scripts[1].onload();
  assert.equal((await c).lang,'ko');assert.equal((await bp.language.load('ko')).lang,'ko');
  assert.equal(scripts.length,2);
});
