export const showBadgeOnFavicon = () => {
  document.querySelectorAll('.favicon').forEach(favicon => {
    favicon.dataset.originalHref ??= favicon.getAttribute('href');
    favicon.href = favicon.dataset.badgeHref;
  });
};

export const initFaviconSwitcher = () => {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;

    document.querySelectorAll('.favicon[data-original-href]').forEach(icon => {
      icon.href = icon.dataset.originalHref;
      delete icon.dataset.originalHref;
    });
  });
};
