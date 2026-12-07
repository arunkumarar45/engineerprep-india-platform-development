import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import dns from "node:dns/promises";
import pg from "pg";

dns.setServers(["8.8.8.8", "1.1.1.1"]);
const { Client } = pg;

const CSV_PATH = path.join(
  process.cwd(),
  "mohsin_alii_14_question_papers",
  "newly_discovered_papers.csv"
);
const PYQS_DIR = path.join(process.cwd(), "public", "vtu-pyqs");

function parseEnv(filePath) {
  const out = {};
  if (!fs.existsSync(filePath)) return out;
  for (const line of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
  }
  return out;
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(cur);
        cur = "";
      } else if (ch === "\n") {
        row.push(cur.replace(/\r$/, ""));
        rows.push(row);
        row = [];
        cur = "";
      } else {
        cur += ch;
      }
    }
  }
  if (cur.length > 0 || row.length > 0) {
    row.push(cur.replace(/\r$/, ""));
    rows.push(row);
  }
  const hdr = rows[0];
  return rows.slice(1).filter((r) => r.length === hdr.length).map((r) => {
    const obj = {};
    hdr.forEach((k, idx) => {
      obj[k] = r[idx];
    });
    return obj;
  });
}

function uuidFromSeed(seed) {
  const buf = crypto.createHash("md5").update(seed).digest();
  buf[6] = (buf[6] & 0x0f) | 0x40;
  buf[8] = (buf[8] & 0x3f) | 0x80;
  const h = buf.toString("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

function mapBranchCode(rawBranch) {
  const b = (rawBranch || "").trim();
  const exactMap = {
    CIV: "CIV",
    "CV Stream": "CIV",
    CSE: "CSE",
    "CSE Stream": "CSE",
    "CSE Stream (4th Sem)": "CSE",
    "CSE / DS": "CSE",
    "CSE / CS-Allied": "CSE",
    "CSE / ISE": "CSE",
    ISE: "ISE",
    "ISE / CSE": "ISE",
    ECE: "ECE",
    "ECE Stream": "ECE",
    "ECE / ETE": "ECE",
    EEE: "EEE",
    "EEE Stream": "EEE",
    ME: "ME",
    "ME Stream": "ME",
    "ME / IP": "ME",
    "AI&DS": "AI&DS",
    "AI&DS / DS": "AI&DS",
    "AI&DS / AIML": "AI&DS",
    "AI&ML / AI&DS": "AI&DS",
    "All (1st/2nd Sem)": null,
    "All (4th Sem)": null,
    "EEE & ECE Stream": null,
  };
  if (b in exactMap) return exactMap[b];
  throw new Error(`Unmapped branch string: ${b}`);
}

function mapSchemeName(rawScheme) {
  const s = (rawScheme || "").trim();
  if (s === "2015 (CBCS)") return "2015";
  if (s === "2018" || s === "2021" || s === "2022" || s === "2025") return s;
  throw new Error(`Unmapped scheme string: ${s}`);
}

function mapSemesterNum(rawSem, subjectCode) {
  const s = (rawSem || "").trim();
  if (/^[1-8]$/.test(s)) return Number(s);
  if (s === "1/2") {
    // Joint P-cycle / C-cycle papers default primary DB semester by code suffix
    if (/20[1-9A-Z]$/i.test(subjectCode) || /CHEE202|CHES202|PHYE202/i.test(subjectCode)) {
      return 2;
    }
    return 1;
  }
  throw new Error(`Unmapped semester: ${s}`);
}

function formatSessionLabel(examMonth, examYear, examType) {
  if (examMonth === "Model" && examYear === "Model") {
    return examType === "Model" ? "Model Question Paper" : examType;
  }
  if (examMonth === "Model") {
    if (examType === "Model") return `Model ${examYear}`;
    if (examType.startsWith("Model ")) {
      let sub = examType.slice("Model ".length).trim();
      if (sub.startsWith("(") && sub.endsWith(")")) sub = sub.slice(1, -1);
      return `Model ${examYear} (${sub})`;
    }
    return `Model ${examYear} (${examType})`;
  }
  return `${examMonth} ${examYear} (${examType})`;
}

function parseExamFields(examMonth, examYear, examType) {
  let yearInt = null;
  const ym = String(examYear || "").match(/(20\d{2})/g);
  if (ym && ym.length > 0) {
    yearInt = Number(ym[ym.length - 1]);
  } else {
    const yy = String(examYear || "").match(/-(\d{2})$/);
    if (yy) yearInt = 2000 + Number(yy[1]);
  }

  let monthNorm = String(examMonth || "").trim().toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (!monthNorm || monthNorm === "UNKNOWN") monthNorm = "SEE";
  if (yearInt && !monthNorm.includes(String(yearInt)) && monthNorm !== "MODEL") {
    monthNorm = `${monthNorm}-${yearInt}`;
  }
  monthNorm = monthNorm.slice(0, 30);

  const et = (examType || "").toUpperCase();
  let typeNorm = "REGULAR";
  if (et.includes("MODEL")) typeNorm = "MODEL";
  else if (et.includes("SUPPLEMENTARY")) typeNorm = "SUPPLEMENTARY";
  else if (et.includes("MAKE-UP") || et.includes("MAKEUP")) typeNorm = "MAKE_UP";
  else if (et.includes("SET-1")) typeNorm = "SET_1";
  else if (et.includes("SET-2")) typeNorm = "SET_2";
  else if (et.includes("VER-")) {
    const vm = et.match(/VER-[A-Z]/);
    typeNorm = vm ? vm[0].replace("-", "_") : "REGULAR";
  }

  return { exam_year: yearInt, exam_month: monthNorm, exam_type: typeNorm.slice(0, 40) };
}

function formatFileMeta(fileName) {
  const full = path.join(PYQS_DIR, fileName);
  if (!fs.existsSync(full)) {
    throw new Error(`Missing staged PDF in public/vtu-pyqs/: ${full}`);
  }
  const buf = fs.readFileSync(full);
  const hash = crypto.createHash("sha256").update(buf).digest("hex");
  const bytes = buf.length;
  const sizeStr =
    bytes >= 1024 * 1024
      ? `${(bytes / (1024 * 1024)).toFixed(2)} MB`
      : `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return { hash, sizeStr, bytes };
}

async function connectTarget(connStr, isNeon) {
  let cfg;
  if (isNeon) {
    const u = new URL(connStr);
    const ips = await dns.resolve4(u.hostname);
    cfg = {
      host: ips[0],
      port: Number(u.port || 5432),
      user: decodeURIComponent(u.username),
      password: decodeURIComponent(u.password),
      database: u.pathname.replace(/^\//, ""),
      ssl: { rejectUnauthorized: false, servername: u.hostname },
    };
  } else {
    cfg = { connectionString: connStr };
  }
  const client = new Client(cfg);
  await client.connect();
  return client;
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const rows = parseCsv(fs.readFileSync(CSV_PATH, "utf8"));
  if (rows.length !== 775) {
    throw new Error(`Expected 775 CSV rows, got ${rows.length}`);
  }

  // Pre-compute file hashes/sizes once
  const fileMetaMap = new Map();
  let totalBytes = 0;
  for (const r of rows) {
    const meta = formatFileMeta(r.pdf_filename);
    fileMetaMap.set(r.pdf_filename, meta);
    totalBytes += meta.bytes;
  }
  console.log(`Verified ${rows.length} PDFs on disk in public/vtu-pyqs/ (${(totalBytes / (1024 * 1024)).toFixed(2)} MB).`);

  const neonEnv = parseEnv("vercel.env");
  const localEnv = parseEnv(".env");

  // Plan & execute against a target DB
  async function syncDb(label, connStr, isNeon) {
    const client = await connectTarget(connStr, isNeon);
    console.log(`\n=== ${dryRun ? "[DRY RUN] " : ""}Syncing ${label} ===`);
    try {
      const [brRes, scRes, seRes, suRes, existingQpRes] = await Promise.all([
        client.query("SELECT id, code, name FROM branches"),
        client.query("SELECT id, name FROM schemes"),
        client.query("SELECT id, number, label FROM semesters"),
        client.query("SELECT id, code, name, branch_id, semester_id, scheme_id FROM subjects"),
        client.query("SELECT id, file_name, file_url, file_hash, subject_code FROM resources WHERE resource_type = 'QUESTION_PAPER'"),
      ]);

      const branchByCode = new Map(brRes.rows.map((b) => [b.code, b.id]));
      const schemeByName = new Map(scRes.rows.map((s) => [s.name, s.id]));
      const semByNum = new Map(seRes.rows.map((s) => [s.number, s.id]));

      // Ensure 2015 scheme exists
      let scheme2015Id = schemeByName.get("2015");
      const newSchemes = [];
      if (!scheme2015Id) {
        scheme2015Id = uuidFromSeed("scheme:2015");
        schemeByName.set("2015", scheme2015Id);
        newSchemes.push({ id: scheme2015Id, name: "2015" });
      }

      // Guard against duplicate file_url / file_hash against non-script QPs
      const ourResourceIds = new Set(rows.map((r) => uuidFromSeed(`resource:${r.pdf_filename}`)));
      const otherQps = existingQpRes.rows.filter((x) => !ourResourceIds.has(x.id));
      const existingUrls = new Set(otherQps.map((x) => x.file_url));
      const existingHashes = new Set(otherQps.filter((x) => x.file_hash).map((x) => x.file_hash));

      const subjectsByCode = new Map();
      for (const s of suRes.rows) {
        const k = s.code.trim().toUpperCase();
        if (!subjectsByCode.has(k)) subjectsByCode.set(k, []);
        subjectsByCode.get(k).push(s);
      }

      const newSubjectsMap = new Map();
      const resourceItems = [];
      let matchedExistingSubjectCount = 0;

      for (const r of rows) {
        const meta = fileMetaMap.get(r.pdf_filename);
        const fileUrl = `/vtu-pyqs/${r.pdf_filename}`;
        if (existingUrls.has(fileUrl)) {
          throw new Error(`Duplicate file_url conflict with existing DB QP: ${fileUrl}`);
        }
        if (existingHashes.has(meta.hash)) {
          throw new Error(`Duplicate SHA-256 hash conflict with existing DB QP: ${r.pdf_filename} (${meta.hash})`);
        }

        const brCode = mapBranchCode(r.branch);
        const branchId = brCode ? branchByCode.get(brCode) : null;
        if (brCode && !branchId) throw new Error(`Missing branch in DB: ${brCode}`);

        const schemeName = mapSchemeName(r.scheme);
        const schemeId = schemeByName.get(schemeName);
        if (!schemeId) throw new Error(`Missing scheme in DB: ${schemeName}`);

        const semNum = mapSemesterNum(r.semester, r.subject_code);
        const semesterId = semByNum.get(semNum);
        if (!semesterId) throw new Error(`Missing semester in DB: ${semNum}`);

        // Resolve existing subject matching code + scheme (try exact code, then slash-split primary)
        const candidates = [r.subject_code.trim().toUpperCase()];
        for (const p of r.subject_code.split("/")) {
          const pc = p.trim().toUpperCase();
          if (pc && !candidates.includes(pc)) candidates.push(pc);
        }

        let resolvedSubjectId = null;
        for (const cCode of candidates) {
          const matches = (subjectsByCode.get(cCode) || []).filter((s) => s.scheme_id === schemeId);
          if (matches.length > 0) {
            const branchHit = branchId ? matches.find((s) => s.branch_id === branchId) : null;
            resolvedSubjectId = (branchHit || matches[0]).id;
            matchedExistingSubjectCount++;
            break;
          }
        }

        if (!resolvedSubjectId) {
          const subjKey = `${r.subject_code}|${schemeId}|${semesterId}|${branchId || "ALL"}`;
          resolvedSubjectId = uuidFromSeed(`subject:${subjKey}`);
          if (!newSubjectsMap.has(resolvedSubjectId)) {
            newSubjectsMap.set(resolvedSubjectId, {
              id: resolvedSubjectId,
              name: r.subject_name.slice(0, 200),
              code: r.subject_code.slice(0, 40),
              branch_id: branchId,
              semester_id: semesterId,
              scheme_id: schemeId,
              credits: 3,
            });
          }
        }

        const sessionLabel = formatSessionLabel(r.exam_month, r.exam_year, r.exam_type);
        const title = `[${r.subject_code}] ${r.subject_name} — ${sessionLabel} VTU Question Paper`.slice(0, 260);
        const semDesc = r.semester === "1/2" ? "1st / 2nd Semester" : `Semester ${r.semester}`;
        const desc = `Official VTU ${semDesc} (${r.scheme} Scheme, ${r.branch}) ${sessionLabel} question paper for ${r.subject_code} ${r.subject_name} (${r.page_count} ${Number(r.page_count) === 1 ? "page" : "pages"}).`;
        const { exam_year, exam_month, exam_type } = parseExamFields(r.exam_month, r.exam_year, r.exam_type);

        // Sanity guard against any accidental attribution/ID/credit leakage
        const guardText = `${title} ${desc} ${r.pdf_filename}`.toLowerCase();
        for (const forbidden of ["mohsin", "instagram", "http", "m14-", "slides "]) {
          if (guardText.includes(forbidden)) {
            throw new Error(`Forbidden token ${forbidden} leaked into resource text: ${title}`);
          }
        }

        resourceItems.push({
          id: uuidFromSeed(`resource:${r.pdf_filename}`),
          title,
          description: desc,
          resource_type: "QUESTION_PAPER",
          subject_id: resolvedSubjectId,
          module_number: null,
          file_name: r.pdf_filename,
          file_url: fileUrl,
          file_size: meta.sizeStr,
          branch_id: branchId,
          scheme_id: schemeId,
          semester_id: semesterId,
          subject_code: r.subject_code.slice(0, 40),
          exam_year,
          exam_month,
          exam_type,
          source_website: null,
          source_page_url: null,
          original_file_url: null,
          file_hash: meta.hash,
          mime_type: "application/pdf",
        });
      }

      const newSubjects = Array.from(newSubjectsMap.values());
      console.log(
        `Prepared ${newSchemes.length} new schemes, ${newSubjects.length} new subjects, ` +
        `${resourceItems.length} QP resources (reused ${matchedExistingSubjectCount} existing subjects, ` +
        `existing QPs in DB=${otherQps.length}).`
      );

      if (dryRun) return;

      await client.query("BEGIN");

      for (const sch of newSchemes) {
        await client.query(
          `INSERT INTO schemes (id, name) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING`,
          [sch.id, sch.name]
        );
      }

      for (const s of newSubjects) {
        await client.query(
          `INSERT INTO subjects (id, name, code, branch_id, semester_id, scheme_id, credits)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT (id) DO UPDATE SET
             name = EXCLUDED.name,
             code = EXCLUDED.code,
             branch_id = EXCLUDED.branch_id,
             semester_id = EXCLUDED.semester_id,
             scheme_id = EXCLUDED.scheme_id`,
          [s.id, s.name, s.code, s.branch_id, s.semester_id, s.scheme_id, s.credits]
        );
      }

      // Batch upsert 775 resources inside the transaction
      const upsertSql = `
        INSERT INTO resources (
          id, title, description, resource_type, subject_id, module_number,
          file_name, file_url, file_size, status,
          branch_id, scheme_id, semester_id, subject_code,
          exam_year, exam_month, exam_type,
          source_website, source_page_url, original_file_url, file_hash, mime_type,
          download_status, verification_status, created_at, updated_at
        ) VALUES (
          $1, $2, $3, $4, $5, $6,
          $7, $8, $9, 'PUBLISHED',
          $10, $11, $12, $13,
          $14, $15, $16,
          $17, $18, $19, $20, $21,
          'COMPLETED', 'VERIFIED', NOW(), NOW()
        )
        ON CONFLICT (id) DO UPDATE SET
          title = EXCLUDED.title,
          description = EXCLUDED.description,
          resource_type = EXCLUDED.resource_type,
          subject_id = EXCLUDED.subject_id,
          module_number = EXCLUDED.module_number,
          file_name = EXCLUDED.file_name,
          file_url = EXCLUDED.file_url,
          file_size = EXCLUDED.file_size,
          status = 'PUBLISHED',
          branch_id = EXCLUDED.branch_id,
          scheme_id = EXCLUDED.scheme_id,
          semester_id = EXCLUDED.semester_id,
          subject_code = EXCLUDED.subject_code,
          exam_year = EXCLUDED.exam_year,
          exam_month = EXCLUDED.exam_month,
          exam_type = EXCLUDED.exam_type,
          source_website = EXCLUDED.source_website,
          source_page_url = EXCLUDED.source_page_url,
          original_file_url = EXCLUDED.original_file_url,
          file_hash = EXCLUDED.file_hash,
          mime_type = EXCLUDED.mime_type,
          download_status = 'COMPLETED',
          verification_status = 'VERIFIED',
          updated_at = NOW();
      `;

      for (let i = 0; i < resourceItems.length; i++) {
        const r = resourceItems[i];
        await client.query(upsertSql, [
          r.id, r.title, r.description, r.resource_type, r.subject_id, r.module_number,
          r.file_name, r.file_url, r.file_size,
          r.branch_id, r.scheme_id, r.semester_id, r.subject_code,
          r.exam_year, r.exam_month, r.exam_type,
          r.source_website, r.source_page_url, r.original_file_url, r.file_hash, r.mime_type,
        ]);
        if ((i + 1) % 200 === 0 || i + 1 === resourceItems.length) {
          console.log(`  Upserted ${i + 1}/${resourceItems.length} QUESTION_PAPER rows...`);
        }
      }

      // Add clean VTU Update announcement without attribution/ID/credits
      const updId = uuidFromSeed("vtu_update:775_vtu_qps_2026_12");
      await client.query(
        `INSERT INTO vtu_updates (id, title, category, summary, published_at, file_url, file_size)
         VALUES ($1, $2, $3, $4, NOW(), $5, $6)
         ON CONFLICT (id) DO UPDATE SET
           title = EXCLUDED.title,
           category = EXCLUDED.category,
           summary = EXCLUDED.summary,
           published_at = NOW(),
           file_url = EXCLUDED.file_url,
           file_size = EXCLUDED.file_size`,
        [
          updId,
          "775 VTU Previous Year & Model Question Papers Added (2018–2025 Schemes)",
          "Examinations",
          "Added 775 verified A4 VTU question papers across Semesters 1–7 for CSE, ISE, AI&DS, ECE, EEE, Mechanical, and Civil Engineering (including 2022 and 2025 schemes).",
          "/vtu/question-papers",
          "775 PDFs",
        ]
      );

      await client.query("COMMIT");

      const after = await client.query(
        `SELECT resource_type, COUNT(*)::int AS cnt FROM resources WHERE status = 'PUBLISHED' GROUP BY resource_type ORDER BY resource_type`
      );
      const subCnt = await client.query(`SELECT COUNT(*)::int AS cnt FROM subjects`);
      console.log(`${label} post-sync counts -> subjects: ${subCnt.rows[0].cnt}, resources:`, after.rows);
    } catch (err) {
      try { await client.query("ROLLBACK"); } catch {}
      throw err;
    } finally {
      await client.end();
    }
  }

  await syncDb("NEON_PROD", neonEnv.DATABASE_URL, true);
  if (localEnv.DATABASE_URL) {
    try {
      await syncDb("LOCAL_PG", localEnv.DATABASE_URL, false);
    } catch (e) {
      console.warn(`LOCAL_PG skipped (${e.message}) — production NEON_PROD succeeded.`);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
