import { test, expect } from '@playwright/test';

const FRAGMENTS = ['ai-engineering', 'how-i-work', 'mathematics', 'writing', 'contact'];
const MANIFEST_ROUTE = '/assets/artifacts/manifest.json';
const PDF_ROUTES = [
  '/assets/pdfs/A_Story_about_Schemes.pdf',
  '/assets/pdfs/KleineAGMarch2025Report.pdf',
  '/assets/pdfs/MasterThesis.pdf',
  '/assets/pdfs/Stable_categories_and_t_structures_notes.pdf',
  '/assets/pdfs/ambidexterity_syllabus_to_christmas.pdf',
  '/assets/pdfs/bachelors_diss.pdf',
  '/assets/pdfs/shimura_varieties_syllabus.pdf',
  '/assets/pdfs/sv-talk2.pdf',
  '/assets/pdfs/sv-talk3.pdf',
];

for (const fragment of FRAGMENTS) {
  test(`the root preserves the ${fragment} compatibility fragment`, async ({ page }) => {
    const response = await page.goto(`/#${fragment}`);

    expect(response?.ok()).toBe(true);
    await expect(page.locator(`#${fragment}`)).toHaveCount(1);
    await expect(page.locator(`#${fragment}`)).toBeVisible();
  });
}

test('the guilloche instrument remains available at its durable route', async ({ page, request }) => {
  const response = await page.goto('/instruments/guilloche/');
  expect(response?.ok()).toBe(true);
  await expect(page.locator('h1')).toHaveText('The guilloché study.');

  const manifest = await (await request.get(MANIFEST_ROUTE)).json();
  const artifact = manifest.artifacts.find(({ id }) => id === 'guilloche-instrument');
  expect(artifact?.canonical_url).toBe('/instruments/guilloche/');
});

for (const route of PDF_ROUTES) {
  test(`${route} remains a byte-serving PDF route`, async ({ request }) => {
    const response = await request.get(route);
    expect(response.ok()).toBe(true);
    expect(response.headers()['content-type']).toContain('application/pdf');

    const manifest = await (await request.get(MANIFEST_ROUTE)).json();
    expect(manifest.artifacts.some((artifact) => artifact.canonical_url === route)).toBe(true);
  });
}

test('the public artifact manifest exposes only the conservative identifier/status contract', async ({ request }) => {
  const schemaResponse = await request.get('/assets/artifacts/manifest.schema.json');
  expect(schemaResponse.ok()).toBe(true);
  const schema = await schemaResponse.json();
  expect(schema.$defs.artifact.additionalProperties).toBe(false);
  expect(schema.$defs.artifact.required).toEqual([
    'id',
    'kind',
    'canonical_url',
    'route_scope',
    'publication_status',
    'provenance_status',
    'review_status',
  ]);

  const manifestResponse = await request.get(MANIFEST_ROUTE);
  expect(manifestResponse.ok()).toBe(true);
  const manifest = await manifestResponse.json();
  expect(manifest.manifest_status).toBe('scaffold');

  const safeFields = [...schema.$defs.artifact.required].sort();
  for (const artifact of manifest.artifacts) {
    expect(Object.keys(artifact).sort()).toEqual(safeFields);
    expect(['unknown', 'documented']).toContain(artifact.provenance_status);
    expect(['review_required', 'reviewed']).toContain(artifact.review_status);
  }
});

test('Homology DB remains an external namespace without a network assertion', async ({ request }) => {
  const localNamespaceResponse = await request.get('/homology-db/');
  expect(localNamespaceResponse.status()).toBe(404);

  const manifest = await (await request.get(MANIFEST_ROUTE)).json();
  const artifact = manifest.artifacts.find(({ id }) => id === 'homology-db');

  expect(artifact).toEqual({
    id: 'homology-db',
    kind: 'project_namespace',
    canonical_url: 'https://davearcher18.github.io/homology-db/',
    route_scope: 'external',
    publication_status: 'public',
    provenance_status: 'unknown',
    review_status: 'review_required',
  });
});
