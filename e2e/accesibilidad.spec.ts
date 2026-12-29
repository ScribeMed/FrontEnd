import { test, expect, type Page } from '@playwright/test';
import { AxeBuilder } from '@axe-core/playwright';

/**
 * Auditoría automática de accesibilidad (WCAG 2.2 AA) con axe-core.
 * Tags: wcag2a/wcag2aa/wcag21aa/wcag22aa — corre en la suite E2E estándar.
 * Doc: Documentation/ACCESIBILIDAD-W3C.md (criterio → estado → evidencia).
 */
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function expectSinViolaciones(page: Page, contexto: string): Promise<void> {
  const resultados = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const violaciones = (resultados as any)?.violations;
  if (!Array.isArray(violaciones)) {
    throw new Error(
      `Respuesta axe inesperada en ${contexto}: claves=${JSON.stringify(Object.keys((resultados as any) ?? {}))}`,
    );
  }
  const resumen = violaciones.map(
    (v: any) =>
      `${v.id} (${v.impact}): ${v.help} — ` +
      v.nodes
        .map((n: any) => `${n.target?.join(' ')} :: ${(n.failureSummary ?? '').replace(/\s+/g, ' ')}`)
        .join(' | '),
  );
  expect(resumen, `Violaciones WCAG en ${contexto}`).toEqual([]);
}

test('accesibilidad: login sin violaciones WCAG 2.2 AA', async ({ page }) => {
  await page.goto('/login');
  await expect(page.locator('form')).toBeVisible();
  await expectSinViolaciones(page, '/login');
});

test('accesibilidad: panel, grabación, pacientes y admin sin violaciones WCAG 2.2 AA', async ({
  page,
}) => {
  // Login de administrador (ve todas las pantallas)
  await page.goto('/login');
  await page.locator('input[formcontrolname="username"]').fill('admin');
  await page.locator('input[formcontrolname="password"]').fill('admin12345');
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page).toHaveURL(/dashboard/);

  for (const ruta of ['/dashboard', '/grabacion', '/pacientes', '/admin']) {
    await page.goto(ruta);
    await page.waitForLoadState('networkidle');
    await expectSinViolaciones(page, ruta);
  }
});

test('accesibilidad: sin desborde horizontal a 320px (WCAG 1.4.10 reflow)', async ({ page }) => {
  // Login para cubrir también las rutas protegidas
  await page.goto('/login');
  await page.locator('input[formcontrolname="username"]').fill('admin');
  await page.locator('input[formcontrolname="password"]').fill('admin12345');
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page).toHaveURL(/dashboard/);

  await page.setViewportSize({ width: 320, height: 640 });
  for (const ruta of ['/dashboard', '/grabacion', '/pacientes', '/admin']) {
    await page.goto(ruta);
    await page.waitForLoadState('networkidle');
    const desborde = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(desborde, `${ruta} tiene scroll horizontal a 320px`).toBeLessThanOrEqual(1);
  }
});
