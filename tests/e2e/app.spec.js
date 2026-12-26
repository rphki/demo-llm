import { expect, test } from '@playwright/test';

let problems;
test.beforeEach(({ page }) => {
  problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
});
test.afterEach(() => expect(problems).toEqual([]));

// Der Testbau hat kein echtes Modell. Der Grafikchip wird vorgetäuscht, weil der Testrechner keinen hat.
const openChat = async (page, address = '/') => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'gpu', { value: { requestAdapter: async () => ({ features: new Set() }) } }));
  await page.goto(address);
  await page.getByRole('button', { name: /^(Modell laden|Download the model)/ }).click();
};
const next = (page, name) => page.locator('.step-bar').getByRole('button', { name }).click();

test('Schritt für Schritt bis zur Antwort', async ({ page }) => {
  await openChat(page);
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
  await openChat(page);
  await page.getByRole('switch', { name: 'Nur mit Quelle' }).click();
  await page.getByRole('switch', { name: 'Schritt für Schritt' }).click();
  await page.getByRole('button', { name: 'Wann ist der Betriebsausflug?' }).click();
  await page.getByLabel('Deine Frage').press('Enter');
  await expect(page.locator('.message.assistant')).toContainText('das Modell wurde nicht gefragt');
});

test('Dokument anhängen und Ordner auswählen', async ({ page }) => {
  await page.addInitScript(() => delete window.showDirectoryPicker);
  await openChat(page);
  await page
    .locator('input[type=file]:not([webkitdirectory])')
    .setInputFiles({ name: 'notiz.txt', mimeType: 'text/plain', buffer: Buffer.from('Der Schlüssel liegt unter der Matte.') });
  await expect(page.locator('.block', { hasText: 'Dein Dokument: notiz.txt' })).toContainText('Matte');
  await page.locator('input[webkitdirectory]').setInputFiles('src/sample/de');
  await expect(page.locator('.folder')).toContainText('de');
  await expect(page.locator('.folder')).toContainText('5 Dateien');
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

test('Englisch: Oberfläche, Beispiele und Suche', async ({ page }) => {
  await openChat(page, '/?lang=en');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.getByRole('switch', { name: 'Step by step' }).click();
  await page.getByRole('button', { name: 'Where are our paper clips?' }).click();
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.locator('.message.assistant')).toContainText('second shelf');
  await expect(page.locator('.block', { hasText: 'Your folder: supplies.md' })).toBeVisible();
  await page.getByRole('button', { name: 'Deutsch' }).click();
  await expect(page.getByRole('heading', { name: 'Was das Modell bekommt' })).toBeVisible();
  await expect(page.locator('.folder')).toContainText('buero-notizen');
});

test('Die gewählte Sprache bleibt', async ({ page }) => {
  await page.goto('/#unter-der-haube/rag');
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page).toHaveURL(/#under-the-hood\/rag$/);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Looking things up (RAG)' })).toBeVisible();
});

test('Über-Fenster', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Über dieses Programm' }).click();
  await expect(page.getByRole('dialog')).toContainText('Raphael Kirchner');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('Handys und Tablets bekommen nur den Hinweis', async ({ browser }) => {
  const page = await browser.newPage({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)', viewport: { width: 390, height: 844 } });
  for (const address of ['/', '/#unter-der-haube/rag']) {
    await page.goto(address);
    await expect(page.getByRole('heading', { name: 'Sorry, das läuft nur auf Desktop-Rechnern' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Modell laden|Unter der Haube/ })).toHaveCount(0);
  }
});
