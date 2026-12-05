# Google Sheets integration

This folder contains the Google Apps Script backend for the portal.

## Sheet layout
- Create one Google spreadsheet tab for each public assistance service.
- Put the form labels in row 1, in the order they should appear on the website.
- The backend adds these reserved system columns when a request is first submitted:
  - `request_code`
  - `created_at`
  - `status`
  - `phone`

Do not use reserved system column names as user-facing field labels. Add, rename, reorder, or remove row-1 labels to change the public form schema. The website should fetch the schema again after each change.

## Web App deployment
1. Open [script.google.com](https://script.google.com/) and create a project.
2. Paste `Code.gs` into the editor.
3. In Project Settings > Script Properties, add `ADMIN_TOKEN` with a long random value. Keep it private.
4. Deploy > New deployment > Web app. Execute as the owner. Access should be restricted to the intended audience where possible.
5. Copy the Web App URL. Do not publish the admin token or spreadsheet links publicly.

## Actions
- GET `?action=health`
- GET `?action=getFormSchema&spreadsheetId=...&sheetName=...`
- GET `?action=lookupRequest&spreadsheetId=...&sheetName=...&requestCode=...&phone=...`
- POST JSON `{ "action":"submitRequest", "spreadsheetId":"...", "sheetName":"...", "fields":{...}, "phone":"..." }`
- POST JSON admin actions `listRequests` and `updateRequestStatus` require `adminToken`.

This is an initial integration scaffold. Browser CORS behavior and the full admin workflow must be tested against the actual deployed Web App before enabling it on the live portal. Keep medical and humanitarian intake limited to necessary information.
