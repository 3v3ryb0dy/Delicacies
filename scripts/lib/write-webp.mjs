import { spawnSync } from 'node:child_process'
import { link, rename, rm } from 'node:fs/promises'

// Accept a source filename or the corrected JPEG bytes from the Gemini preset.
export async function writeWebP(source, target, { overwrite = false } = {}) {
  const temporary = `${target}.${process.pid}.tmp`
  const input = Buffer.isBuffer(source) ? source : undefined
  try {
    const result = spawnSync(
      'cwebp',
      ['-quiet', '-q', '90', '-m', '6', '-metadata', 'all', '-o', temporary, '--', input ? '-' : source],
      { input, stdio: ['pipe', 'inherit', 'inherit'] }
    )
    if (result.error?.code === 'ENOENT') throw new Error('Install the WebP tools first (e.g. brew install webp).')
    if (result.error) throw result.error
    if (result.status !== 0) throw new Error(`Failed to convert image for ${target}`)
    if (overwrite) await rename(temporary, target)
    else await link(temporary, target)
  } finally {
    await rm(temporary, { force: true })
  }
}
