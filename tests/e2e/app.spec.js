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
  await page.getByRole('button', { name: /^(Qwen3 1.7B laden|Download Qwen3 1.7B)/ }).click();
};
// Ohne showDirectoryPicker nimmt die App das Dateifeld, das sich hier füllen lässt.
const addFolder = async (page, path) => {
  await page.locator('input[webkitdirectory]').setInputFiles(`tests/fixtures/sample/${path}`);
  await expect(page.locator('.folder strong')).toHaveText(path);
};
const next = (page, name) => page.locator('.step-bar').getByRole('button', { name }).click();

test('Schritt für Schritt bis zur Antwort', async ({ page }) => {
  await openChat(page);
  await expect(page.locator('.folder')).toContainText('Ordner hinzufügen');
  await addFolder(page, 'de');
  await page.getByRole('button', { name: 'Aus', exact: true }).click();
  await page.getByRole('switch', { name: 'Schritt für Schritt' }).click();
  await page.getByLabel('Deine Frage').fill('Wo liegen unsere Büroklammern?');
  await page.getByRole('button', { name: 'Senden' }).click();
  await expect(page.getByText('1 Fundstelle kommt in den Kontext:')).toBeVisible();
  await next(page, 'Weiter zum Kontext');
  await expect(page.locator('.block', { hasText: 'Dein Ordner: material.md' })).toBeVisible();
  await page.getByRole('button', { name: 'Quelltext' }).click();
  await expect(page.locator('pre')).toContainText('<|im_start|>user');
  await next(page, 'An das Modell schicken');
  await expect(page.locator('.message.assistant').last()).toContainText('zweiten Fach');
  const [document] = await Promise.all([page.waitForEvent('popup'), page.locator('.message').getByRole('button', { name: 'material.md' }).click()]);
  await expect(document.locator('body')).toContainText('Büroklammern');
  await next(page, 'Fertig');
  await expect(page.getByRole('button', { name: /^Anfrage 1: / })).toHaveAttribute('aria-pressed', 'true');
});

test('Agentische Suche: Wikipedia, Tab und Schrittmodus', async ({ page }) => {
  const article = 'Eine Büroklammer hält Papier zusammen.\n\n== Geschichte ==\nWer sie erfand, ist unklar.\n\n== Weblinks ==\nVerweise';
  await page.route('https://de.wikipedia.org/**', (route) => {
    const pages = ['Heftklammer', 'Papier', 'Vaaler', 'Büroklammer'].map((title, i) => ({
      pageid: i + 1,
      index: i + 1,
      title,
      fullurl: `https://de.wikipedia.org/wiki/${title}`,
      extract: `Anfang von ${title}.`,
    }));
    const params = new URL(route.request().url()).searchParams;
    const answer = params.get('titles')
      ? [pages[3]]
      : params.get('generator')
        ? pages
        : [{ extract: params.get('pageids') === '4' ? article : 'Vaaler hat keine Büroklammer erfunden.' }];
    return route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { query: { pages: answer } } });
  });
  await openChat(page);
  await page.getByRole('button', { name: 'Agentisch' }).click();
  await page.getByRole('switch', { name: 'Schritt für Schritt' }).click();
  await page.getByLabel('Deine Frage').fill('Wer hat die Büroklammer erfunden?');
  await page.getByRole('button', { name: 'Senden' }).click();
  await expect(page.locator('.message.assistant')).toContainText('Das Modell überlegt, welcher Artikel hilft');
  await expect(page.locator('.verdict')).toContainText('Aussortiert');
  await expect(page.locator('.verdict')).toContainText('Vaaler');
  await expect(page.locator('#query')).toHaveValue('Büroklammer');
  await expect(page.locator('.round')).toContainText('Wer sie erfand, ist unklar.');
  await expect(page.locator('.round')).toContainText('Zur Auswahl standen 4 Artikel:');
  await expect(page.locator('.round')).toContainText('Diese 2 Artikel hat die App ganz gelesen: Büroklammer, Vaaler');
  await expect(page.locator('.round')).not.toContainText('Verweise');
  await next(page, 'Weiter zum Kontext');
  await expect(page.locator('.rules')).toBeVisible();
  await page.locator('.context').getByRole('button', { name: 'Suche', exact: true }).click();
  await expect(page.locator('.round')).toContainText('Runde 1');
  await next(page, 'An das Modell schicken');
  await expect(page.locator('.message.assistant').last()).toContainText('nicht eindeutig geklärt');
});

test('Neu generieren und kopieren', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  await openChat(page);
  await page.getByRole('button', { name: 'Aus', exact: true }).click();
  await page.getByLabel('Deine Frage').fill('Wo liegen unsere Büroklammern?');
  await page.getByRole('button', { name: 'Senden' }).click();
  const answer = page.locator('.message.assistant');
  await expect(answer).toContainText('obersten Schublade');
  await addFolder(page, 'de');
  await page.getByRole('button', { name: 'Neu generieren' }).click();
  await expect(answer).toContainText('zweiten Fach');
  await expect(page.locator('.message')).toHaveCount(2);
  await page.getByRole('button', { name: 'Frage kopieren' }).click();
  expect(await clipboard()).toBe('Wo liegen unsere Büroklammern?');
  await page.getByRole('button', { name: 'Antwort kopieren', exact: true }).click();
  await expect(page.locator('.action.done')).not.toHaveCount(0);
  const text = await clipboard();
  expect(text).toContain('zweiten Fach');
  await page.getByRole('button', { name: 'Frage und Antwort kopieren' }).click();
  await expect.poll(clipboard).toBe(`Frage:\nWo liegen unsere Büroklammern?\n\nAntwort:\n${text}`);
});

test('Grounding: der Harness antwortet selbst', async ({ page }) => {
  await openChat(page);
  await addFolder(page, 'de');
  await page.getByRole('button', { name: 'Aus', exact: true }).click();
  await page.getByRole('switch', { name: 'Grounding' }).click();
  await page.getByLabel('Deine Frage').fill('Wann ist der Betriebsausflug?');
  await page.getByLabel('Deine Frage').press('Enter');
  await expect(page.locator('.message.assistant')).toContainText('das Modell wurde nicht gefragt');
  await page.getByRole('switch', { name: 'Spotlighting' }).hover();
  await expect(page.getByRole('tooltip')).toContainText('Prompt Injection');
  await expect(page.getByRole('tooltip').getByRole('link')).toHaveAttribute('href', 'https://arxiv.org/abs/2403.14720');
  await page.getByRole('tooltip').getByRole('button', { name: 'Ablauf als Animation' }).click();
  await expect(page).toHaveURL(/#unter-der-haube\/spotlighting$/);
});

test('System-Prompt: Tooltip und Fenster', async ({ page }) => {
  await openChat(page);
  const button = page.getByRole('button', { name: 'System-Prompt bearbeiten' });
  await button.hover();
  const tip = page.getByRole('tooltip');
  await expect(tip).toContainText('System-Prompt: Hilfreicher Assistent');
  await expect(tip).toContainText('Antworte kurz und auf Deutsch.');
  await expect(tip).toContainText('Klicken, um zu ändern');
  await page.getByText('Wikipedia:', { exact: true }).hover();
  await expect(tip).toContainText('Websuche');
  await button.click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Vorlage').selectOption('Eigener');
  await dialog.getByLabel('System-Prompt bearbeiten').fill('Du bist ein Koch.');
  await dialog.getByRole('button', { name: 'Schließen' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.block', { hasText: 'System-Prompt' })).toContainText('Du bist ein Koch.');
  await button.hover();
  await expect(tip).toContainText('Du bist ein Koch.');
  await page.mouse.move(400, 500);
  await expect(tip).toHaveCount(0);
});

test('Regeln: ein Block, Herkunft im Tooltip', async ({ page }) => {
  await openChat(page);
  const rules = page.locator('.rules li');
  await expect(rules).toHaveCount(2);
  await page.getByRole('button', { name: 'Aus', exact: true }).click();
  await expect(rules).toHaveCount(0);
  await page.getByRole('switch', { name: 'Grounding' }).click();
  await page.getByRole('switch', { name: 'Spotlighting' }).click();
  await expect(rules).toHaveCount(2);
  await expect(page.locator('.legend')).toContainText('Regeln');
  await rules.getByText('Grounding', { exact: true }).hover();
  await expect(page.getByRole('tooltip')).toContainText('Kommt vom Schalter Grounding.');
});

test('Dokument anhängen und Ordner auswählen', async ({ page }) => {
  await page.addInitScript(() => delete window.showDirectoryPicker);
  await openChat(page);
  await page
    .locator('input[type=file]:not([webkitdirectory])')
    .setInputFiles({ name: 'notiz.txt', mimeType: 'text/plain', buffer: Buffer.from('Der Schlüssel liegt unter der Matte.') });
  await expect(page.locator('.block', { hasText: 'Dein Dokument: notiz.txt' })).toContainText('Matte');
  await addFolder(page, 'de');
  await expect(page.locator('.folder')).toContainText('5 Dateien');
  await page.locator('.folder-name').click();
  await expect(page.locator('.menu')).toContainText('bis zu 200 Textdateien');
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

test('Englisch: Oberfläche und Suche', async ({ page }) => {
  await openChat(page, '/?lang=en');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await addFolder(page, 'en');
  await page.getByRole('button', { name: 'Off' }).click();
  await page.getByLabel('Your question').fill('Where are our paper clips?');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.locator('.message.assistant')).toContainText('second shelf');
  await expect(page.locator('.block', { hasText: 'Your folder: supplies.md' })).toBeVisible();
  await page.getByRole('button', { name: 'Deutsch' }).click();
  await expect(page.getByRole('heading', { name: 'Was das Modell bekommt' })).toBeVisible();
});

test('Die gewählte Sprache bleibt', async ({ page }) => {
  await page.goto('/#unter-der-haube/rag');
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page).toHaveURL(/#under-the-hood\/rag$/);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Looking things up (RAG)' })).toBeVisible();
});

test('Über-Fenster', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await page.getByRole('button', { name: 'Über Demo LLM' }).click();
  await expect(page.getByRole('dialog')).toContainText('Raphael Kirchner');
  await expect(page.getByRole('dialog').getByRole('link', { name: 'WebLLM' })).toHaveAttribute('href', 'https://github.com/mlc-ai/web-llm');
  await expect(page.getByRole('dialog').getByRole('link', { name: 'Problem melden' })).toHaveAttribute('href', 'https://github.com/rphki/demo-llm/issues');
  await expect(page.getByRole('dialog').getByRole('link', { name: 'Datenschutz' })).toHaveAttribute('href', 'https://rphki.com/de/privacy-demo-llm.html');
  await page.getByRole('button', { name: 'Demo LLM weiterempfehlen' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Text und Link kopiert.' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/Anmeldung:\nhttp:\/\/localhost:4173\/$/);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('Handys und Tablets bekommen nur den Hinweis', async ({ browser }) => {
  const page = await browser.newPage({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)', viewport: { width: 390, height: 844 } });
  for (const address of ['/', '/#unter-der-haube/rag']) {
    await page.goto(address);
    await expect(page.getByRole('heading', { name: 'Sorry, das läuft nur auf Desktop-Rechnern' })).toBeVisible();
    await expect(page.getByRole('button', { name: / laden|Unter der Haube/ })).toHaveCount(0);
  }
});

test('Thinking: Satz im Chat, ganzer Text rechts', async ({ page }) => {
  await openChat(page);
  await page.getByRole('switch', { name: 'Thinking' }).click();
  await page.getByRole('button', { name: 'Aus', exact: true }).click();
  await page.getByLabel('Deine Frage').fill('Wann ist der Betriebsausflug?');
  // Die Sätze wechseln schnell. Auf langsamen Rechnern verpasst man sie, darum schreibt die Seite sie mit.
  await page.evaluate(() => {
    window.sentences = new Set();
    new MutationObserver(() => {
      const line = document.querySelector('.thinking-line');
      if (line) window.sentences.add(line.textContent);
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
  });
  await page.getByRole('button', { name: 'Senden' }).click();
  await expect(page.locator('.details.thinking')).toContainText('Ich suche in den Quellen.');
  await expect(page.locator('.message.assistant')).toContainText('14. Juni');
  const sentences = await page.evaluate(() => [...window.sentences]);
  expect(sentences).toEqual(expect.arrayContaining(['Die Frage ist kurz.', 'Ich suche in den Quellen.']));
  await expect(page.locator('.thinking-line')).toHaveCount(0);
  await page.locator('.context').getByRole('button', { name: 'Kontext', exact: true }).click();
  await expect(page.locator('.block', { hasText: 'System-Prompt' })).toBeVisible();
  await page.getByRole('button', { name: /^Thinking ansehen/ }).click();
  await expect(page.locator('.details.thinking')).toContainText('Dort steht die Antwort.');
});

test('Modell wechseln, auch zu einem eigenen Server', async ({ page }) => {
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  await page.route('http://localhost:11434/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/v1/models') return route.fulfill({ headers, json: { data: [{ id: 'qwen3:4b' }, { id: 'gemma3:1b' }] } });
    if (path === '/api/show') return route.fulfill({ headers, json: { capabilities: ['thinking'] } });
    if (path === '/v1/chat/completions') {
      const events = [{ choices: [{ delta: { reasoning: 'Kurz überlegt.' } }] }, { choices: [{ delta: { content: 'Vom Server' }, finish_reason: 'stop' }] }];
      return route.fulfill({ headers, contentType: 'text/event-stream', body: events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join('') + 'data: [DONE]\n\n' });
    }
    return route.fulfill({ headers, json: {} });
  });
  await openChat(page);
  await page.locator('.model-button').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Warum Qwen3 1.7B?');
  await dialog.getByRole('button', { name: 'Laden: Llama 3.2 1B' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.model-button')).toContainText('Llama 3.2 1B');
  await expect(page.getByRole('switch', { name: 'Thinking' })).toBeDisabled();
  await page.locator('.model-button').click();
  await dialog.getByRole('button', { name: 'Modelle abrufen' }).click();
  await dialog.getByLabel('Modell auf dem Server').selectOption('qwen3:4b');
  await dialog.getByRole('button', { name: 'Verwenden', exact: true }).click();
  await expect(page.locator('.model-button')).toContainText('qwen3:4blokaler Server');
  await page.getByRole('button', { name: 'Aus', exact: true }).click();
  await page.getByLabel('Deine Frage').fill('Hallo');
  await page.getByRole('button', { name: 'Senden' }).click();
  await expect(page.locator('.message.assistant')).toContainText('Vom Server');
  await expect(page.locator('.details.thinking')).toContainText('Kurz überlegt.');
  await page.locator('.context').getByRole('button', { name: 'Kontext', exact: true }).click();
  await page.getByRole('button', { name: 'Quelltext' }).click();
  await expect(page.locator('.details pre')).toContainText('"model": "qwen3:4b"');
  await page.reload();
  await expect(page.getByRole('button', { name: 'qwen3:4b starten' })).toBeVisible();
});

test('Ohne Grafikchip geht ein eigener Server', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'gpu', { value: undefined }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Eigenen Server verwenden' }).click();
  await expect(page.getByRole('dialog')).toContainText('Ein eigener Server geht trotzdem.');
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Modelle abrufen' })).toBeEnabled();
});

test('A lost graphics chip restarts the model once, then the app suggests a smaller one', async ({ page }) => {
  await openChat(page);
  await page.getByRole('button', { name: 'Aus', exact: true }).click();
  await page.evaluate(() => (window.losses = 1));
  await page.getByLabel('Deine Frage').fill('Hallo');
  await page.getByRole('button', { name: 'Senden' }).click();
  await expect(page.getByText('Das Modell startet neu')).toBeVisible();
  await expect(page.locator('.message.assistant')).toContainText('nicht vorbereitet');
  await page.evaluate(() => (window.losses = 2));
  await page.getByLabel('Deine Frage').fill('Noch einmal');
  await page.getByRole('button', { name: 'Senden' }).click();
  await expect(page.getByRole('alert')).toContainText('zum Beispiel Llama 3.2 1B');
  await expect(page.getByLabel('Deine Frage')).toHaveValue('Noch einmal');
  await page.getByRole('button', { name: 'Senden' }).click();
  await expect(page.locator('.message.assistant')).toHaveCount(2);
  await expect(page.getByRole('alert')).toBeHidden();
});

test('A graphics chip that gets lost while loading leads to a clear message', async ({ page }) => {
  await page.addInitScript(() => (window.losses = 2));
  await openChat(page);
  await expect(page.getByRole('alert')).toContainText('Grafikchip');
  await page.getByRole('button', { name: /^Qwen3 1.7B/ }).click();
  await expect(page.getByLabel('Deine Frage')).toBeVisible();
});
