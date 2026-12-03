// Detects placeholder / gibberish entries (e.g. "123", "abc", "asdf", "test@test.com", "9876543210")
// while preserving legitimate Indian & international names, short company acronyms (L&T, ABB, TCS, NTPC),
// short designations (MD, VP, GM, CEO, QC), and corporate landlines/mobiles.

const JUNK_WORDS = new Set([
  "abc",
  "abcd",
  "abcde",
  "abcdef",
  "xyz",
  "xyzw",
  "qwerty",
  "qwert",
  "qwertyuiop",
  "asdf",
  "asdfg",
  "asdfgh",
  "asdfghjkl",
  "zxcv",
  "zxcvb",
  "zxcvbn",
  "zxcvbnm",
  "test",
  "testing",
  "tester",
  "sample",
  "demo",
  "dummy",
  "fake",
  "none",
  "null",
  "nil",
  "na",
  "n/a",
  "no",
  "yes",
  "ok",
  "okay",
  "idk",
  "nothing",
  "unknown",
  "anon",
  "anonymous",
  "someone",
  "nobody",
  "user",
  "admin",
  "name",
  "fullname",
  "full name",
  "first last",
  "john doe",
  "jane doe",
  "company",
  "my company",
  "org",
  "organisation",
  "organization",
  "designation",
  "city",
  "hi",
  "hello",
  "hey",
  "blah",
  "lol",
  "lmao",
  "wtf",
  "xxx",
  "yyy",
  "zzz",
  "aaa",
  "bbb",
  "ccc",
  "ddd",
  "eee",
  "fff",
  "ggg",
  "hhh",
]);

const KEYBOARD_WALKS = [
  "qwer",
  "wert",
  "erty",
  "rtyu",
  "tyui",
  "yuio",
  "uiop",
  "asdf",
  "sdfg",
  "dfgh",
  "fghj",
  "ghjk",
  "hjkl",
  "zxcv",
  "xcvb",
  "cvbn",
  "vbnm",
  "abcd",
  "bcde",
  "cdef",
  "defg",
  "efgh",
  "fghi",
  "mnbv",
  "lkjh",
  "poiu",
];

const FAKE_EMAIL_DOMAINS = new Set([
  "test.com",
  "test.in",
  "test.org",
  "testing.com",
  "example.com",
  "example.org",
  "example.net",
  "abc.com",
  "abcd.com",
  "xyz.com",
  "123.com",
  "asdf.com",
  "qwerty.com",
  "fake.com",
  "none.com",
  "na.com",
  "null.com",
  "email.com",
  "domain.com",
  "company.com",
  "sample.com",
  "demo.com",
  "mailinator.com",
  "yopmail.com",
  "tempmail.com",
  "guerrillamail.com",
  "10minutemail.com",
  "trashmail.com",
  "sharklasers.com",
]);

const FAKE_EMAIL_LOCALS = new Set([
  "test",
  "testing",
  "tester",
  "abc",
  "abcd",
  "abcde",
  "xyz",
  "123",
  "1234",
  "12345",
  "123456",
  "12345678",
  "123456789",
  "1234567890",
  "000",
  "0000",
  "asdf",
  "asdfg",
  "asdfgh",
  "qwerty",
  "qwert",
  "zxcv",
  "fake",
  "none",
  "na",
  "null",
  "nil",
  "sample",
  "demo",
  "dummy",
  "noemail",
  "aaa",
  "bbb",
  "ccc",
  "xxx",
  "zzz",
  "blah",
]);

function hasKeyboardWalk(s: string): boolean {
  const low = s.toLowerCase();
  return KEYBOARD_WALKS.some((w) => low.includes(w));
}

function hasRepeatedChars(s: string, count = 3): boolean {
  return new RegExp(`(.)\\1{${count - 1},}`, "i").test(s);
}

export function isGibberishName(raw: string): boolean {
  const s = String(raw ?? "").trim();
  if (s.length < 2) return true;
  // Real person names do not contain digits ("123", "rahul123")
  if (/\d/.test(s)) return true;

  const low = s.toLowerCase().replace(/\s+/g, " ");
  if (JUNK_WORDS.has(low)) return true;
  if (hasRepeatedChars(low, 3)) return true;
  if (hasKeyboardWalk(low)) return true;

  const lettersOnly = low.replace(/[^a-z]/g, "");
  if (lettersOnly.length < 2) return true;

  const words = low.split(/[\s.\-']+/).filter(Boolean);
  if (words.every((w) => JUNK_WORDS.has(w))) return true;

  for (const w of words) {
    const wl = w.replace(/[^a-z]/g, "");
    // Words of 5+ letters in real names always contain at least one vowel (a,e,i,o,u,y)
    if (wl.length >= 5 && !/[aeiouy]/.test(wl)) return true;
    // 6+ consecutive consonants ("shdfgkj")
    if (/[bcdfghjklmnpqrstvwxz]{6,}/.test(wl)) return true;
  }

  return false;
}

export function isGibberishCompany(raw: string): boolean {
  const s = String(raw ?? "").trim();
  if (s.length < 2) return true;
  // Pure digits or punctuation ("123", "---", "...")
  if (!/[a-zA-Z]/.test(s)) return true;

  const low = s.toLowerCase().replace(/\s+/g, " ");
  if (JUNK_WORDS.has(low)) return true;
  if (hasRepeatedChars(low, 4)) return true;
  // Reject 3 identical letters if the whole value is just that ("aaa", "xxx")
  if (/^([a-z])\1{2,}$/i.test(low)) return true;
  if (hasKeyboardWalk(low)) return true;

  // Allow real short acronyms like "L&T", "ABB", "TCS", "NTPC", "BHEL", "3M", "GE", "HP"
  // Only require a vowel when a single word is 6+ lowercase/mixed letters long ("sdfghjk")
  const words = low.split(/[\s.\-&,/()]+/).filter(Boolean);
  for (const w of words) {
    const wl = w.replace(/[^a-z]/g, "");
    if (wl.length >= 6 && !/[aeiouy]/.test(wl)) return true;
    if (/[bcdfghjklmnpqrstvwxz]{6,}/.test(wl)) return true;
  }

  return false;
}

export function isGibberishOptionalText(raw: string | undefined, kind: "city" | "designation" = "designation"): boolean {
  const s = String(raw ?? "").trim();
  if (!s) return false; // empty optional field is fine when optional
  if (s.length < 2) return true;
  if (!/[a-zA-Z]/.test(s)) return true;

  const low = s.toLowerCase().replace(/\s+/g, " ");
  if (JUNK_WORDS.has(low)) return true;
  if (/^([a-z])\1{2,}$/i.test(low)) return true;
  if (hasRepeatedChars(low, 4)) return true;
  if (hasKeyboardWalk(low)) return true;

  if (kind === "city") {
    // Cities do not have digits ("123", "city1") and 4+ letter cities contain a vowel
    if (/\d/.test(s)) return true;
    const letters = low.replace(/[^a-z]/g, "");
    if (letters.length >= 4 && !/[aeiouy]/.test(letters)) return true;
  } else {
    const words = low.split(/[\s.\-&,/()]+/).filter(Boolean);
    for (const w of words) {
      const wl = w.replace(/[^a-z]/g, "");
      if (wl.length >= 6 && !/[aeiouy]/.test(wl)) return true;
    }
  }

  return false;
}

export function isGibberishEmail(raw: string): boolean {
  const s = String(raw ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s)) return true;

  const [local, domain] = s.split("@");
  if (!local || !domain) return true;

  if (FAKE_EMAIL_DOMAINS.has(domain)) return true;
  if (FAKE_EMAIL_LOCALS.has(local)) return true;

  const domainParts = domain.split(".");
  const mainDomain = domainParts[0] || "";
  // Reject "a@b.com", "x@123.com", "user@aaa.com"
  if (mainDomain.length < 2 || /^\d+$/.test(mainDomain) || /^([a-z])\1{2,}$/.test(mainDomain)) {
    return true;
  }
  if (hasKeyboardWalk(mainDomain)) return true;

  const cleanLocal = local.replace(/[._+-]/g, "");
  // Single-letter or pure-short-number local part ("a@gmail.com", "12@gmail.com", "123@yahoo.com")
  if (cleanLocal.length < 2) return true;
  if (/^\d{1,5}$/.test(cleanLocal)) return true;
  if (/^([a-z0-9])\1{3,}$/.test(cleanLocal)) return true;
  if (hasKeyboardWalk(cleanLocal) && cleanLocal.length <= 8) return true;

  return false;
}

export function isGibberishPhone(raw: string): boolean {
  const s = String(raw ?? "").trim();
  const digits = s.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) return true;

  // Inspect the last 10 subscriber digits (strips +91 / 0 trunk prefix)
  const core = digits.length > 10 ? digits.slice(-10) : digits;

  // All identical digits or 6+ identical consecutive digits ("9999999999", "9800000000" -> wait: 9800000000 can be real toll-free/corporate! Let's check 7+ consecutive or all-same)
  if (/^(\d)\1+$/.test(core)) return true;
  if (/(\d)\1{6,}/.test(core)) return true;

  // Repeating 2- or 3-digit patterns ("1212121212", "9898989898", "1231231231")
  if (/^(\d{2})\1{4}$/.test(core)) return true;
  if (/^(\d{3})\1{2}/.test(core)) return true;

  // Classic sequential runs ("1234567890", "0123456789", "9876543210", "1234567...")
  const seqAsc = "01234567890123456789";
  const seqDesc = "98765432109876543210";
  if (seqAsc.includes(core.slice(0, 7)) || seqAsc.includes(core.slice(3))) return true;
  if (seqDesc.includes(core.slice(0, 7)) || seqDesc.includes(core.slice(3))) return true;

  // Fewer than 3 distinct digits across 10 digits (e.g. "9999988888", "1000000000")
  if (new Set(core.split("")).size < 3) return true;

  // In India (when no '+' or '+91' is used), subscriber numbers don't start with 0
  if ((s.startsWith("+91") || !s.startsWith("+")) && /^0/.test(core)) {
    return true;
  }

  return false;
}

export function isGibberishLead(p: {
  fullName?: string;
  company?: string;
  designation?: string;
  city?: string;
  email?: string;
  phone?: string;
  requireCompany?: boolean;
}): boolean {
  if (isGibberishName(p.fullName || "")) return true;
  if (isGibberishEmail(p.email || "")) return true;
  if (isGibberishPhone(p.phone || "")) return true;
  if (p.requireCompany !== false && isGibberishCompany(p.company || "")) return true;
  if (p.designation && isGibberishOptionalText(p.designation, "designation")) return true;
  if (p.city && isGibberishOptionalText(p.city, "city")) return true;
  return false;
}
