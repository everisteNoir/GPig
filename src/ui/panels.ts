/**
 * Buttons with `data-panel` open and close that panel, one at a time. The animal
 * is re-framed in the space the open panel leaves free.
 */
export function setupPanels(setCovered: (right: number, bottom: number) => void): void {
  const toggles = [...document.querySelectorAll<HTMLButtonElement>('[data-panel]')];
  const panelOf = (toggle: HTMLButtonElement) => document.getElementById(toggle.dataset.panel!)!;

  // Panels sit at the side on wide windows and at the bottom on narrow ones.
  function frame() {
    const open = toggles.map(panelOf).find((panel) => !panel.hidden);
    if (!open) return setCovered(0, 0);
    const box = open.getBoundingClientRect();
    if (box.width > window.innerWidth * 0.8) setCovered(0, window.innerHeight - box.top);
    else setCovered(window.innerWidth - box.left, 0);
  }

  for (const toggle of toggles) {
    toggle.addEventListener('click', () => {
      const opening = panelOf(toggle).hidden;
      for (const other of toggles) {
        const open = other === toggle && opening;
        panelOf(other).hidden = !open;
        other.setAttribute('aria-expanded', String(open));
      }
      frame();
    });
  }
  window.addEventListener('resize', frame);
}
