/**
 * Composable for branding-related utilities
 * Provides methods to customize text with installation-specific branding
 */
import { useMapGetter } from 'dashboard/composables/store.js';
import { computed } from 'vue';

export function useBranding() {
  const globalConfig = useMapGetter('globalConfig/get');
  const installationDisplayName = computed(() => {
    const name = globalConfig.value?.installationName;
    return name === 'Chatwoot' ? 'Anura Connect' : name;
  });
  /**
   * Replaces "Chatwoot" (any casing) in text with the installation name from
   * global config
   * @param {string} text - The text to process
   * @returns {string} - Text with "Chatwoot" replaced by installation name
   */
  const replaceInstallationName = text => {
    if (!text) return text;

    const installationName = installationDisplayName.value;
    if (!installationName) return text;

    return text.replace(/chatwoot/gi, installationName);
  };

  return {
    installationDisplayName,
    replaceInstallationName,
  };
}
