require 'rails_helper'

RSpec.describe BrandingHelper do
  describe '#brand_display_name' do
    it 'renders the fork name without modifying the supplied configuration value' do
      name = 'Chatwoot'

      expect(helper.brand_display_name(name)).to eq('Anura Connect')
      expect(name).to eq('Chatwoot')
    end

    it 'preserves a custom installation name' do
      expect(helper.brand_display_name('Support Team')).to eq('Support Team')
    end

    it 'preserves missing configuration' do
      expect(helper.brand_display_name(nil)).to be_nil
    end
  end
end
