// Schreibt die Lizenztexte aller ausgelieferten Bausteine nach dist/licenses.txt.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';

const seen = new Map();
function collect(name) {
  if (seen.has(name) || name.startsWith('@types/') || name.startsWith('@webgpu/')) return;
  const dir = `node_modules/${name}`;
  if (!existsSync(dir)) throw new Error(`${name} fehlt in node_modules`);
  const pkg = JSON.parse(readFileSync(`${dir}/package.json`, 'utf8'));
  const file = readdirSync(dir).find((f) => /^licen[cs]e/i.test(f));
  seen.set(name, `${name} ${pkg.version}, ${pkg.license}\n${pkg.homepage ?? ''}\n\n${file ? readFileSync(`${dir}/${file}`, 'utf8').trim() : `Lizenz: ${pkg.license}`}`);
  Object.keys(pkg.dependencies ?? {}).forEach(collect);
}
const own = JSON.parse(readFileSync('package.json', 'utf8'));
Object.keys(own.dependencies).forEach(collect);
seen.set('qwen3', 'Qwen3 1.7B, Apache-2.0\nhttps://huggingface.co/Qwen/Qwen3-1.7B\n\nWird erst im Browser geladen, in der Fassung von mlc-ai.');
writeFileSync('dist/licenses.txt', [...seen.values()].join(`\n\n${'='.repeat(80)}\n\n`) + '\n');
console.log(`${seen.size} Lizenzen in dist/licenses.txt`);
