(async () => {
  'use strict';
  const {levels, worlds, gate, Platform, Progress, Round, Sound, Art, Scenery, language} = BalloonPop;
  const $ = id => document.getElementById(id);
  const all = selector => [...document.querySelectorAll(selector)];
  const show = (id, yes) => { $(id).hidden = !yes; };
  const icon = (name, state='') => '<svg class="icon '+name+' '+state+'" aria-hidden="true"><use href="#i-'+name+'"></use></svg>';
  const rating = n => Array.from({length:5},(_,i) => icon('star',i<n?'':'off')).join('');
  function title(el, text) {
    el.title = text;
    el.setAttribute('aria-label', text);
  }
  function blockBrowser(event) { event.preventDefault(); }
  for(const name of ['contextmenu','selectstart','dragstart','touchmove','wheel','gesturestart','gesturechange']) {
    document.addEventListener(name,e=>{
      if((name==='wheel'||name==='touchmove')&&e.target.closest?.('.dialog,.choose'))return;
      blockBrowser(e);
    },{passive:false});
  }
  // Keep native keyboard control for dates, checkboxes, sliders and scrolling panels.
  // Only game-specific keys and the selectors below consume navigation keys.

  const locks = new Set();
  const audio = new Sound();
  const feedbackKey='balloonPop.beta.feedbackVolume';
  try{
    const v=localStorage.getItem(feedbackKey);
    if(v!==null&&Number.isFinite(+v)&&+v>=0&&+v<=100)audio.feedbackVolume=+v;
  }catch{}
  const music = new BalloonPop.Music(audio);
  const holidaySound=new BalloonPop.HolidaySound();
  const air=new BalloonPop.Atmosphere(audio);
  const airKey='balloonPop.beta.atmosphere';
  try{
    const v=localStorage.getItem(airKey);
    if(v!==null&&Number.isFinite(+v)&&+v>=0&&+v<=100)air.volume=+v;
  }catch{}
  const {Flow}=BalloonPop;
  let continuous=false,lastWorld=-1;
  const scene=()=>winterFocus!=null?Winter.chapters[winterFocus].world*5:round?round.scene:extra==='zen'?calm.world*5:extra==='daily'?modes.challenge(dayNumber()).world*5:continuous?Flow.waveConfig(1).world*5:selected;
  const platform = new Platform(setBlock);
  const graphics=new BalloonPop.Graphics();
  const field = new Art.Field($('field'));
  const scenery=new Scenery($('sky'),$('weather'));
  const motion=new BalloonPop.MenuMotion($('fadeSky'),Art.reduced);
  const config=()=>levels[selected];
  const examples=BalloonPop.Briefing;
  const diamondMode=i=>progress.count(i)===5&&progress.load('.goal.'+i)!=='stars';
  const objective=(i,saved=diamondMode(i)?5:0)=>examples.campaign(levels[i],saved,t);
  const worldName=w=>t.worlds[w];
  let progress, t, round, selected = 0, page = 'loading', ready = false;
  let playing = false, last = 0, lastSavedSecond = 0, frame = 0, lastHud = '';
  const retro = () => progress.data.theme === 'retro';
  const effect = (type, combo, delay, scene) => {
    audio.play(type, combo, retro(), delay, scene);
    if(!delay&&type==='milestone')holidaySound.cue('bell');
  };
  const style = () => document.body.classList.toggle('retro',retro());
  let pendingSave=0;
  const checkpoint = () => {
    clearTimeout(pendingSave);pendingSave=0;
    if(!round||!['game','pause'].includes(page))return;
    if(round.winter){
      if(round.ended&&!round.won)return;
      progress.store({state:round.snapshot(),from:previousMode},'.winterRound');
      lastSavedSecond=Math.ceil(round.time);
    }else if(!extra&&(!round.ended||round.waiting)){
      progress.store(round.snapshot(), '.round');
      lastSavedSecond = Math.ceil(round.time);
    }
  };

  function setBlock(key, on) {
    if (on) locks.add(key); else locks.delete(key);
    if (!ready) return;
    // Never resume an unattended round after switching apps or locking the phone.
    else if(on&&page==='game'&&!round.waiting&&['hidden','page','focus'].includes(key))showPause();
    if (on) { checkpoint(); if(round?.wave)progress.rememberRun(round.score); progress.flush(); }
    sync();
  }
  // Freeze the scene behind every modal, including nested briefings.
  function runScenery(){
    const covered=document.querySelector('dialog[open]');
    scenery.run(!locks.size&&!document.hidden&&!covered&&(page==='game'&&!round.waiting||page==='menu'));
    $('menu').classList.toggle('still',locks.size>0||!!covered);
  }
  const coverObserver=new MutationObserver(runScenery);
  all('dialog').forEach(el=>coverObserver.observe(el,{attributes:true,attributeFilter:['open']}));
  function sync() {
    const blocked = locks.size > 0;
    const active = page==='game' && !blocked && !round.waiting;
    $('app').inert = ['account','ad','sdk'].some(key => locks.has(key));
    if(!active){scenery.busy=false;scenery.wind=0;}
    runScenery();
    $('arena').classList.toggle('live',active);
    const previewing=page==='menu'&&$('soundPanel').open&&!blocked&&!audio.silent;
    audio.silence((!active&&!previewing)||progress.data.muted);
    audio.music(progress.data.music);
    syncHoliday();
    if (playing === active) return;
    playing = active;
    platform.gameplay(active);
    if (active) {
      graphics.reset();
      last = performance.now();
      frame = requestAnimationFrame(tick);
    } else cancelAnimationFrame(frame);
  }
  function visibility() {
    setBlock('hidden',document.hidden);
    if (!document.hidden && document.hasFocus()) setBlock('focus',false);
    if (ready && !document.hidden && !watcher) watchBack();
  }
  document.addEventListener('visibilitychange',visibility);
  window.addEventListener('blur', () => setBlock('focus',true));
  window.addEventListener('focus', () => setBlock('focus',false));
  window.addEventListener('pagehide', () => setBlock('page',true));
  window.addEventListener('pageshow', () => { setBlock('page',false); visibility(); });
  window.addEventListener('pointerdown', () => {
    if (locks.has('focus') && !document.hidden) setBlock('focus',false);
    if(ready&&holidaySound.active)syncHoliday();
    if(playing){
      if(!retro()&&!progress.data.muted)audio.prepare();
      audio.unlock();
    }
  },true);
  visibility();

  function muteIcon() {
    const muted = progress.data.muted;
    const enabled=progress.data.music;
    $('music').setAttribute('aria-pressed',String(enabled));
    title($('music'),enabled?t.musicOff:t.musicOn);
    title($('mute'), muted?t.soundOn:t.soundOff);
    $('mute').setAttribute('aria-pressed',String(muted));
    $('mute').innerHTML = icon(muted?'mute':'sound');
  }
  function notifyStorage(key) {
    $('storageNote').dataset.key=key||'';
    $('storageNote').textContent = key ? t[key] : '';
    show('storageNote', Boolean(key));
  }
  let warmKey='';
  function redraw() {
    scenery.detail=field.detail=graphics.level;
    $('rewardFx')._layout=null;
    const menu = page==='menu' || page==='help';
    const snowy=winterScene();
    document.body.classList.toggle('holiday',!!snowy);
    show('decor',menu&&!retro()&&!snowy);
    if($('decor').hidden&&$('decor').width>1)$('decor').width=$('decor').height=1;
    document.body.classList.toggle('dark',levels[scene()].night);
    lastWorld=levels[scene()].world;
    scenery.drawClusters=null;
    if(menu){
      const paint=[retro(),progress.choice('material'),!!snowy];
      if(warmKey!==paint.join('/')){
        warmKey=paint.join('/');
        Art.warm(...paint);
      }
      Art.logo($('brand'),retro());
      if(!snowy&&!retro())scenery.drawClusters=Art.decor($('decor'),false,document.querySelector('.choose').getBoundingClientRect(),
        $('brand').getBoundingClientRect(),graphics.level===2);
    }
    landscape(scene(),menu);
    if (round && !menu) {
      field.size(round);
      field.snow=!!snowy;
      field.teach=!progress.load('.pairLearned')&&(round.campaign||!!round.wave);
      $('arena').style.setProperty('--field-top',$('field').offsetTop+'px');
      field.draw(round,retro());
    }
    if (page==='help'&&!$('helpBalls').hidden)drawBallGuide();
  }
  const shop=BalloonPop.Workshop;
  const album=()=>shop.items(progress,t);
  const sample=new Scenery($('sampleSky'),$('sampleFx'));
  let tab=0,world=0,previewFrame=0;
  function equip(){
    field.skin=progress.choice('material');
    field.effect=progress.choice('effect');
  }
  function sceneSettings(i,menu){
    let winter=null;
    if(winterScene()||polarZen()){
      winter={tier:Math.min(3,winterTier()),variant:winterStyle,
        panelTop:menu?document.querySelector('.choose').getBoundingClientRect().top:0,
        polar:polarZen(),onFly:()=>holidaySound.cue('sleigh')};
    }
    const style=winter?winterStyle:progress.data.backdrop;
    const key=retro()?null:[winter?'winter':'regular',levels[i].world,style,!!winter?.polar,menu&&!!winter].join('/');
    return {winter,style,key,stage:shop.stage(progress,levels[i].world)};
  }
  let pendingScene=null;
  function landscape(i,menu,duration=360){
    if(pendingScene){
      pendingScene=null;
      motion.clear();
    }
    const {winter,style,key,stage}=sceneSettings(i,menu);
    scenery.endless=menu?continuous:!!round?.wave;
    scenery.layout(i,retro(),menu,stage,style,winter,
      ()=>motion.beforeLayout($('sky'),key,duration));
  }
  // Prepare one successor on the unused transition canvas, while the
  // current world is still visible. A resize or menu visit invalidates it.
  function prepareScene(){
    if(pendingScene||motion.fade||!scenery.painted)return;
    const wave=round.wave+1,i=Flow.waveConfig(wave).world*5;
    const {winter,style,key,stage}=sceneSettings(i,false);
    const token=pendingScene={key,wave};
    const width=scenery.w,height=scenery.h;
    const file=!retro()&&BalloonPop.sceneryFile(style,levels[i].world,width>=height,!!winter);
    function paint(){
      if(pendingScene!==token)return;
      if(file&&BalloonPop.sceneryImage(file,schedule)===null)return;
      const next=new Scenery(motion.layer,null);
      next.preparing={width,height};
      next.detail=graphics.level;
      next.layout(i,retro(),false,stage,style,winter);
      next.refresh=null;
      token.ready=next;
    }
    function schedule(){
      if(pendingScene!==token)return;
      if(window.requestIdleCallback)window.requestIdleCallback(paint,{timeout:850});
      else setTimeout(paint,50);
    }
    schedule();
  }
  function changeScene(){
    const next=pendingScene?.ready;
    if(!next||pendingScene.wave!==round.wave||next.world!==lastWorld){
      landscape(round.scene,false,0);
      return;
    }
    motion.swap(scenery.base,pendingScene.key,graphics.level===0?1350:0);
    pendingScene=null;
    scenery.adopt(next);
  }
  let lastPreview=0;
  function preview(now){
    if(now&&now-lastPreview<32){
      if($('studio').open&&tab<2)previewFrame=requestAnimationFrame(preview);
      return;
    }
    lastPreview=now;
    const sec=tab===0?(Art.reduced?0:now/1000):Art.reduced?1.18:(now/1000)%1.9;
    Art.preview($('sampleBall'),retro(),field.skin,field.effect,sec,tab===1);
    if(!retro()&&!Art.reduced&&$('studio').open&&tab<2)previewFrame=requestAnimationFrame(preview);
  }
  function display(){
    const count=shop.count(progress);
    const tabs=t.shop.tabs;
    $('studioTitle').textContent=t.shop.title+' · '+progress.total+' ★';
    $('studioClose').setAttribute('aria-label',t.close);
    $('tabs').innerHTML=tabs.map((name,i)=>'<button data-tab="'+i+'" aria-pressed="'+(i===tab)+'">'+name+'</button>').join('');
    show('newRewards',page==='result'&&tab===3&&$('newRewards').childElementCount>0);
    const grid=$('choicesGrid');
    grid.dataset.tab=tab;
    let caption='',html='';
    const card=(id,name,hint,on,enabled)=>'<button data-id="'+id+'" aria-pressed="'+on+'" '+(enabled?'':'disabled')+'><b>'+name+'</b><small>'+hint+'</small></button>';
    if(tab<2){
      const key=tab?'effect':'material';
      const names=(tab?t.shop.pops:t.shop.materials).slice();
      const base=names.length;
      for(const prize of Winter.chapters)if(prize.key===key&&shop.allowed(progress,key,prize.id))
        names.push(t.winter[prize.index].prize);
      caption=t.shop.badges+' · '+count+'/'+album().length;
      html=names.map((name,i)=>{
        const ok=shop.allowed(progress,key,i),on=progress.choice(key)===i;
        const hint=on?t.ui.wearing:i>=base?winterTitle():ok?t.shop.select:t.plural(t.shop.earn,shop.costs[key][i]-count);
        return card(i,name,hint,on,ok);
      }).join('');
    }else if(tab===2){
      const stars=progress.worldStars(world);
      const {views,landmarks}=t.shop;
      const options=[views[0],views[world<3?1:2],landmarks[world],...views.slice(3)];
      caption='<button data-step="-1">◀</button>'+worldName(world)+' · '+stars+'/25 ★<button data-step="1">▶</button>';
      html=card(-1,t.shop.auto,options[Math.floor(stars/5)],progress.data.views[world]===-1,true)+
        options.map((name,i)=>card(i,name,i*5+' ★',progress.data.views[world]===i,stars>=i*5)).join('');
    }else{
      caption=t.shop.badges+' · '+count+'/'+album().length;
      html=album().map(a=>'<div class="'+(a.open?'done':'')+'">'+medal(a.id)+'<b>'+(a.open?'✓ ':'')+a.name+'</b><small>'+a.hint+'</small></div>').join('');
    }
    if(retro()&&tab<2)caption=t.ui.cartoonOnly;
    $('caption').innerHTML=caption;
    grid.innerHTML=html;
    if(tab===3&&retro())BalloonPop.Badges.paint(grid);
    $('bench').hidden=tab===3||retro()&&tab<2;
    $('sampleBall').hidden=tab===2;
    cancelAnimationFrame(previewFrame);
    sample.run(false);
    if(!$('bench').hidden){
      const snow=tab<2&&winterScene()?{tier:Math.min(3,winterTier()),variant:winterStyle,polar:polarZen()}:null;
      sample.layout(world*5,retro(),true,shop.stage(progress,world),progress.data.backdrop,snow);
      sample.run(true);
      if(tab<2)preview(0);
    }
  }
  function openStudio(){
    equip();
    sample.detail=graphics.level;
    world=levels[scene()].world;
    title($('studioClose'),t.close);
    $('studio').showModal();display();$('studio').scrollTop=0;
    if(!retro())motion.enter($('studio'),0,10);
  }
  $('studioClose').onclick=()=>$('studio').close();
  $('studio').onclose=()=>{
    sample.run(false);cancelAnimationFrame(previewFrame);
    sample.release();
    $('sampleBall').width=$('sampleBall').height=1;
    if(page==='result')paintPrize();
    redraw();
  };
  $('studioOpen').onclick=openStudio;
  $('rewards').onclick=()=>{
    refreshPrizeButtons();
    if($('newRewards').childElementCount)tab=3;
    openStudio();
  };
  $('studio').addEventListener('click',e=>{
    const button=e.target.closest('button');
    if(!button||button.disabled)return;
    const d=button.dataset;
    if('tab' in d)tab=Number(d.tab);
    else if('step' in d)world=(world+Number(d.step)+5)%5;
    else if('id' in d){
      if(tab===2)progress.settings({world,view:Number(d.id)});
      else progress.settings({[tab?'effect':'material']:Number(d.id)});
      equip();
    }else return;
    display();
    if(!retro()&&'tab' in d)motion.enter($('choicesGrid'),0,6);
    const key=Object.keys(d)[0];
    $('studio').querySelector('[data-'+key+'="'+d[key]+'"]')?.focus({preventScroll:true});
  });
  const medal=id=>BalloonPop.Badges.mark(id,retro());
  let prizeOffer=null;
  $('equipPrize').onclick=()=>{
    if(!prizeOffer)return;
    progress.settings({[prizeOffer.key]:prizeOffer.id});
    equip();paintPrize();
  };
  function paintPrize(){
    const button=$('equipPrize');
    if(!prizeOffer||button.hidden)return;
    const {key,id,name}=prizeOffer,material=key==='material';
    button.disabled=progress.choice(key)===id;
    const action=button.disabled?t.ui.equipped:retro()?t.ui.forCartoon:
      material?t.ui.equip:t.ui.equipEffect;
    const label=document.createElement('span');
    label.textContent=action+' · '+name;
    button.replaceChildren(label);
    title(button,label.textContent+' · '+(material?t.shop.tabs[0]:t.ui.popEffect));
    if(material&&!retro()){
      const ball=document.createElement('canvas');
      ball.setAttribute('aria-hidden','true');
      button.prepend(ball);
      Art.sample(ball,'normal',false,id);
    }
  }
  function refreshPrizeButtons(){
    for(const button of all('#newRewards .rewardUse')){
      button.disabled=progress.choice(button.dataset.equip)===Number(button.dataset.item);
      button.textContent=button.disabled?t.ui.wearing:t.ui.equip;
    }
  }
  function rewards(previous,total){
    let offer=null;
    const old=previous.filter(a=>a.open).length;
    const fresh=album().filter((a,i)=>a.open&&!previous[i].open);
    const prizes=fresh.map(a=>[t.ui.badge,a.name]);
    if(refilled())prizes.push([boostName(''),t.ui.oneEach]);
    if(!$('diamondResult').hidden&&$('diamondResult').dataset.fresh==='true')
      prizes.unshift([t.level+' '+round.config.id,$('diamondResult').textContent]);
    for(const key of ['material','effect']){
      const names=key==='material'?t.shop.materials:t.shop.pops;
      shop.costs[key].forEach((cost,i)=>{if(old<cost&&old+fresh.length>=cost){
        prizes.push([key==='material'?t.shop.tabs[0]:t.ui.popEffect,names[i],{key,id:i}]);
        offer??={key,id:i,name:names[i],cost};
      }});
    }
    // Keep the level result focused. All new cosmetics can be equipped in the drawer.
    show('equipPrize',false);
    prizeOffer=null;
    const now=progress.worldStars(round.config.world);
    if(Math.floor((now-progress.total+total)/5)<Math.floor(now/5))
      prizes.push([t.ui.scenery,worldName(round.config.world)]);
    const list=$('newRewards');
    list.replaceChildren();
    if(prizes.length){
      const head=document.createElement('h3');
      head.textContent=t.ui.thisRound;
      list.append(head);
      for(const [type,name,prize] of prizes){
        const row=document.createElement('div'),label=document.createElement('b');
        label.textContent=name;row.append(type,label);list.append(row);
        if(prize&&!retro()){
          const use=document.createElement('button');
          use.dataset.equip=prize.key;use.dataset.item=prize.id;
          use.className='rewardUse';
          use.onclick=()=>{
            progress.settings({[prize.key]:prize.id});equip();refreshPrizeButtons();
          };
          row.append(use);
        }
      }
    }
    refreshPrizeButtons();
    const button=$('rewards'),highlight=!!fresh.length&&!offer&&$('diamondResult').hidden;
    button.classList.toggle('unlocked',highlight);
    if(highlight){
      const a=fresh[0];
      button.innerHTML='<span class="prizeList"><span>'+medal(a.id)+'<b>'+a.name+'</b></span></span>';
      if(retro())BalloonPop.Badges.paint(button);
    }else if(offer&&!retro()){
      const reason=document.createElement('b');
      reason.className='prizeReason';
      reason.textContent=offer.name+' · '+t.plural(t.shop.badgeCount,offer.cost);
      button.replaceChildren(reason);
    }else button.replaceChildren();
    const detail=document.createElement('span');
    detail.textContent=prizes.length?t.ui.rewards+' · '+prizes.length+' ›':t.ui.drawer;
    button.append(detail);
    return !!fresh.length;
  }
  const modes=BalloonPop.Modes, Winter=BalloonPop.Winter;
  const winterOpen=()=>Winter.active(modes.today());
  const winterTier=()=>Winter.level(progress.data.winter);
  const winterTitle=()=>t.ui.tree;
  const winterCount=Winter.chapters.length;
  const mayDecorate=()=>winterOpen()||winterTier()===winterCount;
  const polarZen=()=>extra==='zen'&&calm.polar&&winterTier()>=3;
  const winterScene=()=>!retro()&&(winterFocus!=null||extra==='winter'||polarZen()||decorated);
  const offerGift=()=>retro()?winterOpen():mayDecorate();
  const zenName=()=>polarZen()?t.winter[2].prize:worldName(calm.world);
  let winterStyle=0,chapter=0,winterFocus=null,decorated=false,winterMusic=true,winterVolume=45,previousMode=null;
  function syncHoliday(){
    const active=ready&&winterScene()&&!progress.data.muted&&!document.hidden&&!locks.size&&
      !$('soundPanel').open&&(page==='menu'||page==='game'&&!round.waiting);
    holidaySound.sync(active,winterMusic&&progress.data.music,page==='game',audio.feedbackVolume,winterVolume);
  }
  let extra='',chosen=null,archivePage=0,dailyClock=0;
  const dayNumber=()=>chosen??modes.today();
  const dayName=d=>modes.format(d,t.locale);
  const best=d=>Number(progress.load('.day.'+d))||0;
  let calm={world:0,speed:1,hide:false};
  function renderExtra(){
    const daily=extra==='daily';
    if(!mayDecorate())decorated=false;
    show('winter',offerGift()&&page==='menu');
    const season=winterOpen();
    title($('winter'),season?(retro()?t.ui.winterQuests:t.ui.themeQuests)+
      ' · '+winterTier()+'/'+winterCount:t.ui.winterTheme);
    $('giftLabel').innerHTML=t.ui.gift.replace('{n}',winterCount).replace(' · ','<span> · </span>');
    $('winter').classList.toggle('seen',!season||!!progress.load('.giftSeen'));
    $('daily').textContent=t.ui.daily;
    $('daily').setAttribute('aria-pressed',String(daily));
    $('zen').setAttribute('aria-pressed',String(extra==='zen'));
    $('menu').classList.toggle('zen',extra==='zen');
    show('extra',!!extra);
    if(!extra)return;
    const el=$('extra');
    if(daily){
      const d=dayNumber(),q=modes.challenge(d);
      el.innerHTML='<h3>'+dayName(d)+' · '+t.duration(45)+'</h3><h2>'+t.daily[q.kind][0]+'</h2><p>'+
        t.daily[q.kind][1]+'</p><b>'+t.ui.goal+' '+q.goal+' · '+t.best+' '+best(d)+'</b>'+
        '<div class="actions"><button id="today" class="secondary">'+t.ui.today+
        '</button><button id="history" class="secondary">'+t.ui.archive+'</button></div>';
      $('today').onclick=()=>{chosen=null;select(selected);focusOn('today');};
      $('history').onclick=openArchive;
    }else{
      el.innerHTML='<h2>'+t.zen+'</h2><p>'+t.ui.zenRules+
        '<span> '+t.ui.zenPace+'</span></p>'+
        '<div id="zenNav"><button id="zenPrev">◀</button><b>'+zenName()+'</b><button id="zenNext">▶</button></div>'+
        '<div class="toggle">'+t.speeds.map((v,i)=>'<button data-speed="'+i+'" aria-pressed="'+(i===calm.speed)+'">'+v+'</button>').join('')+
        '</div><label><input id="quiet" type="checkbox" '+(calm.hide?'checked':'')+'>'+t.ui.hideButtons+'</label>';
      title($('zenPrev'),t.previous);title($('zenNext'),t.forward);
      $('zenPrev').onclick=()=>changeZen(-1);$('zenNext').onclick=()=>changeZen(1);
      all('[data-speed]').forEach(b=>b.onclick=()=>{
        calm.speed=Number(b.dataset.speed);saveZen();
        all('[data-speed]').forEach(item=>item.setAttribute('aria-pressed',String(item===b)));
      });
      $('quiet').onchange=()=>{calm.hide=$('quiet').checked;saveZen();};
    }
  }
  function saveZen(){progress.store(calm,'.zen');}
  function changeZen(n){
    const count=winterTier()>=3?6:5;
    const index=((polarZen()?5:calm.world)+n+count)%count;
    calm.polar=index===5;
    calm.world=calm.polar?3:index;
    saveZen();select(selected);syncHoliday();focusOn(n<0?'zenPrev':'zenNext');
  }
  function holidayPanel(){
    const tier=winterTier(),q=Winter.chapters[chapter];
    const box=$('holidayPanel');
    $('holidayTitle').textContent=retro()?t.ui.winterQuests:t.ui.holiday;
    show('holidayToggle',!retro());show('holidayMusic',!retro());
    show('snowMix',!retro()&&winterMusic);
    $('snowMix').querySelector('label').textContent=t.ui.volume;
    $('snowLevel').value=winterVolume;
    $('snowValue').value=winterVolume+'%';
    $('holidayToggle').querySelector('span').textContent=t.ui.winterAll;
    $('holidayMusic').querySelector('span').textContent=t.ui.snowMusic+
      (!progress.data.music||progress.data.muted?t.ui.muted:'');
    $('holidayToggle').setAttribute('aria-checked',String(decorated));
    $('holidayMusic').setAttribute('aria-checked',String(winterMusic));
    title($('holidayMusic'),t.ui.snowTip);
    show('seasonQuest',winterOpen());
    if(!winterOpen())return;
    box.querySelector('h3').textContent=t.ui.quests+' · '+tier+'/'+winterCount;
    box.querySelector('#seasonHead span').textContent=t.ui.through;
    $('parcels').innerHTML=Winter.chapters.map((item,i)=>
      '<button data-stage="'+i+'" aria-pressed="'+(chapter===i)+'" aria-label="'+
        (i+1)+' · '+t.winter[i].name+(i<tier?' ✓':'')+'" '+(i>tier?'disabled':'')+'>'+
        (i<tier?'✓':i>tier?icon('lock'):i+1)+'</button>').join('');
    $('seasonName').textContent=(chapter+1)+'. '+t.winter[q.index].name+'  ·  '+t.duration(45);
    if(progress.data.winter[chapter])$('seasonName').textContent+='  ·  '+progress.data.winter[chapter]+'/'+q.goal;
    $('winterGoal').textContent=t.winter[q.index].hint;
    const next=t.winter.slice(chapter).find(item=>item.prize);
    const label=next.where+' · '+next.prize;
    $('winterPrize').textContent=(t.winter[q.index].prize?(tier>chapter?'✓ ':t.ui.reward):
      t.ui.afterStage+(t.winter.indexOf(next)+1)+' · ')+label;
    $('seasonPlay').textContent=(tier>chapter?t.ui.replayQuest:t.ui.startQuest)+(chapter+1);
    title($('seasonPlay'),$('seasonPlay').textContent+' · '+t.winter[q.index].hint);
    Art.sample($('seasonBall'),q.ball,retro());
  }
  function focusWinter(i){
    if(winterFocus===i)return;
    winterFocus=i;
    showBackdrop();redraw();syncHoliday();
  }
  $('holidayPanel').addEventListener('close',()=>{
    if(!brief.open&&!$('holidayPanel').open&&extra!=='winter')focusWinter(null);
  });
  function openWinter(i){
    if(!mayDecorate()||page!=='menu')return;
    chapter=Math.min(i,winterCount-1);
    progress.store(true,'.giftSeen');
    $('winter').classList.add('seen');
    focusWinter(chapter);
    $('holidayPanel').showModal();holidayPanel();
    $('holidayPanel').scrollTop=0;
    holidaySound.cue('gift');
  }
  $('winter').onclick=()=>openWinter(winterTier());
  $('holidayClose').onclick=()=>$('holidayPanel').close();
  $('holidayToggle').onclick=()=>{
    if(!mayDecorate())return $('holidayPanel').close();
    decorated=!decorated;
    progress.store(decorated,'.festive');
    showBackdrop();redraw();syncHoliday();holidayPanel();
    if(decorated)holidaySound.cue('gift');
  };
  $('holidayMusic').onclick=()=>{
    winterMusic=!winterMusic;
    saveWinterMusic();syncHoliday();holidayPanel();
  };
  function saveWinterMusic(){
    progress.store({enabled:winterMusic,volume:winterVolume},'.winterMusic');
  }
  $('snowLevel').oninput=e=>{
    winterVolume=Number(e.target.value);
    $('snowValue').value=$('snowPercent').value=winterVolume+'%';
    $('snowLevel').value=$('snowRange').value=winterVolume;
    syncHoliday();
  };
  $('snowRange').oninput=$('snowLevel').oninput;
  $('snowLevel').onchange=$('snowRange').onchange=saveWinterMusic;
  $('snowMusic').onclick=()=>{
    stopPreview();
    winterMusic=!winterMusic;
    saveWinterMusic();snowControls();
  };
  $('parcels').onclick=e=>{
    const button=e.target.closest('button');
    if(!button||button.disabled)return;
    chapter=Number(button.dataset.stage);
    focusWinter(chapter);holidayPanel();
    $('parcels').querySelector('[aria-pressed=true]').focus({preventScroll:true});
  };
  $('seasonPlay').onclick=()=>{
    $('holidayPanel').close();
    if(!winterOpen())return select(selected);
    platform.fullscreen();startWinter(chapter);
  };
  function startWinter(i,confirmed=false){
    if(!winterOpen()||!Winter.chapters[i]||i>winterTier())return home();
    if(!confirmed){
      focusWinter(i);
      const q=Winter.chapters[i];
      const how=t.winter[q.index].hint;
      return showBrief(t.groups[Math.floor(i/3)]+' · '+(i+1)+' · '+t.duration(45),
        {goal:t.winter[q.index].name,how,scene:examples.winter[i]},()=>startWinter(i,true));
    }
    if(extra!=='winter')previousMode={extra,continuous};
    extra='winter';continuous=false;chapter=i;winterFocus=null;
    equip();music.reset();lastHud='';
    round=new Winter.Session(effect,i);
    screen('game');round.spawn();field.draw(round,retro());audio.unlock();
    checkpoint();
  }
  function finishWinter(){
    progress.store(null,'.winterRound');
    const {won,winter:q,gathered,chapter:i}=round;
    const fresh=progress.finishWinter(i,gathered);
    for(const id of ['worldRoute','resultStars','rewards','next'])show(id,false);
    const open=winterOpen(),last=i===Winter.chapters.length-1;
    $('resultLevel').textContent=t.groups[Math.floor(i/3)]+' · '+t.winter[q.index].name;
    $('resultTitle').textContent=won?(last?t.ui.treeLit:t.ui.stageClear):
      (round.lives?t.out:t.lost);
    $('resultScore').textContent=(i===5?t.streakBest+' · ':'')+gathered+' / '+q.goal;
    $('summary').textContent=!won?t.winter[q.index].hint:last?
      t.ui.allYear+
        (retro()?t.ui.inCartoon:''):t.winter[q.index].prize?
      (fresh?t.ui.unlocked:'✓ ')+t.reward(t.winter[q.index].where,t.winter[q.index].prize):
      t.ui.next+t.winter[i+1].name;
    targets('result',0);
    show('equipPrize',won&&!!q.key);
    if(won&&q.key)prizeOffer={key:q.key,id:q.id,name:t.winter[q.index].prize};
    show('seasonReward',won&&(i===2||last&&!retro()));
    if(i===2){
      $('seasonReward').textContent=t.zen+' · '+t.winter[2].prize;
      $('seasonReward').onclick=()=>{
        previousMode=null;extra='zen';continuous=false;
        calm.world=3;calm.polar=true;saveZen();
        startExtra();
      };
    }else if(last&&won){
      show('treeCard',true);
      show('back',retro()||!decorated);
      $('seasonReward').textContent=decorated?t.ui.winterMenu:t.ui.enableWinter;
      $('seasonReward').onclick=()=>{
        decorated=true;progress.store(true,'.festive');home();
      };
    }
    show('winterNext',won&&open);
    $('winterNext').className=last&&!retro()?'secondary':'primary';
    $('seasonReward').className=last?'primary':'secondary';
    $('winterNext').textContent=last?t.ui.allQuests:t.ui.nextStage+(i+2);
    $('winterNext').onclick=()=>{
      if(!last)return startWinter(i+1);
      home();openWinter(i);
    };
    show('retry',open);
    $('retry').className=won?'secondary':'primary';
    $('retry').querySelector('span').textContent=t.retry;
    screen('result');
    if(last&&won)BalloonPop.WinterSky.postcard($('treeCard'),retro());
    if(won)celebrate({daily:true});
  }
  function chooseDay(d){
    chosen=d===modes.today()?null:d;
    $('archive').close();select(selected);focusOn('play');
  }
  function openArchive(){
    archivePage=Math.max(0,Math.floor((modes.today()-dayNumber())/7));
    const input=$('pickDay'),iso=d=>new Date(d*86400000).toISOString().slice(0,10);
    $('jump').firstElementChild.textContent=t.ui.pickDate;
    $('selectedDate').textContent=dayName(dayNumber());
    input.min=iso(modes.first);input.max=iso(modes.today());input.value=iso(dayNumber());
    input.onchange=()=>{
      if(input.value&&input.validity.valid){
        chooseDay(input.valueAsNumber/86400000);
      }
    };
    $('archive').showModal();listDays();
    if(!retro())motion.enter($('archive'),0,10);
  }
  function listDays(){
    const now=modes.today(),start=now-archivePage*7;
    $('archiveTitle').textContent=t.ui.archiveTitle;
    $('archiveClose').setAttribute('aria-label',t.close);
    $('older').textContent=t.ui.older;$('newer').textContent=t.ui.newer;
    $('older').disabled=start-7<modes.first;$('newer').disabled=archivePage===0;
    $('days').innerHTML='';
    for(let d=start;d>=Math.max(modes.first,start-6);d--){
      const q=modes.challenge(d),b=document.createElement('button'),score=best(d);
      b.innerHTML='<span>'+dayName(d)+'<b>'+t.daily[q.kind][0]+'</b></span><strong>'+(score>=q.goal?'✓ ':'')+score+' / '+q.goal+'</strong>';
      b.setAttribute('aria-pressed',String(d===dayNumber()));
      b.onclick=()=>chooseDay(d);
      $('days').append(b);
    }
    $('archive').scrollTop=0;
  }
  function startExtra(day=dayNumber(),confirmed=false){
    if(extra==='daily'&&!confirmed){
      const q=modes.challenge(day);
      return showBrief(t.daily[q.kind][0]+' · '+t.duration(45),{goal:t.missions.score[1].replace('{n}',t.number(q.goal)),
        how:t.daily[q.kind][1],scene:examples.daily[q.kind]},()=>startExtra(day,true));
    }
    dailyClock=0;
    equip();music.reset();lastHud='';
    round=new modes.Session(effect,extra==='zen'?calm:{day});
    if(round.daily){chosen=round.daily.day;round.recordTarget=best(chosen);}
    screen('game');round.spawn();field.draw(round,retro());audio.unlock();
  }
  function finishDaily(){
    $('retry').querySelector('span').textContent=t.retry;
    const q=round.daily,record=best(q.day),score=round.score;
    if(score>record)progress.store(score,'.day.'+q.day);
    show('equipPrize',false);show('worldRoute',false);
    show('resultStars',false);show('rewards',false);show('next',false);
    $('resultLevel').textContent=dayName(q.day)+' · '+t.daily[q.kind][0];
    $('resultTitle').textContent=score>=q.goal?t.ui.complete:t.ui.roundOver;
    $('resultScore').textContent=score+' / '+q.goal;
    $('summary').textContent=(score>record?t.record:t.best)+' · '+Math.max(score,record)+
      (record>score&&score>=q.goal?' · '+recordGap(score,record):'');
    $('retry').className='primary';
    targets('result',0);screen('result');if(score>=q.goal)celebrate({daily:true});
  }
  let resultTimer,helpOrigin='help',watcher;
  function focusOn(id){
    const el=$(id);
    if(!el||!el.getClientRects().length)return;
    el.focus({preventScroll:true});
    const panel=el.closest('#menuBody,.dialog,.choose');
    if(panel){
      const box=el.getBoundingClientRect(),clip=panel.getBoundingClientRect();
      if(box.top<clip.top||box.bottom>clip.bottom)el.scrollIntoView({block:'nearest'});
    }
  }
  // Close the active layer on a system Back gesture where supported. No history entries.
  function back(){
    if(locks.size)return;
    if(page==='game')pause();
    else if(page==='pause')resume();
    else if(page==='help')screen('menu');
    else if(page==='result'&&!$('resultCard').inert)home();
  }
  function watchBack(){
    if(page==='menu'||document.hidden||typeof window.CloseWatcher!=='function')return;
    try { watcher=new window.CloseWatcher(); }
    catch { return; } // A page being suspended may no longer be fully active.
    watcher.addEventListener('close',()=>{
      watcher=null;
      back();
      if(!watcher)watchBack();
    });
  }
  function navigate(previous,next){
    watcher?.destroy();watcher=null;
    watchBack();
    if(next==='menu'){
      if(previous!=='loading')focusOn(previous==='help'?helpOrigin:'play');
      return;
    }
    if(next==='game'){focusOn('field');return;}
    $(next+'Card').scrollTop=0;
    if(next==='pause'){
      $('pauseBody').scrollTop=0;
      refreshPauseScroll();
      focusOn('resume');
    }
    if(next==='help')focusOn($('helpGoals').hidden?'ballsTab':'goalsTab');
  }
  function releaseRewards(){
    const fx=$('rewardFx');
    fx.hidden=true;
    fx._layout=fx._brush=null;
    fx._w=fx._h=0;
    if(fx._active)fx._active.length=0;
    if(fx.width>1)fx.width=fx.height=1;
  }
  function screen(next) {
    clearTimeout(resultTimer);
    $('resultCard').inert=next==='result';
    if(next==='result')resultTimer=setTimeout(()=>{
      $('resultCard').inert=false;
      focusOn('resultTitle');
    },260);
    const previous=page;
    page = next;
    if(next!=='game')releaseRewards();
    else show('rewardFx',false);
    show('loading',false);
    const menu=page==='menu' || page==='help', dialog=page!=='menu' && page!=='game';
    show('menu',menu); show('arena',!menu); show('overlay',dialog);
    $('menu').inert = !menu || dialog;
    $('arena').inert = dialog;
    for (const id of ['help','pause','result']) show(id+'Card',page===id);
    const zen=!!round?.zen;
    show('quest',!!(round?.campaign||round?.winter));
    show('accuracy',!!round?.campaign&&round.ratingRules);
    $('arena').classList.toggle('onMission',!!(round?.campaign||round?.winter));
    show('hud',!zen);show('notices',!zen);
    show('tools',page!=='help'&&page!=='result'&&!(zen&&calm.hide&&page==='game'));
    show('quietPause',zen&&calm.hide&&page==='game');
    show('studioOpen',page==='menu');
    show('winter',page==='menu'&&offerGift());
    show('music',page==='menu'||page==='pause');
    show('help',page==='menu'&&!extra); show('pause',page==='game');
    if (page==='menu') {
      renderMenu();
      if(previous!=='help')$('menuBody').scrollTop=0;
    }
    if (page==='result'){boostChips();paintPrize();}
    if (page==='game' || page==='pause') hud();
    muteIcon();
    redraw();
    sync();
    navigate(previous,next);
    if(!retro()&&previous!==next){
      if(next==='game'){
        if(!zen)motion.enter($('hud'),0,0,160);
      }else if(dialog){
        motion.enter($('overlay'),0,0,170);
        motion.enter($(next+'Card'),0,12,250);
      }else{
        motion.enter($('menu'),0,0,220);
      }
    }
  }
  function renderMenu(){
    boostChips();
    $('studioOpen').textContent=t.shop.title;
    renderExtra();
    show('help',!extra&&page==='menu');
    $('campaign').setAttribute('aria-pressed',String(!continuous&&!extra));
    $('endless').setAttribute('aria-pressed',String(continuous));
    show('tour',!continuous&&!extra); show('marathon',continuous);
    $('highScore').textContent=progress.data.bestRun;
    const {theme}=progress.data;
    const map=!retro()&&!continuous&&!extra;
    show('journey',map);
    $('menu').classList.toggle('map',map);
    if(map && $('levels').parentElement!==$('journey'))$('journey').append($('levels'));
    if(!map && $('levels').parentElement!==$('tour'))$('missionRow').before($('levels'));
    showBackdrop();
    const cfg=config(),w=cfg.world;
    const starCount=progress.worldStars(w),route=progress.route(selected);
    $('play').classList.toggle('routeLink',!!route&&!extra&&!continuous);
    const diamonds=progress.data.trials.filter(c=>c.done).length;
    $('worldNum').textContent=t.world+' '+(w+1)+' / 5'+
      (retro()||!diamonds&&!levels.some((_,i)=>progress.count(i)===5)?'':'　◆ '+diamonds+'/25');
    $('worldName').textContent=worldName(w);
    $('total').textContent=starCount+' / 25';
    $('fill').style.width=starCount*4+'%';
    document.querySelector('.progressTrack i').hidden=w===worlds.length-1;
    $('access').textContent=route?.remaining?
      t.world+' '+(route.world+1)+' · '+t.plural(t.ui.need,route.remaining):
      w===4?t.star+' '+progress.total+' / 125':starCount>=gate?t.unlocked:t.unlock;
    title($('total').parentElement,t.star+' '+starCount+'/25');
    all('.tile').forEach((el,k)=>{
      const i=w*5+k, locked=!progress.open(i), count=progress.count(i);
      el.dataset.level=i;
      const done=progress.data.trials[i].done;
      el.classList.toggle('available',count===5&&!done);
      el.classList.toggle('mastered',done);
      el.classList.toggle('cleared',count>0);
      el.setAttribute('aria-pressed',String(i===selected));
      el.classList.toggle('locked',locked);
      el.innerHTML='<b>'+(k+1)+'</b>'+(locked?icon('lock'):'')+'<span class="rating">'+rating(count)+'</span>';
      title(el,t.level+' '+levels[i].id+' · '+(locked?t.ui.locked:'')+objective(i).goal+' · '+t.star+' '+count+'/5'+
        (done?t.ui.bonusDone:count===5?t.ui.bonusReady:''));
    });
    all('[data-theme]').forEach(el => el.setAttribute('aria-pressed',String(theme===el.dataset.theme)));
    const aim=objective(selected),unlocked=aim.diamond;
    const canChoose=progress.count(selected)===5;
    show('goalMode',canChoose);
    if(canChoose){
      $('goalMode').setAttribute('aria-label',t.ui.chooseGoal);
      title($('starMode'),t.ui.regular+' · '+objective(selected,0).map);
      title($('diamondMode'),objective(selected,5).goal);
      $('starMode').setAttribute('aria-pressed',String(!unlocked));
      $('diamondMode').setAttribute('aria-pressed',String(unlocked));
    }
    $('objective').textContent=aim.map;
    $('starGuide').textContent=canChoose?t.ui.rules:t.ui.earnStars;
    title($('target'),$('starGuide').textContent+' · '+t.goals+' · '+cfg.id+' · '+aim.goal);
    $('length').textContent=t.duration(cfg.duration);
    if(extra){
      $('play').disabled=false;
      $('play').innerHTML=icon('play')+'<span>'+t.play+'</span>';
      title($('play'),t.play+' · '+$(extra).textContent);return;
    }
    if(!continuous&&route){
      const action=t.ui.goLevel.replace('{n}',levels[route.to].id);
      if(!route.remaining)$('access').textContent=t.openAfter(levels[route.to].id);
      $('play').innerHTML=icon('next')+'<span>'+action+'</span>';
      title($('play'),action+' · '+$('access').textContent);
      return;
    }
    const action=!continuous&&unlocked&&!progress.data.trials[selected].done?t.ui.playDiamond:t.play;
    $('play').innerHTML=icon('play')+'<span>'+action+'</span>';
    title($('play'),action+' · '+(continuous?t.run:t.level+' '+cfg.id));
  }
  function select(i){
    selected=i;renderMenu();redraw();
  }
  function changeWorld(step){
    const w=(config().world+step+worlds.length)%worlds.length;
    select(progress.suggest(w));
    if(!retro()){
      motion.enter($('worldName'),step*10);
      motion.enter($('journey'),step*14,0,260);
    }
  }
  const ratingText=()=>t.ui.rating+'<br>'+t.ui.ratingLife;
  const errorRule=task=>task==='gold'?
    t.ui.goldErrors:
    t.ui.skullErrors;
  function violations(g){
    return t.ui.skullCount+g.bombHits+
      (g.precision?' · '+t.ui.regularHits+g.wrongHits:'');
  }
  function ratingDetails(g){
    const limit=Math.max(g.rating,g.initialStars)>=4?5:4,goal=g.config.goals[limit-1];
    const allowed=limit===5?0:3;
    // The survival check can zero the banked value. The score line still
    // describes what was actually scored before the last life was lost.
    const achieved=g.config.task==='survive'?g.score:g.value;
    const cell=(label,actual,need,ok)=>'<span class="'+(ok?'met':'short')+'">'+label+
      '<b>'+actual+(need?' / '+need:'')+(ok?' ✓':' ×')+'</b></span>';
    const final=g.config.task==='survive';
    const checks='<div class="ratingChecks"><strong>'+t.ui.forStars+limit+' ★'+'</strong>'+
      cell(t.ui.goal,Math.min(achieved,goal),goal,achieved>=goal)+
      cell(g.allowance?t.ui.starErrors:g.precision?t.ui.errors:t.ui.skulls,g.ratingErrors,allowed,g.ratingErrors<=allowed)+
      cell(final?t.ui.survive:t.lives,g.lives,0,g.lives>0)+'</div>';
    const status=g.rescued?t.ui.rescueLimit:
      g.overtime?t.ui.extraSeconds+g.keptStars+' → '+g.rating+' ★':
      g.allowance?t.ui.discount+g.mistakes+' → '+g.ratingErrors:'';
    return (g.rescued?'':checks)+(status?'<strong class="boostStatus">'+status+'</strong>':'')+
      (g.mistakes&&(g.precision||g.allowance||g.rescued)?'<small class="resultAccuracy">'+violations(g)+'</small>':'');
  }
  function targets(id,i){
    const element=$(id+'Card').querySelector('.targets');
    element.hidden=!!round?.zen;
    if(round?.winter&&id==='pause'){
      const g=round;
      element.textContent=(g.chapter===5?t.ui.now+g.streak+' / '+g.winter.goal+' · '+t.streakBest+' '+g.gathered:
        g.gathered+' / '+g.winter.goal)+' · '+t.duration(Math.ceil(g.time));return;
    }
    if(round?.daily&&id==='pause'){
      element.textContent=t.best+' · '+best(round.daily.day);return;
    }
    if(continuous||id==='result'){
      const g=round;
      const boxes=ids=>'<div class="runStats">'+ids.map(([key,value])=>'<span>'+key+'<b>'+value+'</b></span>').join('')+'</div>';
      const stats=id==='help'?null:g.campaign&&g.ratingRules?
        (g.challenge?[[t.lives,g.lives],[t.time,t.duration(Math.ceil(g.elapsed))],[t.ui.skulls,g.bombHits]]:null):
        g.winter?[[t.time,t.duration(t.decimal(g.elapsed))],
          [g.chapter===5?t.streakBest:t.ui.counted,g.gathered],[t.lives,g.lives]]:
        [continuous?[t.wave,g.wave]:[t.totalPops,g.counters.pops],[t.comboBest,g.counters.chain],[t.bestBurst,g.bestBurst]];
      element.innerHTML=id==='help'?'<div class="eventList">'+
        Flow.events.map((key,n)=>'<span><b>'+(n+1)*5+'</b> '+t.events[key]+'</span>').join('')+'</div>':
        (stats?boxes(stats):'')+
        (g?.campaign&&g.ratingRules&&!g.challenge?ratingDetails(g):'')+
        (!continuous&&!extra&&!g.challenge&&(!g.ratingRules||g.rating<3)&&nextThreshold(g)&&g.lives?
          '<progress max="'+nextThreshold(g)+'" value="'+g.value+'"></progress>':'');
      return;
    }
    if(id==='pause'){
      const g=round,c=g.challenge;
      const first=c?[extraLabel(c.kind),c.best]:g.manual?[t.streakBest,g.value]:[t.star,g.rating+' / 5'];
      const stats=[first,[t.time,t.duration(Math.ceil(g.time))],[t.lives,g.lives]];
      const task=g.config.task,goal=g.normalGoal?g.target:nextThreshold(g),done=c&&c.best>=c.goal;
      const current=c?'◆ '+extraLabel(c.kind)+' · '+(done?'✓ '+c.best:c.now)+' / '+c.goal:
        !g.ratingRules?t.ui.legacy:
        t.missions[task][0]+' · '+(g.manual?g.combo:g.value)+(goal?' / '+goal:' ✓');
      const note=!g.ratingRules?'':c?t.keep:
        errorRule(task)+'<br>'+(g.mistakes?violations(g)+' · '+t.ui.upTo+g.starLimit+' ★':finishLine(g));
      element.innerHTML='<div class="runStats">'+stats.map(([k,n])=>'<span>'+k+'<b>'+n+'</b></span>').join('')+
        '</div><div class="currentGoal">'+current+'</div><small>'+note+'</small>';
      return;
    }
    const aim=objective(i);
    if(aim.diamond){
      element.innerHTML='<h3>'+aim.goal+'</h3><p>'+aim.how+'</p><div class="ratingHelp">'+diamondNote(i)+'</div>'+
        '<small class="diamondHelp">'+t.ui.savedStars+
        (progress.data.trials[i].done?t.ui.earnedDiamond:'')+'</small>';
      return;
    }
    const bonus='<div class="ratingHelp">'+ratingHelp(i)+'</div><small class="diamondHelp">'+
      (progress.count(i)===5?t.ui.diamondReady:
        t.ui.diamondLocked)+'</small>';
    element.innerHTML='<h3>'+aim.goal+'</h3><p>'+aim.tip+'</p><div class="goals">'+
      levels[i].goals.map((goal,j)=>'<div><span>'+icon('star',progress.count(i)>j?'':'off')+'×'+(j+1)+'</span><b>'+goal+'</b></div>').join('')+'</div>'+
      '<small>'+t.best+' · '+progress.best(i)+'</small>'+bonus;
  }
  function diamondNote(i){
    const c=levels[i];
    if(c.task==='gold')return t.ui.goldRule;
    if(c.extra[0]==='clean')return t.ui.cleanRule+
      (c.cold?t.ui.armorRule:'');
    return t.ui.diamondRule;
  }
  function drawBallGuide(){
    all('[data-ball]').forEach(el=>Art.sample(el,el.dataset.ball,retro(),retro()?0:field.skin));
  }
  function offerLesson(id,task){
    const armor=task==='frozen';
    show(id,armor||task==='chain');
    $(id).textContent=armor?t.ui.tryArmor:
      t.ui.practice;
  }
  // A tiny, untimed example uses real hits and cascades in an isolated round.
  // It never replaces the live round, touches its RNG or writes any progress.
  function lesson(){
    const demo=new Round(selected,()=>{},()=>.34),armor=demo.config.task==='frozen';
    const types=armor?['frozen','pulse','frozen']:['normal','bomb','normal'];
    const box=$('lessonBalloons'),text=$('lessonText');
    const balloons=types.map((type,i)=>demo.ball(type,100+i*100,300));
    demo.balls=balloons.slice();
    $('lessonMode').textContent=t.ui.practiceMode;
    $('lessonTitle').textContent=armor?t.ui.breakArmor:t.ui.twoPops;
    text.textContent=armor?t.ui.armorLesson:
      t.ui.skipBomb;
    box.replaceChildren();
    if(!$('lesson').open)$('lesson').showModal();
    const buttons=balloons.map((b,i)=>{
      const el=document.createElement('button');
      el.innerHTML='<canvas aria-hidden="true"></canvas><span></span>';
      el.onclick=()=>{
        demo.input(b.x,b.y);
        const done=armor?demo.value===2:demo.combo===2||!!demo.bombHits;
        if(armor){
          text.textContent=b.type==='pulse'?
            t.ui.blastSuccess:
            demo.balls.includes(b)?t.ui.cracked:
            done?t.ui.wellDone:
            t.ui.firstArmor;
        }else text.textContent=demo.bombHits?
          t.ui.bombLesson:
          done?t.ui.streakSuccess:
          t.ui.onePop;
        paint(done);
        if(done)$('lessonReset').focus({preventScroll:true});
        else if(el.disabled)buttons.find((e,n)=>!e.disabled&&types[n]!=='bomb')?.focus({preventScroll:true});
      };
      box.append(el);
      return el;
    });
    function paint(done){
      buttons.forEach((el,i)=>{
        const b=balloons[i],hit=!demo.balls.includes(b),canvas=el.firstChild;
        el.disabled=done||hit;
        canvas.hidden=hit;
        const label=b.type==='frozen'?(b.shell?t.ui.shield:t.ui.again):
          b.type==='normal'?t.ui.balloon:t[b.type];
        el.lastChild.textContent=hit?(b.type==='bomb'?'×':'✓'):label;
        if(!hit)Art.sample(canvas,b.type,retro(),retro()?0:field.skin,0,.32,b.shell);
      });
    }
    paint(false);
    buttons[0].focus({preventScroll:true});
  }
  function guide(balls){
    show('helpBalls',balls);show('helpGoals',!balls);
    $('ballsTab').setAttribute('aria-pressed',String(balls));
    $('goalsTab').setAttribute('aria-pressed',String(!balls));
    $('helpBody').scrollTop=0;
    $('helpBody').setAttribute('aria-labelledby',balls?'ballsTab':'goalsTab');
    requestAnimationFrame(()=>{
      if(page==='help')$('helpBody').tabIndex=$('helpBody').scrollHeight>$('helpBody').clientHeight?0:-1;
    });
    if(balls&&page==='help')drawBallGuide();
  }
  function help(event){
    helpOrigin=event.currentTarget.id;
    $('goalsTab').textContent=continuous?t.ui.waves:t.level+' '+config().id;
    $('ballsTab').textContent=t.ui.balloons;
    $('method').textContent=continuous?t.runIntro:t.tapHelp;
    const task=config().task,starsOnly=!continuous&&task==='gold',aim=objective(selected);
    offerLesson('tryHelp',!continuous&&!aim.diamond&&task);
    if(!continuous)$('method').textContent=aim.tip;
    $('feature').textContent=continuous?t.runHelp:aim.diamond?diamondNote(selected):errorRule(task)+' '+safeActions(task);
    $('tip').textContent=continuous?t.runTip:aim.diamond?t.ui.noBoosts:t.tip;
    const labels={normal:'+10',gold:'+50',ice:'+20 · '+t.effects.ice,
      frozen:'+25 · '+t.effects.frozen,neon:'+30',bomb:t.minus,
      bolt:'+50 · '+t.effects.bolt,heart:'+20 · '+t.effects.heart,vortex:'+20 · '+t.effects.vortex,rocket:'+30 · '+t.effects.rocket,rainbow:'+30 · '+t.effects.rainbow,pulse:'+30 · '+t.effects.pulse};
    const points=continuous||(aim.diamond?config().extra[0]==='points':['score','survive'].includes(task));
    if(!points){
      for(const type of Object.keys(labels)){
        if(type==='bomb')continue;
        labels[type]=t.effects[type]||'';
      }
      if(!aim.diamond&&task==='neon')labels.neon=t.ui.diamondInside;
    }
    if(!continuous&&!aim.diamond)labels.bomb=t.ui.penalty;
    if(starsOnly){
      labels.normal=aim.diamond?t.ui.reset:t.ui.error;
      labels.gold='+1';
    }
    $('types').innerHTML=Object.entries(labels).filter(([type])=>!starsOnly||['gold','bomb','normal'].includes(type)).map(([type,label])=>
      '<div><canvas aria-hidden="true" data-ball="'+type+'"></canvas><b>'+t[type]+
      '</b><small>'+label+'</small></div>').join('');
    targets('help',selected);
    guide(helpOrigin==='help');
    screen('help');
  }

  function extraLabel(kind){
    if(kind==='clean')return t.missions.chain[0];
    if(kind==='pops')return t.ui.balloons;
    return t.missions.score[0];
  }
  function safeActions(task){
    const safe=t.ui.safe;
    if(task==='chain')return safe+t.ui.restartStreak;
    if(task==='survive')return safe+t.ui.resetMulti;
    return safe;
  }
  function ratingHelp(i){
    const {task}=levels[i];
    return '<b>'+ratingText()+'</b>'+errorRule(task)+' '+safeActions(task)+
      '<br>'+(task==='survive'?t.ui.stayAlive:
        t.ui.finishRule);
  }
  function nextThreshold(g){
    let index=g.earned;
    if(g.ratingRules){
      if(index>=g.starLimit)return;
      // Aim for the next new star while it is still within reach.
      const saved=progress.count(g.level);
      if(saved<g.starLimit)index=Math.max(index,saved);
    }
    return g.config.goals?.[index];
  }
  function recordGap(value,best){
    if(value>best)return t.record;
    if(value===best)return t.ui.match;
    return t.near+' · '+(best-value);
  }
  function finishLine(g){
    if(g.overtime)return t.ui.keptTime+g.keptStars+' ★';
    if(g.manual&&g.combo<g.value)return t.streakBest+' '+g.value;
    if(g.config.task==='survive'&&g.value>=g.target){
      const best=progress.best(g.level);
      if(!best)return t.ui.record;
      // The final's score only becomes a record if the player survives.
      return g.score>best?t.ui.ahead:recordGap(g.score,best);
    }
    const k=Math.min(g.earned,g.starLimit);
    if(k>=g.starLimit)return g.starLimit===5?t.ui.reached:
      t.ui.toFinish+Math.max(0,g.target-g.value);
    return t.ui.toStar+(k+1)+' ★ · '+(g.config.goals[k]-(g.manual?g.combo:g.value));
  }
  function accuracy(g){
    const cap=g.starLimit;
    $('errors').textContent=g.rescued?t.ui.rescued:
      g.mistakes?(g.precision?t.ui.errorCount:t.ui.skullCount)+g.mistakes+t.ui.cap+cap+' ★':
      g.precision?t.ui.wrongHit:t.ui.skullHit;
    $('errors').classList.toggle('warn',g.mistakes>0);
    $('closing').textContent=finishLine(g);
  }
  function showDiamond(g){
    const c=g.challenge,done=c.best>=c.goal,bar=$('questBar'),clean=c.kind==='clean';
    $('number').textContent=g.config.id;
    const label=clean?t.missions.chain[0]:c.kind==='points'?t.missions.score[0]:t.ui.balloons;
    const actual=done?c.best:c.now;
    $('mission').textContent='◆ '+label+' '+actual+' / '+c.goal;
    $('points').textContent='';
    $('earned').textContent=done?'✓':'';
    title($('earned'),done?t.keep:extraLabel(c.kind));
    $('earned').classList.remove('danger');
    $('quest').classList.add('bonus');
    bar.max=c.goal;bar.value=actual;bar.setAttribute('aria-label',extraLabel(c.kind));show('questBar',!done);
    $('questText').textContent=done?t.ui.diamondMet:
      clean?(g.precision?t.ui.onlyStars:
        t.ui.step):
      c.kind==='points'?t.ui.points:
      g.config.task==='gust'?t.ui.calm:
        t.ui.everyPop;
    $('errors').classList.remove('warn');
    $('errors').textContent=clean?t.streakBest+' '+c.best:t.ui.savedStars;
    $('closing').textContent=done?t.ui.reached+' ✓':t.keep;
  }
  function showMission(g,cracked){
    const c=g.challenge,bar=$('questBar'),task=g.config.task;
    let line;
    const final=task==='survive', reached=c&&c.best>=c.goal;
    show('questBar',g.normalGoal||!!c&&!reached);
    $('quest').classList.toggle('bonus',!!c);
    $('quest').classList.toggle('counting',!!(g.normalGoal&&(task==='slowPop'&&g.slow||task==='gust'&&g.wind)));
    if(g.normalGoal){
      bar.max=g.target;bar.value=g.manual?g.combo:g.value;
      bar.setAttribute('aria-label',t.missions[task][0]);
    }
    if(c){
      line='◆ '+extraLabel(c.kind)+' · '+c.now+' / '+c.goal;
      bar.max=c.goal;bar.value=c.now;bar.setAttribute('aria-label',extraLabel(c.kind));
    }else if(!g.missionRules)line=t.ui.savedRound;
    else if(final)line=g.value>=g.target?t.ui.surviveNow:
      t.ui.stay;
    else if(task==='gust')line=g.wind?t.ui.wind:t.ui.waitWind;
    else if(task==='slowPop')line=g.slow?
      '❄ '+t.duration(examples.slowTime(g.slow,t))+t.ui.popCounts:
      t.ui.slow;
    else if(task==='bonus')line=t.ui.both;
    else if(g.manual)line=g.combo===0&&(g.emptyHits||g.bombHits)?
      t.ui.bestKept:
      t.ui.step;
    else if(g.precision)line=t.ui.tapStar;
    else if(task==='frozen')line=cracked?
      t.ui.crack:
      t.ui.doubleTap;
    else if(task==='pops')line=t.ui.everyPop;
    else if(task==='neon')line=t.ui.lookDiamond;
    else if(task==='ice')line=t.ui.onlySnow;
    else line=t.ui.multi;
    $('questText').textContent=line;
  }

  function winterMission(g,slowText,cracked){
    const i=g.chapter,bar=$('questBar'),slow=i===6&&g.slow>0;
    let line=t.winter[i].tip;
    if(i===1&&cracked)line=t.ui.crack;
    if(slow)line='❄ '+t.duration(slowText)+t.ui.popCounts;
    if(i===5&&g.streak<g.gathered)line=t.streakBest+' · '+g.gathered;
    if(g.emptyCasts>=3)line=t.ui.waitGroup;
    $('questText').textContent=line;
    $('quest').classList.remove('bonus');
    $('quest').classList.toggle('counting',slow);
    show('questBar',true);
    bar.max=slow?3.5:g.winter.goal;
    bar.value=slow?g.slow:g.actionCount;
    bar.setAttribute('aria-label',slow?t.slow:t.winter[g.chapter].name);
  }
  function hud(){
    if(round.zen)return;
    const {score,combo,lives,time,slow,wind,value,rating:earned,config:cfg}=round;
    const sec=Math.ceil(time),slowText=examples.slowTime(slow,t),nextGoal=round.normalGoal?round.target:round.campaign?nextThreshold(round):undefined;
    const g=round, wave=g.wave;
    const elapsed=g.elapsed;
    const close=g.recordTarget-score;
    const event=wave?g.special:'';
    const announce=wave&&elapsed<1.6?(event?t.events[event]:t.wave+' '+wave+' · '+worldName(cfg.world)):'';
    const age=g.clock-g.stageAt;
    const milestone=!g.campaign&&g.scoreTask&&g.stage>=3&&age>=0&&age<1?t.stages[g.stage]+' · '+Round.thresholds[g.stage-1]:'';
    const banner=wave&&g.clock-g.recordAt<2?t.record:
      announce||(g.finale&&sec===9?t.finale:milestone);
    if($('combo').hidden===g.scoreTask)show('combo',g.scoreTask);
    if(g.scoreTask)BalloonPop.Combo.badge($('combo'),g,t);
    else if($('combo').textContent)$('combo').textContent='';
    BalloonPop.Streak.show($('streakFx'),g,retro(),t.salutes);
    const near=wave&&g.recordTarget&&close===0?t.equal:
      wave&&close>0&&close<=500?t.near+' · '+close:'';
    const eventLabel=event?t.events[event]+' · '+t.duration(Math.ceil(Flow.bonusTime-elapsed)):'';
    const dailyMet=g.daily&&score>=g.daily.goal;
    const notice=g.clock-g.lifeAt<1.25?(g.lastLoss==='rescue'?t.ui.rescued:t.minus):
      dailyMet?(slow>0?t.ui.newRecord:t.ui.recordNow):
      eventLabel&&near?(Math.floor(elapsed/2)%2?eventLabel:near):eventLabel||near;
    const intro=!!wave&&elapsed<1.5&&score===0&&wave===1;
    const cracked=(cfg.task==='frozen'||g.chapter===1)&&g.balls.some(b=>b.type==='frozen'&&!b.shell);
    const key=[g.streak,g.emptyCasts,wave,value,score,combo,lives,sec,slowText,wind,g.misses,notice,banner,intro,g.challenge?.now,g.mastered,g.mistakes,g.emptyHits,cracked,g.closingHits,earned].join('.');
    if(key===lastHud)return;
    lastHud=key;
    $('rewardFx')._layout=null;
    $('arena').classList.toggle('runningWaves',!!wave);
    $('stats').classList.toggle('sideQuest',!!(g.daily||g.winter));
    if(g.winter){
      winterMission(g,slowText,cracked);
      $('number').textContent=t.winter[g.chapter].name;
      $('mission').textContent=(g.chapter===0?'★ ':'')+(g.chapter===5?g.streak:g.gathered)+' / '+g.winter.goal;
      $('points').textContent='';
      $('earned').textContent=t.ui.stage+(g.chapter+1);
      $('earned').classList.remove('danger');
      title($('earned'),winterTitle()+' · '+t.winter[g.chapter].hint);
    }else if(g.daily){
      $('number').textContent=t.daily[g.daily.kind][0];
      const chasing=dailyMet&&g.recordTarget>0;
      $('mission').textContent=chasing?'✓ '+score:score+' / '+g.daily.goal;
      $('points').textContent='';
      $('earned').textContent=chasing?recordGap(score,g.recordTarget):dailyMet?'✓':'';
      $('earned').classList.remove('danger');
      title($('earned'),t.best+' '+g.recordTarget);
    }else if(wave){
      $('number').textContent=t.wave+' '+wave;
      $('mission').textContent=t.score+' '+score;
      $('points').textContent='';
      $('earned').textContent=t.escaped+' '+g.misses+'/5';
      $('earned').classList.toggle('danger',g.misses===4);
      title($('earned'),t.penalty);
    }else if(g.challenge&&g.ratingRules){
      $('quest').classList.remove('counting');
      showDiamond(g);
    }else{
    $('earned').classList.remove('danger');
    $('number').textContent=cfg.id;
    showMission(g,cracked);
    if(g.ratingRules)accuracy(g);
    const label=!g.missionRules&&cfg.task==='gold'?t.gold:t.missions[cfg.task][0];
    $('mission').textContent=label+' '+(g.manual?g.combo:value)+(nextGoal?' / '+nextGoal:'');
    $('points').textContent='';
    if($('earned')._count!==earned||!$('earned').childElementCount){
      $('earned').innerHTML=rating(earned);$('earned')._count=earned;
    }
    title($('earned'),t.star+' '+earned+'/5');
    }
    if($('hearts')._lives!==lives){
      $('hearts')._lives=lives;
      $('hearts').innerHTML=Array.from({length:Math.max(3,lives)},(_,n)=>icon('heart',n<lives?'':'off')).join('');
    }
    title($('hearts'),t.lives+' '+lives);
    $('arena').classList.toggle('fever',round.fever);
    $('arena').classList.toggle('finale',round.finale);
    show('rush',!!banner);
    $('rush').textContent=banner;
    $('rush').classList.toggle('comboStage',!!milestone&&banner===milestone);
    $('rush').classList.toggle('record',g.newBest&&g.clock-g.recordAt<2);
    show('notice',!!notice&&!banner&&!intro);
    show('sceneName',!!wave&&!banner&&!slow&&$('notice').hidden);
    $('sceneName').classList.toggle('intro',intro);
    $('sceneName').textContent=wave?(intro?t.details[g.special]||t.penalty:worldName(cfg.world)):'';
    $('notice').textContent=notice;
    $('notice').classList.toggle('warning',g.clock-g.lifeAt<1.25);
    $('gust').textContent=wind?(wind>0?'→→':'←←'):'';
    $('timer').textContent=t.duration(sec);
    $('time').classList.toggle('urgent',round.finale);
    $('meter').firstElementChild.style.transform='scaleX('+sec/(g.overtime||cfg.duration)+')';
    show('slow',slow>0&&g.chapter!==6&&!(g.normalGoal&&cfg.task==='slowPop'));
    if(slow>0)$('slow').textContent=t.slow+' · '+t.duration(slowText);
  }

  let openBoosts;
  const boostName=kind=>kind==='heart'?t.ui.spareHeart:
    kind==='time'?t.ui.timeBoost:
    kind==='errors'?t.ui.errorBoost:t.ui.boosts;
  const refilled=()=>round?.campaign&&round.settled&&progress.untilRefill===5;
  function boostChips(){
    // The menu is an inventory shortcut only. The result button can affect
    // this finished attempt only and never reserves anything for a replay.
    show('pickBoost',page==='menu'&&!extra&&!continuous);
    const el=$('resultBoost'),award=page==='result'&&progress.boostOffer(round);
    el.hidden=!award;
    if(!award){
      el.replaceChildren();
      el.removeAttribute('title');
      el.removeAttribute('aria-label');
      return;
    }
    const caption=boostName('errors')+' · '+round.rating+' → '+award+' ★';
    el.innerHTML=icon('star')+'<span>'+caption+'</span>';
    title(el,t.ui.improve+' · '+caption);
  }
  $('pickBoost').onclick=()=>openBoosts({shop:true});
  $('resultBoost').onclick=()=>{if(page==='result')openBoosts({result:round});};
  // No round, RNG, timer, debit or checkpoint until the single confirmation.
  const brief=$('brief');
  let stopExample;
  function showBrief(info,{goal,how,scene,goals},startRound){
    if(brief.open)return;
    $('briefInfo').textContent=info;
    $('briefGoal').textContent=goal;
    $('briefHow').textContent=how;
    const ladder=$('goalLadder');
    ladder.hidden=!goals;
    ladder.innerHTML=goals?
      goals.map((target,i)=>'<span><b>'+(i+1)+' ★</b>'+target+'</span>').join('')+
      '<small><strong>'+errorRule(scene)+'</strong>'+ratingText()+'</small>':'';
    $('continue').textContent=t.ui.continue;
    $('continue').onclick=()=>{
      if(!brief.open||locks.size)return;
      brief.close();
      stopExample?.();
      startRound();
    };
    $('briefBody').scrollTop=0;
    brief.showModal();
    refreshBriefScroll();
    stopExample=examples.example($('example'),scene,retro(),retro()?0:progress.choice('material'),t,winterScene());
  }
  brief.addEventListener('close',()=>{
    if(!brief.open){
      stopExample?.();stopExample=null;$('continue').onclick=null;
      if(winterFocus!=null&&!$('holidayPanel').open)focusWinter(null);
    }
  });
  function start(i,confirmed=false) {
    if(!continuous&&!progress.open(i))return home();
    if(!continuous&&!confirmed){
      const cfg=levels[i];
      const finish=cfg.task==='survive'||diamondMode(i)?
        t.ui.surviveTimer:t.ui.targetFinish;
      const info=t.level+' '+cfg.id+' · '+t.duration(cfg.duration)+' · '+finish;
      return showBrief(info,objective(i),()=>start(i,true));
    }
    selected=i;
    equip();
    const wave=1;
    round=continuous?Round.endless(effect,progress.data.bestRun,Math.random,wave):new Round(i,effect);
    if(!continuous)round.startChallenge(progress.count(i),diamondMode(i));
    lastHud='';
    music.reset();
    screen('game');
    round.spawn();
    field.draw(round,retro());
    audio.unlock();
    checkpoint();
  }
  function showPause(){
    if(round.winter&&round.won)return end();
    const cfg=round.config;
    offerLesson('tryPause',round.campaign&&round.missionRules&&!round.challenge&&cfg.task);
    $('pausedLevel').textContent=worldName(cfg.world)+' · '+(continuous?t.wave+' '+round.wave:cfg.id);
    $('pauseTip').textContent=continuous?(t.details[round.special]||t.penalty)+' '+t.best+' · '+
      Math.max(progress.data.bestRun,round.score):round.campaign&&round.missionRules?
        objective(round.level,round.challenge&&round.ratingRules?5:0).tip:t.tapHelp;
    if(round.winter){
      $('pausedLevel').textContent=t.groups[Math.floor(round.chapter/3)]+' · '+t.winter[round.chapter].name;
      $('pauseTip').textContent=t.winter[round.chapter].hint;
    }else if(extra){
      $('pausedLevel').textContent=round.zen?t.zen:t.daily[round.daily.kind][0];
      $('pauseTip').textContent=round.zen?zenName():t.daily[round.daily.kind][1]+' '+t.score+' · '+round.score+' / '+round.daily.goal;
    }
    show('restart',!round.zen);
    $('restart').querySelector('span').textContent=t.ui.restart;
    targets('pause',selected);
    screen('pause');
  }
  function pause() {
    if(page!=='game'||round.waiting)return;
    checkpoint();
    showPause();
  }
  function resume() {
    if (page!=='pause') return;
    screen('game');
    audio.unlock();
  }
  function exitPause(restart){
    if(page!=='pause'||locks.size)return;
    if(round.zen||(!round.score&&!round.bombHits&&!round.emptyHits&&!round.wrongHits&&round.clock<5))return finishExit(restart);
    const dialog=$('abandon');
    $('abandonTitle').textContent=restart?t.ui.restartAsk:t.ui.exitAsk;
    $('abandonNote').textContent=round.wave?
      t.ui.endRun:
      t.ui.endAttempt;
    $('cancelAbandon').textContent=t.ui.cancel;
    $('confirmAbandon').textContent=restart?t.ui.restart:t.home;
    $('confirmAbandon').onclick=()=>{dialog.close();finishExit(restart);};
    dialog.showModal();
  }
  function finishExit(restart){
    if(!restart)return home();
    if(round.wave){progress.rememberRun(round.score);progress.collect(round);}
    if(round.winter)startWinter(round.chapter);
    else if(round.daily)startExtra(round.daily.day);
    else start(selected);
  }
  function home() {
    winterFocus=null;
    if(round?.winter)progress.store(null,'.winterRound');
    if(round?.wave){progress.rememberRun(round.score);progress.collect(round);}
    if(!extra)progress.store(null,'.round');
    if(previousMode){
      ({extra,continuous}=previousMode);
      previousMode=null;
    }
    round=null;
    style();
    screen('menu');
  }
  let campaignSummary;
  function end() {
    if(page!=='game')return;
    if(round.waiting){
      sync();checkpoint();hud();field.draw(round,retro());
      openBoosts(round.canRevive?{rescue:round}:{time:round});
      return;
    }
    finishRound();
  }
  function finishRound(){
    if (page!=='game') return;
    prizeOffer=null;
    $('back').className='secondary';
    $('back').textContent=t.home;
    $('resultCard').classList.toggle('winterResult',!!round.winter);
    show('retry',true);show('back',true);
    for(const id of ['winterNext','treeCard','seasonReward','diamondResult','tryResult'])show(id,false);
    if(round.winter)return finishWinter();
    if(round.daily)return finishDaily();
    $('retry').querySelector('span').textContent=t.retry;
    show('worldRoute',false);show('rewards',true);
    if(round.campaign)progress.settleBoost(round);
    const {level,value,rating:count,config:cfg}=round;
    const previous=album(),total=progress.total;
    show('resultStars',!continuous);
    if(continuous){
      const won=round.score>round.recordTarget;
      progress.rememberRun(round.score);
      progress.store(null,'.round');
      $('resultLevel').textContent=t.run+' · '+worldName(cfg.world);
      $('resultTitle').textContent=won?(round.recordTarget?t.record:t.firstRecord):t.endRun;
      $('resultScore').textContent=t.score+' '+round.score;
      $('summary').textContent=t.personal+' · '+progress.data.bestRun+' · '+(round.lastLoss==='escape'?t.penalty:t.ui.hitSkull);
      progress.collect(round);
      const badge=rewards(previous,total);
      targets('result',0);
      show('next',false);
      $('retry').className='primary';
      hud();screen('result');
      celebrate({badge,record:won});
      return;
    }
    const w=cfg.world,wasOpen=progress.worldOpen(w+1);
    const previousStars=progress.count(level),unlocked=previousStars===5,hadDiamond=progress.data.trials[level].done;
    const record=progress.finish(level,value,round.mastered,round.missionRules,count,!round.ratingRules);
    progress.collect(round);
    campaignSummary={previous,total,wasOpen,previousStars,unlocked,hadDiamond,record};
    showCampaignResult();
  }
  // Repaint from the original pre-round milestones after a late upgrade.
  // Never finish the round twice or increment its refill counter twice.
  function showCampaignResult(){
    const {previous,total,wasOpen,previousStars,unlocked,hadDiamond,record}=campaignSummary;
    const {level,lives,value,rating:count,config:cfg}=round,w=cfg.world;
    show('worldRoute',false);
    const newWorld=!wasOpen&&progress.worldOpen(w+1);
    // The last missing level may be in an earlier world.
    const completed=!previousStars&&count>0&&levels.every((_,i)=>progress.count(i)>0);
    const last=level===levels.length-1;
    const canNext=count>0 && !completed && !last && progress.open(level+1);
    $('resultLevel').textContent=worldName(w)+' · '+cfg.id;
    $('resultTitle').textContent=!count?(lives?t.out:t.lost):completed?t.finish:
      !lives?t.ui.goalMet:newWorld?t.unlocked:count===5?t.perfect:t.won;
    $('resultStars').innerHTML=rating(count);
    title($('resultStars'),t.star+' '+count+'/5');
    const final=cfg.task==='survive';
    const metric=cfg.task==='slowPop'?t.ui.slowed:round.precision?t.ui.starBalloons:round.manual?t.streakBest:
      cfg.task==='gold'?t.gold:t.missions[cfg.task][0];
    $('resultScore').textContent=final||cfg.task==='score'?t.score+' '+round.score:
      metric+' · '+(round.normalGoal?Math.min(value,round.target)+' / '+round.target:value);
    const personalBest=round.missionRules?progress.best(level):progress.records[level];
    const summary=round.goalMet?[t.ui.finished+t.duration(t.decimal(round.elapsed))]:record?[t.record]:personalBest?[t.best+' '+personalBest]:[];
    const c=round.challenge;
    let diamond='';
    if(round.mastered)diamond=hadDiamond?t.ui.challengeDone:t.ui.earned;
    else if(c)diamond='◆ '+extraLabel(c.kind)+' · '+c.best+' / '+c.goal+
      (c.best>=c.goal&&!lives?t.ui.surviveEnd:'');
    else if(!unlocked&&count===5){
      const [kind,goal]=cfg.extra;
      const task=extraLabel(kind)+' · '+goal;
      diamond=t.ui.newChallenge+' · '+task;
    }
    show('diamondResult',!!diamond);
    $('diamondResult').textContent=diamond;
    $('diamondResult').dataset.fresh=String((!unlocked&&count===5)||(round.mastered&&!hadDiamond));
    if(final&&!lives)summary.push(t.ui.finalRule);
    else if(!lives&&count){
      summary.unshift(t.ui.kept+count+' ★');
      if(round.ratingRules&&count===3)summary.push(t.ui.lifeRule);
    }
    else if(!count)summary.unshift(t.need+' · '+(cfg.goals[0]-value));
    else if(count<5&&(!round.ratingRules||count<3))summary.push(t.more+' · '+(cfg.goals[count]-value));
    else if(!round.rescued&&count<5&&round.earned===count)summary.push(t.ui.toStar+(count+1)+' ★ · '+(cfg.goals[count]-value));
    else if(!round.rescued&&count<round.earned&&round.ratingErrors){
      const why=round.precision&&round.wrongHits?
        (round.bombHits?t.ui.bothErrors:t.ui.regularHit):
        t.ui.skull;
      summary.push(why+' · '+t.ui.max+round.starLimit+' ★');
    }
    const gap=cfg.slot===4&&!last&&!progress.worldOpen(w+1)?gate-progress.worldStars(w):0;
    if(gap)summary.push(t.plural(t.ui.gap,gap));
    $('summary').textContent=summary.join(' · ');
    if(c&&round.ratingRules){
      // A ◆ run has its own success condition even when this attempt earns
      // zero ordinary stars. The five stored stars are never at risk.
      $('resultTitle').textContent=round.mastered?
        (hadDiamond?t.ui.mastered:t.ui.diamond):
        t.ui.incomplete;
      $('diamondResult').textContent='◆ '+extraLabel(c.kind)+' · '+c.best+' / '+c.goal;
      show('resultStars',false);
      $('resultScore').textContent=round.mastered?'':
        !lives?t.ui.surviveToEnd:
        t.plural(t.ui.short[c.kind],c.goal-c.best);
      $('summary').textContent=t.ui.savedStars+
        (hadDiamond&&!round.mastered?t.ui.alsoDiamond:'');
      title($('resultStars'),$('summary').textContent);
    }
    const badge=rewards(previous,total);
    if(!c&&diamond)show('diamondResult',false);
    targets('result',level);
    offerLesson('tryResult',!c&&count<5&&round.missionRules&&cfg.task);
    show('next',canNext);
    if(canNext)$('next').querySelector('span').textContent=(cfg.slot===4&&newWorld?t.nextWorld:t.level)+' '+levels[level+1].id;
    const twoRoutes=canNext&&cfg.slot===3&&w<4&&progress.worldOpen(w+1);
    $('next').classList.toggle('twoRoutes',twoRoutes);
    if(twoRoutes){
      const names=t.ui.finishWorld;
      $('next').querySelector('span').textContent=levels[level+1].id+' · '+names[w];
    }
    if(completed){
      $('back').className='primary';
      $('back').textContent=retro()?t.home:t.ui.map;
    }else if((newWorld&&cfg.slot!==4)||twoRoutes){
      $('worldRoute').textContent=t.nextWorld+' · '+worldName(w+1);
      show('worldRoute',true);
    }else if(gap&&count){
      $('worldRoute').textContent=t.ui.improveLevel+levels[progress.suggest(w)].id;
      show('worldRoute',true);
    }
    $('retry').className=canNext||completed?'secondary':'primary';
    $('retry').querySelector('span').textContent=!unlocked&&progress.count(level)===5&&!hadDiamond&&!round.mastered?
      t.ui.playDiamond:t.retry;
    hud();
    screen('result');
    if(!c||!round.ratingRules||round.mastered)celebrate({world:newWorld,badge,stars:round.mastered?5:count});
  }
  let idleFeedback;
  function playFeedback(kind,count){
    if(!kind||!audio.feedbackVolume||progress.data.muted||locks.size||document.hidden)return;
    if(audio.silent)audio.tapUntil=audio.prizeUntil=0;
    audio.silence(false);audio.unlock();
    const sounded=audio.feedback(kind,retro(),count);
    if(!sounded&&idleFeedback)return;
    clearTimeout(idleFeedback);
    idleFeedback=setTimeout(()=>{
      idleFeedback=null;
      if(!playing&&!$('soundPanel').open)audio.silence(true);
    },kind==='tap'?180:810);
  }
  function celebrate(result){
    playFeedback(Sound.reward(result),result.stars);
  }
  document.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button||button.disabled||playing||button.closest('#soundPanel')||
       button.matches('#mute,#music,#pause,#soundOpen,[aria-disabled=true],.locked'))return;
    playFeedback('tap');
  });
  function again(i) {
    if(page!=='result'||locks.size||(!continuous&&!progress.open(i)))return;
    start(i);
  }
  // Переход меняет только пейзаж. Таймер, шары и комбо идут непрерывно.
  let lastHudAt=-Infinity;
  function updateWorld(){
    if(lastWorld!==round.config.world){
      lastWorld=round.config.world;
      document.body.classList.toggle('dark',round.config.night);
      changeScene();
    }
    if(round.wave%3===0&&round.time<8)prepareScene();
  }
  function tick(now) {
    if (!playing) return;
    const previousDetail=field.detail;
    const detail=graphics.observe(now-last);
    field.quality(round,detail);
    if(scenery.detail!==detail){
      scenery.quality(detail);
      if(detail===2)releaseRewards();
      scenery.run(true);
    }
    const animateStrings=detail!==2&&!retro()&&!Art.reduced;
    const before=round.wave;
    let dt=Math.min(.25, Math.max(0,(now-last)/1000));
    last=now;
    // Мелкие шаги сохраняют плавность порывов ветра и ускорения.
    if(round.daily){
      dailyClock+=dt;
      while(dailyClock>=1/120&&!round.ended){round.step(1/120,animateStrings);dailyClock-=1/120;}
      dt=0;
    }
    while (dt>0 && !round.ended) {
      const step=Math.min(1/120,dt);
      round.step(step,animateStrings);
      dt-=step;
    }
    if (round.ended) return end();
    if(before!==round.wave){
      progress.rememberRun(round.score);
      effect('wave',0);
      checkpoint();
    }else if((!extra||round.winter)&&Math.ceil(round.time)!==lastSavedSecond)checkpoint();
    if(round.wave)updateWorld();
    if(!winterScene()||!winterMusic)music.update(round,retro(),progress.data.music);
    air.update(winterScene()?3:round.config.world,progress.data.music,retro());
    scenery.wind=round.wind;
    scenery.busy=round.bursts.length>=12||round.waves.length>=12;
    if(!graphics.paintDue(now,previousDetail!==detail||before!==round.wave)){
      frame=requestAnimationFrame(tick);
      return;
    }
    field.draw(round,retro());
    if(before!==round.wave||now-lastHudAt>=32){hud();lastHudAt=now;}
    if(detail===2)$('rewardFx').hidden=true;
    else if(!round.zen&&!retro())BalloonPop.Special.rewards($('rewardFx'),pad,round,false,
      $('hearts').children[round.lives-1]||$('hearts'),$('points').textContent?$('points'):$('mission'));
    frame=requestAnimationFrame(tick);
  }

  const languageKey='balloonPop.beta.language';
  function applyLanguage(copy){
    t=copy;
    field.cascade=t.cascade;
    document.documentElement.lang=t.lang==='zh'||t.lang==='pt'?t.locale:t.lang;
    document.title=t.ui.title;
    $('brand').setAttribute('aria-label',document.title);
    all('[data-title]').forEach(el=>title(el,t[el.dataset.title]));
    all('[data-text]').forEach(el=>{el.textContent=t[el.dataset.text];});
    $('lite').setAttribute('aria-label',t.lightGraphics);
    $('lite').setAttribute('aria-description',t.lightHint);
    title($('field'),t.live);
    title($('languageOpen'),t.chooseLanguage+' · '+t.name);
    $('languageCode').textContent=t.lang.toUpperCase();
    $('pickBoost').innerHTML=icon('heart')+'<span>'+boostName('')+'</span>';
    title($('pickBoost'),t.ui.stock);
    if($('storageNote').dataset.key)notifyStorage($('storageNote').dataset.key);
  }
  // A swipe and an explicit, keyboard-accessible control use the same pane.
  function scrollControl(id,down,up){
    const button=$(id+'Scroll'),pane=$(id+'Body');
    function update(){
      const remaining=pane.scrollHeight-pane.clientHeight;
      const atEnd=pane.scrollTop>=remaining-2;
      button.hidden=remaining<=2;
      pane.classList.toggle('moreBelow',!button.hidden&&!atEnd);
      pane.classList.toggle('moreAbove',!button.hidden&&atEnd);
      button.classList.toggle('up',atEnd);
      title(button,t[atEnd?up:down]);
    }
    button.onclick=()=>{
      pane.scrollTop=button.classList.contains('up')?0:pane.scrollHeight;
      update();
    };
    pane.addEventListener('scroll',update,{passive:true});
    // Showing a button may resize the pane. Defer that write past the observer cycle.
    const observer=new ResizeObserver(()=>requestAnimationFrame(update));
    observer.observe(pane);
    for(const child of pane.children)observer.observe(child);
    return update;
  }
  let languageRequest=0;
  function languagePicker(){
    const panel=$('languagePanel');
    panel.onclose=()=>{languageRequest++};
    const grid=$('languageList');
    grid.replaceChildren();
    for(const [code,[name,tag]] of Object.entries(language.choices)){
      const button=document.createElement('button');
      button.type='button';
      button.lang=tag;
      button.textContent=name;
      button.setAttribute('aria-pressed',String(t.lang===code));
      button.onclick=async()=>{
        const id=++languageRequest;
        let copy;
        button.setAttribute('aria-busy','true');
        try{copy=await language.load(code);}
        catch{
          if(panel.open&&id===languageRequest)button.textContent=name+' · '+t.ui.unavailable+' · '+t.retry;
          return;
        }finally{button.removeAttribute('aria-busy');}
        if(!panel.open||id!==languageRequest)return;
        try{platform.storage?.setItem(languageKey,code);}catch{}
        // Preserve other query options and update explicit share links on reload.
        const url=new URL(location.href);
        if(url.searchParams.has('lang')){
          url.searchParams.set('lang',code);
          try{history.replaceState(history.state,'',url);}catch{}
        }
        applyLanguage(copy);
        refreshMenuScroll();
        renderMenu();
        muteIcon();
        $('languagePanel').close();
        redraw();
      };
      grid.append(button);
    }
    $('languagePanel').showModal();
    grid.querySelector('[aria-pressed="true"]').focus({preventScroll:true});
  }
  await platform.init();
  let preferred;
  try{preferred=platform.storage?.getItem(languageKey);}catch{}
  all('[data-icon]').forEach(el=>{el.innerHTML=icon(el.dataset.icon);});
  const requested=[new URLSearchParams(location.search).get('lang'),preferred,
    platform.lang,...(navigator.languages||[]),navigator.language].map(language.supported).find(Boolean)||'en';
  try{applyLanguage(await language.load(requested));}
  catch(error){
    if(requested==='en')throw error;
    applyLanguage(await language.load('en'));
  }
  const refreshMenuScroll=scrollControl('menu','showSettings','backModes');
  const refreshPauseScroll=scrollControl('pause','showDetails','backTop');
  const refreshBriefScroll=scrollControl('brief','showDetails','backTop');
  $('languageOpen').onclick=languagePicker;
  $('languageClose').onclick=()=>$('languagePanel').close();
  progress = new Progress(platform, notifyStorage);
  await progress.init();
  const setGraphics=light=>{
    graphics.prefer(light);
    $('lite').setAttribute('aria-checked',String(graphics.forced));
  };
  setGraphics(progress.load('.lite')===true);
  $('lite').onclick=()=>{
    setGraphics(!graphics.forced);
    progress.store(graphics.forced,'.lite');
    redraw();sync();
  };
  openBoosts=BalloonPop.Boosts({progress,language:()=>t,icon,boostName,retro,blocked:()=>locks.size>0,
    upgraded(){lastHud='';showCampaignResult();},
    rescued(){
      lastHud='';
      round.labels=round.labels.filter(entry=>!entry.bad);
      hud();field.draw(round,retro());focusOn('field');audio.unlock();sync();
    },
    decline:finishRound
  });
  decorated=mayDecorate()&&progress.load('.festive')===true;
  const winterSetting=progress.load('.winterStyle');
  winterStyle=[0,1,2].includes(winterSetting?.index)?winterSetting.index:decorated?progress.data.backdrop:0;
  const winterAudio=progress.load('.winterMusic');
  winterMusic=winterAudio?.enabled!==false;
  if(Number.isFinite(winterAudio?.volume))winterVolume=Math.min(100,Math.max(0,winterAudio.volume));
  audio.sounds=progress.data.sounds;
  equip();
  style();
  selected=progress.initialLevel;
  let lastDay=modes.today();
  setInterval(()=>{
    const today=modes.today();
    if(today===lastDay)return;
    lastDay=today;
    if(page==='menu'){
      if($('holidayPanel').open){
        if(mayDecorate())holidayPanel();else $('holidayPanel').close();
      }
      select(selected);syncHoliday();
    }
    if($('archive').open)listDays();
  },30000);
  const savedZen=progress.load('.zen');
  if(savedZen&&[0,1,2,3,4].includes(savedZen.world)&&[0,1,2].includes(savedZen.speed))calm=savedZen;
  for(const id of ['campaign','endless','daily','zen'])$(id).onclick=()=>{
    extra=['daily','zen'].includes(id)?id:'';
    continuous=id==='endless';select(selected);
    syncHoliday();
    if(!retro())motion.enter($(extra?'extra':continuous?'marathon':'tour'),0,7);
  };
  $('archiveClose').onclick=()=>$('archive').close();
  $('older').onclick=()=>{archivePage++;listDays();};
  $('newer').onclick=()=>{archivePage--;listDays();};
  $('prev').onclick=()=>changeWorld(-1);
  $('forward').onclick=()=>changeWorld(1);
  for(let i=0;i<5;i++){
    const button=document.createElement('button');
    button.className='tile'; button.dataset.level=i;
    button.onclick=()=>{
      select(config().world*5+i);
      if(!retro())motion.enter($('objective'),0,4,160);
    };
    $('levels').append(button);
  }
  const trackKey='balloonPop.beta.musicTrack';
  try{music.select(localStorage.getItem(trackKey));}catch{}
  let previewTimer,previewFeedback=false;
  function stopPreview(){
    previewFeedback=false;
    clearInterval(previewTimer);
    all("#airScenes [aria-pressed]").forEach(b=>b.setAttribute("aria-pressed","false"));
    audio.stopVoices();
  }
  function trackNames(){
    return t.ui.tracks;
  }
  function airControls(){
    $('airTitle').textContent=t.ui.ambience;
    $('airVolume').value=air.volume;
    $('airValue').textContent=air.volume+'%';
    $('airScenes').innerHTML=worlds.map((w,i)=>'<button data-air="'+i+'" aria-pressed="false">'+t.worlds[i]+'</button>').join('')+
      '<button data-air="stop">'+t.ui.stop+'</button>';
  }
  $('airVolume').oninput=e=>{
    air.volume=Number(e.target.value);
    $('airValue').textContent=air.volume+'%';
    try{localStorage.setItem(airKey,air.volume);}catch{}
  };
  $('feedbackVolume').oninput=e=>{
    audio.feedbackVolume=Number(e.target.value);
    $('feedbackValue').textContent=audio.feedbackVolume+'%';
    if(!audio.feedbackVolume&&previewFeedback)stopPreview();
    try{localStorage.setItem(feedbackKey,audio.feedbackVolume);}catch{}
  };
  const trackGroup=()=>winterScene()&&winterMusic?t.ui.outsideWinter:t.music+' · '+t.modern;
  function snowControls(){
    show('snowAudio',winterScene());
    $('trackTitle').textContent=trackGroup();
    if(!winterScene())return;
    const muted=progress.data.muted||!progress.data.music;
    $('snowTitle').textContent=t.ui.winterMusic+(muted?t.ui.muted:'');
    $('snowMusic').textContent=(winterMusic?'✓ ':'')+t.ui.quietSnow+
      (winterMusic?'':t.ui.off);
    $('snowMusic').setAttribute('aria-pressed',String(winterMusic));
    $('snowVolume').textContent=t.ui.volume;
    $('snowRange').value=winterVolume;
    $('snowPercent').value=winterVolume+'%';
  }
  function soundSettings(){
    $('feedbackTitle').textContent=t.ui.feedback;
    $('feedbackVolume').value=audio.feedbackVolume;
    $('feedbackValue').textContent=audio.feedbackVolume+'%';
    const labels=t.ui.feedbackLabels;
    $('feedbackChoices').innerHTML=['tap','stars','badge','world','daily','best'].map((kind,i)=>
      '<button data-feedback="'+kind+'">'+labels[i]+'</button>').join('');
    airControls();
    snowControls();
    const titles=trackNames();
    $('tracks').innerHTML=BalloonPop.Music.tracks.map((id,i)=>'<button data-track="'+id+'" aria-pressed="'+(music.mode===id)+'">'+titles[i]+'</button>').join('');

    const names=t.ui.popStyles;
    const scenes=t.ui.popScenes;
    $('soundHeading').textContent=t.ui.soundTitle;
    $('soundHint').textContent=progress.data.muted?t.ui.mutedHint:
      t.ui.soundHint;
    $('soundChoices').innerHTML=scenes.map((name,i)=>'<fieldset><legend>'+name+'</legend><div>'+
      names.map((label,j)=>'<button data-row="'+i+'" data-style="'+j+'" aria-pressed="'+(audio.sounds[i]===j)+'"><b>'+'ABC'[j]+'</b>'+label+'</button>').join('')+'</div></fieldset>').join('');
    $('specialHeading').textContent=t.ui.specialSounds;
    $('specialSounds').innerHTML=['bolt','bomb','ice','heart','vortex','pulse','rocket','rainbow','gold','neon','frozen'].map(type=>
      '<button data-test="'+type+'" '+(progress.data.muted?'disabled':'')+'><canvas aria-hidden="true"></canvas>'+t[type]+'</button>').join('');
    $('soundPanel').showModal();
    syncHoliday();
    $('soundPanel').scrollTop=0;
    all('#specialSounds button').forEach(b=>Art.sample(b.firstChild,b.dataset.test,false,retro()?0:field.skin));
    motion.enter($('soundPanel'),0,8);
  }
  $('soundOpen').onclick=soundSettings;
  $('soundExit').onclick=$('soundClose').onclick=()=>{$('soundPanel').close();sync();};
  $('soundPanel').onclose=()=>{stopPreview();if(page==='menu')sync();};
  $('soundPanel').addEventListener('click',e=>{
    const button=e.target.closest('button');
    if(!button||button.disabled||button.id==='soundClose'||button.id==='soundExit'||button.id==='snowMusic')return;
    stopPreview();
    if(button.dataset.feedback){
      previewFeedback=true;
      audio.tapUntil=audio.prizeUntil=0;
      playFeedback(button.dataset.feedback,5);
      return;
    }
    const scene=button.dataset.air;
    if(scene!==undefined){
      if(scene==='stop'||progress.data.muted||locks.size)return;
      button.setAttribute('aria-pressed','true');
      audio.silence(false);audio.unlock();
      previewTimer=setInterval(()=>{
        if(audio.silent||!$('soundPanel').open){stopPreview();return;}
        air.update(Number(scene),false);
      },50);
      return;
    }
    const {row,style,test,track}=button.dataset;
    if(track){
      if(track==='shuffle'&&music.mode===track)music.advance();
      else music.select(track);
      $('trackTitle').textContent=trackGroup();
      try{localStorage.setItem(trackKey,track);}catch{}
      all('#tracks button').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
      $('tracks').lastElementChild.textContent=track==='shuffle'?t.ui.nextTrack:trackNames().at(-1);
      if(progress.data.muted||locks.size)return;
      if(!progress.data.music){$('soundHint').textContent=t.ui.enableMusic;return;}
      audio.silence(false);audio.unlock();
      previewTimer=setInterval(()=>{
        if(audio.silent||!$('soundPanel').open){stopPreview();return;}
        const label=track==='shuffle'?t.ui.playing+trackNames()[BalloonPop.Music.tracks.indexOf(music.track)]:trackGroup();
        if($('trackTitle').textContent!==label)$('trackTitle').textContent=label;
        music.update({config:{world:1},stage:1},false,true);
      },40);
      return;
    }
    if(row!==undefined){
      const sounds=audio.sounds.slice();
      sounds[row]=Number(style);
      progress.settings({sounds});
      audio.sounds=progress.data.sounds;
      for(const b of button.parentElement.children)b.setAttribute('aria-pressed',String(b===button));
    }
    if(progress.data.muted||locks.size)return;
    audio.silence(false);audio.unlock();
    if(test)audio.play(test==='frozen'?'crack':test,1,false);
    else BalloonPop.Synth.scores[row].forEach((time,i)=>audio.play('normal',i+1,false,time,Number(row)));
  });
  function backdropNames(snow){
    return snow?t.ui.snowScenes:
      t.ui.scenes;
  }
  function showBackdrop(){
    $('soundOpen').textContent=t.ui.sounds;
    const snow=winterScene(),i=snow?winterStyle:progress.data.backdrop;
    $('backdropName').textContent=t.ui.scene+backdropNames(snow)[i];
    title($('backdrop'),$('backdropName').textContent);
  }
  function sceneChoices(){
    const snow=winterScene(),current=snow?winterStyle:progress.data.backdrop;
    const world=levels[scene()].world,wide=innerWidth>=innerHeight;
    const panel=$('scenes'),grid=$('sceneChoices');
    $('scenesTitle').textContent=snow?t.ui.winterScenery:t.ui.gameScenery;
    grid.replaceChildren();
    backdropNames(snow).forEach((label,i)=>{
      const button=document.createElement('button'),pic=document.createElement('canvas'),name=document.createElement('span');
      const preview=document.createElement('div'),status=document.createElement('small');
      preview.append(pic,status);
      preview.setAttribute('aria-hidden','true');
      pic.width=300;pic.height=260;pic.setAttribute('aria-hidden','true');
      button.dataset.style=i;
      button.setAttribute('aria-pressed',String(i===current));
      name.textContent=label;
      button.append(preview,name);grid.append(button);
      const file=BalloonPop.sceneryFile(i,world,wide,snow);
      function paint(){
        if(!panel.open||!button.isConnected)return;
        const image=BalloonPop.sceneryImage(file,paint);
        status.hidden=!!image;
        status.textContent=image===null?t.ui.loading:image===false?t.ui.unavailable:'';
        button.setAttribute('aria-busy',String(image===null));
        button.setAttribute('aria-label',image?label:label+' · '+status.textContent);
        button.disabled=!image;
        if(!image)return;
        const c=pic.getContext('2d');
        // Paint at the screen's orientation so a preview reuses the loaded sheet.
        const w=wide?310:270,h=wide?260:300;
        c.setTransform(pic.width/w,0,0,pic.height/h,0,0);
        if(snow)BalloonPop.WinterSky.paint(c,{w,h,world,winter:{variant:i},menu:false,refresh:paint});
        else BalloonPop.backgrounds(i,w,h,world,c,paint);
      }
      button.onclick=()=>{
        if(snow){winterStyle=i;progress.store({index:i},'.winterStyle');}
        else progress.settings({backdrop:i});
        panel.close();showBackdrop();redraw();
      };
      paint();
    });
    grid.querySelector('[aria-pressed="true"]:enabled')?.focus({preventScroll:true});
  }
  $('scenes').addEventListener('close',()=>$('sceneChoices').replaceChildren());
  $('backdrop').onclick=()=>{
    $('scenes').showModal();sceneChoices();
    motion.enter($('scenes'),0,8);
  };
  $('scenesClose').onclick=()=>$('scenes').close();
  all('[data-theme]').forEach(el=>{ el.onclick=()=>{
    progress.settings({theme:el.dataset.theme});
    if(!retro()&&!progress.data.muted)audio.prepare();
    style(); renderMenu(); redraw(); sync();
  }; });
  $('play').onclick=()=>{
    if (page!=='menu' || locks.size) return;
    const route=!extra&&!continuous&&progress.route(selected);
    if(route){
      select(route.to);
      if(!retro())motion.enter($('journey'),0,8);
      focusOn('play');
      return;
    }
    platform.fullscreen();
    if(extra)startExtra();else start(selected);
  };
  for(const key of ['starMode','diamondMode'])$(key).onclick=()=>{
    if(page!=='menu'||progress.count(selected)!==5)return;
    progress.store(key==='starMode'?'stars':'diamond','.goal.'+selected);
    renderMenu();
  };
  $('waveHelp').onclick=$('help').onclick=$('target').onclick=help;
  for(const id of ['tryHelp','tryPause','tryResult','lessonReset'])$(id).onclick=lesson;
  $('lessonClose').onclick=()=>$('lesson').close();
  $('lesson').onclose=()=>$('lessonBalloons').replaceChildren();
  $('ballsTab').onclick=()=>guide(true);
  $('goalsTab').onclick=()=>guide(false);
  $('music').onclick=()=>{
    progress.settings({music:!progress.data.music});
    muteIcon();audio.music(progress.data.music);syncHoliday();
  };
  $('close').onclick=$('ok').onclick=()=>screen('menu');
  $('quietPause').onclick=$('pause').onclick=pause;
  $('resume').onclick=resume;
  $('cancelAbandon').onclick=()=>$('abandon').close();
  $('restart').onclick=()=>exitPause(true);
  $('leave').onclick=()=>exitPause(false);
  $('back').onclick=home;
  $('retry').onclick=()=>round.winter?startWinter(round.chapter):round.daily?startExtra(round.daily.day):again(selected);
  $('next').onclick=()=>again(selected+1);
  $('worldRoute').onclick=()=>{
    const w=round.config.world;
    if(progress.worldOpen(w+1))return again((w+1)*5);
    selected=progress.suggest(w);home();
  };
  $('mute').onclick=()=>{
    progress.settings({muted:!progress.data.muted});
    if(!retro()&&!progress.data.muted)audio.prepare();
    muteIcon(); sync();
    if (playing) audio.unlock();
  };
  window.addEventListener('keydown',e=>{
    if (document.querySelector('dialog[open]'))return;
    if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || locks.size) return;
    if(e.code==='Escape'&&page!=='menu'){e.preventDefault();back();return;}
    if(e.code==='KeyP'&&(page==='pause'||page==='game'))return back();
    if(e.code==='KeyM'&&!$('tools').hidden)return $('mute').click();
    if(e.code==='Tab'&&['help','pause','result'].includes(page)){
      const items=all('#tools button,#'+page+'Card :is(button,[tabindex="0"])').filter(b=>b.getClientRects().length&&!b.disabled&&!b.closest('[inert]'));
      const first=items[0],last=items.at(-1);
      if(!first||!items.includes(e.target)||(e.shiftKey?e.target===first:e.target===last)){
        e.preventDefault();(e.shiftKey?last:first)?.focus();
      }
      return;
    }
    if(e.target.tagName!=='BUTTON'||!['ArrowLeft','ArrowRight'].includes(e.code))return;
    const group=e.target.closest('#levels,.toggle');
    if(!group)return;
    const buttons=[...group.querySelectorAll('button:not(:disabled):not([hidden])')],n=buttons.indexOf(e.target);
    if(n<0)return;
    e.preventDefault();
    const target=buttons[(n+(e.code==='ArrowRight'?1:-1)+buttons.length)%buttons.length];
    target.focus();target.click();
  });
  const pad=$('field');
  pad.addEventListener('pointerdown',e=>{
    if(!playing||e.button!==0)return;
    e.preventDefault();
    const rect=pad.getBoundingClientRect();
    graphics.pendingInput=true;
    const record=round.newBest;
    const hit=round.input((e.clientX-rect.left)*round.w/rect.width,(e.clientY-rect.top)*round.h/rect.height);
    if(field.teach&&hit?.type==='pulse'&&hit.pull){
      progress.store(true,'.pairLearned');
      field.teach=false;
    }
    if(round.ended||round.winter&&round.won&&Art.reduced)return end();
    if(!record&&round.newBest)progress.rememberRun(round.score);
    lastHudAt=-Infinity;
    // Coalesce rapid taps. Pause, page hide and the one-second checkpoint flush immediately.
    if((!extra||round.winter)&&!pendingSave)pendingSave=setTimeout(checkpoint,120);
  });
  let landscapeView=innerWidth>innerHeight,resizeFrame=0;
  function resized(){
    if(resizeFrame)return;
    resizeFrame=requestAnimationFrame(()=>{
      resizeFrame=0;
      const wide=innerWidth>innerHeight;
      if(wide!==landscapeView&&page==='game'&&matchMedia('(pointer:coarse)').matches){
        landscapeView=wide;
        pause();
      }else{
        landscapeView=wide;
        redraw();if($('studio').open)display();if($('scenes').open)sceneChoices();
      }
    });
  }
  window.addEventListener('resize',resized);
  document.addEventListener('fullscreenchange',resized);
  ready=true;
  const suspended=Round.restore(progress.load('.round'),i=>progress.open(i),effect,i=>progress.count(i)===5);
  const winterSave=progress.load('.winterRound');
  const winterRound=winterSave&&Winter.Session.restore(winterSave.state,winterTier(),effect);
  if(winterRound){
    const from=winterSave.from;
    previousMode={extra:['daily','zen'].includes(from?.extra)?from.extra:'',continuous:from?.continuous===true};
    extra='winter';continuous=false;round=winterRound;chapter=round.chapter;
    if(round.won){screen('game');end();}else showPause();
  }else if(suspended){
    round=suspended;
    if(round.campaign)round.initialStars=progress.count(round.level);
    continuous=!!round.wave;
    if(!continuous)selected=round.level;
    if(round.waiting){screen('game');end();}
    else showPause();
  }else screen('menu');
  platform.ready();
  if(!retro()&&!progress.data.muted)audio.prepare();
})().catch(error=>{console.error(error);window.balloonLoadError();});
