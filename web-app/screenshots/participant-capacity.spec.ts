import { test, expect } from './fixtures'

test.beforeEach(async ({ page }) => {
  // Match the server clock for the native minimum event date.
  await page.clock.setFixedTime(new Date())
})

test('Maximum players can be cleared and related counts update on commit', async ({
  page,
  capture
}) => {
  await page.goto('/scenarios/participant-capacity')
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', 'true')
  await page.locator('summary').filter({ hasText: /^Účastníci a uzávěrka/ }).click()
  const maximum = page.getByRole('spinbutton', { name: 'Maximální počet hráčů *' })
  const minimum = page.getByRole('slider', { name: 'Minimální počet hráčů *' })
  const ideal = page.getByRole('slider', { name: 'Ideální počet hráčů *' })
  const reserved = page.getByRole('spinbutton', { name: 'Rezervovaná místa' })
  const submitted = page.getByLabel('Submitted event values')

  await expect(maximum).toHaveValue('2')
  await expect(minimum).toBeDisabled()
  await maximum.press('End')
  await maximum.press('Backspace')
  await expect(maximum).toHaveValue('')
  await capture('event-player-capacity-editing', maximum.locator('..'))
  await maximum.press('Enter')
  await expect(submitted).toBeEmpty()

  await maximum.press('1')
  await expect(maximum).toHaveValue('1')
  await expect(minimum).toBeDisabled()
  await maximum.press('Enter')
  await expect(submitted).toBeEmpty()
  await maximum.press('4')
  await expect(maximum).toHaveValue('14')
  await maximum.press('Tab')
  await expect(minimum).toHaveAttribute('max', '14')
  await expect(minimum).toBeEnabled()

  await minimum.press('ArrowRight')
  await minimum.press('ArrowRight')
  await ideal.press('ArrowRight')
  await ideal.press('ArrowRight')
  await reserved.fill('7')
  await maximum.press('ControlOrMeta+a')
  await maximum.press('Backspace')
  await maximum.press('2')
  await expect(maximum).toHaveValue('2')
  await expect(minimum).toHaveValue('4')
  await expect(ideal).toHaveValue('6')
  await expect(reserved).toHaveValue('7')
  await maximum.press('4')
  await maximum.press('Enter')
  await expect(submitted).toHaveText(JSON.stringify({
    maxParticipants: 24,
    minParticipants: 4,
    idealParticipants: 6,
    reservedParticipants: 7,
    coreGroupExclusiveHours: 48,
    price: ''
  }))
  await expect(minimum).toHaveAttribute('max', '24')

  await maximum.fill('2')
  await maximum.press('Tab')
  await expect(minimum).toBeDisabled()
  await expect(ideal).toHaveValue('2')
  await expect(reserved).toHaveValue('1')
})

test('Reserved spots and early access hours can be replaced with multi-digit numbers', async ({
  page,
  capture
}) => {
  await page.goto('/scenarios/participant-capacity')
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', 'true')
  await page.locator('summary').filter({ hasText: /^Účastníci a uzávěrka/ }).click()
  const maximum = page.getByRole('spinbutton', { name: 'Maximální počet hráčů *' })
  const reserved = page.getByRole('spinbutton', { name: 'Rezervovaná místa' })
  const hours = page.getByRole('spinbutton', {
    name: 'Doba trvání časného přístupu od teď (hodiny)'
  })
  const submitted = page.getByLabel('Submitted event values')

  await maximum.fill('14')
  await maximum.press('Tab')
  await expect(reserved).toHaveValue('0')
  await reserved.press('End')
  await reserved.press('Backspace')
  await expect(reserved).toHaveValue('')
  await capture('event-reserved-spots-editing', reserved.locator('..'))
  await reserved.pressSequentially('10')
  await expect(reserved).toHaveValue('10')
  await reserved.fill('14')
  await reserved.press('Enter')
  await expect(submitted).toBeEmpty()
  await reserved.fill('10')

  await page.locator('summary').filter({ hasText: /^Platba/ }).click()
  const totalPrice = page.getByRole('spinbutton', { name: 'Celková cena' })
  await totalPrice.pressSequentially('0.5')
  await expect(totalPrice).toHaveValue('0.5')
  await totalPrice.press('ControlOrMeta+a')
  await totalPrice.press('Backspace')
  await expect(totalPrice).toHaveValue('')
  await totalPrice.pressSequentially('120.5')
  await expect(totalPrice).toHaveValue('120.5')

  await page.locator('summary').filter({ hasText: /^Kdo se může připojit/ }).click()
  await page.getByRole('checkbox', { name: /Povolit soukromý náhled/ }).check()
  await page.getByRole('combobox', { name: 'Základní skupina' }).selectOption('regulars')
  await hours.fill('2')
  await hours.press('End')
  await hours.press('Backspace')
  await expect(hours).toHaveValue('')
  await capture('event-early-access-hours-editing', hours.locator('..'))
  await hours.press('Enter')
  await expect(submitted).toBeEmpty()
  await hours.pressSequentially('12')
  await expect(hours).toHaveValue('12')
  await hours.press('Enter')
  await expect(submitted).toHaveText(JSON.stringify({
    maxParticipants: 14,
    minParticipants: 2,
    idealParticipants: 2,
    reservedParticipants: 10,
    coreGroupExclusiveHours: 12,
    price: 120.5
  }))
})

test('Venue hourly price keeps the zero when typing a decimal', async ({
  page,
  capture
}) => {
  await page.goto('/scenarios/participant-capacity?venue=true')
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', 'true')
  const price = page.getByRole('spinbutton', { name: 'Cena za hodinu' })

  await expect(price).toHaveValue('')
  await price.press('0')
  await expect(price).toHaveValue('0')
  await price.pressSequentially('.5')
  await expect(price).toHaveValue('0.5')
  await capture('venue-hourly-price-editing', price.locator('..'))
  await price.press('ControlOrMeta+a')
  await price.press('Backspace')
  await expect(price).toHaveValue('')
})
