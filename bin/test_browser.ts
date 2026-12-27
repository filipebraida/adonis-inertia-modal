import { assert } from '@japa/assert'
import { configure, processCLIArgs, run } from '@japa/runner'

processCLIArgs(process.argv.splice(2))

// What only a real browser can tell: Esc, focus, layout, history, requests.
configure({
  files: ['tests/browser/**/*.spec.ts'],
  plugins: [assert()],
  timeout: 20_000,
})

run()
