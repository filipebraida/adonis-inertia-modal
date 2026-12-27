import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { assert } from '@japa/assert'
import { configure, processCLIArgs, run } from '@japa/runner'

// Register a DOM so component tests can run under Node. It needs an address for
// history entries to have one.
GlobalRegistrator.register({ url: 'http://localhost/' })

processCLIArgs(process.argv.splice(2))

configure({
  files: ['tests/**/*.spec.ts', 'tests/**/*.spec.tsx'],
  exclude: ['tests/browser/**'],
  plugins: [assert()],
})

run()
