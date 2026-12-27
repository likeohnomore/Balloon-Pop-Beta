// Local demo only. A single modal keeps the origin of a shop visit, including
// a frozen, zero-life round. No shop action consumes a boost on the player's behalf.
BalloonPop.Boosts=options=>{
  'use strict';
  const {progress,language,icon,boostName,retro,blocked,upgraded,rescued,decline}=options;
  const $=id=>document.getElementById(id);
  const dialog=$('boostPicker'),seconds=5,pack=BalloonPop.Progress.packSize;
  const set=(id,text)=>{$(id).textContent=text;};
  let t;
  let context,view,origin,clipFrame,pressed,armTimer;
  // The field consumes pointerdown, but mobile browsers can send its click
  // to a newly opened button under the finger. Only a fresh press may act.
  dialog.addEventListener('pointerdown',e=>{pressed=e.target.closest('button');});
  dialog.addEventListener('pointercancel',()=>{pressed=null;});
  dialog.addEventListener('click',e=>{
    if(e.detail&&(!pressed||e.target.closest('button')!==pressed)){
      e.preventDefault();e.stopPropagation();
    }
    pressed=null;
  },true);
  function show(id,title,info,receipt=''){
    cancelAnimationFrame(clipFrame);
    pressed=null;
    clearTimeout(armTimer);
    const panel=$(id);
    panel.inert=(id==='boostRescue'||id==='boostTime')&&!dialog.open;
    if(panel.inert)armTimer=setTimeout(()=>{panel.inert=false;},260);
    view=id;
    for(const section of dialog.querySelectorAll('section'))section.hidden=section.id!==id;
    set('boostTitle',title);
    set('boostRule',info);
    set('boostReceipt',receipt);
    $('boostReceipt').hidden=!receipt;
    if(!dialog.open)dialog.showModal();
    $('boostTitle').focus({preventScroll:true});
    dialog.scrollTop=0;
  }
  function close(){
    cancelAnimationFrame(clipFrame);
    view=origin=context=null;
    dialog.close();
  }
  function review(receipt=''){
    const {result:g,award}=context,n=progress.available('errors');
    const change=g.rating+' → '+award+' ★';
    $('upgradeStars').innerHTML=Array.from({length:5},(_,i)=>icon('star',i>=award?'off':i>=g.rating?'added':'')).join('');
    set('upgradeCost',n?t.ui.chargesLeft+(n-1):
      t.ui.emptyStock);
    set('useNow',n?t.ui.useCharge:t.ui.getBoost);
    set('skipBoost',t.ui.keepStars.replace('{n}',g.rating));
    show('boostReview',boostName('errors')+' · '+change,
      (g.precision?t.ui.starHits:t.ui.skullHits)+
      t.ui.ratingErrors+g.mistakes+' → '+g.discountedErrors,
      receipt);
  }
  function rescue(receipt=''){
    const g=context.rescue,n=progress.available('heart');
    const saved=progress.count(g.level),forRecord=saved>=3;
    // At zero lives a final has a provisional value of zero. Rescue keeps the score.
    // A skull resets the current streak, but not the best one earned this round.
    const final=g.config.task==='survive';
    const label=g.manual?t.streakBest:t.missions[g.config.task][0];
    const goal=label+' '+(final?g.score:g.value)+' / '+g.target;
    const notes=[];
    if(g.manual)notes.push(t.ui.resetStreak);
    if(forRecord){
      notes.push(t.ui.mapStars.replace('{n}',saved));
      // Ordinary goals can end the attempt before a higher record is possible.
      notes.push(!final&&progress.best(g.level)>=g.target?
        t.ui.practiceAsk:
        t.ui.recordAsk);
    }else if(final)notes.push(t.ui.surviveTime);
    $('heartStock').innerHTML=icon('heart')+'<span>'+boostName('heart')+' ×'+n+'</span>';
    set('rescueLimit',t.ui.rescue);
    set('rescueNote',notes.join(' '));
    $('rescueNote').hidden=!notes.length;
    $('useHeart').className=forRecord?'secondary':'primary';
    $('skipHeart').className=forRecord?'primary':'secondary';
    set('useHeart',n?t.ui.useHeart:t.ui.getHeart);
    set('skipHeart',t.ui.end);
    show('boostRescue',t.lost,
      goal+' · '+t.duration(Math.ceil(g.time))+' · '+t.ui.paused,receipt);
  }
  function moreTime(receipt=''){
    const g=context.time,n=progress.available('time'),next=g.timeOffer;
    if(!next){close();decline();return;}
    $('timeStock').innerHTML=icon('time')+'<span>'+boostName('time')+' ×'+n+'</span>';
    set('timeRule',g.rating?t.ui.keepTime.replace('{n}',g.rating):
      t.ui.resumeTime);
    set('useTime',n?t.ui.useTime:t.ui.getBoost);
    set('skipTime',g.rating?t.ui.keepStars.replace('{n}',g.rating):t.ui.end);
    const unit=g.manual?'clean':g.config.task==='score'?'points':'pops';
    show('boostTime',t.out,
      t.ui.forStars+next.stars+' ★ · '+(g.manual?g.combo:g.value)+' / '+next.goal+
      ' · '+t.plural(t.ui.needMore[unit],next.need),receipt);
  }
  const kinds=['heart','time','errors'];
  function stock(added=false){
    return kinds.map(k=>{
      const qty=added?'+'+pack:'×'+progress.available(k);
      const note=k==='heart'?t.ui.noLives:k==='time'?t.ui.nearGoal:
        t.ui.forgive;
      return '<span><b>'+icon(k==='errors'?'star':k)+qty+'</b>'+boostName(k)+
        (added?'':'<small>'+note+'</small>')+'</span>';
    }).join('');
  }
  function shop(receipt=''){
    $('storeStock').innerHTML=stock();
    const n=progress.untilRefill;
    set('refill',t.plural(t.ui.refill,n));
    const card=$('showPack');
    card.querySelector('b').textContent=t.ui.buyPack;
    card.querySelector('small').textContent=t.ui.pack.replace('{n}',pack);
    set('videoLabel',t.ui.adCharge+t.duration(seconds));
    const only=origin===review?'errors':origin===rescue?'heart':origin===moreTime?'time':'';
    for(const kind of kinds){
      const button=$(kind==='heart'?'watchHeart':kind==='time'?'watchTime':'watchErrors');
      button.hidden=!!only&&kind!==only;
      button.querySelector('span').textContent=boostName(kind);
    }
    set('storeBack',origin===shop?t.ui.done:t.ui.back);
    show('boostStore',t.ui.boostShop,
      t.ui.demo,receipt);
  }
  function packPreview(){
    $('packItems').innerHTML=stock(true);
    set('confirmPack',t.ui.confirm);
    set('cancelPack',t.ui.cancel);
    show('boostPack',t.ui.packTitle,
      t.ui.testPurchase);
  }
  function grant(source,kind){
    const ok=progress.grantDemo(source,kind);
    const gained=source==='pack'?t.ui.added.replace('{n}',pack):
      boostName(kind)+t.ui.charge;
    origin(ok?'✓ '+gained:t.ui.full);
  }
  function video(kind){
    set('cancelClip',t.ui.stopAd);
    show('boostVideo',t.ui.ad,
      t.ui.watch.replace('{name}',boostName(kind)));
    const art=BalloonPop.Art,tiles=[...$('clipScene').children];
    for(const [i,canvas] of tiles.entries())
      art.sample(canvas,i===1?(kind==='heart'?'heart':kind==='time'?'ice':'gold'):'normal',retro(),i*2);
    // Count only frames seen in the foreground. An interruption returns
    // to the shop with no credit. The timer never touches the round clock.
    let played=0,last=performance.now();
    const update=now=>{
      if(!dialog.open||view!=='boostVideo')return;
      if(!blocked()&&!document.hidden)played+=Math.max(0,Math.min(120,now-last));
      last=now;
      const ratio=played/(seconds*1000);
      if(ratio>=1)return grant('video',kind);
      $('clipProgress').value=ratio;
      set('clipTime',t.duration(Math.ceil(seconds*(1-ratio))));
      if(!art.reduced)tiles.forEach((canvas,i)=>{
        const lift=Math.sin(ratio*Math.PI*4+i*2)*9;
        canvas.style.transform='translateY('+lift+'px) rotate('+lift*.7+'deg)';
      });
      clipFrame=requestAnimationFrame(update);
    };
    update(last);
  }
  function goBack(){
    if(view==='boostVideo'||view==='boostPack')return shop();
    if(view==='boostStore'&&origin!==shop)return origin();
    const lost=view==='boostRescue'||view==='boostTime';
    close();
    if(lost)decline();
  }
  dialog.oncancel=e=>{e.preventDefault();goBack();};
  function on(id,panel,fn){
    $(id).onclick=()=>{if(dialog.open&&view===panel&&!blocked())fn();};
  }
  on('skipBoost','boostReview',goBack);
  on('useNow','boostReview',()=>{
    const {result,award}=context;
    if(!progress.available('errors'))return shop();
    if(!progress.applyOffer(result,award))return review();
    close();upgraded();
  });
  on('useHeart','boostRescue',()=>{
    if(!progress.available('heart'))return shop();
    if(!progress.revive(context.rescue))return rescue();
    close();rescued();
  });
  on('skipHeart','boostRescue',goBack);
  on('useTime','boostTime',()=>{
    if(!progress.available('time'))return shop();
    if(!progress.extendRound(context.time))return moreTime();
    close();rescued();
  });
  on('skipTime','boostTime',goBack);
  on('watchTime','boostStore',()=>video('time'));
  on('showPack','boostStore',packPreview);
  on('confirmPack','boostPack',()=>grant('pack'));
  on('cancelPack','boostPack',goBack);
  on('watchHeart','boostStore',()=>video('heart'));
  on('watchErrors','boostStore',()=>video('errors'));
  on('cancelClip','boostVideo',goBack);
  on('storeBack','boostStore',goBack);
  return request=>{
    if(dialog.open)return;
    t=language();
    progress.readDemo();
    const award=request.result?progress.boostOffer(request.result):0;
    origin=request.shop?shop:request.rescue?.canRevive?rescue:request.time?.timeOffer?moreTime:award?review:null;
    if(!origin)return;
    context={...request,award};
    origin();
  };
};
