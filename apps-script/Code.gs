/**
 * Adaptive Engineering – Website Leads & Careers → Google Sheet + Google Drive + Email
 *
 * Handles all 3 website forms in one Google Sheet:
 *   1. Contact / Enquiry forms (formType = "enquiry")
 *      → appends to "Enquiries" tab AND sends email
 *   2. Brochure & Case Study download forms (formType = "brochure")
 *      → appends to "Brochure Downloads" tab (with email fallback if sheet write fails)
 *   3. Careers job application forms (position + resumeData)
 *      → saves Resume & Cover Letter to Google Drive ("AEPL Job Applications" folder),
 *        appends row with clickable Drive links to "Job Applications" tab,
 *        AND sends email with Resume & Cover Letter attached
 *
 * HOW TO UPDATE YOUR EXISTING DEPLOYMENT:
 *   1. Open your Google Sheet → Extensions → Apps Script.
 *   2. Replace the entire code in Code.gs with this file and press Ctrl+S (Save).
 *   3. Select `setup` (or `testEmail`) in the top toolbar dropdown and click Run.
 *      Approve Google Sheets, Google Drive, and Email permissions when prompted.
 *      (This also creates the "Job Applications" tab and Drive folder automatically.)
 *   4. Click Deploy → Manage deployments → click the pencil (Edit) icon →
 *      under Version, choose "New version" → click Deploy.
 *      (Using Manage deployments → Edit keeps your existing /exec URL unchanged!)
 */

// Primary recipient (visible in "To:")
var TO_EMAIL = "info@adaptive-engg.com";

// Blind carbon copy recipients (hidden in "BCC:", never in To or CC)
var BCC_EMAILS = "mayank.thacker@honestsol.com,support@honestsol.com";

// Google Drive folder where Careers resumes & cover letters are stored
var DRIVE_FOLDER_NAME = "AEPL Job Applications";

// OPTIONAL – Use when running this script from a DIFFERENT Gmail account than the one that owns the Sheet:
//   1. Share your Google Sheet with the sending Gmail account as "Editor".
//   2. Paste the Google Sheet's full URL (or ID) between the quotes below.
//   3. Open https://script.google.com in an Incognito window signed into ONLY the sending Gmail account,
//      create a New project, paste this file, run `setup`, and Deploy as Web app!
// (Leave empty "" if this script was opened directly inside the Sheet via Extensions → Apps Script.)
var SPREADSHEET_URL_OR_ID = "";

var MAX_FILE_BYTES = 4 * 1024 * 1024; // 4 MB safety net (frontend limits to 3 MB)
var ALLOWED_EXT = /\.(pdf|doc|docx)$/i;

var SHEETS = {
  enquiry: {
    name: "Enquiries",
    headers: [
      "Timestamp",
      "Full Name",
      "Company",
      "Designation",
      "Email",
      "Phone",
      "City",
      "Interest",
      "Message",
      "Consent",
      "Page",
      "Client Time",
      "User Agent",
    ],
    fields: [
      "fullName",
      "company",
      "designation",
      "email",
      "phone",
      "city",
      "interest",
      "message",
      "consent",
      "page",
      "submittedAt",
      "userAgent",
    ],
  },
  brochure: {
    name: "Brochure Downloads",
    headers: [
      "Timestamp",
      "Full Name",
      "Company",
      "Designation",
      "Email",
      "Phone",
      "City",
      "Brochure",
      "Message",
      "Consent",
      "Page",
      "Client Time",
      "User Agent",
    ],
    fields: [
      "fullName",
      "company",
      "designation",
      "email",
      "phone",
      "city",
      "brochure",
      "message",
      "consent",
      "page",
      "submittedAt",
      "userAgent",
    ],
  },
  career: {
    name: "Job Applications",
    headers: [
      "Timestamp",
      "Position",
      "Full Name",
      "Email",
      "Phone",
      "City",
      "Experience (Years)",
      "Resume",
      "Cover Letter",
      "Page",
      "Client Time",
      "User Agent",
    ],
    fields: [
      "position",
      "fullName",
      "email",
      "phone",
      "city",
      "experience",
      "resumeCell",
      "coverLetterCell",
      "page",
      "submittedAt",
      "userAgent",
    ],
  },
};

/**
 * Run this once from the Apps Script editor toolbar to authorize
 * Google Sheets, Google Drive, and MailApp permissions in one step,
 * and create all 3 sheet tabs + the Drive folder.
 */
function setup() {
  MailApp.getRemainingDailyQuota();
  var folder = getOrCreateDriveFolder_();
  var ss = getSpreadsheet_();
  Object.keys(SHEETS).forEach(function (k) {
    getSheet_(k);
  });
  try {
    ss.toast(
      "Ready! Tabs: " +
        Object.keys(SHEETS)
          .map(function (k) {
            return SHEETS[k].name;
          })
          .join(", ") +
        " | Drive folder: " +
        folder.getName()
    );
  } catch (_) {}
}

function getSpreadsheet_() {
  var raw = String(SPREADSHEET_URL_OR_ID || "").trim();
  if (raw) {
    var m = raw.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    var id = m ? m[1] : raw;
    return SpreadsheetApp.openById(id);
  }
  var ss = SpreadsheetApp.getActive();
  if (!ss) {
    throw new Error(
      "No Google Sheet linked. Paste your Google Sheet URL into SPREADSHEET_URL_OR_ID at the top of Code.gs (and share the Sheet as Editor with this Gmail account)."
    );
  }
  return ss;
}

function getSheet_(type) {
  var cfg = SHEETS[type];
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(cfg.name);
  if (!sheet) sheet = ss.insertSheet(cfg.name);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(cfg.headers);
    sheet
      .getRange(1, 1, 1, cfg.headers.length)
      .setFontWeight("bold")
      .setBackground("#118674")
      .setFontColor("#ffffff");
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function getOrCreateDriveFolder_() {
  var props = PropertiesService.getScriptProperties();
  var savedId = props.getProperty("CAREERS_FOLDER_ID");
  if (savedId) {
    try {
      var existing = DriveApp.getFolderById(savedId);
      if (!existing.isTrashed()) return existing;
    } catch (_) {}
  }
  var iter = DriveApp.getFoldersByName(DRIVE_FOLDER_NAME);
  var folder = iter.hasNext() ? iter.next() : DriveApp.createFolder(DRIVE_FOLDER_NAME);
  props.setProperty("CAREERS_FOLDER_ID", folder.getId());
  return folder;
}

function saveBlobToDrive_(folder, blob, applicantName, position, docLabel) {
  var dateStr = new Date().toISOString().slice(0, 10);
  var prefix = [dateStr, applicantName, position, docLabel]
    .map(function (s) {
      return String(s || "")
        .replace(/[^\w.\- ()]/g, "_")
        .trim();
    })
    .filter(Boolean)
    .join(" - ");
  var origName = blob.getName() || docLabel + ".pdf";
  var extMatch = origName.match(/(\.[a-zA-Z0-9]+)$/);
  var ext = extMatch ? extMatch[1] : "";
  var driveBlob = blob.copyBlob().setName(prefix + ext);
  var file = folder.createFile(driveBlob);
  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (_) {
    try {
      file.setSharing(DriveApp.Access.DOMAIN_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (__) {}
  }
  return { url: file.getUrl(), label: origName };
}

// Prevent formula injection (e.g. a value starting with "=")
function clean_(v) {
  v = String(v == null ? "" : v).slice(0, 5000);
  return /^[=+\-@]/.test(v) ? "'" + v : v;
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    var p = (e && e.parameter) || {};
    if ((!p || Object.keys(p).length === 0) && e && e.postData && e.postData.contents) {
      try {
        p = JSON.parse(e.postData.contents);
      } catch (_) {}
    }

    // Honeypot – silently ignore bots
    if (p.website) return json_({ result: "success" });

    // 1. Careers job application
    if (p.position || p.resumeData) {
      return handleCareerApplication_(p);
    }

    // 2. Enquiry or Brochure Download lead
    var type = SHEETS[p.formType] ? p.formType : "enquiry";
    if (!p.fullName || !p.email || !p.phone) {
      return json_({ result: "error", error: "Missing required fields" });
    }

    var sheetSaved = false;
    var sheetErrMsg = "";
    try {
      var cfg = SHEETS[type];
      var row = [new Date()].concat(
        cfg.fields.map(function (f) {
          return clean_(p[f]);
        })
      );
      getSheet_(type).appendRow(row);
      sheetSaved = true;
    } catch (sheetErr) {
      sheetErrMsg = String(sheetErr && sheetErr.message ? sheetErr.message : sheetErr);
      console.error("Sheet append failed: " + sheetErrMsg);
    }

    // Send email for enquiries (unless called with sheetOnly=1 from the Hostinger server mailer)
    var skipEmail = p.sheetOnly === "1" || p.sheetOnly === "true";
    var emailSent = false;
    var emailErrMsg = "";
    if (!skipEmail && (type === "enquiry" || !sheetSaved)) {
      try {
        sendEnquiryEmail_(p, type === "brochure");
        emailSent = true;
      } catch (mailErr) {
        emailErrMsg = String(mailErr && mailErr.message ? mailErr.message : mailErr);
        console.error("Lead email failed: " + emailErrMsg);
      }
    }

    if (!sheetSaved && !emailSent) {
      return json_({ result: "error", error: emailErrMsg || sheetErrMsg || "Failed to process lead" });
    }

    return json_({ result: "success", sheetSaved: sheetSaved, emailSent: emailSent });
  } catch (err) {
    return json_({ result: "error", error: String(err && err.message ? err.message : err) });
  } finally {
    lock.releaseLock();
  }
}

function handleCareerApplication_(p) {
  var required = ["position", "fullName", "email", "phone", "resumeData"];
  for (var i = 0; i < required.length; i++) {
    if (!p[required[i]]) return json_({ result: "error", error: "Missing field: " + required[i] });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(p.email)) {
    return json_({ result: "error", error: "Invalid email" });
  }

  var resumeBlob = blob_(p.resumeData, p.resumeName, p.resumeType, "Resume.pdf");
  var coverBlob = p.coverLetterData
    ? blob_(p.coverLetterData, p.coverLetterName, p.coverLetterType, "Cover-Letter.pdf")
    : null;

  // Step A: Save Resume & Cover Letter to Google Drive (isolated so missing Drive permission never blocks Sheet/Email)
  var driveSaved = false;
  var resumeFile = { url: "", label: resumeBlob.getName() };
  var coverFile = coverBlob ? { url: "", label: coverBlob.getName() } : null;
  try {
    var folder = getOrCreateDriveFolder_();
    resumeFile = saveBlobToDrive_(folder, resumeBlob, p.fullName, p.position, "Resume");
    if (coverBlob) {
      coverFile = saveBlobToDrive_(folder, coverBlob, p.fullName, p.position, "CoverLetter");
    }
    driveSaved = true;
  } catch (driveErr) {
    console.error("Drive upload failed: " + String(driveErr && driveErr.message ? driveErr.message : driveErr));
  }

  // Step B: Append row to "Job Applications" tab (with clickable RichText links when Drive URLs exist)
  var sheetSaved = false;
  var sheetErrMsg = "";
  try {
    var sheet = getSheet_("career");
    var rowData = {
      position: p.position,
      fullName: p.fullName,
      email: p.email,
      phone: p.phone,
      city: p.city || "",
      experience: p.experience || "",
      resumeCell: resumeFile.url || resumeFile.label,
      coverLetterCell: coverFile ? coverFile.url || coverFile.label : "",
      page: p.page || "",
      submittedAt: p.submittedAt || "",
      userAgent: p.userAgent || "",
    };
    var row = [new Date()].concat(
      SHEETS.career.fields.map(function (f) {
        return clean_(rowData[f]);
      })
    );
    sheet.appendRow(row);

    // Format Resume (col 8) and Cover Letter (col 9) as named clickable links
    try {
      var lastRow = sheet.getLastRow();
      if (resumeFile.url && typeof SpreadsheetApp.newRichTextValue === "function") {
        var rtResume = SpreadsheetApp.newRichTextValue().setText(resumeFile.label).setLinkUrl(resumeFile.url).build();
        sheet.getRange(lastRow, 8).setRichTextValue(rtResume);
      }
      if (coverFile && coverFile.url && typeof SpreadsheetApp.newRichTextValue === "function") {
        var rtCover = SpreadsheetApp.newRichTextValue().setText(coverFile.label).setLinkUrl(coverFile.url).build();
        sheet.getRange(lastRow, 9).setRichTextValue(rtCover);
      }
    } catch (_) {}

    sheetSaved = true;
  } catch (sheetErr) {
    sheetErrMsg = String(sheetErr && sheetErr.message ? sheetErr.message : sheetErr);
    console.error("Career sheet append failed: " + sheetErrMsg);
  }

  // Step C: Send email with Resume & Cover Letter attached (skipped when Hostinger mailer sends the email via sheetOnly=1)
  var skipEmail = p.sheetOnly === "1" || p.sheetOnly === "true";
  var emailSent = false;
  var emailErrMsg = "";
  if (!skipEmail) {
    try {
      var attachments = [resumeBlob];
      if (coverBlob) attachments.push(coverBlob);
      sendCareerEmail_(p, attachments, resumeFile.url, coverFile ? coverFile.url : "");
      emailSent = true;
    } catch (mailErr) {
      emailErrMsg = String(mailErr && mailErr.message ? mailErr.message : mailErr);
      console.error("Career email failed: " + emailErrMsg);
    }
  }

  if (!sheetSaved && !emailSent) {
    return json_({ result: "error", error: emailErrMsg || sheetErrMsg || "Failed to process application" });
  }

  return json_({
    result: "success",
    sheetSaved: sheetSaved,
    driveSaved: driveSaved,
    emailSent: emailSent,
    resumeUrl: resumeFile.url || "",
    coverUrl: coverFile ? coverFile.url || "" : "",
  });
}

function doGet() {
  return json_({ result: "ok", message: "AEPL lead & careers endpoint is live." });
}

/** Emails a Contact / Enquiry form submission (or Brochure lead fallback). */
function sendEnquiryEmail_(p, isBrochure) {
  var validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(p.email || "");
  var heading = isBrochure ? "New brochure download lead" : "New website enquiry";
  var rows = [
    ["Name", p.fullName],
    ["Company", p.company || "-"],
    ["Designation", p.designation || "-"],
    ["Email", p.email],
    ["Phone", p.phone],
    ["City", p.city || "-"],
    [isBrochure ? "Brochure / Resource" : "Interested in", (isBrochure ? p.brochure : p.interest) || "-"],
    ["Message", p.message || "-"],
    ["Consent to contact", p.consent || "-"],
    ["Submitted from", (p.page || "") + "  " + (p.submittedAt || "")],
  ];

  var text =
    heading +
    "\n\n" +
    rows
      .map(function (r) {
        return r[0] + ": " + r[1];
      })
      .join("\n");
  var html =
    '<div style="font-family:Arial,sans-serif;font-size:14px;color:#222">' +
    '<h2 style="margin:0 0 12px">' +
    esc_(heading) +
    "</h2>" +
    '<table cellpadding="6" style="border-collapse:collapse">' +
    rows
      .map(function (r) {
        return (
          '<tr><td style="font-weight:bold;border-bottom:1px solid #eee;vertical-align:top">' +
          esc_(r[0]) +
          '</td><td style="border-bottom:1px solid #eee;white-space:pre-wrap">' +
          esc_(r[1]) +
          "</td></tr>"
        );
      })
      .join("") +
    '</table><p style="color:#666">Reply to this email to contact the sender.</p></div>';

  var topic = (isBrochure ? p.brochure : p.interest) || "General";
  var prefix = isBrochure ? "Brochure Lead" : "Website Enquiry";
  var subject = prefix + " – " + topic + " – " + p.fullName + (p.company ? " (" + p.company + ")" : "");
  var mail = {
    to: TO_EMAIL,
    bcc: BCC_EMAILS,
    name: "AEPL Website",
    subject: String(subject).slice(0, 240),
    body: text,
    htmlBody: html,
  };
  if (validEmail) mail.replyTo = p.email;
  MailApp.sendEmail(mail);
}

/** Sends email for Careers job applications with resume & optional cover letter attached. */
function sendCareerEmail_(p, attachments, resumeUrl, coverUrl) {
  var rows = [
    ["Position", p.position],
    ["Name", p.fullName],
    ["Email", p.email],
    ["Phone", p.phone],
    ["Current city", p.city || "-"],
    ["Experience (years)", p.experience || "-"],
  ];
  if (resumeUrl) rows.push(["Resume (Google Drive)", resumeUrl]);
  if (coverUrl) rows.push(["Cover Letter (Google Drive)", coverUrl]);
  rows.push(["Submitted from", (p.page || "") + "  " + (p.submittedAt || "")]);

  var text =
    "New job application\n\n" +
    rows
      .map(function (r) {
        return r[0] + ": " + r[1];
      })
      .join("\n");
  var html =
    '<div style="font-family:Arial,sans-serif;font-size:14px;color:#222">' +
    '<h2 style="margin:0 0 12px">New job application</h2>' +
    '<table cellpadding="6" style="border-collapse:collapse">' +
    rows
      .map(function (r) {
        var valHtml = /^https:\/\/drive\.google\.com\//.test(String(r[1]))
          ? '<a href="' + esc_(r[1]) + '">Open in Google Drive</a>'
          : esc_(r[1]);
        return (
          '<tr><td style="font-weight:bold;border-bottom:1px solid #eee">' +
          esc_(r[0]) +
          '</td><td style="border-bottom:1px solid #eee">' +
          valHtml +
          "</td></tr>"
        );
      })
      .join("") +
    '</table><p style="color:#666">' +
    (attachments.length > 1
      ? "Resume and cover letter are attached."
      : "Resume is attached (no cover letter provided).") +
    " Reply to this email to contact the applicant.</p></div>";

  MailApp.sendEmail({
    to: TO_EMAIL,
    bcc: BCC_EMAILS,
    replyTo: p.email,
    name: "AEPL Careers",
    subject: "Job Application – " + p.position + " – " + p.fullName,
    body: text,
    htmlBody: html,
    attachments: attachments,
  });
}

function blob_(b64, name, type, fallbackName) {
  var bytes = Utilities.base64Decode(b64);
  if (bytes.length > MAX_FILE_BYTES) throw new Error(fallbackName + " is too large");
  var safe = String(name || fallbackName).replace(/[^\w.\- ()]/g, "_");
  if (!ALLOWED_EXT.test(safe)) throw new Error(fallbackName + " must be a PDF, DOC or DOCX file");
  var contentType = type || "application/octet-stream";
  var b = Utilities.newBlob(bytes, contentType, safe);
  if (typeof b.getName !== "function") {
    b.getName = function () {
      return safe;
    };
  }
  return b;
}

/** Run once from the editor to set up all 3 sheet tabs + Drive folder, check mail delivery, and grant permissions. */
function testEmail() {
  try {
    setup();
  } catch (e) {
    console.error("setup() warning during testEmail: " + e);
  }
  MailApp.sendEmail({
    to: TO_EMAIL,
    bcc: BCC_EMAILS,
    name: "AEPL Website",
    subject: "AEPL website & careers form – test email",
    body: "If you can read this, the AEPL website & careers mailer, Google Sheet tabs (Enquiries, Brochure Downloads, Job Applications), and Google Drive folder are ready.",
  });
}

function testEnquiryEmail() {
  testEmail();
}

function esc_(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
