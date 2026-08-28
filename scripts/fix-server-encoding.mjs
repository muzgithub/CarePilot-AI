import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'server', 'src')

function walk(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name)
    if (fs.statSync(p).isDirectory()) walk(p, out)
    else if (/\.(js|jsx)$/.test(name)) out.push(p)
  }
  return out
}

const replacements = [
  ['â€¦', '…'],
  ['â€"', '—'],
  ['â€”', '—'],
  ['Â·', '·'],
  ['â†’', '→'],
  ['â‚¹', '₹'],
  ['Ã—', '×'],
]

let fixed = 0
for (const file of walk(root)) {
  let s = fs.readFileSync(file, 'utf8')
  const before = s
  for (const [from, to] of replacements) s = s.split(from).join(to)
  if (s !== before) {
    fs.writeFileSync(file, s, 'utf8')
    fixed++
    console.log('fixed', path.relative(root, file))
  }
}
console.log('done', fixed, 'files')
