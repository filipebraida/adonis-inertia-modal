import { test } from '@japa/runner'
import playwright, { type Browser, type Page } from 'playwright'

import { startServer } from './server.ts'

/*
 * A modal that closed stays on the screen until its transition ends. These stop
 * the page's clock there, and act on it as a person who is quick would. What
 * counts is what the app did: requests sent, buttons that answered.
 */

type Engine = 'chromium' | 'firefox' | 'webkit'
const engines = (process.env.BROWSERS ?? 'chromium,firefox,webkit').split(',') as Engine[]

const closedOnce = ['before', 'closed', 'opener', 'left']

for (const engine of engines) {
  for (const adapter of ['react', 'vue']) {
    test.group(`browser | leaving | ${engine} | ${adapter}`, (group) => {
      let browser: Browser
      let server: Awaited<ReturnType<typeof startServer>>
      let page: Page
      let puts: number

      group.setup(async () => {
        ;[browser, server] = await Promise.all([playwright[engine].launch(), startServer(adapter)])
      })
      group.teardown(async () => {
        await browser?.close()
        server?.close()
      })
      group.each.setup(async () => {
        const context = await browser.newContext({ baseURL: server.url })
        page = await context.newPage()
        page.setDefaultTimeout(8000)
        puts = 0
        page.on('request', (request) => {
          if (request.method() === 'PUT') puts++
        })
        await page.clock.install()
        return () => context.close()
      })

      const top = () => page.locator('dialog.im-dialog').last()
      const inTop = (name: string) => top().getByRole('button', { name, exact: true })
      const link = (name: string) => page.getByRole('link', { name, exact: true })
      const field = () => top().getByLabel('Name')
      const log = () => page.evaluate(() => (window as any).log as string[])
      const lines = async (which: (line: string) => boolean) => {
        const all = await log()
        return all.filter(which)
      }
      const acts = () => lines((line) => /^(act|behind)/.test(line))
      const closing = () => lines((line) => !/^(act|behind|visit)/.test(line))
      const focused = () => page.evaluate(() => document.activeElement?.textContent)

      const count = (expected: number) =>
        page.waitForFunction(
          (total) => document.querySelectorAll('dialog.im-dialog[open]').length === total,
          expected
        )

      const visit = async (url: string) => {
        await page.goto(url)
        await page.locator('h1').waitFor()
      }
      const open = async (url = '/items') => {
        await visit(url)
        await link('Task').click()
        await count(1)
        await page.clock.runFor(1000)
      }

      const middle = async (name: string) => {
        const box = (await inTop(name).boundingBox())!
        return [box.x + box.width / 2, box.y + box.height / 2] as const
      }

      /** From here on no time passes in the page, so that what leaves stays. */
      const hold = async () => page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000))
      const leaving = () => page.locator('dialog[data-leaving]').waitFor({ state: 'attached' })
      /** Time passes again. Answers once any request made meanwhile was sent. */
      const release = async (remaining = 0) => {
        await page.clock.resume()
        await count(remaining)
        await page.evaluate(() => fetch('/other').then((answer) => answer.text()))
        await page.waitForLoadState('networkidle')
      }

      /** Under the modal, whatever a click that goes through it would reach. */
      const coverPage = () =>
        page.evaluate(() => {
          const behind = document.createElement('button')
          behind.style.cssText = 'position: fixed; inset: 0'
          behind.onclick = () => (window as any).log.push('behind')
          document.body.append(behind)
        })

      const close: Record<string, () => Promise<unknown>> = {
        'Cancel': () => inTop('Cancel').click(),
        'Esc': () => page.keyboard.press('Escape'),
        'code': () => page.evaluate(() => (window as any).closeTask()),
        'forced code': () => page.evaluate(() => (window as any).closeTask({ force: true })),
      }

      for (const gesture of ['click, click', 'Enter, Enter', 'click, Enter']) {
        test(`a form answered at once is sent once (${gesture})`, async ({ assert }) => {
          await open()
          const save = await middle('Save')
          const act = (how: string) =>
            how === 'click' ? page.mouse.click(...save) : page.keyboard.press('Enter')
          const [first, second] = gesture.split(', ')
          await field().focus()
          await hold()
          await act(first)
          await leaving()
          await act(second)
          await release()
          assert.equal(puts, 1)
          assert.deepEqual(await closing(), ['closed', 'opener', 'left'])
        })
      }

      for (const [way, closeIt] of Object.entries(close)) {
        test(`closed by ${way}, it takes no click and no key`, async ({ assert }) => {
          await open()
          await coverPage()
          const targets = [await middle('Act'), await middle('Portalled'), await middle('Save')]
          await field().focus()
          await hold()
          await closeIt()
          await leaving()
          await page.keyboard.press('Enter')
          for (const target of targets) await page.mouse.click(...target)
          for (const key of ['Enter', 'Tab', 'Enter', 'Tab', 'Space'])
            await page.keyboard.press(key)
          await release()
          assert.equal(puts, 0)
          assert.deepEqual(await acts(), [])
          assert.deepEqual(
            await closing(),
            way === 'forced code' ? closedOnce.slice(1) : closedOnce
          )
          assert.equal(await focused(), 'Task')
        })
      }

      test('a native dialog open inside it takes none either', async ({ assert }) => {
        await open()
        await inTop('Ask').click()
        const sure = await middle('Sure')
        await inTop('Sure').click()
        assert.deepEqual(await acts(), ['act asked'])
        await hold()
        await close.code()
        await leaving()
        await page.keyboard.press('Enter')
        await page.mouse.click(...sure)
        await release()
        assert.deepEqual(await acts(), ['act asked'])
        assert.deepEqual(await closing(), closedOnce)
      })

      test('closing again while it leaves changes nothing', async ({ assert }) => {
        await open()
        const [cancel, outside] = [await middle('Cancel'), [5, 5] as const]
        await hold()
        await close.Cancel()
        await leaving()
        await page.mouse.click(...cancel)
        await page.mouse.click(...outside)
        await close.Esc()
        await close.code()
        await close['forced code']()
        await release()
        assert.deepEqual(await closing(), closedOnce)
      })

      test('a refused close leaves everything working', async ({ assert }) => {
        await open('/items?variant=guarded')
        await field().fill('Typed')
        await close.Cancel()
        await close.Esc()
        await close.code()
        await inTop('Act').click()
        await inTop('Portalled').click()
        assert.deepEqual(await acts(), ['act 0', 'act portal'])
        assert.equal(await field().inputValue(), 'Typed')
        await field().press('Enter')
        await count(0)
        assert.equal(puts, 1)
      })

      test('a deep link whose close failed still works', async ({ assert }) => {
        await visit('/items/task')
        await count(1)
        await field().fill('Typed')
        await page.route('**/items', (route) => route.fulfill({ status: 500 }))
        const failed = page.waitForResponse('**/items')
        await close.Cancel()
        // On its way, and then failed.
        await inTop('Act').click()
        await failed
        await inTop('Act').click()
        assert.deepEqual(await acts(), ['act 0', 'act 0'])
        assert.equal(await field().inputValue(), 'Typed')
        await page.unroute('**/items')
        await field().press('Enter')
        await count(0)
        assert.equal(puts, 1)
      })

      test('over another modal, it takes the click and gives the keyboard back', async ({
        assert,
      }) => {
        await open()
        await link('Another').click()
        await count(2)
        await page.clock.runFor(1000)
        const act = await middle('Act')
        await hold()
        await close.Cancel()
        await leaving()
        await page.mouse.click(...act)
        await page.keyboard.press('Enter')
        await release(1)
        assert.deepEqual(await acts(), [])
        assert.deepEqual(await closing(), ['before', 'closed'])
        assert.equal(await focused(), 'Another')

        await page.mouse.click(...(await middle('Act')))
        assert.deepEqual(await acts(), ['act 0'])
        await field().press('Enter')
        await count(0)
        assert.equal(puts, 1)
      })

      test('below another modal, it goes and the one on top still works', async ({ assert }) => {
        await open()
        await page.evaluate(() => ((window as any).closeBelow = (window as any).closeTask))
        await link('Another').click()
        await count(2)
        await page.clock.runFor(1000)
        await hold()
        await page.evaluate(() => (window as any).closeBelow())
        await leaving()
        await inTop('Act').click()
        assert.deepEqual(await acts(), ['act 1'])
        await release(1)
        await inTop('Act').click()
        assert.lengthOf(await acts(), 2)
      })

      test('opened again after it left, it works', async ({ assert }) => {
        await open()
        for (const total of [1, 2]) {
          await inTop('Act').click()
          await field().press('Enter')
          await count(0)
          assert.equal(puts, total)
          assert.lengthOf(await acts(), total)
          await link('Task').click()
          await count(1)
        }
      })

      test('a local modal opened again while it leaves is seen and works', async ({ assert }) => {
        await visit('/items')
        const openLocal = () => link('Local').evaluate((it: HTMLElement) => it.click())
        await openLocal()
        await count(1)
        await page.clock.runFor(1000)
        await hold()
        await close.Esc()
        await leaving()
        await openLocal()
        await page.clock.runFor(1000)
        await page.clock.resume()
        await count(1)
        await inTop('Act').click()
        assert.deepEqual(await acts(), ['act local'])
        await page.waitForFunction(
          () => getComputedStyle(document.querySelector('dialog[open] .im-panel')!).opacity === '1'
        )
        await close.Esc()
        await count(0)
        assert.deepEqual(await closing(), ['left', 'left'])
      })

      test('a local modal opened again and closed while it leaves goes too', async ({ assert }) => {
        await visit('/items')
        const openLocal = () => link('Local').evaluate((it: HTMLElement) => it.click())
        await openLocal()
        await count(1)
        await page.clock.runFor(1000)
        await hold()
        await close.Esc()
        await leaving()
        await openLocal()
        await page.evaluate(() => (window as any).closeAll())
        await release()
        await page.waitForFunction(() => !document.querySelector('dialog[data-modal-id]'))
        assert.deepEqual(await closing(), ['left', 'left'])
        await openLocal()
        await inTop('Act').click()
        assert.deepEqual(await acts(), ['act local'])
      })

      test('with less motion it goes at once, whenever that is asked', async ({ assert }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await open()
        await hold()
        await close.Cancel()
        await count(0) // with the clock stopped: nothing was waited for
        assert.deepEqual(await closing(), closedOnce)
        assert.equal(await focused(), 'Task')
        await page.clock.resume()

        await link('Task').click()
        await count(1)
        await page.emulateMedia({ reducedMotion: 'no-preference' })
        await hold()
        await close.Cancel()
        await leaving()
        await release()
        assert.deepEqual(await closing(), [...closedOnce, ...closedOnce])
      })

      const changes: Record<string, () => Promise<unknown>> = {
        'less motion is asked': () => page.emulateMedia({ reducedMotion: 'reduce' }),
        'less motion is asked and taken back': async () => {
          await page.emulateMedia({ reducedMotion: 'reduce' })
          await page.emulateMedia({ reducedMotion: 'no-preference' })
        },
        'its transition is removed': () =>
          page.addStyleTag({ content: '.im-panel { transition: none !important }' }),
      }
      for (const [what, change] of Object.entries(changes)) {
        test(`it goes all the same when ${what} while it leaves`, async ({ assert }) => {
          await open()
          const act = await middle('Act')
          await hold()
          await close.Cancel()
          await leaving()
          await change()
          await page.mouse.click(...act)
          await release()
          assert.deepEqual(await acts(), [])
          assert.deepEqual(await closing(), closedOnce)
          assert.equal(await focused(), 'Task')
        })
      }

      /** The panel's CSS, the wait it asks for in ms, and whether less motion is asked. */
      const enters = '.im-panel { transition-duration: 300ms }'
      const own = (css: string) => `${enters} .im-dialog[data-leaving] .im-panel { ${css} }`
      const waits: Record<string, [css: string, wait: number, reduced?: boolean]> = {
        'shorter than the way in': [own('transition-duration: 100ms'), 100],
        'longer than the way in': [own('transition-duration: 600ms'), 600],
        'none': [own('transition: none'), 0],
        'of zero': [own('transition-duration: 0s'), 0],
        'the same both ways': [enters, 300],
        'an animation': [
          `@keyframes gone { to { opacity: 0 } } ${own('transition: none; animation: gone 500ms')}`,
          500,
        ],
        'that of no animation': [own('transition: none; animation-duration: 500ms'), 0],
        'longer, but less motion is asked': [own('transition-duration: 600ms'), 0, true],
        'not that of a shorter backdrop': [
          `${own('transition-duration: 400ms')} .im-dialog::backdrop { transition-duration: 50ms }`,
          400,
        ],
        'not that of a longer backdrop': [
          `${own('transition-duration: 100ms')} .im-dialog::backdrop { transition-duration: 600ms }`,
          100,
        ],
      }
      for (const [what, [css, wait, reduced]] of Object.entries(waits)) {
        test(`it stays as long as its way out lasts: ${what}`, async ({ assert }) => {
          if (reduced) await page.emulateMedia({ reducedMotion: 'reduce' })
          await visit('/items')
          await page.addStyleTag({ content: css })
          await link('Task').click()
          await count(1)
          await page.clock.runFor(1000)
          await hold()
          await close.Cancel()
          if (wait > 0) {
            await leaving()
            await page.clock.runFor(wait)
            assert.equal(await page.locator('dialog.im-dialog[open]').count(), 1)
            await page.clock.runFor(50)
          }
          await count(0) // the clock is stopped: nothing more was waited for
          assert.deepEqual(await closing(), closedOnce)
          assert.equal(await focused(), 'Task')
        })
      }

      test('closed while it enters, it stays as long as its way out lasts', async ({ assert }) => {
        await visit('/items')
        await page.addStyleTag({
          content: `.im-panel { transition-duration: 5s }
            .im-dialog[data-leaving] .im-panel { transition-duration: 100ms }`,
        })
        await link('Task').click()
        await count(1)
        await hold()
        await close.code()
        await leaving()
        await page.clock.runFor(150)
        await count(0)
        assert.deepEqual(await closing(), closedOnce)
        assert.equal(await focused(), 'Task')
      })

      test('closed before it finished entering, time after time', async ({ assert }) => {
        await visit('/items')
        for (let i = 0; i < 3; i++) {
          await link('Task').click()
          await count(1)
          await close.Esc()
          await count(0)
          await page.waitForFunction(() => !document.querySelector('dialog[data-modal-id]'))
        }
        assert.deepEqual(await closing(), [...closedOnce, ...closedOnce, ...closedOnce])
        assert.equal(await focused(), 'Task')
      })
    })
  }
}
