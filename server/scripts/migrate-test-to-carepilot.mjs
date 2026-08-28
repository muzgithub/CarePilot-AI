/**
 * Copy MongoDB Atlas `test` → `carepilot`, then drop `test`.
 * Usage: cd server && node scripts/migrate-test-to-carepilot.mjs
 */
import dotenv from 'dotenv'
import path from 'path'
import { fileURLToPath } from 'url'
import { MongoClient } from 'mongodb'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.resolve(__dirname, '../.env') })

const SOURCE_DB = 'test'
const TARGET_DB = 'carepilot'

function baseUri(uri) {
  const u = String(uri || '').trim()
  if (!u) throw new Error('MONGODB_URI is missing in server/.env')
  return u.replace(/(mongodb\+srv:\/\/[^/]+)\/[^?]*/, '$1/')
}

async function listUserCollections(db) {
  const all = await db.listCollections().toArray()
  return all.map((c) => c.name).filter((n) => !n.startsWith('system.'))
}

async function countAll(db, names) {
  const out = {}
  for (const name of names) {
    out[name] = await db.collection(name).countDocuments()
  }
  return out
}

async function main() {
  const uri = baseUri(process.env.MONGODB_URI)
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 60_000 })

  console.log(`[migrate] copy ${SOURCE_DB} → ${TARGET_DB}`)
  await client.connect()

  const source = client.db(SOURCE_DB)
  const target = client.db(TARGET_DB)

  const sourceCols = await listUserCollections(source)
  if (!sourceCols.length) {
    console.error(`[migrate] No collections in "${SOURCE_DB}".`)
    process.exit(1)
  }

  console.log(`[migrate] source collections: ${sourceCols.length}`)
  const sourceCounts = await countAll(source, sourceCols)
  for (const [name, n] of Object.entries(sourceCounts)) {
    console.log(`  ${name}: ${n}`)
  }

  console.log(`[migrate] drop empty "${TARGET_DB}"`)
  await target.dropDatabase()

  for (const name of sourceCols) {
    const n = sourceCounts[name]
    if (n === 0) {
      console.log(`  skip ${name}`)
      continue
    }
    process.stdout.write(`  copy ${name} (${n})… `)
    await source
      .collection(name)
      .aggregate([{ $match: {} }, { $out: { db: TARGET_DB, coll: name } }])
      .toArray()
    console.log('ok')
  }

  const targetCols = await listUserCollections(target)
  const targetCounts = await countAll(target, targetCols)
  for (const name of sourceCols) {
    if ((sourceCounts[name] || 0) !== (targetCounts[name] || 0)) {
      console.error(`[migrate] MISMATCH ${name}`)
      process.exit(1)
    }
  }

  console.log(`[migrate] verified ${targetCols.length} collections in "${TARGET_DB}"`)
  console.log(`[migrate] drop "${SOURCE_DB}"`)
  await source.dropDatabase()
  console.log('[migrate] done')

  await client.close()
}

main().catch((err) => {
  console.error('[migrate] failed', err.message)
  process.exit(1)
})
