import { test } from '@japa/runner'
import playwright, { type Browser, type Page } from 'playwright'

import { startServer } from './server.ts'

/*
 * The content is mounted before the modal opens, and may make the browser work out its
 * style by then: Chromium and WebKit do when a form with a <textarea> is read. The way in has to
 * play all the same. These ask the browser what moves, not what the CSS says.
 */

type Engine = 'chromium' | 'firefox' | 'webkit'
const engines = (process.env.BROWSERS ?? 'chromium,firefox,webkit').split(',') as Engine[]

for (const engine of engines) {
  for (const adapter of ['react', 'vue']) {
    test.group(`browser | entering | ${engine} | ${adapter}`, (group) => {
      let browser: Browser
      let server: Awaited<ReturnType<typeof startServer>>
      let page: Page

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
        return () => context.close()
      })

      const count = (expected: number) =>
        page.waitForFunction(
          (total) => document.querySelectorAll('dialog.im-dialog[open]').length === total,
          expected
        )
      const open = async (opener: string, url = '/items') => {
        await page.goto(url)
        // Long enough to still be under way when it is looked at.
        await page.addStyleTag({
          content: '.im-panel, .im-dialog::backdrop { transition-duration: 60s }',
        })
        await page.getByRole('link', { name: opener, exact: true }).click()
        await count(1)
      }
      const panel = () => page.locator('dialog[open] .im-panel')

      /** What moves in the panel, how it looks at the start, and how it looks at the end. */
      const motion = () =>
        panel().evaluate((element) => {
          const animations = element.getAnimations()
          const look = () => {
            const { opacity, transform } = getComputedStyle(element)
            const { a, e } = new DOMMatrix(transform)
            // Rounded: the browsers differ in the last digits.
            const [seen, scale, aside] = [Number(opacity), a, e / element.clientWidth].map(
              (value) => Number(value.toFixed(2))
            )
            return { opacity: seen, scale, aside }
          }
          for (const animation of animations) animation.currentTime = 0
          const from = look()
          for (const animation of animations) animation.finish()
          return { moving: animations.length, from, to: look() }
        })

      const shown = { opacity: 1, scale: 1, aside: 0 }
      const ways: Record<string, { opacity: number; scale: number; aside: number }> = {
        'Message': { opacity: 0, scale: 0.97, aside: 0 },
        'Message aside': { opacity: 0, scale: 1, aside: 1 },
      }
      for (const [opener, from] of Object.entries(ways)) {
        for (const variant of ['read', 'measured']) {
          test(`it enters after its form was ${variant} (${opener})`, async ({ assert }) => {
            await open(opener, `/items?variant=${variant}`)
            assert.deepEqual(await motion(), { moving: 2, from, to: shown })
          })
        }
      }

      test('the content can be measured when it is mounted', async ({ assert }) => {
        await open('Message', '/items?variant=measured')
        const field = page.getByLabel('Name')
        assert.isAbove(await field.evaluate((element) => element.clientHeight), 100)
      })

      test('a display set on the dialog itself is kept', async ({ assert }) => {
        await open('Message', '/items?variant=styled')
        const inline = await page.locator('dialog[open]').evaluate(({ style }: HTMLElement) => ({
          display: style.getPropertyValue('display'),
          priority: style.getPropertyPriority('display'),
          other: style.getPropertyValue('outline-offset'),
        }))
        assert.deepEqual(inline, { display: 'grid', priority: 'important', other: '3px' })
        assert.deepEqual(await motion(), { moving: 2, from: ways.Message, to: shown })
      })

      test('with less motion it is there at once', async ({ assert }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await open('Message')
        assert.deepEqual(await motion(), { moving: 0, from: shown, to: shown })
      })

      test('kept open against the browser, it does not enter again', async ({ assert }) => {
        await open('Message', '/items?variant=explicit')
        await motion()
        await page.evaluate(() => {
          const dialog = document.querySelector('dialog[open]')!
          dialog.addEventListener('close', () => Object.assign(window, { closedByBrowser: true }))
        })
        for (let i = 0; i < 7; i++) {
          await page.keyboard.press('Escape')
          await page.waitForTimeout(60)
        }
        await count(1)
        // Firefox and WebKit may never close it by themselves.
        if (engine === 'chromium')
          assert.isTrue(await page.evaluate(() => (window as any).closedByBrowser))
        const { moving } = await motion()
        assert.equal(moving, 0)
      })
    })
  }
}
