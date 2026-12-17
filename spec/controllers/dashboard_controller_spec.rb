require 'rails_helper'

describe '/app/login', type: :request do
  context 'without DEFAULT_LOCALE' do
    it 'renders the dashboard' do
      get '/app/login'
      expect(response).to have_http_status(:success)
    end
  end

  context 'with installation branding' do
    let(:thumbnail) { '/brand-assets/logo_thumbnail.svg' }
    let(:display_manifest) { true }
    let(:icons) { Nokogiri::HTML(response.body).css('head link[rel="icon"]') }

    before do
      allow(GlobalConfig).to receive(:get).and_call_original
      allow(GlobalConfig).to receive(:get).with(*DashboardController::GLOBAL_CONFIG_KEYS).and_wrap_original do |method, *keys|
        method.call(*keys).merge(
          'INSTALLATION_NAME' => installation_name,
          'LOGO_THUMBNAIL' => thumbnail,
          'DISPLAY_MANIFEST' => display_manifest
        )
      end
    end

    context 'with the default installation name' do
      let(:installation_name) { 'Chatwoot' }

      [true, false].each do |enabled|
        context "with DISPLAY_MANIFEST set to #{enabled}" do
          let(:display_manifest) { enabled }

          it 'offers only the Anura icon and its notification badge' do
            get '/app/login'

            expect(icons.map { |icon| icon['href'] }).to eq(['/brand-assets/anura-logo-thumbnail.svg'])
            expect(icons.first['data-badge-href']).to eq('/brand-assets/anura-favicon-badge.png')
          end
        end
      end

      context 'with a custom thumbnail' do
        let(:thumbnail) { '/custom.png' }

        it 'keeps the configured icon' do
          get '/app/login'

          expect(icons.last['href']).to eq(thumbnail)
        end
      end

      it 'shows Anura Connect in the page title without changing the configured name' do
        get '/app/login'

        expect(response.body).to match(%r{<title>\s*Anura Connect\s*</title>})
        expect(response.body).to include('"INSTALLATION_NAME":"Chatwoot"')
      end
    end

    context 'with a custom installation name' do
      let(:installation_name) { 'Acme' }

      it 'preserves the custom name in the page title' do
        get '/app/login'

        expect(icons.last['href']).to eq(thumbnail)
        expect(response.body).to match(%r{<title>\s*Acme\s*</title>})
      end
    end
  end

  context 'with DEFAULT_LOCALE' do
    it 'renders the dashboard' do
      with_modified_env DEFAULT_LOCALE: 'pt_BR' do
        get '/app/login'
        expect(response).to have_http_status(:success)
        expect(response.body).to include "selectedLocale: 'pt_BR'"
      end
    end
  end

  context 'with non-HTML format' do
    it 'returns not acceptable for JSON with error message' do
      get '/app/login', headers: { 'Accept' => 'application/json' }
      expect(response).to have_http_status(:not_acceptable)
      expect(response.parsed_body).to eq({ 'error' => 'Please use API routes instead of dashboard routes for JSON requests' })
    end
  end

  # Routes are loaded once on app start
  # hence Rails.application.reload_routes! is used in this spec
  # ref : https://stackoverflow.com/a/63584877/939299
  context 'with CW_API_ONLY_SERVER true' do
    it 'returns 404' do
      with_modified_env CW_API_ONLY_SERVER: 'true' do
        Rails.application.reload_routes!
        get '/app/login'
        expect(response).to have_http_status(:not_found)
      end
      Rails.application.reload_routes!
    end
  end
end
