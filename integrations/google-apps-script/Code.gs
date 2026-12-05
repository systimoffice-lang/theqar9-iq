/**
 * Google Apps Script backend for the Central Portal.
 * Deploy as a Web App (execute as the owner). Do not put secrets in the source.
 *
 * Script Properties:
 *   ADMIN_TOKEN = long random secret (required for administrative actions)
 *
 * Each service uses its own spreadsheet tab. The first row contains form field
 * labels. System columns are appended automatically when missing.
 */
const SYSTEM_HEADERS = ['request_code', 'created_at', 'status', 'phone'];

function doGet(e) {
  try {
    const p = (e && e.parameter) || {};
    const action = String(p.action || 'health');
    if (action === 'health') return json_({ ok: true, service: 'portal-sheets', version: 1 });
    if (action === 'getFormSchema') return getFormSchema_(p);
    if (action === 'lookupRequest') return lookupRequest_(p);
    return json_({ ok: false, error: 'UNKNOWN_ACTION' });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

function doPost(e) {
  try {
    const payload = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (payload.action === 'submitRequest') return submitRequest_(payload);
    if (payload.action === 'listRequests') {
      requireAdmin_(payload.adminToken);
      return listRequests_(payload);
    }
    if (payload.action === 'updateRequestStatus') {
      requireAdmin_(payload.adminToken);
      return updateRequestStatus_(payload);
    }
    return json_({ ok: false, error: 'UNKNOWN_ACTION' });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

function getFormSchema_(p) {
  const sheet = getSheet_(p.spreadsheetId, p.sheetName);
  const headers = readHeaders_(sheet);
  const fields = headers
    .map((label, index) => ({ name: label, key: 'field_' + index, required: false }))
    .filter(f => f.name && SYSTEM_HEADERS.indexOf(String(f.name).trim().toLowerCase()) === -1);
  return json_({ ok: true, fields: fields });
}

function submitRequest_(p) {
  const sheet = getSheet_(p.spreadsheetId, p.sheetName);
  ensureSystemHeaders_(sheet);
  const headers = readHeaders_(sheet);
  const fields = p.fields || {};
  const code = p.requestCode || ('SQ-' + Utilities.getUuid().slice(0, 8).toUpperCase());
  const row = headers.map(function(h) {
    const key = String(h).trim().toLowerCase();
    if (key === 'request_code') return code;
    if (key === 'created_at') return new Date();
    if (key === 'status') return 'قيد المراجعة';
    if (key === 'phone') return String(p.phone || fields[h] || '');
    return Object.prototype.hasOwnProperty.call(fields, h) ? fields[h] : '';
  });
  sheet.appendRow(row);
  return json_({ ok: true, requestCode: code, status: 'قيد المراجعة' });
}

function lookupRequest_(p) {
  const sheet = getSheet_(p.spreadsheetId, p.sheetName);
  const headers = readHeaders_(sheet);
  const codeCol = headers.indexOf('request_code') + 1;
  const phoneCol = headers.indexOf('phone') + 1;
  const statusCol = headers.indexOf('status') + 1;
  const dateCol = headers.indexOf('created_at') + 1;
  if (!codeCol || !phoneCol || !statusCol) return json_({ ok: false, error: 'SHEET_NOT_INITIALIZED' });
  const rows = sheet.getDataRange().getValues();
  const wantedCode = String(p.requestCode || '').trim();
  const wantedPhone = String(p.phone || '').trim();
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][codeCol - 1]).trim() === wantedCode &&
        String(rows[i][phoneCol - 1]).trim() === wantedPhone) {
      return json_({ ok: true, request: {
        requestCode: wantedCode,
        status: String(rows[i][statusCol - 1]),
        createdAt: dateCol ? rows[i][dateCol - 1] : ''
      }});
    }
  }
  return json_({ ok: true, request: null });
}

function listRequests_(p) {
  const sheet = getSheet_(p.spreadsheetId, p.sheetName);
  const values = sheet.getDataRange().getDisplayValues();
  if (!values.length) return json_({ ok: true, rows: [] });
  const headers = values.shift();
  return json_({ ok: true, rows: values.map(r => {
    const item = {};
    headers.forEach((h, i) => item[h] = r[i]);
    return item;
  })});
}

function updateRequestStatus_(p) {
  const sheet = getSheet_(p.spreadsheetId, p.sheetName);
  const values = sheet.getDataRange().getDisplayValues();
  if (!values.length) throw new Error('NO_REQUESTS');
  const headers = values[0];
  const codeCol = headers.indexOf('request_code') + 1;
  const statusCol = headers.indexOf('status') + 1;
  if (!codeCol || !statusCol) throw new Error('SHEET_NOT_INITIALIZED');
  for (let i = 1; i < values.length; i++) {
    if (values[i][codeCol - 1] === String(p.requestCode)) {
      sheet.getRange(i + 1, statusCol).setValue(String(p.status || 'قيد المراجعة'));
      return json_({ ok: true });
    }
  }
  return json_({ ok: false, error: 'REQUEST_NOT_FOUND' });
}

function getSheet_(spreadsheetId, sheetName) {
  if (!spreadsheetId) throw new Error('SPREADSHEET_ID_REQUIRED');
  const ss = SpreadsheetApp.openById(String(spreadsheetId));
  const sheet = sheetName ? ss.getSheetByName(String(sheetName)) : ss.getSheets()[0];
  if (!sheet) throw new Error('SHEET_NOT_FOUND');
  return sheet;
}

function readHeaders_(sheet) {
  const last = sheet.getLastColumn();
  if (!last || !sheet.getLastRow()) return [];
  return sheet.getRange(1, 1, 1, last).getDisplayValues()[0].map(h => String(h).trim());
}

function ensureSystemHeaders_(sheet) {
  if (!sheet.getLastRow()) throw new Error('ADD_FIELD_HEADERS_IN_ROW_1');
  let headers = readHeaders_(sheet);
  SYSTEM_HEADERS.forEach(function(h) {
    if (headers.indexOf(h) === -1) {
      sheet.getRange(1, headers.length + 1).setValue(h);
      headers.push(h);
    }
  });
}

function requireAdmin_(token) {
  const expected = PropertiesService.getScriptProperties().getProperty('ADMIN_TOKEN');
  if (!expected || !token || String(token) !== expected) throw new Error('ADMIN_UNAUTHORIZED');
}

function json_(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
