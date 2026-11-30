import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const siteInfoPath = resolve(__dirname, '../src/data/siteInfo.js')

try {
  const content = readFileSync(siteInfoPath, 'utf8')
  if (content.includes('[[')) {
    console.error('\n❌ LAUNCH GUARD FAILED:')
    console.error('src/data/siteInfo.js still contains placeholder text with "[[" (such as [[OWNER_NAME]], [[CONTACT_EMAIL]], or [[COUNTRY]]).')
    console.error('Please configure your real publisher details in src/data/siteInfo.js before deploying to production.\n')
    process.exit(1)
  }
  console.log('\n✅ LAUNCH GUARD PASSED: src/data/siteInfo.js contains no placeholder tags.\n')
  process.exit(0)
} catch (err) {
  console.error(`\n❌ LAUNCH GUARD ERROR: Could not read ${siteInfoPath}: ${err.message}\n`)
  process.exit(1)
}
