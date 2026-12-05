# Google Sheets integration

This Apps Script backend is for neutral public-service and assistance requests.

## Privacy and security
- Spreadsheet ID and sheet names stay in Apps Script Script Properties.
- Browser requests send a configured service slug, never an arbitrary spreadsheet ID.
- Public schema exposes only: full name, phone, residence address, and request notes.
- Mother's name, education, marital status, and political affiliation/support fields are not exposed by the public form.
- Request lookup requires both request code and phone.
- Admin list/status actions require ADMIN_TOKEN. Never put this token in the website bundle or GitHub.
- Assistance decisions must be based on need and neutral criteria, not political affiliation, support, loyalty, or referrals.

## Script Properties
In Apps Script > Project Settings > Script Properties, add:

- SPREADSHEET_ID = 1HIxoBKiAd85XDhxe6wPF8BMVZuJXVwb8CWCNB_UrnoU
- SERVICES_JSON = {"general-assistance":{"sheet":"ورقة ١","title":"طلب مساعدة عامة"}}
- ADMIN_TOKEN = a long random secret kept private.

The configured tab name for the supplied spreadsheet is ورقة ١. Keep the first row as the field-label row. The first row contains field labels. System columns are appended automatically.

## Deploy
Deploy > New deployment > Web app. Execute as the spreadsheet owner. Set access for the intended public submission flow, then copy the Web app URL into portal configuration.

## Actions
GET ?action=health
GET ?action=getFormSchema&service=general-assistance
GET ?action=lookupRequest&service=general-assistance&requestCode=...&phone=...
POST JSON: {"action":"submitRequest","service":"general-assistance","fields":{...}}
POST JSON: {"action":"listRequests","service":"general-assistance","adminToken":"..."}
POST JSON: {"action":"updateRequestStatus","service":"general-assistance","requestCode":"...","status":"...","adminToken":"..."}

## Browser integration warning
Google Apps Script web-app redirects and browser CORS behavior must be tested from the deployed Cloudflare site. Do not use fetch with mode=no-cors and then report success: an opaque response cannot confirm that a row was saved.