import { test, expect } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

const API = 'http://localhost:8000/api/v1';
const FIXTURE = path.join(__dirname, 'fixtures', 'consulta.wav');

test('flujo completo: registro -> paciente -> transcripcion -> historia -> FHIR -> PDF', async ({
  page,
  request,
}) => {
  const username = `e2e_${Date.now()}`;
  const password = 'clave12345';

  // ── 1. Registro via API: solo el administrador crea usuarios (B1) ──
  const anon = await request.post(`${API}/auth/register`, {
    data: { username, full_name: 'Doctor E2E', password, role: 'medico' },
  });
  expect(anon.status()).toBe(403); // sin token -> registro restringido

  const adminLogin = await request.post(`${API}/auth/login`, {
    form: { username: 'admin', password: 'admin12345' },
  });
  expect(adminLogin.ok()).toBeTruthy();
  const { access_token: adminToken } = await adminLogin.json();
  const regRes = await request.post(`${API}/auth/register`, {
    headers: { Authorization: `Bearer ${adminToken}` },
    data: { username, full_name: 'Doctor E2E', password, role: 'medico' },
  });
  expect(regRes.ok()).toBeTruthy();

  // ── 1b. Login via UI ────────────────────────────────────────────
  await page.goto('/login');
  await page.locator('input[formcontrolname="username"]').fill(username);
  const passInput = page.locator('input[formcontrolname="password"]');
  await passInput.fill(password);
  // Mostrar/ocultar contraseña: el tipo cambia, aria-pressed acompaña y el valor se conserva
  await expect(passInput).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Mostrar contraseña' }).click();
  await expect(passInput).toHaveAttribute('type', 'text');
  await expect(passInput).toHaveValue(password);
  await page.getByRole('button', { name: 'Ocultar contraseña' }).click();
  await expect(passInput).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await page.waitForURL('**/dashboard');
  await expect(page.getByText('Últimas consultas')).toBeVisible();

  // ── 1c. HU16: sin datos obligatorios no avanza y avisa ───────────
  await page.goto('/grabacion');
  const btnInicio = page.getByRole('button', { name: 'Continuar' });
  await expect(btnInicio).toBeEnabled();
  await btnInicio.click();
  await expect(
    page.getByText('Complete los datos obligatorios del paciente')
  ).toBeVisible();

  // ── 1d. HU16: datos validos -> crea paciente/consulta y pasa al paso 2 ─
  await page.locator('input[formcontrolname="first_name"]').fill('Consent');
  await page.locator('input[formcontrolname="last_name"]').fill('Prueba');
  await page.locator('input[formcontrolname="dni"]').fill('99887766');
  await page.locator('input[formcontrolname="birth_date"]').fill('1990-01-01');
  await btnInicio.click();
  await expect(
    page.getByRole('heading', { name: 'Grabación de la consulta' })
  ).toBeVisible();

  // ── 1e. HU17: sin consentimiento "Iniciar grabación" deshabilitado ─
  const btnGrabar = page.getByRole('button', { name: 'Iniciar grabación' });
  await expect(btnGrabar).toBeDisabled();
  await expect(
    page.getByText('Se requiere consentimiento del paciente para iniciar la captura de audio')
  ).toBeVisible();
  await page.locator('label.consentimiento input').check();
  await expect(btnGrabar).toBeEnabled(); // marcado → habilitado (HU17)

  // ── 1f. HU02: sin permisos de micrófono aparece el literal ───────
  await btnGrabar.click();
  await expect(
    page.getByText('Se requieren permisos de micrófono para iniciar la grabación')
  ).toBeVisible();

  // ── 2. Login via API para obtener token ─────────────────────────
  const login = await request.post(`${API}/auth/login`, {
    form: { username, password },
  });
  expect(login.ok()).toBeTruthy();
  const { access_token: token } = await login.json();
  const auth = { Authorization: `Bearer ${token}` };

  // ── 3. Crear paciente y consulta via API ────────────────────────
  const pacRes = await request.post(`${API}/pacientes`, {
    headers: auth,
    data: {
      first_name: 'E2E',
      last_name: 'Paciente',
      dni: '9' + Date.now().toString().slice(-7), // DNI unico por ejecucion
      birth_date: '1990-01-01',
      sex: 'M',
    },
  });
  expect(pacRes.ok()).toBeTruthy();
  const paciente = await pacRes.json();

  const conRes = await request.post(`${API}/consultas`, {
    headers: auth,
    data: { patient_id: paciente.id, consentimiento: true }, // HU17
  });
  expect(conRes.ok()).toBeTruthy();
  const consulta = await conRes.json();

  // ── 4. Subir audio de prueba (TTS) → Whisper ────────────────────
  expect(fs.existsSync(FIXTURE), `falta fixture ${FIXTURE}`).toBeTruthy();
  const audioRes = await request.post(`${API}/consultas/${consulta.id}/audio`, {
    headers: auth,
    multipart: {
      file: {
        name: 'consulta.wav',
        mimeType: 'audio/wav',
        buffer: fs.readFileSync(FIXTURE),
      },
    },
  });
  expect(audioRes.ok()).toBeTruthy();
  const trasncrita = await audioRes.json();
  expect(trasncrita.status).toBe('transcrita');
  expect(trasncrita.transcription.toLowerCase()).toContain('dolor de cabeza');

  // ── 5. Ver transcripcion + entidades en la UI ───────────────────
  // HU04: falla al recuperar la transcripcion -> icono de error + reintento
  await page.route('**/api/v1/consultas/*', (route) => route.abort());
  await page.goto(`/consultas/${consulta.id}`);
  await expect(page.getByText('Reintentar carga de transcripción')).toBeVisible();
  await page.unroute('**/api/v1/consultas/*');
  await page.getByRole('button', { name: /Reintentar carga de transcripción/ }).click();
  await expect(page.getByText('transcrita')).toBeVisible();
  await expect(page.locator('.transcript')).toContainText('dolor de cabeza');
  await expect(page.locator('.ent').first()).toBeVisible(); // resaltado NER

  // ── 6. Generar historia clinica (RAG + Qwen2.5, puede tardar) ───
  await page.getByRole('button', { name: /Historia clínica/ }).click();
  await page.getByRole('button', { name: /Generar historia clínica/ }).click();
  await expect(page.locator('p.dx')).toBeVisible({ timeout: 300_000 });
  await expect(page.locator('p.dx')).not.toHaveText('—');
  // Chips FHIR visibles
  await expect(page.locator('.chip.fhir').filter({ hasText: 'Paciente' })).toBeVisible();
  await expect(page.locator('.chip.fhir').filter({ hasText: 'Diagnósticos' })).toBeVisible();

  // ── 6a. HU20: el LLM a veces deja campos obligatorios vacios ────
  // (p.ej. tratamiento) -> regenerar hasta que el contenido este completo.
  let completo = false;
  let historiaId = 0;
  for (let intento = 0; intento < 8 && !completo; intento++) {
    const hRes = await request.get(`${API}/consultas/${consulta.id}/historia`, {
      headers: auth,
    });
    expect(hRes.ok()).toBeTruthy();
    const hJson = await hRes.json();
    historiaId = hJson.historia_id ?? historiaId;
    const contenido = hJson.contenido ?? {};
    completo = ['motivo_consulta', 'diagnostico', 'tratamiento'].every(
      (campo) => String(contenido[campo] ?? '').trim() !== ''
    );
    if (!completo) {
      const regen = await request.post(`${API}/consultas/${consulta.id}/historia`, {
        headers: auth,
        data: {},
      });
      expect(regen.ok()).toBeTruthy();
    }
  }
  expect(completo, 'el LLM dejo campos obligatorios vacios tras 8 intentos').toBeTruthy();

  // si se regenero, recargar la UI con el contenido nuevo
  await page.reload();
  await page.getByRole('button', { name: /Historia clínica/ }).click();
  await expect(page.locator('p.dx')).toBeVisible({ timeout: 60_000 });

  // ── 6c. HU11: edicion por campo con boton "Aplicar" ─────────────
  const checks = page.locator('.checks input[type="checkbox"]');
  await checks.nth(0).check(); // marca Anamnesis primero

  const campoMotivo = page.locator('.campo').filter({ hasText: 'Motivo de consulta' });
  await campoMotivo.getByRole('button', { name: 'Editar Motivo de consulta' }).click();
  await campoMotivo.locator('textarea').fill('Motivo editado por el medico E2E');
  await campoMotivo.getByRole('button', { name: 'Aplicar' }).click();
  await expect(campoMotivo).toContainText('Motivo editado por el medico E2E');
  await expect(page.getByText('Campo "Motivo de consulta" actualizado')).toBeVisible();
  // HU21: editar la anamnesis desmarca su seccion revisada
  await expect(checks.nth(0)).not.toBeChecked();

  // HU11 escenario 2: no permite vaciar el diagnostico (400 literal)
  const rVacio = await request.put(`${API}/historias/${historiaId}/contenido`, {
    headers: auth,
    data: { campos: { diagnostico: '' } },
  });
  expect(rVacio.status()).toBe(400);
  expect((await rVacio.json()).detail).toBe(
    'El campo Diagnóstico no puede estar en blanco'
  );

  // ── 6b. HU21+HU20: validacion clinica y guardado definitivo ─────
  // HU26: guardar como borrador (almacenamiento temporal) con datos minimos
  await page.getByRole('button', { name: /Guardar como borrador/ }).click();
  await expect(page.getByText('Borrador guardado correctamente')).toBeVisible();
  const borradorOk = await page.evaluate(
    (hid) => localStorage.getItem(`scribemed_borrador_${hid}`),
    historiaId
  );
  expect(borradorOk).toBeTruthy(); // quedo almacenado temporalmente

  const btnConfirmar = page.getByRole('button', { name: /Guardar y Confirmar/ });
  await expect(btnConfirmar).toBeDisabled(); // secciones sin revisar
  await expect(
    page.getByText('Debe revisar todas las secciones antes de guardar')
  ).toBeVisible();
  await checks.nth(0).check();
  await checks.nth(1).check();
  await checks.nth(2).check();
  await expect(btnConfirmar).toBeEnabled(); // las 3 marcadas → habilitado (HU21)

  // ── HU12: sin red, la historia se guarda localmente ─────────────
  await page.route('**/historias/*/confirmar', (route) => route.abort());
  await btnConfirmar.click();
  await expect(
    page.getByText(
      'Error de red: La historia se ha guardado localmente, intente sincronizar más tarde'
    )
  ).toBeVisible();
  const pendiente = await page.evaluate(
    (id) => localStorage.getItem(`scribemed_pendiente_${id}`),
    historiaId
  );
  expect(pendiente).toBeTruthy();

  // HU27 (EP-03): al volver a entrar, el panel avisa y permite sincronizar
  await page.unroute('**/historias/*/confirmar'); // red restaurada
  await page.goto('/dashboard');
  await expect(
    page.getByText('Registro pendiente de sincronización')
  ).toBeVisible();
  await page.getByRole('button', { name: 'Sincronizar' }).click();
  await expect(page.getByText('Historia clínica guardada con éxito')).toBeVisible();
  const limpio = await page.evaluate(
    (id) => localStorage.getItem(`scribemed_pendiente_${id}`),
    historiaId
  );
  expect(limpio).toBeNull();
  await expect(page.getByText('Registro pendiente de sincronización')).toHaveCount(0);

  // la historia quedo confirmada en el servidor (vista de detalle)
  await page.goto(`/consultas/${consulta.id}`);
  await page.getByRole('button', { name: /Historia clínica/ }).click();
  await expect(page.getByText('historia confirmada')).toBeVisible();

  // ── 7. Pestaña JSON FHIR ────────────────────────────────────────
  await page.getByRole('button', { name: /JSON FHIR/ }).click();
  const textarea = page.locator('textarea.json');
  await expect(textarea).toBeVisible();
  const bundle = await textarea.inputValue();
  const parsed = JSON.parse(bundle);
  expect(parsed.resourceType).toBe('Bundle');
  expect(parsed.entry.length).toBeGreaterThanOrEqual(4);

  // HU13: la edicion HU11 quedo registrada en el historial
  await expect(page.locator('details.historial summary')).toBeVisible();
  await page.locator('details.historial summary').click(); // expandir
  await expect(page.locator('.audit-entrada').first()).toContainText(
    'motivo_consulta'
  );

  // HU28: descarga del Bundle FHIR como .json
  const dlPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: /Exportar JSON\/FHIR/ }).click();
  const dl = await dlPromise;
  expect(dl.suggestedFilename()).toContain('_fhir.json');
  const jsonPath = path.join(process.env['TEMP'] ?? '.', `e2e_${Date.now()}.json`);
  await dl.saveAs(jsonPath);
  const jsonBytes = fs.readFileSync(jsonPath, 'utf8');
  expect(JSON.parse(jsonBytes).resourceType).toBe('Bundle');
  fs.unlinkSync(jsonPath);

  // ── 8. Descargar PDF ────────────────────────────────────────────
  await page.getByRole('button', { name: /Historia clínica/ }).click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: /Exportar a PDF/ }).click();
  const download = await downloadPromise;
  const ruta = path.join(process.env['TEMP'] ?? '.', `e2e_${Date.now()}.pdf`);
  await download.saveAs(ruta);
  const bytes = fs.readFileSync(ruta);
  expect(bytes.subarray(0, 5).toString('ascii')).toBe('%PDF-');
  expect(bytes.length).toBeGreaterThan(3000);
  fs.unlinkSync(ruta);

  // ── 9. Ficha del paciente y panel ───────────────────────────────
  await page.goto(`/pacientes/${paciente.id}`);
  await expect(page.getByText('Paciente, E2E')).toBeVisible();
  await expect(page.getByText('Consultas (1)')).toBeVisible();

  await page.goto('/dashboard');
  // la tarjeta de accion del panel (el sidebar tambien enlaza "Nueva consulta")
  await expect(page.locator('a.accion.principal')).toContainText('Nueva consulta');
});

test('panel de administracion: metricas de IA y auditoria de accesos (HU24/HU29)', async ({
  page,
  request,
}) => {
  // ── Login como admin (sembrado admin/admin12345) ────────────────
  const login = await request.post(`${API}/auth/login`, {
    form: { username: 'admin', password: 'admin12345' },
  });
  expect(login.ok()).toBeTruthy();

  await page.goto('/login');
  await page.locator('input[formcontrolname="username"]').fill('admin');
  await page.locator('input[formcontrolname="password"]').fill('admin12345');
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await page.waitForURL('**/dashboard');

  // El dashboard muestra el acceso al panel solo para admin
  await expect(page.getByText('Administración')).toBeVisible();

  // ── HU29: metricas de IA ────────────────────────────────────────
  await page.goto('/admin');
  await expect(page.getByText('Entidades IA')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Ediciones del médico')).toBeVisible();
  await expect(page.getByText('Tiempos de procesamiento')).toBeVisible();
  await expect(page.getByText('Volumen')).toBeVisible();

  // ── HU24: auditoria de accesos (usuario/fecha/accion) ───────────
  await expect(page.getByText('Auditoría de accesos')).toBeVisible();
  // el propio login de admin acaba de registrarse en el log
  const primeraFila = page.locator('table tbody tr').first();
  await expect(primeraFila).toBeVisible();
  await expect(primeraFila).toContainText('admin');
  await expect(page.locator('.badge.login').first()).toBeVisible();

  // ── HU29: periodo sin datos -> literal y sin indicadores ────────
  await page.locator('input[aria-label="Desde"]').fill('2000-01-01');
  await page.locator('input[aria-label="Hasta"]').fill('2000-01-02');
  await page.getByRole('button', { name: 'Consultar' }).click();
  await expect(
    page.getByText('No existen datos suficientes para generar métricas')
  ).toBeVisible();
  await expect(page.getByText('Entidades IA')).toHaveCount(0); // sin indicadores

  // ── HU24: rango de fechas sin registros -> literal ──────────────
  await page.locator('input[aria-label="Fecha inicial"]').fill('2000-01-01');
  await page.locator('input[aria-label="Fecha final"]').fill('2000-01-02');
  await page.getByRole('button', { name: 'Buscar' }).click();
  await expect(
    page.getByText('No se encontraron registros de acceso para el periodo seleccionado')
  ).toBeVisible();
  // tabla vacia (acotado a la auditoria; la gestion de usuarios tiene su tabla)
  const tablaAud = page
    .locator('section.card')
    .filter({ hasText: 'Auditoría de accesos' });
  await expect(tablaAud.locator('table tbody tr')).toHaveCount(0);

  // ── HU25: politica de purga configurable + registro ─────────────
  await expect(page.getByText('Configuración del sistema')).toBeVisible();
  await page.locator('input[aria-label="Horas de permanencia"]').fill('48');
  await page.getByRole('button', { name: 'Guardar política' }).click();
  await expect(
    page.getByText('Política de purga guardada correctamente')
  ).toBeVisible();

  // ── HU30: frecuencia de respaldo configurable ───────────────────
  await page.locator('input[aria-label="Días entre respaldos"]').fill('3');
  await page.getByRole('button', { name: 'Guardar frecuencia' }).click();
  await expect(
    page.getByText('Frecuencia de copia de seguridad guardada correctamente')
  ).toBeVisible();

  // ── HU23: creacion de usuario con rol valido ────────────────────
  await expect(page.getByText('Gestión de usuarios')).toBeVisible();
  const username = `e2e_${Date.now().toString(36)}`;
  await page.locator('input[aria-label="Nombre de usuario"]').fill(username);
  await page.locator('input[aria-label="Nombre completo"]').fill('Usuario E2E');
  await page.locator('input[aria-label="Contraseña"]').fill('clave12345');
  await page.getByRole('button', { name: 'Crear usuario' }).click();
  await expect(page.getByText('Usuario creado correctamente')).toBeVisible();
  await expect(
    page.locator('table tbody tr').filter({ hasText: username })
  ).toBeVisible();

  // ── Un medico no puede entrar al panel (adminGuard) ─────────────
  await page.getByRole('button', { name: 'Salir' }).click();
  await page.waitForURL('**/login');
  await page.locator('input[formcontrolname="username"]').fill('alejandro');
  await page.locator('input[formcontrolname="password"]').fill('clave12345');
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await page.waitForURL('**/dashboard');
  await expect(page.getByText('Administración')).toHaveCount(0); // sin tarjeta

  await page.goto('/admin');
  await page.waitForURL('**/dashboard'); // el guard redirige
  // HU23: en vez de un redirect silencioso se muestra el motivo
  await expect(
    page.getByText('No cuenta con permisos para realizar esta acción')
  ).toBeVisible();
});

test('lista de pacientes con buscador en vivo', async ({ page, request }) => {
  const login = await request.post(`${API}/auth/login`, {
    form: { username: 'alejandro', password: 'clave12345' },
  });
  expect(login.ok()).toBeTruthy();

  await page.goto('/login');
  await page.locator('input[formcontrolname="username"]').fill('alejandro');
  await page.locator('input[formcontrolname="password"]').fill('clave12345');
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await page.waitForURL('**/dashboard');

  await page.goto('/pacientes');
  await expect(page.locator('table tbody tr').first()).toBeVisible();

  // Buscador: filtrar por DNI conocido (Maria Garcia = 12345678)
  const search = page.locator('input[type="search"]');
  await search.fill('12345678');
  await expect(page.locator('table tbody tr')).toHaveCount(1);
  await expect(page.locator('table tbody')).toContainText('Garcia');

  // Sin resultados
  await search.fill('zzzznoexiste');
  await expect(
    page.getByText(/No se encontraron consultas previas para el criterio de búsqueda ingresado/)
  ).toBeVisible();

  // HU14 (H3): Enter con coincidencia única abre la ficha del paciente
  // con la tabla de sus consultas pertenecientes
  await search.fill('12345678');
  await search.press('Enter');
  await expect(page).toHaveURL(/\/pacientes\/\d+/);
  await expect(page.locator('h3', { hasText: 'Consultas (' })).toBeVisible();
});

test('paciente existente admite una segunda consulta y el panel agrupa por paciente', async ({
  page,
  request,
}) => {
  const login = await request.post(`${API}/auth/login`, {
    form: { username: 'alejandro', password: 'clave12345' },
  });
  expect(login.ok()).toBeTruthy();
  const { access_token: token } = await login.json();
  const auth = { Authorization: `Bearer ${token}` };

  await page.goto('/login');
  await page.locator('input[formcontrolname="username"]').fill('alejandro');
  await page.locator('input[formcontrolname="password"]').fill('clave12345');
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await page.waitForURL('**/dashboard');

  // ── Paciente con 2 consultas creadas via API ─────────────────────
  const dni = `8${Date.now()}`.slice(0, 15);
  const marca = Date.now().toString().slice(-6); // nombre unico por corrida
  const pRes = await request.post(`${API}/pacientes`, {
    headers: auth,
    data: {
      first_name: `Segunda ${marca}`,
      last_name: 'Cita',
      dni,
      birth_date: '1985-04-12',
      sex: 'F',
    },
  });
  expect(pRes.ok()).toBeTruthy();
  const paciente = await pRes.json();
  for (let i = 0; i < 2; i++) {
    const cRes = await request.post(`${API}/consultas`, {
      headers: auth,
      data: { patient_id: paciente.id, consentimiento: true },
    });
    expect(cRes.ok()).toBeTruthy();
  }

  // ── Dashboard: las consultas quedan agrupadas por paciente ──────
  await page.goto('/dashboard');
  // HU27 escenario 2: sin registros pendientes no se muestra la alerta
  await expect(page.getByText('Registro pendiente de sincronización')).toHaveCount(0);
  const grupo = page.locator('tr.grupo', { hasText: `Cita, Segunda ${marca}` });
  await expect(grupo).toBeVisible();
  await expect(grupo).toContainText('2 consultas');
  await expect(grupo).toContainText('Ver ficha →');

  // ── Ficha del paciente: boton "Nueva consulta" ───────────────────
  await page.goto(`/pacientes/${paciente.id}`);
  await expect(
    page.locator('main').getByRole('link', { name: /Nueva consulta/ })
  ).toBeVisible();

  // ── Flujo con paciente ya existente (?patient_id=) ───────────────
  await page.goto(`/grabacion?patient_id=${paciente.id}`);
  await expect(page.getByText('Paciente existente')).toBeVisible();
  await expect(page.getByText(/Segunda/)).toBeVisible();
  // no pide volver a digitar los datos del paciente
  await expect(page.locator('input[formcontrolname="first_name"]')).toHaveCount(0);
  // HU16: Continuar asocia el paciente existente a una nueva consulta
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(
    page.getByRole('heading', { name: 'Grabación de la consulta' })
  ).toBeVisible();
  // HU17: sin consentimiento no se puede iniciar la captura
  const btnGrabar2 = page.getByRole('button', { name: 'Iniciar grabación' });
  await expect(btnGrabar2).toBeDisabled();
  await expect(
    page.getByText('Se requiere consentimiento del paciente para iniciar la captura de audio')
  ).toBeVisible();
  await page.locator('label.consentimiento input').check();
  await expect(btnGrabar2).toBeEnabled();

  // ── Busqueda por DNI en "Nueva consulta" ─────────────────────────
  await page.goto('/grabacion');
  await page.locator('input[formcontrolname="dni"]').fill(dni);
  await page.getByRole('button', { name: /Buscar paciente por DNI/ }).click();
  await expect(page.getByText('Paciente existente')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Elegir otro paciente' })).toBeVisible();

  // DNI inexistente → aviso de registro nuevo
  await page.getByRole('button', { name: 'Elegir otro paciente' }).click();
  await page.locator('input[formcontrolname="dni"]').fill('77777777');
  await page.getByRole('button', { name: /Buscar paciente por DNI/ }).click();
  await expect(
    page.getByText(/No existe paciente con ese DNI/)
  ).toBeVisible();
});

test('layout responsive: sidebar como drawer y sin desborde a 375px', async ({
  page,
  request,
}) => {
  const login = await request.post(`${API}/auth/login`, {
    form: { username: 'alejandro', password: 'clave12345' },
  });
  expect(login.ok()).toBeTruthy();

  await page.goto('/login');
  await page.locator('input[formcontrolname="username"]').fill('alejandro');
  await page.locator('input[formcontrolname="password"]').fill('clave12345');
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await page.waitForURL('**/dashboard');

  // ── Escritorio: el sidebar esta visible a la izquierda ──────────
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/dashboard');
  let box = await page.locator('.sidebar').boundingBox();
  expect(box).not.toBeNull();
  expect(Math.round(box!.x)).toBe(0);
  await expect(
    page.getByRole('button', { name: 'Abrir menú de navegación' })
  ).toBeHidden();

  // ── Movil 375px: sidebar fuera de pantalla + drawer con menu ────
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/dashboard');
  await expect(
    page.getByRole('button', { name: 'Abrir menú de navegación' })
  ).toBeVisible();
  box = await page.locator('.sidebar').boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x + box!.width).toBeLessThanOrEqual(1); // completamente oculta

  // abrir el drawer: el sidebar entra en pantalla (espera la transicion)
  await page.getByRole('button', { name: 'Abrir menú de navegación' }).click();
  await expect
    .poll(async () => {
      const b = await page.locator('.sidebar').boundingBox();
      return b ? Math.round(b.x) : null;
    })
    .toBe(0);
  await expect(page.locator('.backdrop')).toBeVisible();

  // sin scroll horizontal en las paginas principales
  for (const ruta of ['/dashboard', '/pacientes', '/grabacion']) {
    await page.goto(ruta);
    const desborde = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(desborde, `${ruta} tiene scroll horizontal a 375px`).toBeLessThanOrEqual(1);
  }
});
