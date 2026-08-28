import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client', 'src')

function walk(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name)
    if (fs.statSync(p).isDirectory()) walk(p, out)
    else if (/\.(jsx|js)$/.test(name)) out.push(p)
  }
  return out
}

for (const file of walk(root)) {
  let s = fs.readFileSync(file, 'utf8')
  const before = s
  s = s.replace(/->/g, '→').replace(/â†'/g, '→').replace(/â†’/g, '→')
  if (s !== before) {
    fs.writeFileSync(file, s, 'utf8')
    console.log('arrow fix', path.relative(root, file))
  }
}
