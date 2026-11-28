"""
EngineerPrep India — Job Aggregator
Central configuration. All tuneable rules live here — no hardcoding in business logic.
"""
import os
from dotenv import load_dotenv

# Load project .env (one level up from jobs-aggregator/)
load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), "..", ".env"))

# ── Database ──────────────────────────────────────────────────────────────────
DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql://postgres:Arun%40018@127.0.0.1:5432/engineerprep_db"
)

# ── Sources ───────────────────────────────────────────────────────────────────
SOURCES_ENABLED = {
    "remotive":    True,
    "arbeitnow":   True,
    "remoteok":    True,
    "jobicy":      True,
    "greenhouse":  True,
    "lever":       True,
    "internshala": True,
    "linkedin":    True,
}

# Greenhouse company slugs (public ATS — https://boards-api.greenhouse.io/v1/boards/{slug}/jobs)
GREENHOUSE_COMPANIES = [
    "freshworks", "meesho", "browserstack", "postman",
    "chargebee", "hasura", "razorpay", "moengage",
    "clevertap", "sprinklr",
    # Additional companies with confirmed public Greenhouse boards
    "gojek", "grab", "atlassian", "hotstar", "sharechat",
    "accenture", "thoughtworks", "flipkart",
]

# Lever company slugs (public ATS — https://api.lever.co/v0/postings/{slug})
LEVER_COMPANIES = [
    "swiggy", "juspay", "unacademy", "zepto",
    "groww", "cred", "slice", "smallcase",
]

# ── Experience Rules ──────────────────────────────────────────────────────────
import re

# Titles/descriptions matching these → REJECTED (senior/experienced)
REJECT_EXPERIENCE_PATTERNS = [
    r'\b(senior|sr\.?\s|lead\s|principal|staff\s|architect|director|manager|head\s+of|vp\s|cto|ceo|partner|associate\s+director)\b',
    r'\b([4-9]\d*|\d{2,})\s*\+?\s*years?\s*(of\s+)?(experience|exp)\b',
    r'\b([4-9])\s*[-–]\s*\d+\s*years?\b',
    r'\bminimum\s+[4-9]\s*years?\b',
    r'\bat\s+least\s+[4-9]\s*years?\b',
]

# Positive fresher/entry-level signals
FRESHER_PATTERNS = [
    r'\b(fresher|fresh\s+graduate|entry[\s\-]?level|no\s+experience\s+required|0\s+years?)\b',
    r'\b(0\s*[-–]\s*[1-3]\s*years?|1\s*[-–]\s*[23]\s*years?)\b',
    r'\b(intern|internship|trainee|graduate\s+trainee|apprentice)\b',
    r'\b(junior|jr\.?)\s+(developer|engineer|analyst|associate)\b',
    r'\b(associate\s+engineer|associate\s+developer|associate\s+analyst)\b',
    r'\b(campus\s+hire|campus\s+recruit|campus\s+placement|off.?campus)\b',
]

MAX_EXPERIENCE_YEARS = 3   # Reject jobs requiring more than this
MAX_JOB_AGE_DAYS    = 45   # Reject jobs older than this (days)
STALE_AFTER_DAYS    = 30   # Mark as stale but keep
EXPIRY_DAYS         = 60   # Auto-expire aggregated jobs after this

# ── Role Categories ───────────────────────────────────────────────────────────
ROLE_CATEGORIES = {
    "SOFTWARE_DEV": [
        "software engineer", "software developer", "sde", "java developer",
        "python developer", "backend developer", "frontend developer",
        "full stack", "fullstack", "web developer", "application developer",
        "react developer", "angular developer", "vue developer",
        "node.js developer", "nodejs developer", ".net developer",
        "mobile developer", "android developer", "ios developer",
    ],
    "DATA_AI": [
        "data analyst", "data engineer", "data scientist", "machine learning",
        "ml engineer", "ai engineer", "business intelligence", "bi analyst",
        "analytics engineer", "data warehousing", "etl developer",
    ],
    "CYBERSECURITY": [
        "cybersecurity", "security analyst", "soc analyst", "information security",
        "vapt", "penetration test", "cloud security", "security engineer",
        "network security", "cyber analyst",
    ],
    "INFRA": [
        "cloud engineer", "devops", "site reliability", "sre", "system engineer",
        "network engineer", "infrastructure engineer", "platform engineer",
        "linux administrator", "systems administrator",
    ],
    "TESTING": [
        "qa engineer", "quality assurance", "test engineer", "automation tester",
        "manual tester", "software tester", "sdet", "test analyst",
    ],
    "INTERNSHIP": [
        "intern", "internship",
    ],
}

# ── Location ──────────────────────────────────────────────────────────────────
LOCATION_ALIASES = {
    "bangalore":    "Bengaluru",
    "bengaluru":    "Bengaluru",
    "blr":          "Bengaluru",
    "hyderabad":    "Hyderabad",
    "hyd":          "Hyderabad",
    "secunderabad": "Hyderabad",
    "pune":         "Pune",
    "mumbai":       "Mumbai",
    "bombay":       "Mumbai",
    "navi mumbai":  "Mumbai",
    "delhi":        "Delhi NCR",
    "new delhi":    "Delhi NCR",
    "ncr":          "Delhi NCR",
    "noida":        "Noida",
    "gurugram":     "Gurugram",
    "gurgaon":      "Gurugram",
    "faridabad":    "Delhi NCR",
    "chennai":      "Chennai",
    "madras":       "Chennai",
    "kolkata":      "Kolkata",
    "calcutta":     "Kolkata",
    "ahmedabad":    "Ahmedabad",
    "kochi":        "Kochi",
    "cochin":       "Kochi",
    "mysuru":       "Mysuru",
    "mysore":       "Mysuru",
    "india":        "India",
    "pan india":    "India",
    "pan-india":    "India",
    "anywhere":     "India",
    "remote":       "Remote",
    "work from home":  "Remote",
    "work-from-home":  "Remote",
    "wfh":          "Remote",
    "fully remote": "Remote",
    "hybrid":       "Hybrid",
}

INDIAN_LOCATION_KEYWORDS = [
    "india", "bengaluru", "bangalore", "hyderabad", "pune", "mumbai",
    "chennai", "delhi", "noida", "gurugram", "gurgaon", "kolkata",
    "ahmedabad", "kochi", "mysuru", "mysore", "remote", "blr",
    "jaipur", "lucknow", "coimbatore", "indore", "bhopal", "chandigarh",
    "nagpur", "vadodara", "visakhapatnam", "trivandrum", "thiruvananthapuram",
]

# ── Language & Geography Filters (for remote jobs) ────────────────────────────
# Reject jobs with clearly non-English titles/descriptions
NON_ENGLISH_REJECT_PATTERNS = [
    # French
    r'\b(chargé|chargée|société|poste|emploi|candidature|entreprise|développeur|développeuse|stage|stagiaire|freelance\s+\w+\s+e-commerce)\b',
    r'\b(nous\s+recherchons|notre\s+équipe|votre\s+profil|vous\s+êtes|notre\s+entreprise)\b',
    r'\b(CDI|CDD|temps\s+plein|temps\s+partiel|télétravail)\b',
    # German
    r'\b(Praktikum|Pflichtpraktikum|Werkstudent|Ausbildung|Stellenangebot|Bewerbung|Mitarbeiter)\b',
    r'\b(wir\s+suchen|du\s+bist|deine\s+aufgaben|dein\s+profil|unsere\s+firma)\b',
    # Spanish / Portuguese
    r'\b(prácticas|pasantía|candidato|empresa|desarrollador|ingeniero\s+de\s+software)\b',
    r'\b(buscamos|tu\s+perfil|experiência|empresa|candidatura)\b',
    # Other European
    r'\b(Pflicht|pflicht|Chargé|chargé|société|Stagiaire|stagaire|Freelance\s+chargé)\b',
]

# Reject jobs from companies clearly targeting non-India markets (European recruiters, etc.)
NON_INDIA_COMPANY_PATTERNS = [
    r'patrique\s+mercier',       # Bulgarian/EU recruiting firm
    r'welo\s+global',            # Spanish/Lithuanian translation raters
    r'circles\s*[-–]\s*better', # French women's health
    r'teccle\s+group',          # German IT firm
    r'vexcash',                  # German fintech
    r'trione',                   # German social media
]

# ── HTTP ──────────────────────────────────────────────────────────────────────
REQUEST_TIMEOUT  = 20     # seconds
REMOTEOK_DELAY   = 75     # seconds (RemoteOK rate limit: 1 req/min)
USER_AGENT       = "EngineerPrep-India-JobBot/1.0 (jobs@engineerprep.in)"

# ── Logos ─────────────────────────────────────────────────────────────────────
LOGO_CACHE_DIR = os.path.join(os.path.dirname(__file__), "logos", "cache")
