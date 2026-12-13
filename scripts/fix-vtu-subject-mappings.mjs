import crypto from "crypto";
import dns from "dns";
import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import pg from "pg";

dotenv.config({ path: ".env.local" });
dotenv.config({ path: ".env" });

/**
 * Official VTU course names verified directly from public/vtu-official-syllabus/*.pdf,
 * public/vtu-official-qp/*.pdf, and OCR-verified exam paper headers.
 */
const SUBJECT_NAME_FIXES = {
  // Civil Engineering (2022 & 2018)
  BCV301: "Strength of Materials",
  BCV302: "Engineering Survey",
  BCV303: "Engineering Geology",
  BCV304: "Water Supply and Wastewater Engineering",
  BCV401: "Analysis of Structures",
  BCV402: "Fluid Mechanics and Hydraulics",
  BCV403: "Transportation Engineering",
  BCV404: "Building Materials Testing Laboratory",
  BCV502: "Geotechnical Engineering",
  BCV503: "Concrete Technology",
  BCV601: "Design of RCC Structures",
  BCV602: "Irrigation Engineering and Hydraulic Structures",
  BCV654A: "Water Conservation and Rain Water Harvesting",
  BCV701: "Design of Steel Structural Elements",
  BCV702: "Estimation and Contract Management",
  "18CV62": "Applied Geotechnical Engineering",

  // Mechanical Engineering (2022)
  BME301: "Mechanics of Materials",
  BME302: "Manufacturing Process",
  BME303: "Material Science and Engineering",
  BME304: "Basic Thermodynamics",
  BMEL305: "Introduction to Modelling and Design for Manufacturing",
  BME401: "Applied Thermodynamics",
  BME402: "Machining Science and Metrology",
  BME403: "Fluid Mechanics",
  BME404: "Mechanical Measurements and Metrology Lab",
  BME501: "Industrial Management & Entrepreneurship",
  BME502: "Turbomachines",
  BME503: "Theory of Machines",
  BME504: "CNC Programming and 3-D Printing Lab",
  BME51: "Design of Machine Elements I",
  BME52: "Heat Transfer",
  BME601: "Heat Transfer",
  BME602: "Machine Design",
  BME701: "Finite Element Methods",
  BME702: "Hydraulics and Pneumatics",
  BME703: "Control Engineering",

  // Electronics & Communication Engineering (2022)
  BEC301: "AV Mathematics-III for EC Engineering",
  BEC401: "Electromagnetic Theory",
  BEC402: "Principles of Communication Systems",
  BEC403: "Control Systems",
  BEC404: "Communication Laboratory",
  BEC501: "Technological Innovation Management and Entrepreneurship",
  BEC502: "Digital Signal Processing",
  BEC503: "Digital Communication",
  BEC601: "Embedded System Design",
  BEC602: "VLSI Design and Testing",

  // Electrical & Electronics Engineering (2022)
  BEE301: "Mathematics-III for EE Engineering",
  BEE303: "Analog Electronic Circuits",
  BEE304: "Transformers and Generators",
  BEE401: "Electric Motors",
  BEE402: "Transmission and Distribution",
  BEE403: "Microcontrollers",
  BEE502: "Signals and DSP",
  BEE503: "Power Electronics",
  BEE601: "Power System Analysis - I",
  BEE602: "Control Systems",
  BEE701: "Switchgear and Protection",
  BEE702: "Industrial Drives and Applications",
  BEE703: "Power System Analysis - II",

  // Minor typos / consistency cleanups
  BCS306B: "Object Oriented Programming with C++",
  BPLCK105C: "Basics of Java Programming",
};

const EXTRA_OLD_PHRASES = [
  ["Power Generation and Economics", "Transmission and Distribution"],
  ["Power Generation & Economics", "Transmission and Distribution"],
  ["Design of Steel Structural Elements / Applied Geotechnical Engineering", "Applied Geotechnical Engineering"],
  ["OPPS with c++", "Object Oriented Programming with C++"],
  ["Water Conversation and Rain Water Harvesting", "Water Conservation and Rain Water Harvesting"],
];

function formatFileSize(bytes) {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${Math.round(bytes / 1024)} KB`;
}

async function createPool(dbUrl) {
  const u = new URL(dbUrl);
  const isLocal = u.hostname === "localhost" || u.hostname === "127.0.0.1";
  if (isLocal) {
    return new pg.Pool({ connectionString: dbUrl, connectionTimeoutMillis: 2500 });
  }

  let host = u.hostname;
  try {
    await dns.promises.lookup(host);
  } catch {
    const resolver = new dns.Resolver();
    resolver.setServers(["8.8.8.8", "1.1.1.1"]);
    const ips = await new Promise((resolve, reject) =>
      resolver.resolve4(host, (err, addrs) => (err ? reject(err) : resolve(addrs))),
    );
    host = ips[0];
  }

  return new pg.Pool({
    host,
    port: Number(u.port || 5432),
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: u.pathname.slice(1),
    ssl: { rejectUnauthorized: false, servername: u.hostname },
  });
}

function replaceText(value, pairs) {
  if (!value) return value;
  let out = value;
  for (const [from, to] of pairs) {
    if (!from || from === to) continue;
    if (out.includes(from)) {
      out = out.split(from).join(to);
    }
  }
  return out;
}

async function applyFixes(label, dbUrl, dryRun) {
  const pool = await createPool(dbUrl);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    let subjUpdated = 0;
    let resTitleUpdated = 0;
    let hashUpdated = 0;

    for (const [code, newName] of Object.entries(SUBJECT_NAME_FIXES)) {
      const subs = await client.query(
        "SELECT id, code, name FROM subjects WHERE UPPER(code) = UPPER($1)",
        [code],
      );

      for (const s of subs.rows) {
        const oldName = s.name;
        if (oldName !== newName) {
          console.log(`[${label}] SUBJECT ${s.code} (${s.id}): "${oldName}" -> "${newName}"`);
          if (!dryRun) {
            await client.query(
              "UPDATE subjects SET name = $1 WHERE id = $2",
              [newName, s.id],
            );
          }
          subjUpdated++;
        }

        const resRows = await client.query(
          "SELECT id, title, description, resource_type, file_url FROM resources WHERE subject_id = $1",
          [s.id],
        );

        const pairs = [];
        if (oldName && oldName !== newName) pairs.push([oldName, newName]);
        // Only apply exact BEE402 wrong phrases when inside BEE402 (never rewrite BEE405A!)
        if (code.toUpperCase() === "BEE402") {
          pairs.push(["Power Generation and Economics", newName]);
          pairs.push(["Power Generation & Economics", newName]);
        } else if (code.toUpperCase() === "18CV62") {
          pairs.push([
            "Design of Steel Structural Elements / Applied Geotechnical Engineering",
            newName,
          ]);
        } else {
          for (const [oldP, newP] of EXTRA_OLD_PHRASES) {
            if (newP === newName) pairs.push([oldP, newP]);
          }
        }

        if (pairs.length > 0) {
          for (const r of resRows.rows) {
            // Keep accurate printed title "Basic of Java Programming" on existing Mohsin QP file unless oldName matched
            const nextTitle = replaceText(r.title, pairs);
            const nextDesc = replaceText(r.description, pairs);
            if (nextTitle !== r.title || nextDesc !== r.description) {
              console.log(
                `[${label}] RESOURCE (${s.code}) ${r.resource_type}: "${r.title}" -> "${nextTitle}"`,
              );
              if (!dryRun) {
                await client.query(
                  "UPDATE resources SET title = $1, description = $2, updated_at = NOW() WHERE id = $3",
                  [nextTitle, nextDesc, r.id],
                );
              }
              resTitleUpdated++;
            }
          }
        }
      }
    }

    // Sync regenerated PDF hashes & sizes for BEE402 (5 PDFs) and 18CV62 (1 PDF)
    const rebuilt = await client.query(
      "SELECT id, subject_code, file_url, file_size, file_hash FROM resources WHERE subject_code IN ('BEE402', '18CV62') AND file_url LIKE '/vtu-pyqs/%'",
    );
    for (const r of rebuilt.rows) {
      const diskPath = path.join("public", r.file_url.slice(1));
      if (!fs.existsSync(diskPath)) continue;
      const buf = fs.readFileSync(diskPath);
      const nextHash = crypto.createHash("sha256").update(buf).digest("hex");
      const nextSize = formatFileSize(buf.length);
      if (nextHash !== r.file_hash || nextSize !== r.file_size) {
        console.log(
          `[${label}] SYNC PDF HASH ${r.file_url}: size ${r.file_size} -> ${nextSize}, hash ${r.file_hash?.slice(0, 8)} -> ${nextHash.slice(0, 8)}`,
        );
        if (!dryRun) {
          await client.query(
            "UPDATE resources SET file_size = $1, file_hash = $2, updated_at = NOW() WHERE id = $3",
            [nextSize, nextHash, r.id],
          );
        }
        hashUpdated++;
      }
    }

    // Archive known mislinked BCS703 official QP PDF (actually contains 18CS72 Big Data and Analytics)
    const badBcs703 = await client.query(
      "SELECT id, status, title FROM resources WHERE id = 'a9cbee82-f310-4f68-a0ce-1a6258e3b1c3' AND file_url = '/vtu-official-qp/VTU-Official-BCS703-Question-Paper.pdf'",
    );
    for (const r of badBcs703.rows) {
      if (r.status !== "ARCHIVED") {
        console.log(`[${label}] ARCHIVE MISLINKED 18CS72 PDF ON BCS703: ${r.title}`);
        if (!dryRun) {
          await client.query(
            "UPDATE resources SET status = 'ARCHIVED', updated_at = NOW() WHERE id = $1",
            [r.id],
          );
        }
      }
    }

    if (dryRun) {
      await client.query("ROLLBACK");
    } else {
      await client.query("COMMIT");
    }
    console.log(
      `[${label}] Done (dryRun=${dryRun}): subjects updated=${subjUpdated}, resources updated=${resTitleUpdated}, pdf hashes synced=${hashUpdated}`,
    );
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

const dryRun = process.argv.includes("--dry-run");

let neonUrl = "";
if (fs.existsSync("vercel.env")) {
  for (const line of fs.readFileSync("vercel.env", "utf8").split(/\r?\n/)) {
    const m = line.match(/^DATABASE_URL=(.+)$/);
    if (m) neonUrl = m[1].trim().replace(/^["']|["']$/g, "");
  }
}
const localUrl = process.env.DATABASE_URL;

if (neonUrl) {
  await applyFixes("NEON_PROD", neonUrl, dryRun);
}
if (localUrl && localUrl !== neonUrl) {
  try {
    await applyFixes("LOCAL_PG", localUrl, dryRun);
  } catch (err) {
    console.warn(`[LOCAL_PG] Skipped (${err.message})`);
  }
}
