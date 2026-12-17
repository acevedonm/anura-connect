import { initFaviconSwitcher, showBadgeOnFavicon } from '../faviconHelper';

describe('dashboard favicon', () => {
  it('keeps the badge while hidden and restores the original icon on return', () => {
    const icon = document.createElement('link');
    icon.className = 'favicon';
    icon.href = '/brand-assets/anura-logo-thumbnail.svg';
    icon.dataset.badgeHref = '/brand-assets/anura-favicon-badge.png';
    document.head.appendChild(icon);
    const visibility = vi.spyOn(document, 'visibilityState', 'get');

    try {
      initFaviconSwitcher();
      visibility.mockReturnValue('hidden');
      showBadgeOnFavicon();
      showBadgeOnFavicon();
      document.dispatchEvent(new Event('visibilitychange'));
      expect(icon.getAttribute('href')).toBe(icon.dataset.badgeHref);

      visibility.mockReturnValue('visible');
      document.dispatchEvent(new Event('visibilitychange'));
      expect(icon.getAttribute('href')).toBe(
        '/brand-assets/anura-logo-thumbnail.svg'
      );
    } finally {
      visibility.mockRestore();
      icon.remove();
    }
  });
});
