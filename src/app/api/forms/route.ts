import { NextResponse } from "next/server";
import nodemailer from "nodemailer";
import {
  appendToGoogleSheet,
  getGoogleSheetId,
  getServiceAccountCreds,
} from "@/lib/googleSheets";
import { isGibberishLead } from "@/lib/leadFilter";

export const runtime = "nodejs";

const TO_EMAIL = "info@adaptive-engg.com";
const BCC_EMAILS = "mayank.thacker@honestsol.com, support@honestsol.com";

const MAX_FILE_BYTES = 4 * 1024 * 1024; // 4 MB safety net (frontend limits to 3 MB)
const ALLOWED_EXT = /\.(pdf|doc|docx)$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function esc(s: unknown): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getSmtpConfig() {
  const host = process.env.SMTP_HOST || "smtp.gmail.com";
  const port = Number(process.env.SMTP_PORT || 465);
  const user = (
    process.env.SMTP_USER ||
    process.env.SMTP_FROM_EMAIL ||
    "adaptive.engineering.2023@gmail.com"
  ).trim();
  // Strip spaces so Google's 4x4 App Password format ("abcd efgh ijkl mnop") works out of the box
  const pass = (process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || "").replace(/\s+/g, "");
  const fromEmail = (process.env.SMTP_FROM_EMAIL || user).trim();
  return { host, port, secure: port === 465, user, pass, fromEmail };
}

function createTransport() {
  const cfg = getSmtpConfig();
  if (!cfg.pass) return null;
  return {
    cfg,
    transporter: nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: { user: cfg.user, pass: cfg.pass },
    }),
  };
}

async function parsePayload(req: Request): Promise<Record<string, string>> {
  const ct = req.headers.get("content-type") || "";
  if (ct.includes("application/json")) {
    const j = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    return Object.fromEntries(
      Object.entries(j)
        .filter(([, v]) => v != null)
        .map(([k, v]) => [k, String(v)])
    );
  }
  const text = await req.text();
  const params = new URLSearchParams(text);
  const out: Record<string, string> = {};
  params.forEach((v, k) => {
    out[k] = v;
  });
  return out;
}

function decodeAttachment(b64: string, name: string | undefined, contentType: string | undefined, fallback: string) {
  const buf = Buffer.from(b64, "base64");
  if (buf.byteLength > MAX_FILE_BYTES) {
    throw new Error(`${fallback} is too large (max 4 MB)`);
  }
  const safeName = String(name || fallback).replace(/[^\w.\- ()]/g, "_");
  if (!ALLOWED_EXT.test(safeName)) {
    throw new Error(`${fallback} must be a PDF, DOC or DOCX file`);
  }
  return {
    filename: safeName,
    content: buf,
    contentType: contentType || "application/octet-stream",
  };
}

export async function GET() {
  const cfg = getSmtpConfig();
  const sa = getServiceAccountCreds();
  return NextResponse.json({
    result: "ok",
    message: "AEPL form mailer & Google Sheets API is live.",
    smtpConfigured: Boolean(cfg.pass),
    sender: cfg.fromEmail,
    sheetsConfigured: Boolean(sa && getGoogleSheetId()),
  });
}

export async function POST(req: Request) {
  try {
    const p = await parsePayload(req);

    // Honeypot – silently ignore bots
    if (p.website) {
      return NextResponse.json({ result: "success" });
    }

    // Silently ignore gibberish / placeholder entries ("123", "abc", "asdf", "test@test.com", etc.)
    // so fake entries never clutter the Google Sheet or trigger emails.
    const isCareer = Boolean(p.position || p.resumeData);
    if (
      isGibberishLead({
        fullName: p.fullName,
        company: p.company,
        designation: p.designation,
        city: p.city,
        email: p.email,
        phone: p.phone,
        requireCompany: !isCareer,
      })
    ) {
      return NextResponse.json({ result: "success", filtered: true });
    }

    const smtp = createTransport();
    const sa = getServiceAccountCreds();

    // If neither SMTP nor Service Account is configured on this host (e.g. legacy static/Netlify), trigger client failover
    if (!smtp && !sa) {
      return NextResponse.json(
        { result: "error", code: "SERVER_NOT_CONFIGURED", error: "Server mailer/sheets credentials are not configured" },
        { status: 503 }
      );
    }

    // 1. Careers job application
    if (p.position || p.resumeData) {
      for (const f of ["position", "fullName", "email", "phone", "resumeData"]) {
        if (!p[f]) {
          return NextResponse.json({ result: "error", error: `Missing field: ${f}` }, { status: 400 });
        }
      }
      if (!EMAIL_RE.test(p.email)) {
        return NextResponse.json({ result: "error", error: "Invalid email" }, { status: 400 });
      }
      if (!smtp) {
        return NextResponse.json(
          { result: "error", code: "SMTP_NOT_CONFIGURED", error: "SMTP_PASS is required for job applications" },
          { status: 503 }
        );
      }

      const resumeAtt = decodeAttachment(p.resumeData, p.resumeName, p.resumeType, "Resume.pdf");
      const attachments = [resumeAtt];
      let coverAtt: ReturnType<typeof decodeAttachment> | null = null;
      if (p.coverLetterData) {
        coverAtt = decodeAttachment(p.coverLetterData, p.coverLetterName, p.coverLetterType, "Cover-Letter.pdf");
        attachments.push(coverAtt);
      }

      // Log row directly to "Job Applications" tab in Google Sheets
      const sheetRes = await appendToGoogleSheet("career", {
        ...p,
        resumeName: resumeAtt.filename,
        coverLetterName: coverAtt ? coverAtt.filename : "",
      });

      const rows: [string, string][] = [
        ["Position", p.position],
        ["Name", p.fullName],
        ["Email", p.email],
        ["Phone", p.phone],
        ["Current city", p.city || "-"],
        ["Experience (years)", p.experience || "-"],
        ["Resume file", resumeAtt.filename],
        ...(coverAtt ? ([["Cover letter file", coverAtt.filename]] as [string, string][]) : []),
        ["Submitted from", `${p.page || ""}  ${p.submittedAt || ""}`.trim()],
      ];

      const text = "New job application\n\n" + rows.map((r) => `${r[0]}: ${r[1]}`).join("\n");
      const html =
        '<div style="font-family:Arial,sans-serif;font-size:14px;color:#222">' +
        '<h2 style="margin:0 0 12px">New job application</h2>' +
        '<table cellpadding="6" style="border-collapse:collapse">' +
        rows
          .map(
            (r) =>
              '<tr><td style="font-weight:bold;border-bottom:1px solid #eee">' +
              esc(r[0]) +
              '</td><td style="border-bottom:1px solid #eee">' +
              esc(r[1]) +
              "</td></tr>"
          )
          .join("") +
        '</table><p style="color:#666">' +
        (attachments.length > 1
          ? "Resume and cover letter are attached."
          : "Resume is attached (no cover letter provided).") +
        " Reply to this email to contact the applicant.</p></div>";

      await smtp.transporter.sendMail({
        from: `"AEPL Careers" <${smtp.cfg.fromEmail}>`,
        to: TO_EMAIL,
        bcc: BCC_EMAILS,
        replyTo: p.email,
        subject: `Job Application – ${p.position} – ${p.fullName}`.slice(0, 240),
        text,
        html,
        attachments,
      });

      return NextResponse.json({ result: "success", emailSent: true, sheetSaved: sheetRes.ok });
    }

    // 2. Contact Enquiry or Brochure Download lead
    const isBrochure = p.formType === "brochure";
    if (!p.fullName || !p.email || !p.phone) {
      return NextResponse.json({ result: "error", error: "Missing required fields" }, { status: 400 });
    }

    // For enquiries we require SMTP to be configured (or fail over if on static Netlify without SMTP_PASS)
    if (!isBrochure && !smtp) {
      return NextResponse.json(
        { result: "error", code: "SMTP_NOT_CONFIGURED", error: "SMTP_PASS is not configured on the server" },
        { status: 503 }
      );
    }

    const sheetRes = await appendToGoogleSheet(isBrochure ? "brochure" : "enquiry", p);

    // Enquiries always email; Brochure downloads only email as a fallback if Sheet logging failed
    let emailSent = false;
    if ((!isBrochure || !sheetRes.ok) && smtp) {
      const validEmail = EMAIL_RE.test(p.email);
      const heading = isBrochure ? "New brochure download lead" : "New website enquiry";
      const rows: [string, string][] = [
        ["Name", p.fullName],
        ["Company", p.company || "-"],
        ["Designation", p.designation || "-"],
        ["Email", p.email],
        ["Phone", p.phone],
        ["City", p.city || "-"],
        [isBrochure ? "Brochure / Resource" : "Interested in", (isBrochure ? p.brochure : p.interest) || "-"],
        ["Message", p.message || "-"],
        ["Consent to contact", p.consent || "-"],
        ["Submitted from", `${p.page || ""}  ${p.submittedAt || ""}`.trim()],
      ];

      const text = `${heading}\n\n` + rows.map((r) => `${r[0]}: ${r[1]}`).join("\n");
      const html =
        '<div style="font-family:Arial,sans-serif;font-size:14px;color:#222">' +
        `<h2 style="margin:0 0 12px">${esc(heading)}</h2>` +
        '<table cellpadding="6" style="border-collapse:collapse">' +
        rows
          .map(
            (r) =>
              '<tr><td style="font-weight:bold;border-bottom:1px solid #eee;vertical-align:top">' +
              esc(r[0]) +
              '</td><td style="border-bottom:1px solid #eee;white-space:pre-wrap">' +
              esc(r[1]) +
              "</td></tr>"
          )
          .join("") +
        '</table><p style="color:#666">Reply to this email to contact the sender.</p></div>';

      const topic = (isBrochure ? p.brochure : p.interest) || "General";
      const prefix = isBrochure ? "Brochure Lead" : "Website Enquiry";
      const subject = `${prefix} – ${topic} – ${p.fullName}${p.company ? ` (${p.company})` : ""}`.slice(0, 240);

      await smtp.transporter.sendMail({
        from: `"AEPL Website" <${smtp.cfg.fromEmail}>`,
        to: TO_EMAIL,
        bcc: BCC_EMAILS,
        ...(validEmail ? { replyTo: p.email } : {}),
        subject,
        text,
        html,
      });
      emailSent = true;
    }

    if (!sheetRes.ok && !emailSent) {
      return NextResponse.json(
        { result: "error", error: sheetRes.error || "Failed to save lead" },
        { status: 500 }
      );
    }

    return NextResponse.json({ result: "success", sheetSaved: sheetRes.ok, emailSent });
  } catch (err) {
    console.error("Form API error:", err);
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ result: "error", error: msg }, { status: 500 });
  }
}
