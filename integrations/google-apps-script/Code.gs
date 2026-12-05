/**
 * Google Sheets backend for the portal.
 * Script Properties:
 * SPREADSHEET_ID, ADMIN_USERNAME, ADMIN_PASSWORD
 * SERVICES_JSON (optional JSON object keyed by slug)
 *
 * Existing "العاطلين" sheet is preserved. Its original columns remain in place;
 * request_code, created_at and status are appended when first used.
 */
const DEFAULT_SERVICES = {
  "livelihood-support": { sheet: "العاطلين", title: "طلب إعانة معيشية" },
  "medical-assistance": { sheet: "المساعدة الطبية", title: "طلب مساعدة طبية" },
  "humanitarian-assistance": { sheet: "المساعدة الإنسانية", title: "طلب مساعدة إنسانية" },
  "citizen-profile": { sheet: "بروفايل المواطن", title: "عمل بروفايل المواطن" },
  "review": { sheet: "طلبات المراجعة", title: "طلبات المراجعة" }
};
const DEFAULT_SERVICE_FIELDS = {
  "medical-assistance": ["الاسم الكامل", "رقم الهاتف", "عنوان السكن", "نوع المساعدة الطبية", "تفاصيل الطلب"],
  "humanitarian-assistance": ["الاسم الكامل", "رقم الهاتف", "عنوان السكن", "نوع المساعدة المطلوبة", "تفاصيل الحالة"],
  "citizen-profile": ["الاسم الكامل", "رقم الهاتف", "المحافظة", "القضاء والناحية", "عنوان السكن", "المهنة"],
  "review": ["الاسم الكامل", "رقم الهاتف", "رقم الطلب السابق", "موضوع المراجعة", "تفاصيل الطلب"]
};
const SYSTEM_HEADERS = ["request_code", "created_at", "status"];
const RESERVED_HEADERS = ["ت", "التسلسل", "المعرف", "request_code", "created_at", "status", "النقوصات", "الحالة"];

function doGet(e) {
  try {
    const p = (e && e.parameter) || {};
    const action = String(p.action || "health");
    let result;
    if (action === "health") result = { ok: true, service: "portal-sheets", version: 3 };
    else if (action === "listServices") result = listServices_();
    else if (action === "getFormSchema") result = getFormSchema_(p);
    else if (action === "lookupRequest") result = lookupRequest_(p);
    // Backward compatibility with the previously deployed "العاطلين" script.
    else if (action === "check") result = legacyCheck_(p.q || "");
    else if (action === "shortages") result = legacyShortages_();
    else result = { ok: false, error: "UNKNOWN_ACTION" };
    return output_(result, p.callback);
  } catch (err) { return output_({ ok: false, error: safeError_(err) }, e && e.parameter && e.parameter.callback); }
}

function doPost(e) {
  try {
    const p = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    let result;
    if (p.action === "submitRequest") result = submitRequest_(p);
    else if (p.action === "listServices") result = listServices_();
    else if (p.action === "getFormSchema") result = getFormSchema_(p);
    else if (p.action === "lookupRequest") result = lookupRequest_(p);
    else if (p.action === "adminLogin") result = adminLogin_(p);
    else if (p.action === "listRequests") { requireAdmin_(p.adminToken); result = listRequests_(p); }
    else if (p.action === "updateRequestStatus") { requireAdmin_(p.adminToken); result = updateRequestStatus_(p); }
    else if (p.action === "addService") { requireAdmin_(p.adminToken); result = addService_(p); }
    // Old website payload compatibility.
    else if (!p.action || p.action === "submit") result = legacySubmit_(p);
    else result = { ok: false, error: "UNKNOWN_ACTION" };
    return output_(result);
  } catch (err) { return output_({ ok: false, error: safeError_(err) }); }
}

function listServices_() {
  ensureDefaultServiceSheets_();
  const services = getServices_();
  return { ok: true, services: Object.keys(services).map(slug => ({
    id: slug, title: services[slug].title, sheet: services[slug].sheet
  })) };
}

function getFormSchema_(p) {
  const service = getService_(p.service);
  const sheet = getSheet_(service.sheet);
  const headers = readHeaders_(sheet);
  const fields = headers.filter(isPublicField_).map(h => ({
    name: h, key: h,
    required: isNameHeader_(h) || isPhoneHeader_(h)
  }));
  return { ok: true, service: p.service, title: service.title, fields: fields };
}

function submitRequest_(p) {
  const service = getService_(p.service), sheet = getSheet_(service.sheet);
  ensureSystemHeaders_(sheet);
  const headers = readHeaders_(sheet), supplied = p.fields || {};
  const nameHeader = headers.find(isNameHeader_);
  const phoneHeader = headers.find(isPhoneHeader_);
  if (!nameHeader || !phoneHeader) throw new Error("NAME_PHONE_HEADERS_REQUIRED");
  if (!String(supplied[nameHeader] || "").trim() || !String(supplied[phoneHeader] || "").trim())
    throw new Error("REQUIRED_FIELDS_MISSING");

  const code = "SQ-" + Utilities.getUuid().slice(0, 8).toUpperCase();
  const nextRow = Math.max(sheet.getLastRow() + 1, 2);
  const row = headers.map(h => {
    if (h === "request_code" || h === "المعرف") return code;
    if (h === "created_at") return new Date();
    if (h === "status" || h === "الحالة") return "قيد المراجعة";
    if (h === "ت" || h === "التسلسل") return nextRow - 1;
    if (isPublicField_(h)) return String(supplied[h] || "").slice(0, 1000);
    return "";
  });
  sheet.getRange(nextRow, 1, 1, headers.length).setValues([row]);
  return { ok: true, requestCode: code, status: "قيد المراجعة" };
}

function lookupRequest_(p) {
  const service = getService_(p.service), sheet = getSheet_(service.sheet);
  ensureSystemHeaders_(sheet);
  const values = sheet.getDataRange().getDisplayValues(), headers = values[0] || [];
  const codeIndex = headers.indexOf("request_code");
  const phoneIndex = headers.findIndex(isPhoneHeader_);
  const statusIndex = headers.indexOf("status");
  const dateIndex = headers.indexOf("created_at");
  const code = String(p.requestCode || "").trim(), phone = normalizeDigits_(p.phone || "");
  if (!code || !phone) throw new Error("LOOKUP_FIELDS_REQUIRED");
  for (let i = 1; i < values.length; i++) {
    if (values[i][codeIndex] === code && normalizeDigits_(values[i][phoneIndex]) === phone) {
      return { ok: true, request: { requestCode: code, status: values[i][statusIndex], createdAt: values[i][dateIndex] } };
    }
  }
  return { ok: true, request: null };
}

function listRequests_(p) {
  const service = getService_(p.service), values = getSheet_(service.sheet).getDataRange().getDisplayValues();
  if (!values.length) return { ok: true, rows: [] };
  const headers = values.shift();
  return { ok: true, rows: values.map(r => {
    const item = {}; headers.forEach((h, i) => item[h] = r[i]);
    item.requestCode = item.request_code || item["المعرف"] || "";
    item.name = r[headers.findIndex(isNameHeader_)] || "";
    item.phone = r[headers.findIndex(isPhoneHeader_)] || "";
    item.status = item.status || item["الحالة"] || "قيد المراجعة";
    return item;
  }) };
}

function updateRequestStatus_(p) {
  const service = getService_(p.service), sheet = getSheet_(service.sheet);
  ensureSystemHeaders_(sheet);
  const values = sheet.getDataRange().getDisplayValues(), headers = values[0] || [];
  const codeIndex = headers.indexOf("request_code"), statusIndex = headers.indexOf("status");
  for (let i = 1; i < values.length; i++) {
    if (values[i][codeIndex] === String(p.requestCode || "")) {
      sheet.getRange(i + 1, statusIndex + 1).setValue(String(p.status || "قيد المراجعة").slice(0, 40));
      return { ok: true };
    }
  }
  return { ok: false, error: "REQUEST_NOT_FOUND" };
}

function addService_(p) {
  const slug = String(p.service || "").trim(), title = String(p.title || "").trim();
  const sheetName = String(p.sheet || title).trim();
  const fields = Array.isArray(p.fields) ? p.fields.map(x => String(x).trim()).filter(Boolean) : [];
  if (!/^[a-z0-9-]{3,50}$/.test(slug) || !title || !sheetName || !fields.length)
    throw new Error("INVALID_SERVICE");
  const ss = getSpreadsheet_();
  let sheet = ss.getSheetByName(sheetName);
  if (sheet) throw new Error("SHEET_ALREADY_EXISTS");
  sheet = ss.insertSheet(sheetName);
  sheet.getRange(1, 1, 1, fields.length + SYSTEM_HEADERS.length)
    .setValues([[...fields, ...SYSTEM_HEADERS]]);
  const services = getServices_();
  services[slug] = { sheet: sheetName, title: title };
  PropertiesService.getScriptProperties().setProperty("SERVICES_JSON", JSON.stringify(services));
  return { ok: true, service: { id: slug, title: title, sheet: sheetName } };
}

function ensureDefaultServiceSheets_() {
  const ss = getSpreadsheet_();
  Object.keys(DEFAULT_SERVICE_FIELDS).forEach(slug => {
    const config = DEFAULT_SERVICES[slug];
    if (!ss.getSheetByName(config.sheet)) {
      const sheet = ss.insertSheet(config.sheet);
      const fields = DEFAULT_SERVICE_FIELDS[slug];
      sheet.getRange(1, 1, 1, fields.length + SYSTEM_HEADERS.length)
        .setValues([[...fields, ...SYSTEM_HEADERS]]);
    }
  });
}

function getServices_() {
  const raw = PropertiesService.getScriptProperties().getProperty("SERVICES_JSON");
  const configured = raw ? JSON.parse(raw) : {};
  return Object.assign({}, DEFAULT_SERVICES, configured);
}
function getService_(slug) {
  const service = getServices_()[String(slug || "")];
  if (!service || !service.sheet) throw new Error("SERVICE_NOT_FOUND");
  return service;
}
function getSpreadsheet_() {
  const id = PropertiesService.getScriptProperties().getProperty("SPREADSHEET_ID");
  if (!id) throw new Error("SPREADSHEET_NOT_CONFIGURED");
  return SpreadsheetApp.openById(id);
}
function getSheet_(name) {
  const sheet = getSpreadsheet_().getSheetByName(String(name));
  if (!sheet) throw new Error("SHEET_NOT_FOUND");
  return sheet;
}
function readHeaders_(sheet) {
  const n = sheet.getLastColumn();
  return n ? sheet.getRange(1, 1, 1, n).getDisplayValues()[0].map(x => String(x).trim()) : [];
}
function ensureSystemHeaders_(sheet) {
  const headers = readHeaders_(sheet);
  if (!headers.length) throw new Error("ADD_FIELD_HEADERS_IN_ROW_1");
  SYSTEM_HEADERS.forEach(h => {
    if (headers.indexOf(h) < 0) {
      sheet.getRange(1, headers.length + 1).setValue(h);
      headers.push(h);
    }
  });
}
function isPublicField_(h) {
  return !!h && RESERVED_HEADERS.indexOf(h) < 0 && !/^ملاحظات? النواقص$/.test(h);
}
function isNameHeader_(h) {
  const value = String(h || "").replace(/\s+/g, " ").trim();
  return ["الاسم الثلاثي واللقب", "الاسم الرباعي واللقب", "الاسم الكامل", "الاسم", "اسم مقدم الطلب", "اسم المواطن", "الاسم الرباعي"].indexOf(value) >= 0;
}
function isPhoneHeader_(h) {
  const value = String(h || "").replace(/\s+/g, " ").trim();
  return ["رقم الهاتف", "الهاتف", "الموبايل", "رقم الموبايل", "رقم الهاتف المحمول", "رقم التواصل"].indexOf(value) >= 0;
}
function normalizeDigits_(v) {
  return String(v || "").replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d));
}
function legacySubmit_(p) {
  const service = getService_("livelihood-support"), sheet = getSheet_(service.sheet);
  const name = String(p.fullName || "").trim();
  if (!name) throw new Error("missing_name");
  const headers = readHeaders_(sheet);
  const nextRow = Math.max(sheet.getLastRow() + 1, 2);
  // Preserve the legacy A:F column contract confirmed by the sheet owner.
  const row = [nextRow - 1, name, p.motherName || "غير محدد", p.address || "غير محدد",
    normalizeDigits_(p.phone || ""), p.note || "تحت المعالجة"];
  sheet.getRange(nextRow, 1, 1, 6).setValues([row]);
  return { status: "success", row: nextRow };
}
function legacyCheck_(query) {
  const sheet = getSheet_(getService_("livelihood-support").sheet);
  const q = normalizeDigits_(query).toLowerCase(), last = sheet.getLastRow();
  if (!q || last < 2) return { status: "not_found" };
  const rows = sheet.getRange(2, 2, last - 1, 5).getDisplayValues();
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][0]).toLowerCase().indexOf(q) >= 0 || normalizeDigits_(rows[i][3]).indexOf(q) >= 0)
      return { status: "found", fullName: rows[i][0], note: rows[i][4], approved: !rows[i][4] };
  }
  return { status: "not_found" };
}
function legacyShortages_() {
  const sheet = getSheet_(getService_("livelihood-support").sheet), last = sheet.getLastRow();
  if (last < 2) return { status: "success", items: [] };
  const rows = sheet.getRange(2, 2, last - 1, 5).getDisplayValues();
  return { status: "success", items: rows.filter(r => r[4] && r[4] !== "—").map(r => ({ name: r[0], note: r[4] })) };
}
function adminLogin_(p) {
  const props = PropertiesService.getScriptProperties();
  const username = props.getProperty("ADMIN_USERNAME");
  const password = props.getProperty("ADMIN_PASSWORD");
  if (!username || !password) throw new Error("ADMIN_CREDENTIALS_NOT_CONFIGURED");

  // Basic server-side throttling: lock an account key after repeated failures.
  const cache = CacheService.getScriptCache();
  const attemptKey = "portal_login_attempts_" + Utilities.base64EncodeWebSafe(String(p.username || "").toLowerCase()).slice(0, 80);
  if (cache.get("portal_login_lock_" + attemptKey)) throw new Error("ADMIN_LOGIN_TEMPORARILY_LOCKED");
  if (String(p.username || "").trim().toLowerCase() !== String(username).trim().toLowerCase() || String(p.password || "").trim() !== String(password).trim()) {
    const attempts = Number(cache.get(attemptKey) || "0") + 1;
    cache.put(attemptKey, String(attempts), 900);
    if (attempts >= 5) {
      cache.put("portal_login_lock_" + attemptKey, "1", 900);
      cache.remove(attemptKey);
    }
    throw new Error("ADMIN_LOGIN_FAILED");
  }

  cache.remove(attemptKey);
  cache.remove("portal_login_lock_" + attemptKey);
  const token = Utilities.getUuid() + Utilities.getUuid().replace(/-/g, "");
  cache.put("portal_admin_" + token, "1", 21600);
  return { ok: true, adminToken: token, expiresIn: 21600 };
}
function requireAdmin_(token) {
  if (!token || CacheService.getScriptCache().get("portal_admin_" + String(token)) !== "1")
    throw new Error("ADMIN_UNAUTHORIZED");
}
function safeError_(err) { return String(err && err.message || err).replace(/[\r\n]/g, " ").slice(0, 160); }
function output_(data, callback) {
  const body = JSON.stringify(data);
  if (callback) {
    const safe = String(callback).replace(/[^\w$.]/g, "");
    if (safe) return ContentService.createTextOutput(safe + "(" + body + ");").setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
}
