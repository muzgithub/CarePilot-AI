import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client', 'src')

function walk(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name)
    if (fs.statSync(p).isDirectory()) walk(p, out)
    else if (/\.(jsx|js|tsx|ts)$/.test(name)) out.push(p)
  }
  return out
}

const replacements = [
  [/\u00e2\u0080\u0094/g, '-'], // em dash mojibake UTF-8 misread
  [/\u00e2\u20ac[\u201c\u201d\u0094]/g, '-'],
  [/\u00e2\u0080\u0099/g, "'"],
  [/\u00e2\u0080\u009c/g, '"'],
  [/\u00e2\u0080\u009d/g, '"'],
  [/\u00e2\u0080\u00a6/g, '...'],
  [/\u00e2\u0080\u00a2/g, '-'],
  [/\u00c2\u00b7/g, ' · '],
  [/[\u2014\u2013]/g, '-'],
  [/[\u2026]/g, '...'],
]

let fixed = 0
for (const file of walk(root)) {
  let s = fs.readFileSync(file, 'utf8')
  const before = s
  for (const [re, rep] of replacements) s = s.replace(re, rep)
  if (s !== before) {
    fs.writeFileSync(file, s, 'utf8')
    fixed++
    console.log('fixed', path.relative(root, file))
  }
}
console.log('done', fixed, 'files')
