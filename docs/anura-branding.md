# Anura Connect branding

Tracking: [AC-017](https://trello.com/c/tMFYaiKO).

The fork uses Anura Connect as its installation and widget/email brand name.
The existing branding configuration and `useBranding` composable remain the
source of truth; API identifiers, integrations, upstream attribution and legal
links are not renamed.

## Assets

The original transparent 512 × 512 PNG is stored at
`public/brand-assets/anura-connect.png`, from the
[official Drive asset](https://drive.google.com/file/d/1BBUhZzreW4xmymAUu61omPkfavv4dICq/view).
The supplied Anura Connect Logotipos folder was empty when these assets were
prepared. The light/dark SVG lockups embed the supplied isotipo unchanged next
to the text “Anura Connect”; the thumbnail embeds only the isotipo. The PNG
browser/mobile icons are resized copies; notification favicons retain a red
badge. Existing public paths are retained for compatibility with saved settings.

## Deployment and verification

Run the normal `bundle exec rails db:chatwoot_prepare` deployment step and
restart the application. ConfigLoader upgrades INSTALLATION_NAME and BRAND_NAME
only when their stored value is the former default, Chatwoot. Other configured
names and settings are preserved. Model callbacks invalidate cached values;
subsequent prepares do not rewrite the names. New databases use Anura Connect
directly. Enterprise community-plan reconciliation uses the same defaults.

Check login, password recovery, the dashboard sidebar, browser tab, installed
web app, Super Admin, and the widget/email brand label. Check both themes and
the unread-notification favicon. Reload without browser cache when checking
icons because their existing URLs are retained. Existing installed web apps
may need to be reinstalled to refresh operating-system metadata.

Reverting the code restores the old assets but does not revert persisted names.
If rolling back the brand, restore INSTALLATION_NAME and BRAND_NAME through
InstallationConfig model updates so cache invalidation still runs. Do not reset
all installation settings or feature flags.
