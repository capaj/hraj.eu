import { fileURLToPath } from 'node:url'
import { test, expect } from './fixtures'

test('Payment mode summary opens a modal; save applies the choice and cancel discards it', async ({
  page,
  capture
}) => {
  // The real form's native date minimum is rendered with the server's current date.
  await page.clock.setFixedTime(new Date())
  await page.goto('/scenarios/event-payment-modes')
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', 'true')
  const settings = page.getByTestId('event-payment-settings')
  const change = settings.getByRole('button', { name: 'Změnit', exact: true })
  const dialog = page.getByRole('dialog', {
    name: 'Změnit režim placení',
    exact: true
  })
  const optional = dialog.getByRole('radio', { name: /^Bez placení předem/ })
  const free = dialog.getByRole('radio', { name: /^Zadarmo/ })
  const trust = dialog.getByRole('radio', {
    name: /^Platba předem na dobré slovo/
  })
  const fio = dialog.getByRole('radio', {
    name: /^Platba předem ověřená Fio bankou/
  })
  const save = dialog.getByRole('button', { name: 'Uložit', exact: true })
  const output = page.getByLabel('Submitted payment settings', { exact: true })
  const submit = page
    .getByRole('main')
    .getByRole('button', { name: 'Vytvořit událost', exact: true })
  const paidSettings = (paymentMode: string, requirePayment: boolean) =>
    JSON.stringify({ paymentMode, requirePayment, price: 1800, paymentDetails: '' })

  await expect(settings).toContainText('Bez placení předem')
  await expect(settings.getByRole('radio')).toHaveCount(0)
  await expect(dialog).toHaveCount(0)
  await capture('event-payment-modes', settings)
  await submit.click()
  await expect(output).toHaveText(paidSettings('manual', false))

  await change.click()
  await expect(dialog.getByRole('radio')).toHaveCount(4)
  await expect(optional).toBeChecked()
  await expect(fio).toBeEnabled()
  await expect(page.locator('#fio-token')).toHaveCount(0)
  await free.check()
  await expect(dialog).toBeInViewport({ ratio: 1 })
  await capture('event-payment-mode-dialog', dialog)
  await trust.check()
  await dialog.getByRole('button', { name: 'Zrušit', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(settings).toContainText('Bez placení předem')
  await expect(change).toBeFocused()

  await change.click()
  await expect(optional).toBeChecked()
  await trust.check()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(change).toBeFocused()
  await change.click()
  await expect(optional).toBeChecked()
  await trust.check()
  await save.click()
  await expect(settings).toContainText('Platba předem na dobré slovo')
  await expect(dialog).toHaveCount(0)
  // Saving the modal must not submit the surrounding event form.
  await expect(output).toHaveText(paidSettings('manual', false))
  await submit.click()
  await expect(output).toHaveText(paidSettings('manual', true))

  await page.getByLabel('Saved Fio token', { exact: true }).uncheck()
  await change.click()
  await expect(fio).toBeDisabled()
  await expect(optional).toBeEnabled()
  await expect(free).toBeEnabled()
  await expect(trust).toBeEnabled()
  await capture('event-payment-modes-no-token', dialog)
  await trust.check()
  await save.click()
  await expect(output).toHaveText('')
  await submit.click()
  await expect(output).toHaveText(paidSettings('manual', true))

  await page.getByLabel('Saved Fio token', { exact: true }).check()
  await change.click()
  await fio.check()
  await expect(fio).toBeChecked()
  await save.click()
  await expect(settings).toContainText('Platba předem ověřená Fio bankou')
  await expect(settings.getByRole('radio')).toHaveCount(0)
  await capture('event-payment-modes-fio', settings)
  await submit.click()
  await expect(output).toHaveText(paidSettings('fio', true))

  await change.click()
  await free.check()
  await expect(dialog.getByText(/pevná cena za hráče/i)).toHaveCount(0)
  await save.click()
  await expect(settings).toContainText('Zadarmo')
  await expect(page.getByRole('heading', { name: 'Platba (nepovinná)' })).toHaveCount(0)
  await submit.click()
  await expect(output).toHaveText(JSON.stringify({ paymentMode: 'free', requirePayment: false }))
  await change.click()
  await expect(free).toBeChecked()
  await save.click()

  await page.getByLabel('Payment settings locked', { exact: true }).check()
  await expect(change).toBeDisabled()
  await expect(dialog).toHaveCount(0)
})

test('Free events hide payment cards even when their organizer takes payments on other events', async ({
  page,
  capture
}) => {
  // Leaflet needs an advancing clock to finish fading in the map tiles.
  await page.clock.setSystemTime(new Date())
  await page.route('https://unpkg.com/leaflet@1.9.4/dist/leaflet.css', (route) =>
    route.fulfill({
      path: fileURLToPath(new URL('../node_modules/leaflet/dist/leaflet.css', import.meta.url))
    })
  )
  await page.route('https://*.tile.openstreetmap.org/**', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><path fill="#e8f0e9" d="M0 0h256v256H0z"/><path stroke="#d5ded6" fill="none" d="M0 64h256M0 128h256M0 192h256M64 0v256M128 0v256M192 0v256"/></svg>'
    })
  )
  const scenario = '/scenarios/event-payment-modes'
  const paymentCards = page.getByRole('heading', {
    name: /^(Platba|Potvrzování plateb|Čeká na platbu|QR kódy)$/
  })
  const players = page.getByRole('button', { name: 'Kdo hraje' })
  const paidMark = page.getByLabel('Zaplaceno', { exact: true })
  const venuePrice = page.getByText(/1800 CZK \/ hod/)

  await page.goto(`${scenario}?detail=paid`)
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', 'true')
  await expect(paymentCards).toHaveCount(4)
  await expect(venuePrice).toBeVisible()
  await players.click()
  await expect(paidMark).toBeVisible()

  await page.goto(`${scenario}?detail=free`)
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', 'true')
  await expect(page.getByRole('heading', { name: 'Večerní fotbal v Letňanech' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Zablokovat hráče', exact: true })).toBeVisible()
  await players.click()
  await expect(page.getByText('Anna Dvořáková', { exact: true })).toBeVisible()
  await expect(paymentCards).toHaveCount(0)
  await expect(paidMark).toHaveCount(0)
  await expect(venuePrice).toHaveCount(0)
  await expect(page.locator('.leaflet-tile-loaded').first()).toHaveCSS('opacity', '1')
  await capture('free-event-detail')

  await page.goto(`${scenario}?detail=free&asPlayer=true`)
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', 'true')
  await expect(page.getByRole('button', { name: 'Připojit se ke hře', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Přidat se a zaplatit', exact: true })).toHaveCount(0)
  await expect(paymentCards).toHaveCount(0)
})

test('Fio connection cache stays private when accounts switch in the same tab', async ({
  page,
  capture
}) => {
  await page.clock.setFixedTime(new Date())
  await page.goto('/scenarios/event-payment-modes')
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', 'true')
  const view = page.getByLabel('Preview view', { exact: true })
  const user = page.getByLabel('Signed-in user', { exact: true })
  const account = page.getByText(/2400222222\/2010/)
  const token = page.getByLabel('API token pouze pro čtení', { exact: true })
  await view.selectOption('profile')
  await expect(account).toBeVisible()
  await page
    .getByRole('button', { name: 'Nahradit token', exact: true })
    .click()
  await token.fill('T'.repeat(64))

  await user.selectOption('other-organizer')
  await expect(account).toHaveCount(0)
  await expect(token).toHaveValue('')
  await capture('fio-cache-other-user', page.getByTestId('profile-fio-preview'))
  await view.selectOption('event')
  const change = page
    .getByTestId('event-payment-settings')
    .getByRole('button', { name: 'Změnit', exact: true })
  const fio = page.getByRole('radio', {
    name: /^Platba předem ověřená Fio bankou/
  })
  await change.click()
  await expect(fio).toBeDisabled()
  await page.keyboard.press('Escape')

  await view.selectOption('profile')
  await user.selectOption('')
  await expect(account).toHaveCount(0)
  await expect(token).toHaveCount(0)
  await view.selectOption('event')
  await change.click()
  await expect(fio).toBeDisabled()
  await page.keyboard.press('Escape')

  await user.selectOption('organizer')
  await change.click()
  await expect(fio).toBeEnabled()
  await page.keyboard.press('Escape')
  await view.selectOption('profile')
  await expect(account).toBeVisible()
  await expect(token).toHaveCount(0)
})
