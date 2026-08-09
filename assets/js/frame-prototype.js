/*
  THROWAWAY PROTOTYPE — homepage frame variants.
  Static-site equivalent of three page components, selected with
  ?variant=A|B|C. The existing field-stage is moved, never cloned.
*/

(function initFramePrototype() {
  const variants = [
    { key: 'A', name: 'Threshold then ledger' },
    { key: 'B', name: 'Persistent reading rail' },
    { key: 'C', name: 'Factual folio' },
  ];
  const variantKeys = variants.map(({ key }) => key);
  const panels = new Map(
    Array.from(document.querySelectorAll('[data-prototype-panel]')).map((panel) => [panel.dataset.prototypePanel, panel]),
  );
  const stage = document.querySelector('.field-stage');
  const params = new URLSearchParams(window.location.search);
  const requested = (params.get('variant') || 'A').toUpperCase();
  let current = variantKeys.includes(requested) ? requested : 'A';
  let label = null;

  function renderVariant(key, updateUrl) {
    if (!variantKeys.includes(key)) return;
    current = key;

    for (const [panelKey, panel] of panels) {
      panel.hidden = panelKey !== key;
    }

    const panel = panels.get(key);
    const slot = panel && panel.querySelector('[data-guilloche-slot]');
    if (stage && slot && stage.parentElement !== slot) slot.appendChild(stage);

    document.body.dataset.prototypeVariant = key;
    const variant = variants.find((item) => item.key === key);
    document.title = `David Bowman — ${key}: ${variant.name}`;
    if (label) label.textContent = `${key} — ${variant.name}`;

    if (updateUrl) {
      const url = new URL(window.location.href);
      url.searchParams.set('variant', key);
      window.history.replaceState({ variant: key }, '', url);
    }

    window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  }

  // Runs synchronously before landing.js mounts the canvas.
  renderVariant(current, false);

  // The evaluation control must never appear on a deployed production page.
  const localHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
  const isLocalPrototype = window.location.protocol === 'file:' || localHosts.has(window.location.hostname);
  if (!isLocalPrototype) return;

  const switcher = document.createElement('aside');
  switcher.className = 'prototype-switcher';
  switcher.setAttribute('role', 'group');
  switcher.setAttribute('aria-label', 'Homepage prototype variants');

  const previous = document.createElement('button');
  previous.type = 'button';
  previous.setAttribute('aria-label', 'Previous prototype variant');
  previous.textContent = '←';

  label = document.createElement('span');
  label.className = 'prototype-switcher__label';
  label.setAttribute('aria-live', 'polite');

  const next = document.createElement('button');
  next.type = 'button';
  next.setAttribute('aria-label', 'Next prototype variant');
  next.textContent = '→';

  switcher.append(previous, label, next);
  document.body.appendChild(switcher);

  function cycle(delta) {
    const index = variantKeys.indexOf(current);
    const nextIndex = (index + delta + variantKeys.length) % variantKeys.length;
    renderVariant(variantKeys[nextIndex], true);
  }

  previous.addEventListener('click', () => cycle(-1));
  next.addEventListener('click', () => cycle(1));

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;

    const target = event.target;
    const isEditing =
      target instanceof Element &&
      (target.matches('input, textarea, select, [contenteditable="true"]') || target.closest('[contenteditable="true"]'));
    if (isEditing) return;

    event.preventDefault();
    cycle(event.key === 'ArrowLeft' ? -1 : 1);
  });

  renderVariant(current, false);
})();
