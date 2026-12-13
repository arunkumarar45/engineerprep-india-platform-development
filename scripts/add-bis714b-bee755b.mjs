import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import dns from 'dns';
import pg from 'pg';

const { Client } = pg;

const IDS = {
  branches: {
    ISE: '7f3048df-2c16-4b3b-aa2c-6fa567e706cf',
    EEE: 'b698cc91-571a-41d2-8378-34e6985d4376',
  },
  semesters: {
    SEM_7: 'efb3987e-1c7f-41d5-9c89-e8c241a1cc71',
  },
  schemes: {
    S2022: 'f384a7c0-ba66-4f32-89e2-1152809e830c',
    S2021: '957b58ea-0651-49a1-92c2-b5b8aaebb82d',
  },
  subjects: {
    BIS714B: 'dc87ac0a-b9d5-4340-83f7-f25488ee094a',
    BEE755B: '90f83d21-7217-4a18-94f4-418d5f7c8279',
  },
};

function parseEnv(filePath) {
  const out = {};
  if (!fs.existsSync(filePath)) return out;
  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
  return out;
}

function fileMeta(relUrl) {
  const full = path.join(process.cwd(), 'public', relUrl.replace(/^\//, ''));
  if (!fs.existsSync(full)) {
    throw new Error(`Missing local public asset: ${full}`);
  }
  const buf = fs.readFileSync(full);
  const hash = crypto.createHash('sha256').update(buf).digest('hex');
  const bytes = buf.length;
  const sizeStr =
    bytes >= 1024 * 1024
      ? `${(bytes / (1024 * 1024)).toFixed(2)} MB`
      : `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return { hash, sizeStr, fileName: path.basename(full) };
}

function buildPayloads() {
  const bisSyl = fileMeta('/vtu-official-syllabus/BIS714B-Software-Quality-Assurance-2022-Syllabus.pdf');
  const bisPyq25 = fileMeta('/vtu-notes/BIS714B-BIS714B-previous-575.pdf');
  const bisPyq26 = fileMeta('/vtu-pyqs/BIS714B-Jun-Jul-2026-PYQ.pdf');

  const beeSyl = fileMeta('/vtu-official-syllabus/BEE755B-Energy-Conservation-and-Audit-2022-Syllabus.pdf');
  const beePyq25 = fileMeta('/vtu-pyqs/BEE755B-Dec2025-Jan2026-PYQ.pdf');
  const beePyq26 = fileMeta('/vtu-pyqs/BEE755B-Jun-Jul-2026-PYQ.pdf');
  const ref21Jun = fileMeta('/vtu-pyqs/21EE755-Jun-Jul-2025-Reference-PYQ.pdf');
  const ref21Dec = fileMeta('/vtu-pyqs/21EE755-Dec2025-Jan2026-Reference-PYQ.pdf');

  const items = [
    // --- Existing BIS714B PYQ (Dec 2025/Jan 2026) ---
    {
      id: '41ce3a13-2d8a-4e23-adbe-59b710632e76',
      title: '[BIS714B] Software Quality Assurance — Dec 2025 / Jan 2026 VTU Question Paper',
      description:
        'Official VTU 7th Semester B.E. Examination (Regular, 31-12-2025) complete question paper Q.1–Q.10 for BIS714B Software Quality Assurance (2022 Scheme, ISE).',
      resource_type: 'QUESTION_PAPER',
      subject_id: IDS.subjects.BIS714B,
      module_number: null,
      file_name: bisPyq25.fileName,
      file_url: '/vtu-notes/BIS714B-BIS714B-previous-575.pdf',
      file_size: bisPyq25.sizeStr,
      branch_id: IDS.branches.ISE,
      scheme_id: IDS.schemes.S2022,
      semester_id: IDS.semesters.SEM_7,
      subject_code: 'BIS714B',
      exam_year: 2026,
      exam_month: 'DEC-2025/JAN-2026',
      exam_type: 'REGULAR',
      source_website: 'vtu.ac.in / bldeacet.ac.in',
      source_page_url: 'https://www.bldeacet.ac.in/previous-year-question-papers/',
      original_file_url: 'https://www.bldeacet.ac.in/wp-content/uploads/2026/02/7th-Sem-ISE-Dec-2025-Jan-2026.pdf',
      file_hash: bisPyq25.hash,
      mime_type: 'application/pdf',
    },
    // --- BIS714B Official Syllabus ---
    {
      id: 'b15714b0-0001-4000-8000-000000000001',
      title: '[BIS714B] Software Quality Assurance — Official VTU 2022 Syllabus & Scheme',
      description:
        'Official VTU 2022 Scheme syllabus & scheme extract (ISE Semester VII, 3 Credits, Modules 1–5, CIE 50 + SEE 50, Daniel Galin TB1, and prescribed video links) from vtu.ac.in (58issch.pdf p.5 & 714ise.pdf pp.5–7).',
      resource_type: 'SYLLABUS',
      subject_id: IDS.subjects.BIS714B,
      module_number: null,
      file_name: bisSyl.fileName,
      file_url: '/vtu-official-syllabus/BIS714B-Software-Quality-Assurance-2022-Syllabus.pdf',
      file_size: bisSyl.sizeStr,
      branch_id: IDS.branches.ISE,
      scheme_id: IDS.schemes.S2022,
      semester_id: IDS.semesters.SEM_7,
      subject_code: 'BIS714B',
      exam_year: 2022,
      exam_month: null,
      exam_type: 'SYLLABUS',
      source_website: 'vtu.ac.in',
      source_page_url: 'https://vtu.ac.in/en/b-e-scheme-syllabus/',
      original_file_url: 'https://vtu.ac.in/pdf/2022_3to8/714ise.pdf',
      file_hash: bisSyl.hash,
      mime_type: 'application/pdf',
    },
    // --- BIS714B Jun / Jul 2026 PYQ ---
    {
      id: 'b15714b0-0002-4000-8000-000000000001',
      title: '[BIS714B] Software Quality Assurance — Jun / Jul 2026 VTU Question Paper',
      description:
        'Official VTU 7th Semester B.E. Examination (05-06-2026) complete question paper Q.1–Q.10 for BIS714B Software Quality Assurance (extracted from BLDEACET CS/IS Jun/Jul 2026 QP Archive pp.144–145).',
      resource_type: 'QUESTION_PAPER',
      subject_id: IDS.subjects.BIS714B,
      module_number: null,
      file_name: bisPyq26.fileName,
      file_url: '/vtu-pyqs/BIS714B-Jun-Jul-2026-PYQ.pdf',
      file_size: bisPyq26.sizeStr,
      branch_id: IDS.branches.ISE,
      scheme_id: IDS.schemes.S2022,
      semester_id: IDS.semesters.SEM_7,
      subject_code: 'BIS714B',
      exam_year: 2026,
      exam_month: 'JUN-JUL-2026',
      exam_type: 'REGULAR',
      source_website: 'bldeacet.ac.in',
      source_page_url: 'https://www.bldeacet.ac.in/previous-year-question-papers/',
      original_file_url: 'https://www.bldeacet.ac.in/wp-content/uploads/2026/07/CS_IS_DS_AIML-QP-Jun-Jul-2026.pdf',
      file_hash: bisPyq26.hash,
      mime_type: 'application/pdf',
    },
    // --- BIS714B External Question Bank & GitHub ---
    {
      id: 'b15714b0-0003-4000-8000-000000000001',
      title: '[BIS714B] Software Testing & Quality Assurance Question Bank (SRM Valliammai Reference)',
      description:
        'External reference question bank (PCP101 Software Testing and Quality Assurance, 11 pages, Part A/B/C questions covering Galin SQA quality challenge, factors, SQA components, lifecycle, and standards). Externally hosted at srmvalliammai.ac.in.',
      resource_type: 'OTHER',
      subject_id: IDS.subjects.BIS714B,
      module_number: null,
      file_name: 'SRM-PCP101-SQA-Question-Bank.pdf',
      file_url: 'https://srmvalliammai.ac.in/wp-content/uploads/2025/04/1791526652pcp101-software-testing-and-quality-assurance.pdf',
      file_size: '467 KB (External)',
      branch_id: IDS.branches.ISE,
      scheme_id: IDS.schemes.S2022,
      semester_id: IDS.semesters.SEM_7,
      subject_code: 'BIS714B',
      exam_year: 2025,
      exam_month: null,
      exam_type: 'QUESTION_BANK',
      source_website: 'srmvalliammai.ac.in',
      source_page_url: 'https://srmvalliammai.ac.in/wp-content/uploads/2025/04/1791526652pcp101-software-testing-and-quality-assurance.pdf',
      original_file_url: 'https://srmvalliammai.ac.in/wp-content/uploads/2025/04/1791526652pcp101-software-testing-and-quality-assurance.pdf',
      file_hash: null,
      mime_type: 'application/pdf',
    },
    {
      id: 'b15714b0-0005-4000-8000-000000000001',
      title: '[BIS714B] GitHub Software QA Study Resources Repository (Sharma-IT)',
      description:
        'External open GitHub repository containing Software Quality Assurance study notes and references aligned with Software QA fundamentals. Linked externally with attribution.',
      resource_type: 'OTHER',
      subject_id: IDS.subjects.BIS714B,
      module_number: null,
      file_name: 'GitHub-Software-QA-Resources',
      file_url: 'https://github.com/Sharma-IT/Software-QA-Resources',
      file_size: 'GitHub Repo',
      branch_id: IDS.branches.ISE,
      scheme_id: IDS.schemes.S2022,
      semester_id: IDS.semesters.SEM_7,
      subject_code: 'BIS714B',
      exam_year: null,
      exam_month: null,
      exam_type: null,
      source_website: 'github.com',
      source_page_url: 'https://github.com/Sharma-IT/Software-QA-Resources',
      original_file_url: 'https://github.com/Sharma-IT/Software-QA-Resources',
      file_hash: null,
      mime_type: 'text/html',
    },

    // --- BEE755B Official Syllabus ---
    {
      id: 'bee755b0-0001-4000-8000-000000000001',
      title: '[BEE755B] Energy Conservation and Audit — Official VTU 2022 Syllabus & Scheme',
      description:
        'Official VTU 2022 Scheme syllabus & scheme extract (EEE Semester VII OEC, 3 Credits, Modules 1–5, CIE 50 + SEE 50) from vtu.ac.in (58eesch.pdf p.5 & 4eesyll.pdf pp.27–29).',
      resource_type: 'SYLLABUS',
      subject_id: IDS.subjects.BEE755B,
      module_number: null,
      file_name: beeSyl.fileName,
      file_url: '/vtu-official-syllabus/BEE755B-Energy-Conservation-and-Audit-2022-Syllabus.pdf',
      file_size: beeSyl.sizeStr,
      branch_id: IDS.branches.EEE,
      scheme_id: IDS.schemes.S2022,
      semester_id: IDS.semesters.SEM_7,
      subject_code: 'BEE755B',
      exam_year: 2022,
      exam_month: null,
      exam_type: 'SYLLABUS',
      source_website: 'vtu.ac.in',
      source_page_url: 'https://vtu.ac.in/en/b-e-scheme-syllabus/',
      original_file_url: 'https://vtu.ac.in/pdf/2022_3to8/4eesyll.pdf',
      file_hash: beeSyl.hash,
      mime_type: 'application/pdf',
    },
    // --- Existing mislabeled BEE755B QP rows fixed to real Dec 2025/Jan 2026 & Jun/Jul 2026 PYQs ---
    {
      id: 'a201e516-2a62-4377-a528-d897e91d2dda',
      title: '[BEE755B] Energy Conservation and Audit — Dec 2025 / Jan 2026 VTU Question Paper',
      description:
        'Official VTU 7th Semester B.E. Examination (Regular, 06-01-2026) complete scanned question paper Q.1–Q.10 for BEE755B Energy Conservation and Audit (2022 Scheme, EEE).',
      resource_type: 'QUESTION_PAPER',
      subject_id: IDS.subjects.BEE755B,
      module_number: null,
      file_name: beePyq25.fileName,
      file_url: '/vtu-pyqs/BEE755B-Dec2025-Jan2026-PYQ.pdf',
      file_size: beePyq25.sizeStr,
      branch_id: IDS.branches.EEE,
      scheme_id: IDS.schemes.S2022,
      semester_id: IDS.semesters.SEM_7,
      subject_code: 'BEE755B',
      exam_year: 2026,
      exam_month: 'DEC-2025/JAN-2026',
      exam_type: 'REGULAR',
      source_website: 'bldeacet.ac.in',
      source_page_url: 'https://www.bldeacet.ac.in/previous-year-question-papers/',
      original_file_url: 'https://www.bldeacet.ac.in/wp-content/uploads/2026/02/7th-Sem-Dec-2025-Jan-2026.pdf',
      file_hash: beePyq25.hash,
      mime_type: 'application/pdf',
    },
    {
      id: '592b1c16-081b-4224-a22d-d17a8b69dac4',
      title: '[BEE755B] Energy Conservation and Audit — Jun / Jul 2026 VTU Question Paper',
      description:
        'Official VTU 7th Semester B.E. Examination (10-06-2026) complete question paper Q.1–Q.10 for BEE755B Energy Conservation and Audit (extracted from BLDEACET Electrical Jun/Jul 2026 QP Archive pp.93–94).',
      resource_type: 'QUESTION_PAPER',
      subject_id: IDS.subjects.BEE755B,
      module_number: null,
      file_name: beePyq26.fileName,
      file_url: '/vtu-pyqs/BEE755B-Jun-Jul-2026-PYQ.pdf',
      file_size: beePyq26.sizeStr,
      branch_id: IDS.branches.EEE,
      scheme_id: IDS.schemes.S2022,
      semester_id: IDS.semesters.SEM_7,
      subject_code: 'BEE755B',
      exam_year: 2026,
      exam_month: 'JUN-JUL-2026',
      exam_type: 'REGULAR',
      source_website: 'bldeacet.ac.in',
      source_page_url: 'https://www.bldeacet.ac.in/previous-year-question-papers/',
      original_file_url: 'https://www.bldeacet.ac.in/wp-content/uploads/2026/07/Electrical-QP-Jun-Jul-2026.pdf',
      file_hash: beePyq26.hash,
      mime_type: 'application/pdf',
    },
    // --- Predecessor 2021-Scheme Reference PYQs (21EE755) ---
    {
      id: 'bee755b0-0002-4000-8000-000000000001',
      title: '[BEE755B / 21EE755] Predecessor 2021-Scheme Jun / Jul 2025 VTU Reference PYQ',
      description:
        'VTU 7th Semester 2021-Scheme predecessor course 21EE755 (Energy Conservation and Audit) Jun/Jul 2025 question paper, closely aligned with BEE755B modules for practice.',
      resource_type: 'QUESTION_PAPER',
      subject_id: IDS.subjects.BEE755B,
      module_number: null,
      file_name: ref21Jun.fileName,
      file_url: '/vtu-pyqs/21EE755-Jun-Jul-2025-Reference-PYQ.pdf',
      file_size: ref21Jun.sizeStr,
      branch_id: IDS.branches.EEE,
      scheme_id: IDS.schemes.S2021,
      semester_id: IDS.semesters.SEM_7,
      subject_code: '21EE755',
      exam_year: 2025,
      exam_month: 'JUN-JUL-2025',
      exam_type: 'REGULAR_REF',
      source_website: 'bldeacet.ac.in',
      source_page_url: 'https://www.bldeacet.ac.in/previous-year-question-papers/',
      original_file_url: 'https://www.bldeacet.ac.in/wp-content/uploads/2025/09/7th-Sem-June-July-2025.pdf',
      file_hash: ref21Jun.hash,
      mime_type: 'application/pdf',
    },
    {
      id: 'bee755b0-0002-4000-8000-000000000002',
      title: '[BEE755B / 21EE755] Predecessor 2021-Scheme Dec 2025 / Jan 2026 VTU Reference PYQ',
      description:
        'VTU 7th Semester 2021-Scheme predecessor course 21EE755 (Energy Conservation and Audit) Dec 2025/Jan 2026 question paper (BLDEACET Electrical QP Archive p.27), useful reference for BEE755B.',
      resource_type: 'QUESTION_PAPER',
      subject_id: IDS.subjects.BEE755B,
      module_number: null,
      file_name: ref21Dec.fileName,
      file_url: '/vtu-pyqs/21EE755-Dec2025-Jan2026-Reference-PYQ.pdf',
      file_size: ref21Dec.sizeStr,
      branch_id: IDS.branches.EEE,
      scheme_id: IDS.schemes.S2021,
      semester_id: IDS.semesters.SEM_7,
      subject_code: '21EE755',
      exam_year: 2026,
      exam_month: 'DEC-2025/JAN-2026',
      exam_type: 'REGULAR_REF',
      source_website: 'bldeacet.ac.in',
      source_page_url: 'https://www.bldeacet.ac.in/previous-year-question-papers/',
      original_file_url: 'https://www.bldeacet.ac.in/wp-content/uploads/2026/02/7th-Sem-Dec-2025-Jan-2026.pdf',
      file_hash: ref21Dec.hash,
      mime_type: 'application/pdf',
    },
    // --- Existing BEE755B Google Drive Notes M1–M5 fixed to EEE + Sem 7 + 2022 Scheme ---
    ...[
      {
        id: 'ec02e656-e441-46c8-bc21-f045cbdcecef',
        mod: 1,
        url: 'https://drive.google.com/file/d/1HEGT991nNOcYqCaQv0FiA5RleSnQ2ar6/preview',
        size: '803 KB',
        desc: 'BEE755B Module 1 Complete Notes (External Google Drive preview): Energy Scenario, Commercial & Non-Commercial Energy, India & Global Reserves, Energy Security, and Energy Conservation Act-2001.',
      },
      {
        id: '6a2a1a73-6f4d-4aa7-ac62-09d45fcaccbd',
        mod: 2,
        url: 'https://drive.google.com/file/d/1DMb0MpFIg-InBYK1CwyyrhFzcXZl7tRj/preview',
        size: '1.03 MB',
        desc: 'BEE755B Module 2 Complete Notes (External Google Drive preview): Energy Efficiency in Electrical Systems, Billing, Load Management, Power Factor, Transformers, Motors, VSDs, Pumps/Fans & Lighting.',
      },
      {
        id: 'f51a2c46-e4f1-4b16-91dd-a575a660f2df',
        mod: 3,
        url: 'https://drive.google.com/file/d/1OM7ePVSdtd08gfwavLx2v2z1EyGzF636/preview',
        size: '1.00 MB',
        desc: 'BEE755B Module 3 Complete Notes (External Google Drive preview): Energy Auditing, Elements, Preliminary vs Detailed Audit, Energy Use Profiles, Audit Measurements & Instruments.',
      },
      {
        id: 'edd4e817-69e4-40ba-9616-4bdd57e4c5db',
        mod: 4,
        url: 'https://drive.google.com/file/d/1S51p6_KMth3YtaORp_aolX7Nm628_l47/preview',
        size: '719 KB',
        desc: 'BEE755B Module 4 Complete Notes (External Google Drive preview): Electricity vis-a-vis Other Commodities, 4 Pillars of Market Design (Imbalance, Scheduling, Congestion, Ancillary Services), ABT.',
      },
      {
        id: 'd4b209f8-c80e-4689-9282-72e963e195f5',
        mod: 5,
        url: 'https://drive.google.com/file/d/1mDyFK7sGeIw9uSCoAJNW8tud3-wRajBX/preview',
        size: '671 KB',
        desc: 'BEE755B Module 5 Complete Notes (External Google Drive preview): Energy Audit Applied to Buildings, Water Audit, Saving Tips & Demand Side Management (DSM) Concepts, Load Management & Tariffs.',
      },
    ].map((n) => ({
      id: n.id,
      title: `[BEE755B] Energy Conservation and Audit — Module ${n.mod} Complete Notes`,
      description: n.desc,
      resource_type: 'NOTES',
      subject_id: IDS.subjects.BEE755B,
      module_number: n.mod,
      file_name: `BEE755B-Module-${n.mod}-Notes.pdf`,
      file_url: n.url,
      file_size: n.size,
      branch_id: IDS.branches.EEE,
      scheme_id: IDS.schemes.S2022,
      semester_id: IDS.semesters.SEM_7,
      subject_code: 'BEE755B',
      exam_year: null,
      exam_month: null,
      exam_type: null,
      source_website: 'drive.google.com (VTU external notes)',
      source_page_url: 'https://vtucircle.com/energy-conservation-and-audit-bee755b/',
      original_file_url: n.url,
      file_hash: null,
      mime_type: 'application/pdf',
    })),
    // --- ATMECE Mysuru Faculty Lecture Notes M1–M3 (Dr. Sathish K R) ---
    ...[
      {
        mod: 1,
        url: 'https://drive.google.com/file/d/1T3vLoV02sWZ65xX9Un7i9APv2WaUKAEu/preview',
        size: '635 KB',
        desc: 'ATME College of Engineering (ATMECE, Mysuru) faculty lecture notes for BEE755B Module 1 (16 pages) prepared by Dr. Sathish K R, Asst. Prof., Dept. of EEE. Linked via external Google Drive preview.',
      },
      {
        mod: 2,
        url: 'https://drive.google.com/file/d/121CTtq-q3K4ewUP6GMrICO4eif0HkItq/preview',
        size: '1.45 MB',
        desc: 'ATME College of Engineering (ATMECE, Mysuru) faculty lecture notes for BEE755B Module 2 (24 pages) prepared by Dr. Sathish K R, Asst. Prof., Dept. of EEE. Linked via external Google Drive preview.',
      },
      {
        mod: 3,
        url: 'https://drive.google.com/file/d/1XVZos-h_5S92zGkIitiRBgN3VCturn8M/preview',
        size: '3.02 MB',
        desc: 'ATME College of Engineering (ATMECE, Mysuru) faculty lecture notes for BEE755B Module 3 (19 pages) prepared by Dr. Sathish K R, Asst. Prof., Dept. of EEE. Linked via external Google Drive preview.',
      },
    ].map((a) => ({
      id: `bee755b0-0003-4000-8000-${String(a.mod).padStart(12, '0')}`,
      title: `[BEE755B] Energy Conservation & Audit — Module ${a.mod} Faculty Notes (ATMECE Mysuru)`,
      description: a.desc,
      resource_type: 'NOTES',
      subject_id: IDS.subjects.BEE755B,
      module_number: a.mod,
      file_name: `ATMECE-BEE755B-Module-${a.mod}.pdf`,
      file_url: a.url,
      file_size: a.size,
      branch_id: IDS.branches.EEE,
      scheme_id: IDS.schemes.S2022,
      semester_id: IDS.semesters.SEM_7,
      subject_code: 'BEE755B',
      exam_year: null,
      exam_month: null,
      exam_type: null,
      source_website: 'sites.google.com (ATMECE EEE) / drive.google.com',
      source_page_url: 'https://www.vtusync.in/bee755b-notes/',
      original_file_url: a.url,
      file_hash: null,
      mime_type: 'application/pdf',
    })),
    // --- BEE755B Govt of India BEE & Institutional External References ---
    {
      id: 'bee755b0-0004-4000-8000-000000000001',
      title: '[BEE755B] Govt. of India BEE Guidebook Ch.1 — Energy Scenario & EC Act 2001 (External PDF)',
      description:
        'Official Bureau of Energy Efficiency (Ministry of Power, Govt. of India) Book 1 Chapter 1 (36 pages): Energy Scenario, Reserves, Sector Reforms, Climate Change & Energy Conservation Act 2001 (aligned with BEE755B Module 1).',
      resource_type: 'NOTES',
      subject_id: IDS.subjects.BEE755B,
      module_number: 1,
      file_name: 'BEE-India-Book1-Ch1-Energy-Scenario.pdf',
      file_url: 'https://beeindia.gov.in/sites/default/files/1Ch1.pdf',
      file_size: '1.57 MB (Official BEE)',
      branch_id: IDS.branches.EEE,
      scheme_id: IDS.schemes.S2022,
      semester_id: IDS.semesters.SEM_7,
      subject_code: 'BEE755B',
      exam_year: null,
      exam_month: null,
      exam_type: null,
      source_website: 'beeindia.gov.in',
      source_page_url: 'https://beeindia.gov.in/sites/default/files/1Ch1.pdf',
      original_file_url: 'https://beeindia.gov.in/sites/default/files/1Ch1.pdf',
      file_hash: null,
      mime_type: 'application/pdf',
    },
    {
      id: 'bee755b0-0004-4000-8000-000000000002',
      title: '[BEE755B] Govt. of India BEE Guidebook Ch.2 — Basics of Energy, Tariffs & Power Factor (External PDF)',
      description:
        'Official Bureau of Energy Efficiency (Ministry of Power, Govt. of India) Book 1 Chapter 2 (18 pages): Electricity Basics, Tariffs, Load Management, Maximum Demand Control & Power Factor (aligned with BEE755B Module 2).',
      resource_type: 'NOTES',
      subject_id: IDS.subjects.BEE755B,
      module_number: 2,
      file_name: 'BEE-India-Book1-Ch2-Energy-Basics.pdf',
      file_url: 'https://beeindia.gov.in/sites/default/files/1Ch2.pdf',
      file_size: '240 KB (Official BEE)',
      branch_id: IDS.branches.EEE,
      scheme_id: IDS.schemes.S2022,
      semester_id: IDS.semesters.SEM_7,
      subject_code: 'BEE755B',
      exam_year: null,
      exam_month: null,
      exam_type: null,
      source_website: 'beeindia.gov.in',
      source_page_url: 'https://beeindia.gov.in/sites/default/files/1Ch2.pdf',
      original_file_url: 'https://beeindia.gov.in/sites/default/files/1Ch2.pdf',
      file_hash: null,
      mime_type: 'application/pdf',
    },
    {
      id: 'bee755b0-0004-4000-8000-000000000003',
      title: '[BEE755B] Govt. of India BEE Guidebook Ch.3 — Energy Management & Audit (External PDF)',
      description:
        'Official Bureau of Energy Efficiency (Ministry of Power, Govt. of India) Book 1 Chapter 3 (25 pages): Types & Methodology of Energy Audit, Energy Costs, Benchmarking & Audit Instruments (aligned with BEE755B Module 3).',
      resource_type: 'NOTES',
      subject_id: IDS.subjects.BEE755B,
      module_number: 3,
      file_name: 'BEE-India-Book1-Ch3-Energy-Audit.pdf',
      file_url: 'https://beeindia.gov.in/sites/default/files/1Ch3.pdf',
      file_size: '1.97 MB (Official BEE)',
      branch_id: IDS.branches.EEE,
      scheme_id: IDS.schemes.S2022,
      semester_id: IDS.semesters.SEM_7,
      subject_code: 'BEE755B',
      exam_year: null,
      exam_month: null,
      exam_type: null,
      source_website: 'beeindia.gov.in',
      source_page_url: 'https://beeindia.gov.in/sites/default/files/1Ch3.pdf',
      original_file_url: 'https://beeindia.gov.in/sites/default/files/1Ch3.pdf',
      file_hash: null,
      mime_type: 'application/pdf',
    },
    {
      id: 'bee755b0-0004-4000-8000-000000000004',
      title: '[BEE755B] SCSVMV Kanchi University — Electrical Energy Conservation & Auditing Compilation (External PDF)',
      description:
        'SCSVMV (kanchiuniv.ac.in) 206-page compilation covering Energy Scenario, Energy Conservation Act 2001, Electrical Systems, Lighting & Auditing fundamentals.',
      resource_type: 'NOTES',
      subject_id: IDS.subjects.BEE755B,
      module_number: null,
      file_name: 'KanchiUniv-ECAA-Compilation.pdf',
      file_url: 'https://kanchiuniv.ac.in/wp-content/uploads/2023/04/Electrical-Enegy-Conservation-and-Auditing.pdf',
      file_size: '10.9 MB (External)',
      branch_id: IDS.branches.EEE,
      scheme_id: IDS.schemes.S2022,
      semester_id: IDS.semesters.SEM_7,
      subject_code: 'BEE755B',
      exam_year: null,
      exam_month: null,
      exam_type: null,
      source_website: 'kanchiuniv.ac.in',
      source_page_url: 'https://kanchiuniv.ac.in/wp-content/uploads/2023/04/Electrical-Enegy-Conservation-and-Auditing.pdf',
      original_file_url: 'https://kanchiuniv.ac.in/wp-content/uploads/2023/04/Electrical-Enegy-Conservation-and-Auditing.pdf',
      file_hash: null,
      mime_type: 'application/pdf',
    },
    {
      id: 'bee755b0-0004-4000-8000-000000000005',
      title: '[BEE755B] Govt. College of Engineering Keonjhar Lecture Notes by Prof. Duriya Murali (External PDF)',
      description:
        '92-page faculty lecture notes on Electrical Energy Conservation and Auditing by Prof. Duriya Murali, Govt. College of Engineering, Keonjhar (covers Auditing, Tariffs, Power Factor & Lighting).',
      resource_type: 'NOTES',
      subject_id: IDS.subjects.BEE755B,
      module_number: null,
      file_name: 'GCEKJR-ECAA-Lecture-Notes.pdf',
      file_url: 'http://www.gcekjr.ac.in/pdf/lectures/2020/2688I_5th%20Semester_Electrical%20Engineering.pdf',
      file_size: '1.40 MB (External)',
      branch_id: IDS.branches.EEE,
      scheme_id: IDS.schemes.S2022,
      semester_id: IDS.semesters.SEM_7,
      subject_code: 'BEE755B',
      exam_year: 2020,
      exam_month: null,
      exam_type: null,
      source_website: 'gcekjr.ac.in',
      source_page_url: 'http://www.gcekjr.ac.in/pdf/lectures/2020/2688I_5th%20Semester_Electrical%20Engineering.pdf',
      original_file_url: 'http://www.gcekjr.ac.in/pdf/lectures/2020/2688I_5th%20Semester_Electrical%20Engineering.pdf',
      file_hash: null,
      mime_type: 'application/pdf',
    },
  ];

  const updates = [
    {
      id: 'b15714b0-0009-4000-8000-000000000001',
      title: 'BIS714B Software Quality Assurance (ISE 7th Sem, 2022 Scheme) — Official Syllabus, PYQs & Reference Question Bank Published',
      category: 'Academic Resources',
      summary:
        'Updated BIS714B under ISE 2022 Scheme (3 Credits) with the official VTU syllabus PDF, verified Dec 2025/Jan 2026 & Jun/Jul 2026 PYQs, SRM reference question bank, and open QA study references.',
      file_url: '/vtu-official-syllabus/BIS714B-Software-Quality-Assurance-2022-Syllabus.pdf',
      file_size: bisSyl.sizeStr,
    },
    {
      id: 'bee755b0-0009-4000-8000-000000000001',
      title: 'BEE755B Energy Conservation and Audit (EEE 7th Sem, 2022 Scheme) — Official Syllabus, Module Notes, PYQs & BEE Guidebooks Published',
      category: 'Academic Resources',
      summary:
        'Updated BEE755B under EEE 2022 Scheme (3 Credits) with the official VTU syllabus PDF, Dec 2025/Jan 2026 & Jun/Jul 2026 PYQs, 21EE755 reference PYQs, ATMECE Mysuru & Module 1–5 notes, and official BEE India & university reference PDFs.',
      file_url: '/vtu-official-syllabus/BEE755B-Energy-Conservation-and-Audit-2022-Syllabus.pdf',
      file_size: beeSyl.sizeStr,
    },
  ];

  return { items, updates };
}

async function resolveWithGoogle(hostname) {
  const r = new dns.promises.Resolver();
  r.setServers(['8.8.8.8', '1.1.1.1']);
  const addrs = await r.resolve4(hostname);
  return addrs[0];
}

async function syncTarget(name, connStr, isNeon, payload) {
  let clientConfig;
  if (isNeon) {
    const u = new URL(connStr);
    const ip = await resolveWithGoogle(u.hostname);
    clientConfig = {
      host: ip,
      port: Number(u.port || 5432),
      user: decodeURIComponent(u.username),
      password: decodeURIComponent(u.password),
      database: u.pathname.replace(/^\//, ''),
      ssl: { rejectUnauthorized: false, servername: u.hostname },
    };
  } else {
    clientConfig = { connectionString: connStr };
  }

  const client = new Client(clientConfig);
  await client.connect();
  console.log(`\n=== Syncing ${name} ===`);
  try {
    await client.query('BEGIN');

    // 1. Ensure subjects point to correct branch, semester, scheme, credits (ISE / EEE, 3 credits)
    await client.query(
      `UPDATE subjects SET name = $2, branch_id = $3, semester_id = $4, scheme_id = $5, credits = 3 WHERE id = $1`,
      [IDS.subjects.BIS714B, 'Software Quality Assurance', IDS.branches.ISE, IDS.semesters.SEM_7, IDS.schemes.S2022]
    );
    await client.query(
      `UPDATE subjects SET name = $2, branch_id = $3, semester_id = $4, scheme_id = $5, credits = 3 WHERE id = $1`,
      [IDS.subjects.BEE755B, 'Energy Conservation and Audit', IDS.branches.EEE, IDS.semesters.SEM_7, IDS.schemes.S2022]
    );

    // 2. Remove the 2 empty file_url='' placeholder rows if present
    const delRes = await client.query(
      `DELETE FROM resources WHERE id IN ('ef8cc405-c680-4246-aad8-558d91d96424', 'fa1eface-31a5-4605-9770-2803284dae85') AND COALESCE(TRIM(file_url), '') = ''`
    );
    console.log(`Deleted empty placeholder rows: ${delRes.rowCount}`);

    // 3. Upsert every curated resource cleanly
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

    for (const r of payload.items) {
      await client.query(upsertSql, [
        r.id,
        r.title,
        r.description,
        r.resource_type,
        r.subject_id,
        r.module_number,
        r.file_name,
        r.file_url,
        r.file_size,
        r.branch_id,
        r.scheme_id,
        r.semester_id,
        r.subject_code,
        r.exam_year,
        r.exam_month,
        r.exam_type,
        r.source_website,
        r.source_page_url,
        r.original_file_url,
        r.file_hash,
        r.mime_type,
      ]);
    }

    // 4. Upsert VTU Updates announcements
    const updSql = `
      INSERT INTO vtu_updates (id, title, category, summary, published_at, file_url, file_size)
      VALUES ($1, $2, $3, $4, NOW(), $5, $6)
      ON CONFLICT (id) DO UPDATE SET
        title = EXCLUDED.title,
        category = EXCLUDED.category,
        summary = EXCLUDED.summary,
        published_at = NOW(),
        file_url = EXCLUDED.file_url,
        file_size = EXCLUDED.file_size;
    `;
    for (const u of payload.updates) {
      await client.query(updSql, [u.id, u.title, u.category, u.summary, u.file_url, u.file_size]);
    }

    await client.query('COMMIT');

    // 5. Verify final DB counts
    const checkSubj = await client.query(
      `SELECT code, name, branch_id, credits FROM subjects WHERE code IN ('BIS714B', 'BEE755B', '21EE755') ORDER BY code`
    );
    const checkCounts = await client.query(
      `SELECT s.code, r.resource_type, COUNT(*)::int AS cnt
       FROM resources r
       JOIN subjects s ON s.id = r.subject_id
       WHERE s.code IN ('BIS714B', 'BEE755B') AND r.status = 'PUBLISHED'
       GROUP BY s.code, r.resource_type
       ORDER BY s.code, r.resource_type`
    );
    console.log('Subjects after sync:', checkSubj.rows);
    console.log('Resource counts by type:', checkCounts.rows);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    await client.end();
  }
}

async function main() {
  const payload = buildPayloads();
  console.log(`Prepared ${payload.items.length} resources and ${payload.updates.length} updates.`);
  const localEnv = parseEnv('.env');
  const neonEnv = parseEnv('vercel.env');
  await syncTarget('LOCAL_PG', localEnv.DATABASE_URL, false, payload);
  await syncTarget('NEON_PROD', neonEnv.DATABASE_URL, true, payload);
  console.log('\nDone syncing BOTH Local PG and Neon Prod.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
