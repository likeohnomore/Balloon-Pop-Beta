// Run from the repository root with node --test tests/localization.cjs.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const test=require('node:test'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const html=read('index.html');
const files=[...html.matchAll(/<script defer src="(src\/[^"]+)">/g)].map(m=>m[1]);
const modules=files.filter(f=>/^src\/(levels|workshop|lang|locales\/\w+|round|flow|winter|modes|progress|briefing)\.js$/.test(f));
assert(!files.some(f=>f.includes('/locales/')));
modules.push(...fs.readdirSync(path.join(__dirname,'../src/locales')).map(f=>'src/locales/'+f));
const game=new Function(modules.map(read).join('\n')+'\nreturn BalloonPop;')();
const {language,locales,levels,Winter,Modes,Workshop,Briefing}=game;
const codes=['ru','en','fr','es','pt','zh','ja','ko'];

test('All eight dictionaries ship in the offline script list and the selector',()=>{
  assert.deepEqual(Object.keys(locales).sort(),codes.slice().sort());
  assert.deepEqual(Object.keys(language.choices),codes);
  for(const key of html.matchAll(/data-(?:text|title)="([^"]+)"/g))assert.ok(locales.en[key[1]],key[1]);
  for(const file of ['src/main.js','src/briefing.js','src/boosts.js']){
    for(const [,key] of read(file).matchAll(/\bt\.ui\.(\w+)/g))assert.ok(locales.en.ui[key],key);
  }
});
test('Regional tags, unsupported preferences and safe default',()=>{
  for(const [tag,code] of Object.entries({'pt_BR':'pt','zh-Hans-CN':'zh','zh-TW':'zh','ja-JP':'ja',
    'ko-KR':'ko','es-MX':'es','FR-ca':'fr','ru_RU':'ru','en-US':'en'}))assert.equal(language(tag).lang,code);
  assert.equal(language('de','ko','en').lang,'ko');
  for(const tag of [null,undefined,'','__proto__','france','ar-EG'])assert.equal(language(tag).lang,'en');
});
function compare(value,ref,key){
  if(typeof ref==='string'){
    assert.equal(typeof value,'string',key);
    if(ref)assert.ok(value.trim(),key);
    const vars=s=>[...s.matchAll(/\{\w+\}/g)].map(m=>m[0]).sort();
    const expected=vars(ref.split('|')[0]);
    if(value.includes('|'))assert.ok(expected.includes('{n}'),key);
    for(const variant of value.split('|'))assert.deepEqual(vars(variant),expected,key);
    assert.doesNotMatch(value,/[<>]|undefined|\uFFFD/,key);
    if(!key.startsWith('ru.'))assert.doesNotMatch(value,/[а-яё]/i,key);
    return;
  }
  assert.equal(Array.isArray(value),Array.isArray(ref),key);
  assert.deepEqual(Object.keys(value).sort(),Object.keys(ref).sort(),key);
  for(const k of Object.keys(ref))compare(value[k],ref[k],key+'.'+k);
}
for(const code of codes){
  const t=language(code);
  test(code+' · complete text, valid placeholders and all campaign objectives',()=>{
    compare(locales[code],locales.en,code);
    assert.equal(t.worlds.length,game.worlds.length);
    assert.equal(t.salutes.length,game.Round.salutes.length);
    for(const cfg of levels)for(const stars of [0,5]){
      const aim=Briefing.campaign(cfg,stars,t);
      for(const field of ['goal','how','map','tip','scene']){
        assert.ok(aim[field]);
        assert.doesNotMatch(aim[field],/undefined|\{|\|/);
      }
      const target=stars?cfg.extra[1]:cfg.goals[4];
      assert.ok(aim.goal.includes(t.number(target)),aim.goal);
      assert.equal(aim.goal.includes('◆'),!!stars);
    }
    assert.equal(Briefing.slowTime(3.5,t),['ru','es','pt','fr'].includes(code)?'3,5':'3.5');
  });
  test(code+' · all badges, winter rewards, quest counts and daily rules',()=>{
    const p=new game.Progress({sdk:{local:true}},()=>{});
    const album=Workshop.items(p,t);
    assert.equal(album.length,45);
    for(const item of album){
      assert.ok(item.name&&item.hint);
      assert.doesNotMatch(item.hint,/undefined|\{|\|/);
    }
    assert.equal(t.shop.materials.length,Workshop.costs.material.length);
    assert.equal(t.shop.pops.length,Workshop.costs.effect.length);
    for(const q of Winter.chapters){
      const quest=t.winter[q.index];
      assert.ok(quest.hint.replace(/[.,\s]/g,'').includes(String(q.goal)),quest.hint);
      assert.ok(quest.name&&quest.tip);
      assert.equal(!!quest.prize,!!(q.key||[2,11].includes(q.index)));
      if(quest.prize)assert.ok(quest.where);
    }
    for(let i=0;i<7;i++){
      const q=Modes.challenge(Modes.first+i);
      assert.ok(t.daily[q.kind].every(Boolean));
      assert.ok(Modes.format(q.day,t.locale));
    }
  });
}
test('Russian declension for levels, badge prices and refill attempts',()=>{
  const t=language('ru');
  for(const [n,s] of [[1,'значок'],[2,'значка'],[5,'значков'],[11,'значков'],[21,'значок']])
    assert.equal(t.plural(t.shop.badgeCount,n),n+' '+s);
  assert.match(t.plural(t.ui.refill,1),/1 попытку/);
  assert.match(t.plural(t.missions.gold[1],22),/22 шара /);
  assert.match(t.plural(t.missions.neon[1],26),/26 неоновых шаров/);
});

test('The daily clock, winter reward and level link use the selected language',()=>{
  for(const code of codes){
    const t=language(code);
    assert.match(t.ui.title,/6 · Performance Edition$/);
    assert.equal(t.duration(45),'45'+(['ko','ja'].includes(code)?'':'\u00a0')+t.sec);
    assert.doesNotMatch(t.ui.reward,/[{}]/);
    assert.notEqual(t.streakBest,t.comboBest);
    assert.match(t.ui.goLevel.replace('{n}','1.2'),/1\.2/);
    const prize=t.reward(t.winter[0].where,t.winter[0].prize);
    assert.ok(prize.includes(t.winter[0].where)&&prize.includes(t.winter[0].prize));
    assert.doesNotMatch(prize,/[{}]/);
    if(['ja','zh'].includes(code))assert.match(prize,/「.+」/);
    if(code==='ko')assert.match(prize,/‘.+’/);
  }
  assert.equal(language('ja').ui.goLevel.replace('{n}','1.2'),'ステージ1.2へ');
  assert.equal(language('ko').ui.goLevel.replace('{n}','1.2'),'1.2단계로 이동');
});

test('Complete count messages in all languages and for every goal type',()=>{
  for(const code of codes){
    const t=language(code);
    const messages=[t.ui.need,t.ui.gap];
    for(const kind of ['clean','points','pops'])messages.push(t.ui.needMore[kind],t.ui.short[kind]);
    for(const n of [1,2,3,5,11,12,21,22,25,101,110,16000]){
      for(const msg of messages){
        const text=t.plural(msg,n);
        assert.doesNotMatch(text,/undefined|\||[{}]/);
        assert.equal(text.match(/\d+/g)?.join(''),String(n));
      }
    }
  }
  const ru=language('ru');
  for(const [n,s] of [[1,'очко'],[2,'очка'],[5,'очков'],[11,'очков'],[21,'очко']])
    assert.equal(ru.plural(ru.ui.needMore.points,n),'Ещё '+n+' '+s);
});

test('Spanish and Brazilian Portuguese agree with one missing star, point or hit',()=>{
  for(const [code,verb,hit] of [['es','faltan','acierto'],['pt','faltam','acerto']]){
    const t=language(code);
    for(const msg of [t.ui.need,t.ui.gap]){
      assert.ok(t.plural(msg,1).endsWith('falta 1 ★'));
      assert.ok(t.plural(msg,2).endsWith(verb+' 2 ★'));
    }
    assert.equal(t.plural(t.ui.needMore.clean,1),'Falta 1 '+hit);
    assert.equal(t.plural(t.ui.needMore.clean,3).toLowerCase(),verb+' 3 '+hit+'s seguidos');
    assert.match(t.plural(t.ui.needMore.points,1),/^Falta 1 /);
  }
  const pt=language('pt');
  assert.equal(pt.plural(pt.ui.short.points,1),'Faltou 1 ponto');
  assert.equal(pt.plural(pt.ui.short.points,2),'Faltaram 2 pontos');
});
