import { randomBytes } from 'node:crypto'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
const file = new URL('../.env', import.meta.url)
if (existsSync(file)) {
  console.log('Keeping your existing .env. Check MONGODB_URI, ADMIN_TOKEN and READER_TOKEN there.')
} else {
  const example = readFileSync(new URL('../.env.example', import.meta.url), 'utf8')
  const contents = example
    .replace(/^ADMIN_TOKEN=$/m, 'ADMIN_TOKEN=' + randomBytes(32).toString('hex'))
    .replace(/^READER_TOKEN=$/m, 'READER_TOKEN=' + randomBytes(32).toString('hex'))
  writeFileSync(file, contents, { flag: 'wx', mode: 0o600 })
  console.log(
    'Created .env with separate workspace tokens. Check MONGODB_URI. Sign in using ADMIN_TOKEN from .env.',
  )
}
