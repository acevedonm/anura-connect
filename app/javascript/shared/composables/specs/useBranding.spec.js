import { useBranding } from '../useBranding';
import { useMapGetter } from 'dashboard/composables/store.js';
import { getters as globalConfigGetters } from 'shared/store/globalConfig';

// Mock the store composable
vi.mock('dashboard/composables/store.js', () => ({
  useMapGetter: vi.fn(),
}));

describe('useBranding', () => {
  let mockGlobalConfig;

  beforeEach(() => {
    mockGlobalConfig = {
      value: {
        installationName: 'MyCompany',
      },
    };

    useMapGetter.mockReturnValue(mockGlobalConfig);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('replaceInstallationName', () => {
    it('renders Anura Connect without changing the configuration used by feature gates', () => {
      mockGlobalConfig.value.installationName = 'Chatwoot';
      const { replaceInstallationName, installationDisplayName } =
        useBranding();

      expect(replaceInstallationName('Welcome to Chatwoot')).toBe(
        'Welcome to Anura Connect'
      );
      expect(installationDisplayName.value).toBe('Anura Connect');
      expect(mockGlobalConfig.value.installationName).toBe('Chatwoot');
      expect(
        globalConfigGetters.isAChatwootInstance(mockGlobalConfig.value)
      ).toBe(true);
      expect(
        globalConfigGetters.isACustomBrandedInstance(mockGlobalConfig.value)
      ).toBe(false);
    });

    it('should replace "Chatwoot" with installation name when both text and installation name are provided', () => {
      const { replaceInstallationName } = useBranding();
      const result = replaceInstallationName('Welcome to Chatwoot');

      expect(result).toBe('Welcome to MyCompany');
    });

    it('should replace multiple occurrences of "Chatwoot"', () => {
      const { replaceInstallationName } = useBranding();
      const result = replaceInstallationName(
        'Chatwoot is great! Use Chatwoot today.'
      );

      expect(result).toBe('MyCompany is great! Use MyCompany today.');
    });

    it('should return original text when installation name is not provided', () => {
      mockGlobalConfig.value = {};

      const { replaceInstallationName } = useBranding();
      const result = replaceInstallationName('Welcome to Chatwoot');

      expect(result).toBe('Welcome to Chatwoot');
    });

    it('should return original text when globalConfig is not available', () => {
      mockGlobalConfig.value = undefined;

      const { replaceInstallationName } = useBranding();
      const result = replaceInstallationName('Welcome to Chatwoot');

      expect(result).toBe('Welcome to Chatwoot');
    });

    it('should return original text when text is empty or null', () => {
      const { replaceInstallationName } = useBranding();

      expect(replaceInstallationName('')).toBe('');
      expect(replaceInstallationName(null)).toBe(null);
      expect(replaceInstallationName(undefined)).toBe(undefined);
    });

    it('should handle text without "Chatwoot" gracefully', () => {
      const { replaceInstallationName } = useBranding();
      const result = replaceInstallationName('Welcome to our platform');

      expect(result).toBe('Welcome to our platform');
    });

    it('should replace "Chatwoot" regardless of casing', () => {
      const { replaceInstallationName } = useBranding();
      const result = replaceInstallationName(
        'Welcome to chatwoot, Chatwoot and CHATWOOT'
      );

      expect(result).toBe('Welcome to MyCompany, MyCompany and MyCompany');
    });

    it('should handle special characters in installation name', () => {
      mockGlobalConfig.value = {
        installationName: 'My-Company & Co.',
      };

      const { replaceInstallationName } = useBranding();
      const result = replaceInstallationName('Welcome to Chatwoot');

      expect(result).toBe('Welcome to My-Company & Co.');
    });
  });
});
