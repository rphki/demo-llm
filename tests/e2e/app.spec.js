import { expect, test } from '@playwright/test';

let problems;
test.beforeEach(({ page }) => {
  problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
});
test.afterEach(() => expect(problems).toEqual([]));

const openDemo = async (page) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Beispiel ohne Modell ansehen' }).click();
};
const next = (page, name) => page.locator('.step-bar').getByRole('button', { name }).click();

test('Schritt für Schritt bis zur Antwort', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('button', { name: 'Wo liegen unsere Büroklammern?' }).click();
  await expect(page.getByRole('switch', { name: 'Wikipedia' })).not.toBeChecked();
  await page.getByRole('button', { name: 'Senden' }).click();
  await expect(page.getByText('1 Fundstelle kommt in den Kontext:')).toBeVisible();
  await next(page, 'Weiter zum Kontext');
  await expect(page.locator('.block', { hasText: 'Dein Ordner: material.md' })).toBeVisible();
  await page.getByRole('button', { name: 'Quelltext' }).click();
  await expect(page.locator('pre')).toContainText('<|im_start|>user');
  await next(page, 'An das Modell schicken');
  await expect(page.locator('.message.assistant').last()).toContainText('zweiten Fach');
  await next(page, 'Fertig');
  await expect(page.getByRole('button', { name: /^Anfrage 1: / })).toHaveAttribute('aria-pressed', 'true');
});

test('Nur mit Quelle: der Harness antwortet selbst', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('switch', { name: 'Nur mit Quelle' }).click();
  await page.getByRole('switch', { name: 'Schritt für Schritt' }).click();
  await page.getByRole('button', { name: 'Wann ist der Betriebsausflug?' }).click();
  await page.getByLabel('Deine Frage').press('Enter');
  await expect(page.locator('.message.assistant')).toContainText('das Modell wurde nicht gefragt');
});

test('Dokument anhängen und Ordner auswählen', async ({ page }) => {
  await page.addInitScript(() => delete window.showDirectoryPicker);
  await openDemo(page);
  await page
    .locator('input[type=file]:not([webkitdirectory])')
    .setInputFiles({ name: 'notiz.txt', mimeType: 'text/plain', buffer: Buffer.from('Der Schlüssel liegt unter der Matte.') });
  await expect(page.locator('.block', { hasText: 'Dein Dokument: notiz.txt' })).toContainText('Matte');
  await page.locator('input[webkitdirectory]').setInputFiles('src/sample');
  await expect(page.locator('.folder')).toContainText('sample');
  await expect(page.locator('.folder')).toContainText('5 Dateien, 1 übersprungen');
});

test('Animationen haben eigene Adressen und laufen', async ({ page }) => {
  for (const tab of ['loop', 'harness', 'rag', 'tools', 'grounding', 'spotlighting']) {
    await page.goto(`/#unter-der-haube/${tab}`);
    await expect(page.locator('.tab[aria-pressed=true]')).toBeVisible();
    const steps = tab === 'loop' ? 36 : 14;
    for (let i = 0; i < steps; i++) await page.getByRole('button', { name: 'Ein Schritt' }).click();
  }
  await page.getByRole('button', { name: 'Von vorn' }).click();
  const caption = await page.locator('.caption').textContent();
  await page.getByRole('button', { name: 'Abspielen' }).click();
  await expect(page.locator('.caption')).not.toHaveText(caption, { timeout: 8000 });
});

test('Über-Fenster und helle Fassung', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Über dieses Programm' }).click();
  await expect(page.getByRole('dialog')).toContainText('Raphael Kirchner');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.getByRole('button', { name: 'Hell' }).click();
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/light/);
});

test('Handy bekommt nur das Beispiel angeboten', async ({ browser }) => {
  const page = await browser.newPage({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)', viewport: { width: 390, height: 844 } });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Bitte am Computer öffnen' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Modell laden/ })).toHaveCount(0);
});
