import { readdirSync, readFileSync, statSync } from 'node:fs'
import { resolve, dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const rootDir = resolve(__dirname, '..')
const siteInfoPath = resolve(rootDir, 'src/data/siteInfo.js')
const LEGACY_NAME_PATTERN = new RegExp(`game${'radar7'}|loot${'radar'}`, 'i')
const SCAN_DIRS = ['src', 'scripts', 'api', 'supabase']

function collectFiles(dirPath) {
  const results = []
  let entries
  try {
    entries = readdirSync(dirPath)
  } catch {
    return results
  }

  for (const entry of entries) {
    const fullPath = join(dirPath, entry)
    const stat = statSync(fullPath)
    if (stat.isDirectory()) {
      results.push(...collectFiles(fullPath))
    } else if (stat.isFile()) {
      results.push(fullPath)
    }
  }
  return results
}

try {
  const content = readFileSync(siteInfoPath, 'utf8')
  if (content.includes('[[')) {
    console.error('\n❌ LAUNCH GUARD FAILED:')
    console.error('src/data/siteInfo.js still contains placeholder text with "[[" (such as [[OWNER_NAME]], [[CONTACT_EMAIL]], or [[COUNTRY]]).')
    console.error('Please configure your real publisher details in src/data/siteInfo.js before deploying to production.\n')
    process.exit(1)
  }

  const legacyHits = []
  for (const dir of SCAN_DIRS) {
    for (const filePath of collectFiles(resolve(rootDir, dir))) {
      const fileContent = readFileSync(filePath, 'utf8')
      const match = fileContent.match(LEGACY_NAME_PATTERN)
      if (match) {
        legacyHits.push(`${relative(rootDir, filePath)} (${match[0]})`)
      }
    }
  }

  if (legacyHits.length > 0) {
    console.error('\n❌ LAUNCH GUARD FAILED:')
    console.error(`Legacy bot/project references found in: ${legacyHits.join(', ')}\n`)
    process.exit(1)
  }

  console.log('\n✅ LAUNCH GUARD PASSED: src/data/siteInfo.js has no placeholder tags and no legacy bot references were found.\n')
  process.exit(0)
} catch (err) {
  console.error(`\n❌ LAUNCH GUARD ERROR: Could not run launch guard: ${err.message}\n`)
  process.exit(1)
}
