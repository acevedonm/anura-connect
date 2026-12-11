# Anura Connect visual branding

Tracking: [AC-017](https://trello.com/c/tMFYaiKO).

This change renders the default Chatwoot name as Anura Connect in the web UI.
`useBranding` supplies a display name for Vue text and image labels;
`BrandingHelper` does the same for Rails-rendered titles and web footers.
Custom installation names are preserved.

## Configuration boundary

`config/installation_config.yml`, `ConfigLoader`, global-config store values,
and all Enterprise files remain unchanged from main. There is no database
backfill, configuration write, or change to feature flags. Existing databases
display the new name without preparing or rewriting installation settings.

The stored names must remain independent from their display labels:

- INSTALLATION_NAME is also used by signup, email-provider selection and
  custom-branding predicates. Those consumers retain the original value.
- BRAND_NAME is used by LeadSquared activity names and field identifiers.
  Those integration values, mailers and API payloads are unchanged.

## Assets

`public/brand-assets/anura-connect.png` is the original transparent PNG from the
[official Drive asset](https://drive.google.com/file/d/1BBUhZzreW4xmymAUu61omPkfavv4dICq/view).
The supplied Logotipos folder was empty. Light/dark SVG lockups embed the
isotipo alongside Anura Connect; the dark variant places the isotipo on a
white background for contrast. Browser/mobile icons are resized copies.
Existing asset paths are retained, including notification favicons.

## Verification and deployment

Build and deploy the web assets normally. Check login, signup, password reset,
dashboard onboarding, Super Admin, widget, help-center footers, page titles and
both themes. Verify the raw global configuration still contains Chatwoot while
visible copy says Anura Connect. Custom configured names must still display as
configured. Reload without browser cache to refresh icons at their existing
URLs; an installed PWA may need reinstalling to refresh OS metadata.

No migration or configuration update is introduced by this PR. Reverting it
restores the previous UI without requiring a database rollback. If an earlier
iteration was manually deployed and changed stored names, reverting code does
not undo those pre-existing writes; restore only those known values separately.
