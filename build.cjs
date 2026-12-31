// Run with Node.js. The hosted page loads media on demand. The offline edition
// contains the same game, including its backgrounds, music and sound worker.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
process.chdir(__dirname);

const read = file => fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const dataURL = (file, type) => 'data:' + type + ';base64,' + fs.readFileSync(file, 'base64');
const bank = (folder, pattern, item) => Object.fromEntries(
  fs.readdirSync('src/' + folder).filter(name => pattern.test(name)).sort()
    .map(name => item(name, 'src/' + folder + '/' + name))
);
const assign = (key, value) => 'BalloonPop.' + key + '=' + JSON.stringify(value) + ';\n';
const mp3 = folder => bank(folder, /\.mp3$/, (name, file) =>
  [path.basename(name, '.mp3'), dataURL(file, 'audio/mpeg')]);
const audio = assign('inlineAtmos', Object.values(mp3('atmos'))) +
  assign('classics', mp3('classics')) + assign('piano', mp3('piano'));
const inline = {
  'src/atmosphere.js': audio,
  'src/holiday.js': assign('inlineHoliday', mp3('holiday')),
  'src/backgrounds.js': assign('inlineScenery', bank('backgrounds', /\.(png|webp)$/, (name, file) =>
    [name, dataURL(file, 'image/' + path.extname(name).slice(1))]))
};

const dictionaries = fs.readdirSync('src/locales').filter(x => /^[a-z]{2}\.js$/.test(x)).sort()
  .map(name => read('src/locales/' + name)).join('\n');
const html = read('index.html');
const tags = /^[ \t]*<script defer src="([^"]+)"><\/script>/gm;
const scripts = Array.from(html.matchAll(tags), ([, file]) => {
  const code = (inline[file] || '') + read(file) + (file === 'src/lang.js' ? '\n' + dictionaries : '');
  if (/<\/script\b/i.test(code)) throw Error('Cannot inline ' + file);
  return '<script>\n' + code + '\n</script>';
});
if (!scripts.length || Object.keys(inline).some(file => !html.includes('src="' + file + '"'))) {
  throw Error('Check script references in index.html');
}
const credits = [read('src/music.js').split('\n').slice(0, 3).join('\n'), read('src/classics/LICENSE.md')].join('\n\n');
const offline = html
  .replace('<link rel="stylesheet" href="style.css">', () => '<style>\n' + read('style.css') + '</style>')
  .replace(tags, () => scripts.shift())
  .replace('</body>', () => '<!--\n' + credits + '\n-->\n</body>');
if (/<script\b[^>]*\bsrc=|<link rel="stylesheet"/i.test(offline)) throw Error('Missing inline source');

fs.mkdirSync('dist', {recursive:true});
fs.writeFileSync('local-audio.js', audio);
const file = 'dist/Balloon-Pop-Beta-6.html';
fs.writeFileSync(file, offline);
console.log(file, fs.statSync(file).size, 'bytes');
