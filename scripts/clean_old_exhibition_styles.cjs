// One-time cleanup of selectors belonging to the former exhibition.
const fs = require('node:fs');
const path = require('node:path');
const site = path.resolve(__dirname, '..');
const postcss = require(path.resolve(site, '../sanxingdui-game/node_modules/postcss'));
const file = path.join(site, 'dist', 'styles.css');
const backup = path.resolve(site, '../.work/experience-integration-backup/dist/styles.css');
if (!fs.existsSync(backup)) fs.copyFileSync(file, backup);
const css = postcss.parse(fs.readFileSync(file, 'utf8'));
const old = /\.(?:ai-(?:exhibition|foyer|eye|tree|echo|finale)(?:[-\s.:#\[]|$)|gallery(?:[-\s.:#\[]|$)|exhibition(?:-(?:copy|layout|inner|archive|entry)(?:[-\s.:#\[]|$)|[\s.:#\[]|$))/;
css.walkRules(rule => {
  if (rule.parent.type === 'atrule' && /keyframes/i.test(rule.parent.name)) return;
  const keep = rule.selectors.filter(selector => !old.test(selector));
  if (!keep.length) rule.remove();
  else if (keep.length !== rule.selectors.length) rule.selectors = keep;
});
css.walkAtRules(rule => {
  if (/keyframes/i.test(rule.name) && /^(?:ai-(?:foyer|eye|tree|echo|finale)|gallery)/.test(rule.params)) rule.remove();
});
fs.writeFileSync(file, css.toString());
