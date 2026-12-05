import { expect, test } from '@playwright/test';

const BASE = '/Dacty';

test.describe('Dacty E2E smoke suite', () => {
  test('saisie réelle, avance du curseur, résultats, export PNG et raccourci Échap', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(`${BASE}/play`);
    await page.getByRole('button', { name: 'Texte personnalisé' }).click();

    const sample = 'Speedrun Dacty E2E test!';
    await page.getByLabel(/Colle ou saisis ton texte/).fill(sample);
    await page.getByRole('button', { name: 'Démarrer' }).click();

    const caret = page.getByTestId('caret');
    await expect(caret).toBeVisible();
    const boxBefore = await caret.boundingBox();
    expect(boxBefore).not.toBeNull();

    // Type the first half and verify real DOM caret advances horizontally
    await page.keyboard.type(sample.slice(0, 10), { delay: 10 });
    const boxMid = await caret.boundingBox();
    expect(boxMid).not.toBeNull();
    expect(boxMid!.x).toBeGreaterThan(boxBefore!.x);

    // Finish the text -> ResultsScreen appears
    await page.keyboard.type(sample.slice(10), { delay: 10 });
    await expect(page.getByRole('button', { name: 'Rejouer' })).toBeVisible();

    // Trigger real Canvas PNG card download
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Carte PNG' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^dacty-.*\.png$/);

    // Escape returns to setup
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Démarrer' })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('mode Dev TypeScript (coloration syntaxique) et persistance des préférences', async ({ page }) => {
    await page.goto(`${BASE}/dev`);
    await page.getByRole('button', { name: 'TypeScript' }).click();
    await page.getByRole('button', { name: 'Programme' }).click();

    // Reload: session prefs persisted via localStorage
    await page.reload();
    await expect(page.getByRole('button', { name: 'TypeScript' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: 'Programme' })).toHaveAttribute('aria-pressed', 'true');

    await page.getByRole('button', { name: 'Démarrer' }).click();
    await expect(page.getByTestId('typing-area')).toBeVisible();
    // Lightweight syntax highlighter applied at least one --syn-* CSS token
    await expect(page.locator('[data-char][style*="--syn-"]').first()).toBeVisible();
  });

  test('réglage clavier QWERTZ persisté en IndexedDB et Défi du jour fonctionnel', async ({ page }) => {
    await page.goto(`${BASE}/settings`);
    const qwertzBtn = page.getByRole('button', { name: 'qwertz' });
    await expect(qwertzBtn).toBeVisible();
    await qwertzBtn.click();
    await expect(qwertzBtn).toHaveAttribute('aria-pressed', 'true');
    // Wait for async IndexedDB commit before reloading the page
    await expect
      .poll(async () =>
        page.evaluate(
          () =>
            new Promise<string | null>((resolve) => {
              const req = indexedDB.open('dacty');
              req.onerror = () => resolve(null);
              req.onsuccess = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains('profile')) {
                  db.close();
                  resolve(null);
                  return;
                }
                const get = db.transaction('profile', 'readonly').objectStore('profile').get('default');
                get.onsuccess = () => {
                  const layout = (get.result as { keyboardLayout?: string } | undefined)?.keyboardLayout ?? null;
                  db.close();
                  resolve(layout);
                };
                get.onerror = () => {
                  db.close();
                  resolve(null);
                };
              };
            }),
        ),
      )
      .toBe('qwertz');

    await page.reload();
    await expect(page.getByRole('button', { name: 'qwertz' })).toHaveAttribute('aria-pressed', 'true');

    await page.goto(`${BASE}/daily`);
    await expect(page.getByRole('heading', { name: 'Défi du jour' })).toBeVisible();
    await page.getByRole('button', { name: /Lancer le défi|Améliorer mon score/ }).click();
    await expect(page.getByTestId('typing-area')).toBeVisible();
  });

  test('PWA : manifeste valide, Service Worker actif et rechargement hors-ligne', async ({ page, context }) => {
    const manifestRes = await page.request.get(`${BASE}/manifest.webmanifest`);
    expect(manifestRes.status()).toBe(200);
    const manifest = await manifestRes.json();
    expect(manifest.short_name).toBe('Dacty');
    expect(Array.isArray(manifest.icons)).toBe(true);

    await page.goto(`${BASE}/`);
    // Wait for the built Service Worker to install, precache, activate, and claim this client
    await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');

    // Go offline and verify SPA navigation still renders from Service Worker cache
    const failed: string[] = [];
    page.on('requestfailed', (req) => failed.push(`${req.url()} (${req.failure()?.errorText})`));
    await context.setOffline(true);
    const offlineRes = await page.goto(`${BASE}/`);
    expect(offlineRes?.status()).toBe(200);
    expect(failed).toEqual([]);
    await expect(page.getByRole('heading', { name: 'Dacty' })).toBeVisible();
    await context.setOffline(false);
  });
});
