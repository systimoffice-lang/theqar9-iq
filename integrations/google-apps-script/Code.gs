/**
 * Google Sheets backend for the public assistance portal.
 * Configure Script Properties: SPREADSHEET_ID, SERVICES_JSON, ADMIN_TOKEN.
 * Browser callers provide only a service slug, never a spreadsheet ID.
 */
const SYSTEM_HEADERS = ['request_code', 'created_at', 'status'];
const PUBLIC_FIELDS = ['الاسم الثلاثي واللقب', 'رقم الهاتف', 'عنوان السكن', 'ملاحظات'];

function doGet(e) {
  try {
    const p = (e && e.parameter) || {};
    const action = String(p.action || 'health');
    if (action === 'health') return json_({ ok: true, service: 'portal-sheets', version: 2 });
    if (action === 'getFormSchema') return getFormSchema_(p);
    if (action === 'lookupRequest') return lookupRequest_(p);
    return json_({ ok: false, error: 'UNKNOWN_ACTION' });
  } catch (err) { return json_({ ok: false, error: safeError_(err) }); }
}

function doPost(e) {
  try {
    const p = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (p.action === 'submitRequest') return submitRequest_(p);
    if (p.action === 'listRequests') { requireAdmin_(p.adminToken); return listRequests_(p); }
    if (p.action === 'updateRequestStatus') { requireAdmin_(p.adminToken); return updateRequestStatus_(p); }
    return json_({ ok: false, error: 'UNKNOWN_ACTION' });
  } catch (err) { return json_({ ok: false, error: safeError_(err) }); }
}

function getFormSchema_(p) {
  const service = getService_(p.service);
  const headers = readHeaders_(getSheet_(service.sheet));
  const fields = headers.filter(h => PUBLIC_FIELDS.indexOf(h) !== -1)
    .map(h => ({ name: h, key: h, required: h === 'الاسم الثلاثي واللقب' || h === 'رقم الهاتف' }));
  return json_({ ok: true, service: p.service, title: service.title, fields: fields });
}

function submitRequest_(p) {
  const service = getService_(p.service);
  const sheet = getSheet_(service.sheet);
  if (!sheet.getLastRow()) throw new Error('ADD_FIELD_HEADERS_IN_ROW_1');
  ensureSystemHeaders_(sheet);
  const headers = readHeaders_(sheet);
  const supplied = p.fields || {};
  const code = 'SQ-' + Utilities.getUuid().slice(0, 8).toUpperCase();
  const phone = String(supplied['رقم الهاتف'] || '').trim();
  if (!String(supplied['الاسم الثلاثي واللقب'] || '').trim() || !phone) throw new Error('REQUIRED_FIELDS_MISSING');
  const row = headers.map(h => {
    if (h === 'request_code') return code;
    if (h === 'created_at') return new Date();
    if (h === 'status') return 'قيد المراجعة';
    if (PUBLIC_FIELDS.indexOf(h) !== -1) return String(supplied[h] || '').slice(0, 1000);
    return '';
  });
  sheet.appendRow(row);
  return json_({ ok: true, requestCode: code, status: 'قيد المراجعة' });
}

function lookupRequest_(p) {
  const service = getService_(p.service);
  const sheet = getSheet_(service.sheet);
  const headers = readHeaders_(sheet);
  const codeCol = headers.indexOf('request_code') + 1;
  const phoneCol = headers.indexOf('رقم الهاتف') + 1;
  const statusCol = headers.indexOf('status') + 1;
  const dateCol = headers.indexOf('created_at') + 1;
  if (!codeCol || !phoneCol || !statusCol) return json_({ ok: false, error: 'SHEET_NOT_INITIALIZED' });
  const rows = sheet.getDataRange().getDisplayValues();
  const code = String(p.requestCode || '').trim(), phone = String(p.phone || '').trim();
  if (!code || !phone) throw new Error('LOOKUP_FIELDS_REQUIRED');
  for (let i = 1; i < rows.length; i++) {
    if (rows[i][codeCol - 1] === code && rows[i][phoneCol - 1] === phone) {
      return json_({ ok: true, request: { requestCode: code, status: rows[i][statusCol - 1], createdAt: dateCol ? rows[i][dateCol - 1] : '' } });
    }
  }
  return json_({ ok: true, request: null });
}

function listRequests_(p) {
  const service = getService_(p.service), values = getSheet_(service.sheet).getDataRange().getDisplayValues();
  if (!values.length) return json_({ ok: true, rows: [] });
  const headers = values.shift();
  return json_({ ok: true, rows: values.map(r => {
    const item = {}; headers.forEach((h, i) => item[h] = r[i]); return item;
  })});
}

function updateRequestStatus_(p) {
  const service = getService_(p.service), sheet = getSheet_(service.sheet);
  const values = sheet.getDataRange().getDisplayValues();
  if (!values.length) throw new Error('NO_REQUESTS');
  const headers = values[0], codeCol = headers.indexOf('request_code') + 1, statusCol = headers.indexOf('status') + 1;
  if (!codeCol || !statusCol) throw new Error('SHEET_NOT_INITIALIZED');
  for (let i = 1; i < values.length; i++) {
    if (values[i][codeCol - 1] === String(p.requestCode)) {
      sheet.getRange(i + 1, statusCol).setValue(String(p.status || 'قيد المراجعة').slice(0, 40));
      return json_({ ok: true });
    }
  }
  return json_({ ok: false, error: 'REQUEST_NOT_FOUND' });
}

function getService_(slug) {
  const raw = PropertiesService.getScriptProperties().getProperty('SERVICES_JSON');
  if (!raw) throw new Error('SERVICES_NOT_CONFIGURED');
  const service = JSON.parse(raw)[String(slug || '')];
  if (!service || !service.sheet) throw new Error('SERVICE_NOT_FOUND');
  return service;
}
function getSheet_(sheetName) {
  const id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (!id) throw new Error('SPREADSHEET_NOT_CONFIGURED');
  const sheet = SpreadsheetApp.openById(id).getSheetByName(String(sheetName));
  if (!sheet) throw new Error('SHEET_NOT_FOUND');
  return sheet;
}
function readHeaders_(sheet) {
  const last = sheet.getLastColumn();
  return !last || !sheet.getLastRow() ? [] : sheet.getRange(1, 1, 1, last).getDisplayValues()[0].map(h => String(h).trim());
}
function ensureSystemHeaders_(sheet) {
  let headers = readHeaders_(sheet);
  SYSTEM_HEADERS.forEach(h => { if (headers.indexOf(h) === -1) { sheet.getRange(1, headers.length + 1).setValue(h); headers.push(h); } });
}
function requireAdmin_(token) {
  const expected = PropertiesService.getScriptProperties().getProperty('ADMIN_TOKEN');
  if (!expected || !token || String(token) !== expected) throw new Error('ADMIN_UNAUTHORIZED');
}
function safeError_(err) { return String(err && err.message || err).replace(/[\r\n]/g, ' ').slice(0, 160); }
function json_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}