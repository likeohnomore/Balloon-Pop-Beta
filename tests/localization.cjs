// Run from the repository root with node --test tests/localization.cjs.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const test=require('node:test'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const html=read('index.html');
const files=[...html.matchAll(/<script defer src="(src\/[^"]+)">/g)].map(m=>m[1]);
const modules=files.filter(f=>/^src\/(levels|workshop|lang|locales\/\w+|round|flow|winter|modes|progress|briefing)\.js$/.test(f));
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
