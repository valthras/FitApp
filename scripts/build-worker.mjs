import { createHash } from 'node:crypto'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

// Version the complete deployable bundle. A changed asset or worker needs a new cache.
const worker = await readFile('scripts/sw.js', 'utf8')
const hash = createHash('sha256').update(worker)
const files = ['./']
for (const entry of (await readdir('dist', { recursive: true, withFileTypes: true })).filter((e) =>
  e.isFile(),
)) {
  const path = join(entry.parentPath, entry.name).replaceAll('\\', '/')
  const relative = path.replace(/^dist\//, './')
  if (relative === './sw.js') continue
  files.push(relative)
}
files.sort()
for (const file of files.slice(1)) hash.update(file).update(await readFile(join('dist', file)))
const version = hash.digest('hex').slice(0, 20)
await writeFile(
  'dist/sw.js',
  `const VERSION = '${version}';\nconst PRECACHE = ${JSON.stringify(files, null, 2)};\n${worker}`,
)
