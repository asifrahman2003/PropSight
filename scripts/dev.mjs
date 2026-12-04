/**
 * File: scripts/dev.mjs
 * Author: Asifur Rahman
 * Purpose: Local development launcher that starts the Flask API and the Vite site together.
 */

// Starts the Flask API and the Vite frontend together, and stops both when
// either one exits or you press Ctrl+C.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'

const venvPython = 'backend/.venv/bin/python'

if (!existsSync(venvPython)) {
  console.error(
    [
      'The backend virtualenv is missing. Create it once with:',
      '  python3 -m venv backend/.venv',
      '  backend/.venv/bin/pip install -r backend/requirements.txt',
    ].join('\n'),
  )
  process.exit(1)
}

const processes = [
  { name: 'api', script: 'dev:api' },
  { name: 'web', script: 'dev' },
].map(({ name, script }) => {
  const child = spawn('npm', ['run', script], { stdio: 'inherit' })
  child.on('exit', (code) => {
    console.log(`[${name}] exited${code === null ? '' : ` with code ${code}`}`)
    shutdown(code ?? 0)
  })
  return child
})

let shuttingDown = false

function shutdown(code) {
  if (shuttingDown) return
  shuttingDown = true

  for (const child of processes) {
    if (child.exitCode === null) child.kill('SIGTERM')
  }

  process.exitCode = code
}

process.on('SIGINT', () => shutdown(0))
process.on('SIGTERM', () => shutdown(0))
