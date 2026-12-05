# Google Sheets backend

This repository now contains a version 3 Apps Script backend for the portal. It supports multiple service tabs, reads public form fields from each tab's header row, writes requests to the matching tab, and supports lookup and protected admin actions.

## Existing spreadsheet

Spreadsheet ID:
`1HIxoBKiAd85XDhxe6wPF8BMVZuJXVwb8CWCNB_UrnoU`

The default service is already mapped in the script:

- Service slug: `livelihood-support`
- Display title: `طلب إعانة للعاطلين`
- Existing tab: `العاطلين`

The existing A:F data is preserved. On first use, the script appends three system columns to the right: `request_code`, `created_at`, and `status`. Do not delete or reorder the original columns.

## Setup in Google Apps Script

1. Open the spreadsheet, then Extensions → Apps Script.
2. Replace the old script with the complete contents of `Code.gs` from this folder and save.
3. In Apps Script → Project Settings → Script Properties, add:
   - `SPREADSHEET_ID` = the spreadsheet ID above
   - `ADMIN_USERNAME` = اسم مستخدم الإدارة الذي تختاره.
   - `ADMIN_PASSWORD` = كلمة مرور الإدارة. لا تضع بيانات الدخول في GitHub أو في شيت متاح للعامة.
   - يصدر الخادم رمز جلسة مؤقتاً بعد نجاح تسجيل الدخول، وتنتهي صلاحيته بعد 6 ساعات.
   - `SERVICES_JSON` is optional. The script has a built-in default mapping for the existing `العاطلين` tab.
4. Deploy → New deployment → Web app. Execute as the spreadsheet owner. Choose access appropriate for public submissions.
5. Copy the new Web app URL ending in `/exec`. A code change in GitHub does not update an already deployed Apps Script deployment; this redeployment is required.
6. In Cloudflare Pages → Settings → Variables and Secrets, add the encrypted environment variable `GOOGLE_APPS_SCRIPT_URL` with that `/exec` URL, then redeploy the Pages project. The repository includes a same-origin proxy at `/api/portal`; do not put the Apps Script URL or administrator credentials in frontend source code.
7. Keep the administrator spreadsheet free of passwords while it is publicly accessible. The public sheet can be used only for non-secret configuration; store `ADMIN_USERNAME` and `ADMIN_PASSWORD` in Apps Script Script Properties.

## Adding services

The backend supports an authenticated `addService` action. It creates a new tab and uses the supplied field labels as row 1. The public form schema is then read from those column headers. Service slugs must contain lowercase English letters, digits, or hyphens.

POST JSON:
```json
{
  "action": "addService",
  "service": "medical-assistance",
  "title": "طلب مساعدة طبية",
  "sheet": "المساعدة الطبية",
  "fields": ["الاسم الثلاثي واللقب", "رقم الهاتف", "عنوان السكن", "تفاصيل الطلب"],
  "adminToken": "PRIVATE_ADMIN_TOKEN"
}
```

## API

- GET `?action=health`
- GET `?action=listServices`
- GET `?action=getFormSchema&service=livelihood-support`
- GET `?action=lookupRequest&service=livelihood-support&requestCode=...&phone=...`
- POST `{"action":"submitRequest","service":"livelihood-support","fields":{...}}`
- POST `{"action":"adminLogin","username":"...","password":"..."}` — returns a temporary admin session token after successful verification.
- POST `{"action":"listRequests","service":"livelihood-support","adminToken":"..."}`
- POST `{"action":"updateRequestStatus","service":"livelihood-support","requestCode":"...","status":"...","adminToken":"..."}`

The old `submit`, `check`, and `shortages` actions are retained for backward compatibility with the previous website script.

## Privacy

Only column headers are used to construct form fields. Do not add political affiliation, loyalty, party support, or referral fields. Assistance decisions should be based on neutral need-based criteria. Admin endpoints require a temporary session token issued by `adminLogin`; the username and password are stored only in Apps Script Script Properties. Never expose that token in browser code or public repository files.

## Important deployment note

The Apps Script code in GitHub is source code only. It must be copied into Apps Script and deployed as a new web-app version. The website does not become connected merely because this file was committed.
