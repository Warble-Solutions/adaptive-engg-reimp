import crypto from "node:crypto";

export const DEFAULT_GOOGLE_SHEET_ID = "1MX7XImb1645K87NMwpSIY_4p9X0igjRnZgxEVMS4MA4";

export type SheetTabKey = "enquiry" | "brochure" | "career";

type TabConfig = {
  title: string;
  headers: string[];
  toRow: (p: Record<string, string>, timestamp: string) => string[];
};

const TABS: Record<SheetTabKey, TabConfig> = {
  enquiry: {
    title: "Enquiries",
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
    toRow: (p, ts) => [
      ts,
      p.fullName || "",
      p.company || "",
      p.designation || "",
      p.email || "",
      p.phone || "",
      p.city || "",
      p.interest || "",
      p.message || "",
      p.consent || "",
      p.page || "",
      p.submittedAt || "",
      p.userAgent || "",
    ],
  },
  brochure: {
    title: "Brochure Downloads",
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
    toRow: (p, ts) => [
      ts,
      p.fullName || "",
      p.company || "",
      p.designation || "",
      p.email || "",
      p.phone || "",
      p.city || "",
      p.brochure || "",
      p.message || "",
      p.consent || "",
      p.page || "",
      p.submittedAt || "",
      p.userAgent || "",
    ],
  },
  career: {
    title: "Job Applications",
    headers: [
      "Timestamp",
      "Position",
      "Full Name",
      "Email",
      "Phone",
      "City",
      "Experience (Years)",
      "Resume File",
      "Cover Letter File",
      "Page",
      "Client Time",
      "User Agent",
    ],
    toRow: (p, ts) => [
      ts,
      p.position || "",
      p.fullName || "",
      p.email || "",
      p.phone || "",
      p.city || "",
      p.experience || "",
      p.resumeName || "Attached to email",
      p.coverLetterName || "",
      p.page || "",
      p.submittedAt || "",
      p.userAgent || "",
    ],
  },
};

type ServiceAccountCreds = {
  clientEmail: string;
  privateKey: string;
};

function extractSheetId(raw: string): string {
  const trimmed = raw.trim();
  const m = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  return m ? m[1] : trimmed;
}

export function getGoogleSheetId(): string {
  return extractSheetId(process.env.GOOGLE_SHEET_ID || DEFAULT_GOOGLE_SHEET_ID);
}

export function getServiceAccountCreds(): ServiceAccountCreds | null {
  const keyBlob = (process.env.GOOGLE_SERVICE_ACCOUNT_KEY || "").trim();
  if (keyBlob) {
    try {
      const jsonStr = keyBlob.startsWith("{")
        ? keyBlob
        : Buffer.from(keyBlob, "base64").toString("utf8");
      const parsed = JSON.parse(jsonStr) as { client_email?: string; private_key?: string };
      if (parsed.client_email && parsed.private_key) {
        return {
          clientEmail: parsed.client_email.trim(),
          privateKey: parsed.private_key.replace(/\\n/g, "\n"),
        };
      }
    } catch (err) {
      console.error("Failed to parse GOOGLE_SERVICE_ACCOUNT_KEY:", err);
    }
  }

  const email = (process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || "").trim();
  const priv = (process.env.GOOGLE_PRIVATE_KEY || "")
    .trim()
    .replace(/^["']|["']$/g, "")
    .replace(/\\n/g, "\n");
  if (email && priv) {
    return { clientEmail: email, privateKey: priv };
  }
  return null;
}

let cachedToken: { token: string; expiresAt: number } | null = null;

function base64Url(input: string | Buffer): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

async function getAccessToken(creds: ServiceAccountCreds): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cachedToken && cachedToken.expiresAt - 60 > now) {
    return cachedToken.token;
  }

  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = base64Url(
    JSON.stringify({
      iss: creds.clientEmail,
      scope: "https://www.googleapis.com/auth/spreadsheets",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    })
  );
  const unsigned = `${header}.${claim}`;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(unsigned);
  const signature = base64Url(signer.sign(creds.privateKey));
  const assertion = `${unsigned}.${signature}`;

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Google OAuth token error (${res.status}): ${txt}`);
  }

  const data = (await res.json()) as { access_token: string; expires_in: number };
  cachedToken = {
    token: data.access_token,
    expiresAt: now + (data.expires_in || 3600),
  };
  return data.access_token;
}

const verifiedTabs = new Set<string>();

export async function ensureSheetTab(
  spreadsheetId: string,
  token: string,
  tabKey: SheetTabKey
): Promise<void> {
  const cfg = TABS[tabKey];
  const cacheKey = `${spreadsheetId}:${cfg.title}`;
  if (verifiedTabs.has(cacheKey)) return;

  const metaRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=sheets.properties(sheetId,title)`,
    {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10000),
    }
  );
  if (!metaRes.ok) {
    const txt = await metaRes.text();
    throw new Error(`Sheets metadata error (${metaRes.status}): ${txt}`);
  }

  const meta = (await metaRes.json()) as {
    sheets?: { properties?: { sheetId?: number; title?: string } }[];
  };
  const existing = meta.sheets?.find((s) => s.properties?.title === cfg.title);

  let sheetId = existing?.properties?.sheetId;
  let needsHeader = false;

  if (sheetId === undefined) {
    const addRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          requests: [
            {
              addSheet: {
                properties: {
                  title: cfg.title,
                  gridProperties: { frozenRowCount: 1 },
                },
              },
            },
          ],
        }),
        signal: AbortSignal.timeout(10000),
      }
    );
    if (!addRes.ok) {
      const txt = await addRes.text();
      throw new Error(`Sheets addSheet error (${addRes.status}): ${txt}`);
    }
    const addJson = (await addRes.json()) as {
      replies?: { addSheet?: { properties?: { sheetId?: number } } }[];
    };
    sheetId = addJson.replies?.[0]?.addSheet?.properties?.sheetId;
    needsHeader = true;
  } else {
    // Check if row 1 is empty
    const range = `'${cfg.title}'!A1:A1`;
    const checkRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}`,
      {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(10000),
      }
    );
    if (checkRes.ok) {
      const checkJson = (await checkRes.json()) as { values?: string[][] };
      if (!checkJson.values || checkJson.values.length === 0) {
        needsHeader = true;
      }
    }
  }

  if (needsHeader) {
    const headerRange = `'${cfg.title}'!A1`;
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(headerRange)}?valueInputOption=RAW`,
      {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ values: [cfg.headers] }),
        signal: AbortSignal.timeout(10000),
      }
    );

    if (sheetId !== undefined) {
      await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            requests: [
              {
                repeatCell: {
                  range: {
                    sheetId,
                    startRowIndex: 0,
                    endRowIndex: 1,
                    startColumnIndex: 0,
                    endColumnIndex: cfg.headers.length,
                  },
                  cell: {
                    userEnteredFormat: {
                      // #118674 AEPL Teal header with bold white text
                      backgroundColor: { red: 17 / 255, green: 134 / 255, blue: 116 / 255 },
                      textFormat: {
                        bold: true,
                        foregroundColor: { red: 1, green: 1, blue: 1 },
                      },
                    },
                  },
                  fields: "userEnteredFormat(backgroundColor,textFormat)",
                },
              },
              {
                updateSheetProperties: {
                  properties: { sheetId, gridProperties: { frozenRowCount: 1 } },
                  fields: "gridProperties.frozenRowCount",
                },
              },
            ],
          }),
          signal: AbortSignal.timeout(10000),
        }
      ).catch(() => {});
    }
  }

  verifiedTabs.add(cacheKey);
}

function formatIstTimestamp(): string {
  try {
    return (
      new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      }).format(new Date()) + " IST"
    );
  } catch {
    return new Date().toISOString();
  }
}

export async function appendToGoogleSheet(
  tabKey: SheetTabKey,
  payload: Record<string, string>
): Promise<{ ok: boolean; error?: string }> {
  const creds = getServiceAccountCreds();
  const spreadsheetId = getGoogleSheetId();
  if (!creds || !spreadsheetId) {
    return { ok: false, error: "Service account not configured" };
  }

  try {
    const token = await getAccessToken(creds);
    await ensureSheetTab(spreadsheetId, token, tabKey);

    const cfg = TABS[tabKey];
    const row = cfg.toRow(payload, formatIstTimestamp()).map((v) => String(v ?? "").slice(0, 5000));
    const range = `'${cfg.title}'!A:A`;

    const res = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ values: [row] }),
        signal: AbortSignal.timeout(10000),
      }
    );

    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`Sheets append error (${res.status}): ${txt}`);
    }

    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`Google Sheets [${tabKey}] error:`, msg);
    return { ok: false, error: msg };
  }
}
