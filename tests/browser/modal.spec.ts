import { test } from '@japa/runner'
import playwright, { type Browser, type Locator, type Page } from 'playwright'

import { startServer } from './server.ts'

type Engine = 'chromium' | 'firefox' | 'webkit'

/** `BROWSERS=chromium npm run test:browser` runs a single one. */
const engines = (process.env.BROWSERS ?? 'chromium,firefox,webkit').split(',') as Engine[]

const dialogs = (page: Page) => page.locator('dialog.im-dialog')
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true })
const name = (page: Page) => page.getByLabel('Name').last()
const address = (page: Page) => page.evaluate(() => location.pathname + location.search)
const log = (page: Page) => page.evaluate(() => (window as any).log as string[])
const settle = (page: Page) => page.waitForTimeout(200)

async function esc(page: Page, times = 1) {
  for (let i = 0; i < times; i++) {
    await page.keyboard.press('Escape')
    await page.waitForTimeout(60)
  }
}

async function count(page: Page, expected: number) {
  await page.waitForFunction(
    (total) => document.querySelectorAll('dialog.im-dialog[open]').length === total,
    expected
  )
}

for (const engine of engines) {
  for (const adapter of ['react', 'vue']) {
    test.group(`browser | ${engine} | ${adapter}`, (group) => {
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

      const visit = async (url: string) => {
        await page.goto(url)
        await page.locator('h1').waitFor()
      }
      const open = async (opener = 'Edit', url = '/items') => {
        await visit(url)
        await link(page, opener).click()
        await count(page, 1)
      }

      test('Esc closes what is open inside first, then the modal', async ({ assert }) => {
        await open()
        await button(page, 'Tips').click()
        await esc(page)
        assert.isFalse(await page.locator('#tips').isVisible())
        await count(page, 1)

        await esc(page)
        await count(page, 0)
        assert.deepEqual(await log(page), ['before', 'closed', 'opener', 'left'])
        assert.equal(await page.evaluate(() => document.activeElement?.textContent), 'Edit')
      })

      test('closeExplicitly holds however many times Esc is pressed', async ({ assert }) => {
        await open('Edit', '/items?variant=explicit')
        await esc(page, 7)
        await page.mouse.click(3, 3)
        await count(page, 1)
        assert.deepEqual(await log(page), [])

        await button(page, 'Dismiss').click()
        await count(page, 0)
        assert.deepEqual(await log(page), ['before', 'closed', 'opener', 'left'])
      })

      test('a refused close keeps the modal and what was typed', async ({ assert }) => {
        await open('Edit', '/items?variant=guarded')
        await name(page).fill('Grace')

        await esc(page)
        await button(page, 'Stay').click()
        await button(page, 'Cancel').click()
        await button(page, 'Stay').click()
        await button(page, 'Close all').click()
        await button(page, 'Stay').click()
        await page.mouse.click(3, 3)
        await button(page, 'Stay').click()
        assert.deepEqual(await log(page), ['before', 'before', 'before', 'before'])

        // The browser stops asking after a few in a row and closes the <dialog>.
        await esc(page, 6)
        await count(page, 1)
        assert.equal(await name(page).inputValue(), 'Grace')
        assert.lengthOf(await log(page), 10)
      })

      test('a forced close, once confirmed, does not ask again', async ({ assert }) => {
        await open('Edit', '/items?variant=guarded')
        await name(page).fill('Grace')
        await esc(page)
        await button(page, 'Discard').click()
        await count(page, 0)
        assert.deepEqual(await log(page), ['before', 'closed', 'opener', 'left'])
      })

      test('nested modals close one at a time, from the top', async ({ assert }) => {
        await open()
        await link(page, 'Another').click()
        await count(page, 2)
        await esc(page)
        await count(page, 1)
        assert.deepEqual(await log(page), ['before', 'closed'])
        assert.equal(await page.evaluate(() => document.activeElement?.textContent), 'Another')

        await esc(page)
        await count(page, 0)
      })

      for (const answer of ['Refuse', 'Accept']) {
        test(`deep link: a form in the modal on top does not open the one below again (${answer})`, async ({
          assert,
        }) => {
          await visit('/items/edit')
          await count(page, 1)
          await name(page).fill('Typed')
          await link(page, 'Note').click()
          await count(page, 2)

          await Promise.all([
            page.waitForResponse((it) => it.request().method() === 'GET'),
            button(page, answer).click(),
          ])
          await settle(page)
          await count(page, 2)
          assert.equal(await dialogs(page).last().getAttribute('aria-label'), 'Note')
          assert.equal(await name(page).inputValue(), 'Typed')
        })
      }

      test('deep link: two records in the same component keep apart', async ({ assert }) => {
        await visit('/items/1/edit')
        await count(page, 1)
        const record = (id: number) => page.locator(`dialog[aria-label="Record ${id}"]`)
        const field = (id: number) => record(id).getByLabel('Name')
        const text = (id: number) => record(id).locator('p').first().textContent()
        const save = async () => {
          const answer = page.waitForResponse((it) => it.request().method() === 'GET')
          await record(2).getByRole('button', { name: 'Save' }).click()
          await answer
          await settle(page)
          await count(page, 2)
        }

        await field(1).fill('First, typed')
        await record(1).getByRole('link', { name: 'Second' }).click()
        await count(page, 2)
        const before = [await text(1), await text(2)]

        await field(2).fill('x')
        await save()
        assert.deepEqual([await text(1), await text(2)], before)
        assert.equal(await field(1).inputValue(), 'First, typed')
        assert.equal(await field(2).inputValue(), 'x')
        assert.equal(await record(1).getByRole('alert').count(), 0)
        assert.equal(await record(2).getByRole('alert').count(), 1)
        const calls = async () => {
          const lines = await log(page)
          return lines.filter((it) => !it.startsWith('visit'))
        }
        assert.deepEqual(await calls(), ['opened', 'error 2'])

        await field(2).fill('Second, typed')
        await save()
        // The page brings the record below again, and that one alone is updated.
        assert.notEqual(await text(1), before[0])
        assert.include(await text(1), 'Ada, saved')
        assert.equal(await text(2), before[1])
        assert.equal(await field(1).inputValue(), 'First, typed')
        assert.equal(await field(2).inputValue(), 'Second, typed')
        assert.equal(await record(2).getByRole('alert').count(), 0)

        await record(2).getByRole('button', { name: 'Cancel' }).click()
        await count(page, 1)
        assert.equal(await dialogs(page).getAttribute('aria-label'), 'Record 1')
        assert.equal(await field(1).inputValue(), 'First, typed')
        assert.equal(await address(page), '/items/1/edit')
        assert.deepEqual(await calls(), ['opened', 'error 2', 'success 2', 'closed 2', 'opener'])
      })

      test('a drag across the edge of the modal, either way, does not close it', async ({
        assert,
      }) => {
        await open()
        await name(page).fill('Grace')
        const at = async (target: Locator) => {
          const box = (await target.boundingBox())!
          return [box.x + 20, box.y + 5] as const
        }
        const outside = [5, 5] as const
        const field = await at(name(page))
        const handle = await at(page.getByText('Handle'))
        for (const [from, to] of [
          [handle, outside],
          [outside, field],
          [field, outside],
        ]) {
          await page.mouse.move(...from)
          await page.mouse.down()
          await page.mouse.move(...to, { steps: 4 })
          await page.mouse.up()
          await settle(page)
          assert.deepEqual(await log(page), [], `from ${from} to ${to}`)
        }
        assert.equal(await name(page).inputValue(), 'Grace')

        await page.mouse.click(...outside)
        await count(page, 0)
      })

      test('a click sent by a test closes it, after a real one inside', async () => {
        await open()
        await name(page).click()
        await dialogs(page).evaluate((it: HTMLElement) => it.click())
        await count(page, 0)
      })

      for (const opener of ['Edit', 'Wrapped', 'With nothing', 'Full page']) {
        test(`a click for a new tab is left to the browser (${opener})`, async ({ assert }) => {
          await visit('/items')
          const [tab] = await Promise.all([
            page.context().waitForEvent('page'),
            link(page, opener).click({ modifiers: ['ControlOrMeta'] }),
          ])
          await tab.waitForURL(opener === 'Full page' ? '**/other' : '**/items/edit')
          await settle(page)
          assert.equal(await dialogs(page).count(), 0)
        })
      }

      test('a link with data, which its address does not have, opens the modal', async ({
        assert,
      }) => {
        await visit('/items')
        const [request] = await Promise.all([
          page.waitForRequest('**/items/edit*'),
          link(page, 'With data').click({ modifiers: ['ControlOrMeta'] }),
        ])
        assert.include(request.url(), 'month=5')
        await count(page, 1)
      })

      test('a link with headers, which a new tab would not send, opens the modal', async ({
        assert,
      }) => {
        await visit('/items')
        await link(page, 'With headers').click({ modifiers: ['ControlOrMeta'] })
        await count(page, 1)
        assert.equal(await name(page).inputValue(), 'Grace')
        assert.lengthOf(page.context().pages(), 1)
      })

      test('a refused opening shows nothing, is told once, and can be retried', async ({
        assert,
      }) => {
        await visit('/items')
        await link(page, 'Refused').click()
        await page.waitForFunction(() => (window as any).log.length > 0)
        await settle(page)
        assert.deepEqual(await log(page), ['refused 403'])
        assert.equal(await dialogs(page).count(), 0)
        assert.equal(await address(page), '/items')

        await link(page, 'Edit').click()
        await count(page, 1)
      })

      test('a POST opening carries the CSRF token', async ({ assert }) => {
        await open('New')
        assert.equal(await name(page).inputValue(), 'Draft')
      })

      test('a redirect to another page can be refused, and keeps its message', async ({
        assert,
      }) => {
        await visit('/items')
        await page.getByLabel('Search').fill('Typed')
        const asked: string[] = []
        page.on('dialog', async (dialog) => {
          asked.push(dialog.message())
          await (asked.length === 1 ? dialog.dismiss() : dialog.accept())
        })
        await page.evaluate(() => {
          ;(window as any).router.on('before', () => confirm('Leave?'))
        })

        await link(page, 'Private').click()
        await settle(page)
        assert.deepEqual(asked, ['Leave?'])
        assert.equal(await address(page), '/items')
        assert.equal(await page.getByLabel('Search').inputValue(), 'Typed')

        await link(page, 'Private').click()
        await page.locator('#notice').waitFor()
        assert.equal(await address(page), '/login')
        assert.equal(await page.locator('#notice').textContent(), 'Expired, Expired')
        assert.lengthOf(asked, 2)
      })

      test('a redirect to the page on screen, answered in part, is visited', async ({ assert }) => {
        await visit('/items')
        await link(page, 'Private filter').click()
        await page.waitForURL('**/items?page=2')
        await settle(page)
        assert.deepEqual(await log(page), ['visit /items'])
      })

      test('a modal answered after its page was left does not open', async ({ assert }) => {
        await visit('/items')
        await page.route('**/items/edit', async (route) => {
          await page.waitForTimeout(400)
          await route.continue().catch(() => {})
        })
        await link(page, 'Edit').click()
        await page.evaluate(() => (window as any).router.visit('/other'))
        await page.getByRole('heading', { name: 'Other' }).waitFor()
        await page.waitForTimeout(600)
        assert.equal(await dialogs(page).count(), 0)
      })

      test('a refused form keeps the modal, though the query comes back rewritten', async ({
        assert,
      }) => {
        await open('Edit', '/items?roles[]=a&roles[]=b')
        await name(page).fill('x')
        await button(page, 'Save').click()
        await page.getByRole('alert').waitFor()
        assert.include(decodeURIComponent(await address(page)), 'roles[0]=a')
        assert.equal(await name(page).inputValue(), 'x')
        assert.deepEqual(await log(page), ['visit /items'])

        await name(page).fill('Grace')
        await button(page, 'Save').click()
        await count(page, 0)
        assert.equal(await address(page), '/items')
      })

      test('a refused form keeps the modal, though the query is dropped', async ({ assert }) => {
        await open('Edit', '/items?dropped&page=2')
        await name(page).fill('x')
        await button(page, 'Save').click()
        await page.getByRole('alert').waitFor()
        await settle(page)
        assert.equal(await address(page), '/items')
        assert.equal(await name(page).inputValue(), 'x')
      })

      test('another context closes the modal, even with errors on its page', async ({ assert }) => {
        await open('Edit', '/items?page=1')
        await page.context().addCookies([{ name: 'refused', value: '1', url: server.url }])
        await page.evaluate(() => (window as any).router.visit('/items?page=2'))
        await count(page, 0)
        assert.equal(await address(page), '/items?page=2')
      })

      test('another page closes the modal', async ({ assert }) => {
        await open('Edit', '/items?page=1')
        await page.evaluate(() => (window as any).router.visit('/items?page=2'))
        await count(page, 0)
        assert.equal(await address(page), '/items?page=2')
      })

      test('deep link: <InfiniteScroll> writing its page in the address keeps the modal', async ({
        assert,
      }) => {
        await visit('/feed/edit')
        await count(page, 1)
        await name(page).fill('Grace')
        await page.waitForURL('**/feed/edit?page=2')
        await settle(page)
        await count(page, 1)
        assert.equal(await name(page).inputValue(), 'Grace')

        await button(page, 'Cancel').click()
        await count(page, 0)
        assert.equal(await address(page), '/feed?page=2')
      })

      for (const failure of ['offline', '403', '404', '500', 'cancelled']) {
        test(`deep link: a close that ends in ${failure} loses nothing`, async ({ assert }) => {
          await visit('/items/edit')
          await count(page, 1)
          await name(page).fill('Grace')

          if (failure === 'offline') {
            await page.context().setOffline(true)
          } else if (failure === 'cancelled') {
            await page.route('**/items', () => {}) // never answers
          } else {
            await page.route('**/items', (route) => route.fulfill({ status: Number(failure) }))
          }
          await button(page, 'Cancel').click()
          await settle(page)
          if (failure === 'cancelled') {
            await page.evaluate(() => (window as any).router.cancelAll())
            await settle(page)
          }
          await count(page, 1)
          assert.equal(await name(page).inputValue(), 'Grace')
          assert.equal(await address(page), '/items/edit')
          assert.deepEqual(await log(page), ['before', 'visit /items'])

          await page.context().setOffline(false)
          await page.unroute('**/items')
          await button(page, 'Cancel').click()
          await count(page, 0)
          assert.equal(await address(page), '/items')
          assert.deepEqual(await log(page), [
            ...['before', 'visit /items'],
            ...['before', 'visit /items', 'closed'],
          ])
        })
      }

      test('deep link: closing again while it leaves changes nothing', async ({ assert }) => {
        await visit('/items/edit')
        await count(page, 1)
        await page.route('**/items', async (route) => {
          await page.waitForTimeout(400)
          await route.continue()
        })
        for (let i = 0; i < 3; i++) await button(page, 'Cancel').click({ noWaitAfter: true })
        await count(page, 0)
        assert.deepEqual(await log(page), ['before', 'visit /items', 'closed'])
      })

      test('a visit that brings a modal over its own page can be closed', async ({ assert }) => {
        await visit('/items')
        await page.route('**/items/edit', async (route) => {
          const response = await route.fetch()
          await route.fulfill({ response, json: { ...(await response.json()), url: '/items' } })
        })
        await page.evaluate(() => (window as any).router.visit('/items/edit'))
        await count(page, 1)
        await button(page, 'Cancel').click()
        await count(page, 0)
        assert.deepEqual(await log(page), ['visit /items/edit', 'before', 'visit /items', 'closed'])
      })

      test('history: Back closes the modal, and a close by hand takes the entry back', async ({
        assert,
      }) => {
        await visit('/other')
        await open('Edit with history')
        await page.goBack()
        await count(page, 0)
        assert.equal(await address(page), '/items')

        await link(page, 'Edit with history').click()
        await count(page, 1)
        await button(page, 'Cancel').click()
        await count(page, 0)
        await settle(page)
        await page.goBack()
        await page.waitForURL('**/other')
      })

      test('history: Back closes the modal after the page behind was updated', async ({
        assert,
      }) => {
        await visit('/other')
        await open('Edit with history')
        await page.evaluate(() => (window as any).router.reload({ only: ['saved'] }))
        await page.waitForLoadState('networkidle')
        await settle(page)
        await page.goBack()
        await count(page, 0)
        assert.equal(await address(page), '/items')
        await page.goBack()
        await page.waitForURL('**/other')
      })

      test('history: closing after an accepted form does not undo it', async ({ assert }) => {
        await open('Edit with history')
        const before = Number(await page.locator('#saved').textContent())
        await name(page).fill('Grace')
        await button(page, 'Save').click()
        await count(page, 0)
        await page.waitForTimeout(400)
        assert.equal(Number(await page.locator('#saved').textContent()), before + 1)
      })

      test('the dialog and its close button have names, and focus starts on the content', async ({
        assert,
      }) => {
        await open()
        await page.getByRole('dialog', { name: 'Edit item', exact: true }).waitFor()
        await button(page, 'Dismiss').waitFor()
        assert.equal(
          await page.evaluate(() => document.activeElement?.getAttribute('aria-label')),
          'Name'
        )
      })

      for (const [width, height] of [
        [320, 568],
        [1280, 720],
      ]) {
        test(`a long modal can be read from top to end at ${width}px`, async ({ assert }) => {
          await page.setViewportSize({ width, height })
          await open('Edit', '/items?variant=long')
          await settle(page)
          const box = await dialogs(page).evaluate((dialog) => {
            const panel = dialog.querySelector('.im-panel')!
            const top = panel.getBoundingClientRect().top
            const scrolled = dialog.scrollTop
            dialog.scrollTop = dialog.scrollHeight
            const { bottom, left, right } = panel.getBoundingClientRect()
            return {
              ...{ top, scrolled, left, right, bottom },
              sideways: dialog.scrollWidth - dialog.clientWidth,
            }
          })
          assert.equal(box.scrolled, 0)
          assert.isAtLeast(box.top, 0)
          assert.isAtMost(Math.floor(box.bottom), height)
          assert.isAtLeast(box.left, 0)
          assert.isAtMost(box.right, width)
          assert.equal(box.sideways, 0)
        })
      }
    })
  }
}
