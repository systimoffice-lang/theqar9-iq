/**
 * Google Sheets backend for the portal.
 * Script Properties:
 * SPREADSHEET_ID, ADMIN_USERNAME, ADMIN_PASSWORD
 * SERVICES_JSON (optional JSON object keyed by slug)
 *
 * Existing "العاطلين" sheet is preserved. Its original columns remain in place;
 * request_code, created_at and status are appended when first used.
 */
const DEFAULT_SERVICES = {};
const DEFAULT_SERVICE_FIELDS = {};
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
    else if (p.action === "createCitizen") { requireAdmin_(p.adminToken); result = createCitizen_(p); }
    else if (p.action === "listCitizens") { requireAdmin_(p.adminToken); result = listCitizens_(); }
    else if (p.action === "updateCitizen") { requireAdmin_(p.adminToken); result = updateCitizen_(p); }
    else if (p.action === "citizenLogin") result = citizenLogin_(p);
    else if (p.action === "citizenMe") result = citizenMe_(p);
    else if (p.action === "citizenRequests") result = citizenRequests_(p);
    else if (p.action === "listRequests") { requireAdmin_(p.adminToken); result = listRequests_(p); }
    else if (p.action === "updateRequestStatus") { requireAdmin_(p.adminToken); result = updateRequestStatus_(p); }
    else if (p.action === "inspectSheet") { requireAdmin_(p.adminToken); result = inspectSheet_(p); }
    else if (p.action === "addService") { requireAdmin_(p.adminToken); result = addService_(p); }
    // Old website payload compatibility.
    else if (!p.action || p.action === "submit") result = legacySubmit_(p);
    else result = { ok: false, error: "UNKNOWN_ACTION" };
    return output_(result);
  } catch (err) { return output_({ ok: false, error: safeError_(err) }); }
}

function listServices_() {
  const services = getServices_();
  return { ok: true, services: Object.keys(services).map(slug => ({
    id: slug, title: services[slug].title, sheet: services[slug].sheet, spreadsheetId: services[slug].spreadsheetId || ""
  })) };
}

function getFormSchema_(p) {
  const service = getService_(p.service);
  const sheet = getSheet_(service.sheet, service.spreadsheetId);
  const headers = readHeaders_(sheet);
  const fields = headers.filter(isPublicField_).map(h => ({
    name: h, key: h,
    required: isNameHeader_(h) || isPhoneHeader_(h)
  }));
  return { ok: true, service: p.service, title: service.title, fields: fields };
}

function submitRequest_(p) {
  const service = getService_(p.service), sheet = getSheet_(service.sheet, service.spreadsheetId);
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
  const service = getService_(p.service), sheet = getSheet_(service.sheet, service.spreadsheetId);
  ensureSystemHeaders_(sheet);
  const values = sheet.getDataRange().getDisplayValues(), headers = values[0] || [];
  const codeIndex = headers.indexOf("request_code");
  const phoneIndex = headers.findIndex(isPhoneHeader_);
  const statusIndex = headers.indexOf("status");
  const dateIndex = headers.indexOf("created_at");
  const code = String(p.requestCode || "").trim(), phone = normalizePhone_(p.phone || "");
  if (!code || !phone) throw new Error("LOOKUP_FIELDS_REQUIRED");
  for (let i = 1; i < values.length; i++) {
    if (values[i][codeIndex] === code && normalizePhone_(values[i][phoneIndex]) === phone) {
      return { ok: true, request: { requestCode: code, status: values[i][statusIndex], createdAt: values[i][dateIndex] } };
    }
  }
  return { ok: true, request: null };
}

function listRequests_(p) {
  const service = getService_(p.service), values = getSheet_(service.sheet, service.spreadsheetId).getDataRange().getDisplayValues();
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
  const service = getService_(p.service), sheet = getSheet_(service.sheet, service.spreadsheetId);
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

function spreadsheetIdFromUrl_(value) {
  const url = String(value || "").trim();
  const match = url.match(/^https:\/\/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  if (!match) throw new Error("INVALID_GOOGLE_SHEETS_URL");
  return match[1];
}
function inspectSheet_(p) {
  const spreadsheetId = spreadsheetIdFromUrl_(p.spreadsheetUrl);
  const ss = SpreadsheetApp.openById(spreadsheetId);
  const sheets = ss.getSheets().map(sheet => ({ name: sheet.getName(), headers: readHeaders_(sheet) }));
  if (!sheets.length) throw new Error("SPREADSHEET_HAS_NO_SHEETS");
  return { ok: true, spreadsheetTitle: ss.getName(), spreadsheetId: spreadsheetId, sheets: sheets };
}
function addService_(p) {
  const slug = String(p.service || "").trim(), title = String(p.title || "").trim();
  const spreadsheetId = spreadsheetIdFromUrl_(p.spreadsheetUrl);
  const sheetName = String(p.sheet || "").trim();
  if (!/^[a-z0-9-]{3,50}$/.test(slug) || !title || !sheetName) throw new Error("INVALID_SERVICE");
  const services = getServices_();
  if (services[slug]) throw new Error("SERVICE_ALREADY_EXISTS");
  const ss = SpreadsheetApp.openById(spreadsheetId), sheet = ss.getSheetByName(sheetName);
  if (!sheet) throw new Error("SHEET_NOT_FOUND");
  const headers = readHeaders_(sheet);
  const fields = headers.filter(isPublicField_);
  if (!fields.length) throw new Error("SHEET_HEADERS_REQUIRED");
  if (!headers.some(isNameHeader_) || !headers.some(isPhoneHeader_)) throw new Error("NAME_PHONE_HEADERS_REQUIRED");
  const seen = {};
  fields.forEach(h => { if (seen[h]) throw new Error("DUPLICATE_SHEET_HEADERS"); seen[h] = true; });
  ensureSystemHeaders_(sheet);
  services[slug] = { sheet: sheetName, spreadsheetId: spreadsheetId, title: title };
  PropertiesService.getScriptProperties().setProperty("SERVICES_JSON", JSON.stringify(services));
  return { ok: true, service: { id: slug, title: title, sheet: sheetName, spreadsheetId: spreadsheetId } };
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
function getSheet_(name, spreadsheetId) {
  const ss = spreadsheetId ? SpreadsheetApp.openById(String(spreadsheetId)) : getSpreadsheet_();
  const sheet = ss.getSheetByName(String(name));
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
  return ["الاسم الثلاثي واللقب", "الاسم الثلاثي", "الاسم الرباعي واللقب", "الاسم الرباعي", "الاسم الكامل", "اسم صاحب الطلب", "اسم المستفيد", "اسم مقدم الطلب", "اسم المواطن", "الاسم"].indexOf(value) >= 0;
}
function isPhoneHeader_(h) {
  const value = String(h || "").replace(/\s+/g, " ").trim();
  return ["رقم الهاتف", "الهاتف", "التلفون", "الموبايل", "رقم الموبايل", "رقم الهاتف المحمول", "رقم الهاتف النقال", "رقم التواصل", "رقم الاتصال"].indexOf(value) >= 0;
}
function normalizeDigits_(v) {
  return String(v || "").replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d));
}
function legacySubmit_(p) {
  const service = getService_("livelihood-support"), sheet = getSheet_(service.sheet, service.spreadsheetId);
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
const CITIZEN_SHEET = "خطر المواطنين";
const CITIZEN_HEADERS = ["الاسم", "اسم الام", "رقم الهاتف", "العنوان", "المهنه", "التحصيل الدراسي", "الرمز", "ملاحضات", "_code_salt", "_code_hash", "_status", "_created_at"];

function citizenSheet_() {
  const ss = getSpreadsheet_();
  let sheet = ss.getSheetByName(CITIZEN_SHEET);
  if (!sheet) sheet = ss.insertSheet(CITIZEN_SHEET);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, CITIZEN_HEADERS.length).setValues([CITIZEN_HEADERS]);
  } else {
    const existing = readHeaders_(sheet);
    const missing = CITIZEN_HEADERS.filter(h => existing.indexOf(h) < 0);
    if (missing.length) sheet.getRange(1, existing.length + 1, 1, missing.length).setValues([missing]);
  }
  // Keep internal authentication columns out of the normal sheet view.
  const headers = readHeaders_(sheet);
  ["_code_salt", "_code_hash", "_status", "_created_at"].forEach(name => {
    const index = headers.indexOf(name);
    if (index >= 0) {
      try { sheet.hideColumns(index + 1); } catch (e) {}
    }
  });
  return sheet;
}
function citizenHeaderIndex_(headers, name) {
  const aliases = {
    "الاسم": ["الاسم", "اسم المواطن", "الاسم الكامل"],
    "اسم الام": ["اسم الام", "اسم الأم"],
    "رقم الهاتف": ["رقم الهاتف", "الهاتف", "الموبايل"],
    "العنوان": ["العنوان", "عنوان السكن"],
    "المهنه": ["المهنه", "المهنة"],
    "التحصيل الدراسي": ["التحصيل الدراسي", "الشهادة", "المستوى الدراسي"],
    "ملاحضات": ["ملاحضات", "ملاحظات", "ملاحظة"]
  };
  const choices = aliases[name] || [name];
  return headers.findIndex(h => choices.indexOf(String(h || "").trim()) >= 0);
}
function normalizePhone_(value) {
  return normalizeDigits_(value).replace(/[\\s()+-]/g, "");
}
function passwordHash_(salt, password) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ":" + password, Utilities.Charset.UTF_8);
  return Utilities.base64Encode(bytes);
}
function createCitizen_(p) {
  const phone = normalizePhone_(p.phone), name = String(p.fullName || "").trim();
  const code = String(p.code || p.password || "");
  if (!/^\\+?\\d{8,15}$/.test(phone) || !name || code.length < 4 || code.length > 32)
    throw new Error("INVALID_CITIZEN_DATA");
  const sheet = citizenSheet_(), values = sheet.getDataRange().getDisplayValues();
  const headers = values[0] || [], phoneIndex = citizenHeaderIndex_(headers, "رقم الهاتف");
  if (values.slice(1).some(row => normalizePhone_(row[phoneIndex]) === phone)) throw new Error("CITIZEN_PHONE_EXISTS");
  const salt = Utilities.getUuid() + Utilities.getUuid();
  const row = headers.map(h => {
    if (h === "_code_salt") return salt;
    if (h === "_code_hash") return passwordHash_(salt, code);
    if (h === "_status") return "فعال";
    if (h === "_created_at") return new Date();
    if (h === "الرمز") return "محمي";
    if (h === "الاسم") return name;
    if (citizenHeaderIndex_([h], "اسم الام") === 0) return String(p.motherName || "").trim();
    if (citizenHeaderIndex_([h], "رقم الهاتف") === 0) return phone;
    if (citizenHeaderIndex_([h], "العنوان") === 0) return String(p.address || "").trim();
    if (citizenHeaderIndex_([h], "المهنه") === 0) return String(p.occupation || "").trim();
    if (citizenHeaderIndex_([h], "التحصيل الدراسي") === 0) return String(p.education || "").trim();
    if (citizenHeaderIndex_([h], "ملاحضات") === 0) return String(p.notes || "").trim();
    return "";
  });
  sheet.appendRow(row);
  return { ok: true, citizen: { phone: phone, fullName: name, status: "فعال" } };
}
function listCitizens_() {
  const values = citizenSheet_().getDataRange().getDisplayValues();
  if (!values.length) return { ok: true, citizens: [] };
  const headers = values[0];
  return { ok: true, citizens: values.slice(1).filter(r => r.some(Boolean)).map(r => ({
    phone: r[citizenHeaderIndex_(headers, "رقم الهاتف")],
    fullName: r[citizenHeaderIndex_(headers, "الاسم")],
    motherName: r[citizenHeaderIndex_(headers, "اسم الام")],
    address: r[citizenHeaderIndex_(headers, "العنوان")],
    occupation: r[citizenHeaderIndex_(headers, "المهنه")],
    education: r[citizenHeaderIndex_(headers, "التحصيل الدراسي")],
    notes: r[citizenHeaderIndex_(headers, "ملاحضات")],
    status: r[headers.indexOf("_status")] || "فعال"
  })) };
}
function updateCitizen_(p) {
  const phone = normalizePhone_(p.phone), sheet = citizenSheet_(), values = sheet.getDataRange().getDisplayValues();
  const headers = values[0] || [], phoneIndex = citizenHeaderIndex_(headers, "رقم الهاتف");
  for (let i = 1; i < values.length; i++) {
    if (normalizePhone_(values[i][phoneIndex]) !== phone) continue;
    if (p.status) sheet.getRange(i + 1, headers.indexOf("_status") + 1).setValue(String(p.status));
    if (p.code || p.password) {
      const code = String(p.code || p.password);
      if (code.length < 4 || code.length > 32) throw new Error("CODE_LENGTH_INVALID");
      const salt = Utilities.getUuid() + Utilities.getUuid();
      sheet.getRange(i + 1, headers.indexOf("_code_salt") + 1).setValue(salt);
      sheet.getRange(i + 1, headers.indexOf("_code_hash") + 1).setValue(passwordHash_(salt, code));
      sheet.getRange(i + 1, headers.indexOf("الرمز") + 1).setValue("محمي");
    }
    return { ok: true };
  }
  throw new Error("CITIZEN_NOT_FOUND");
}
function citizenLogin_(p) {
  const phone = normalizePhone_(p.phone), code = String(p.code || p.password || "");
  const cache = CacheService.getScriptCache();
  const key = "citizen_attempts_" + Utilities.base64EncodeWebSafe(phone).slice(0, 70);
  if (cache.get("citizen_lock_" + key)) throw new Error("CITIZEN_LOGIN_TEMPORARILY_LOCKED");
  const values = citizenSheet_().getDataRange().getDisplayValues(), headers = values[0] || [];
  const phoneIndex = citizenHeaderIndex_(headers, "رقم الهاتف");
  const row = values.slice(1).find(r => normalizePhone_(r[phoneIndex]) === phone);
  const saltIndex = headers.indexOf("_code_salt"), hashIndex = headers.indexOf("_code_hash");
  const valid = row && row[headers.indexOf("_status")] !== "موقوف" && row[saltIndex] &&
    passwordHash_(row[saltIndex], code) === row[hashIndex];
  if (!valid) {
    const attempts = Number(cache.get(key) || "0") + 1;
    cache.put(key, String(attempts), 900);
    if (attempts >= 5) { cache.put("citizen_lock_" + key, "1", 900); cache.remove(key); }
    throw new Error("CITIZEN_LOGIN_FAILED");
  }
  cache.remove(key);
  const token = Utilities.getUuid() + Utilities.getUuid().replace(/-/g, "");
  cache.put("portal_citizen_" + token, phone, 21600);
  return { ok: true, citizenToken: token, citizen: citizenPublicInfo_(row, headers, phone) };
}
function citizenMe_(p) {
  const phone = CacheService.getScriptCache().get("portal_citizen_" + String(p.citizenToken || ""));
  if (!phone) throw new Error("CITIZEN_SESSION_EXPIRED");
  const values = citizenSheet_().getDataRange().getDisplayValues(), headers = values[0] || [];
  const row = values.slice(1).find(r => normalizePhone_(r[citizenHeaderIndex_(headers, "رقم الهاتف")]) === phone);
  if (!row || row[headers.indexOf("_status")] === "موقوف") throw new Error("CITIZEN_SESSION_EXPIRED");
  return { ok: true, citizen: citizenPublicInfo_(row, headers, phone) };
}
function citizenPublicInfo_(row, headers, phone) {
  return {
    phone: phone,
    fullName: row[citizenHeaderIndex_(headers, "الاسم")] || "",
    motherName: row[citizenHeaderIndex_(headers, "اسم الام")] || "",
    address: row[citizenHeaderIndex_(headers, "العنوان")] || "",
    occupation: row[citizenHeaderIndex_(headers, "المهنه")] || "",
    education: row[citizenHeaderIndex_(headers, "التحصيل الدراسي")] || "",
    notes: row[citizenHeaderIndex_(headers, "ملاحضات")] || ""
  };
}
function citizenRequests_(p) {
  const phone = CacheService.getScriptCache().get("portal_citizen_" + String(p.citizenToken || ""));
  if (!phone) throw new Error("CITIZEN_SESSION_EXPIRED");
  const services = getServices_(), requests = [];
  Object.keys(services).forEach(slug => {
    const sheet = getSheet_(services[slug].sheet, services[slug].spreadsheetId), values = sheet.getDataRange().getDisplayValues();
    if (!values.length) return;
    const headers = values[0], phoneIndex = headers.findIndex(isPhoneHeader_);
    if (phoneIndex < 0) return;
    const codeIndex = headers.indexOf("request_code"), statusIndex = headers.indexOf("status"), dateIndex = headers.indexOf("created_at");
    values.slice(1).forEach(row => {
      if (normalizePhone_(row[phoneIndex]) !== phone) return;
      requests.push({ requestCode: codeIndex >= 0 ? row[codeIndex] : "", service: services[slug].title,
        status: statusIndex >= 0 ? row[statusIndex] : "قيد المراجعة", createdAt: dateIndex >= 0 ? row[dateIndex] : "" });
    });
  });
  return { ok: true, requests: requests };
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
