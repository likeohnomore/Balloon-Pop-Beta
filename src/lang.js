// Language preference, number formatting and asynchronous dictionary loading.
BalloonPop.locales = Object.create(null);
BalloonPop.language = (() => {
  'use strict';
  const choices = {
    ru:['Русский','ru-RU'], en:['English','en-GB'], fr:['Français','fr-FR'],
    es:['Español','es-ES'], pt:['Português (Brasil)','pt-BR'],
    zh:['简体中文','zh-Hans'], ja:['日本語','ja-JP'], ko:['한국어','ko-KR']
  };
  function supported(tag) {
    const code=String(tag || '').trim().toLowerCase().split(/[-_]/)[0];
    return Object.prototype.hasOwnProperty.call(choices,code) ? code : null;
  }
  function language(...preferences) {
    const lang=preferences.map(supported).find(Boolean) || 'en';
    const [name,locale]=choices[lang];
    const numbers=new Intl.NumberFormat(locale);
    const tenths=new Intl.NumberFormat(locale,{minimumFractionDigits:1,maximumFractionDigits:1});
    const rules=new Intl.PluralRules(locale);
    // Each entry is invariant or ordered one|other (Russian one|few|many).
    function plural(message,n,value=n) {
      const forms=message.split('|');
      const index=({one:0,few:1,many:2})[rules.select(n)] ?? forms.length-1;
      return (forms[index] ?? forms.at(-1)).replace('{n}',value);
    }
    const data=BalloonPop.locales[lang];
    const duration=value=>value+(['ja','ko'].includes(lang)?'':' ')+data.sec;
    const reward=(type,name)=>data.ui.rewardPattern.replace('{type}',type).replace('{name}',name);
    return {...data,lang,locale,name,plural,duration,reward,number:n=>numbers.format(n),decimal:n=>tenths.format(n),
      openAfter:n=>data.openAfter.replace('{n}',n)};
  }
  // The host ships just the requested dictionary. The standalone build
  // registers all eight before main starts, so switching works offline too.
  const loading=new Map();
  async function load(code) {
    if(!supported(code)||!Object.prototype.hasOwnProperty.call(choices,code))throw new Error('Unsupported language');
    if(BalloonPop.locales[code])return language(code);
    if(!loading.has(code)){
      loading.set(code,new Promise((resolve,reject)=>{
        const tag=document.createElement('script');
        tag.src='src/locales/'+code+'.js';
        tag.onload=()=>BalloonPop.locales[code]?resolve():reject(new Error('Invalid language file'));
        tag.onerror=()=>reject(new Error('Language unavailable'));
        document.head.appendChild(tag);
      }).finally(()=>loading.delete(code)));
    }
    await loading.get(code);
    return language(code);
  }
  return Object.assign(language,{choices,supported,load});
})();
