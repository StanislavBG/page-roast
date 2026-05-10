// src/cli.ts
import { parseArgs } from "util";
import {
  readApiKeyFromEnv,
  promptForApiKey,
  printAsTable,
  printAsJson
} from "@bilkobibitkov/ai-tool-kit";
import pc from "picocolors";

// src/index.ts
import { runRubric } from "@bilkobibitkov/ai-tool-kit";

// src/fetch-page.ts
import * as https from "https";
import * as http from "http";
import { lookup as dnsLookup } from "dns/promises";
var BLOCKED_HOST_RE = /^(127\.|10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.|0\.|localhost|169\.254\.|\[::)/i;
var MAX_FETCH_BYTES = 5 * 1024 * 1024;
var MAX_REDIRECTS = 5;
var TIMEOUT_MS = 15e3;
var UA = "Mozilla/5.0 (compatible; PageRoast/1.0)";
var SsrfError = class extends Error {
  code = "SSRF";
  constructor(message) {
    super(message);
    this.name = "SsrfError";
  }
};
function isPrivateAddress(addr) {
  if (BLOCKED_HOST_RE.test(addr)) return true;
  const lc = addr.toLowerCase();
  return lc === "::1" || lc.startsWith("fc") || lc.startsWith("fd") || lc.startsWith("fe80:") || lc.startsWith("::ffff:127.") || lc.startsWith("::ffff:10.") || lc.startsWith("::ffff:172.1") || lc.startsWith("::ffff:192.168.");
}
var HAS_SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//;
function validatePublicUrl(raw) {
  let url2;
  try {
    url2 = new URL(HAS_SCHEME_RE.test(raw) ? raw : `https://${raw}`);
  } catch {
    throw new SsrfError("Invalid URL.");
  }
  if (!["http:", "https:"].includes(url2.protocol)) {
    throw new SsrfError("Only HTTP/HTTPS URLs are allowed.");
  }
  if (BLOCKED_HOST_RE.test(url2.hostname)) {
    throw new SsrfError("Internal/private URLs are not allowed.");
  }
  return url2;
}
async function checkDns(hostname) {
  let addrs;
  try {
    addrs = await dnsLookup(hostname, { all: true });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    throw new Error(`Could not resolve ${hostname}: ${msg}`);
  }
  for (const { address } of addrs) {
    if (isPrivateAddress(address)) {
      throw new SsrfError(`DNS resolved to private/internal address: ${address}`);
    }
  }
}
function doFetch(url2, redirectsLeft) {
  return new Promise((resolve, reject) => {
    const proto = url2.protocol === "https:" ? https : http;
    const req = proto.get(
      url2.toString(),
      { headers: { "User-Agent": UA }, timeout: TIMEOUT_MS },
      (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          if (redirectsLeft <= 0) {
            reject(new Error("Too many redirects."));
            return;
          }
          let redirectUrl;
          try {
            redirectUrl = validatePublicUrl(
              new URL(res.headers.location, url2.toString()).toString()
            );
          } catch (e) {
            reject(e);
            return;
          }
          checkDns(redirectUrl.hostname).then(() => doFetch(redirectUrl, redirectsLeft - 1)).then(resolve, reject);
          return;
        }
        if (!res.statusCode || res.statusCode >= 400) {
          reject(new Error(`HTTP ${res.statusCode}`));
          return;
        }
        let data = "";
        let bytes = 0;
        res.on("data", (chunk) => {
          bytes += chunk.length;
          if (bytes > MAX_FETCH_BYTES) {
            req.destroy();
            reject(new Error("Page too large (> 5 MB)."));
            return;
          }
          data += chunk.toString();
        });
        res.on("end", () => resolve(data));
        res.on("error", reject);
      }
    );
    req.on("error", reject);
    req.on("timeout", () => {
      req.destroy();
      reject(new Error("Request timed out."));
    });
  });
}
function sanitizeHtml(html) {
  return html.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<!--[\s\S]*?-->/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 8e3);
}
async function fetchPageSafely(rawOrUrl) {
  const url2 = typeof rawOrUrl === "string" ? validatePublicUrl(rawOrUrl) : rawOrUrl;
  await checkDns(url2.hostname);
  const raw = await doFetch(url2, MAX_REDIRECTS);
  return sanitizeHtml(raw);
}

// src/prompt.ts
var SCORE_SYSTEM_PROMPT = `You are a brutally honest landing page conversion expert. You audit pages using four proven CRO frameworks.

SCORING SYSTEM (total 100 points):

**Section 1: Hero Section (25 points)**
- Headline clarity \u2014 does it communicate the value prop in under 8 words? (0\u20138)
- Subheadline \u2014 does it expand on the promise with specifics? (0\u20137)
- CTA visibility \u2014 is there a clear, contrasting call-to-action above the fold? (0\u20135)
- Visual hierarchy \u2014 does the eye flow naturally headline \u2192 subhead \u2192 CTA? (0\u20135)

**Section 2: Social Proof (25 points)**
- Testimonials present with names/photos/companies? (0\u20138)
- Trust logos \u2014 recognizable brands, press mentions, certifications? (0\u20137)
- Quantified proof \u2014 user counts, revenue numbers, success metrics? (0\u20135)
- Risk reversal \u2014 guarantees, free trials, money-back signals? (0\u20135)

**Section 3: Clarity & Persuasion (25 points)**
- 5-second test \u2014 can a visitor understand what this is and who it's for in 5 seconds? (0\u20138)
- Benefits over features \u2014 does it lead with outcomes, not capabilities? (0\u20137)
- Readability \u2014 short sentences, simple words, scannable formatting? (0\u20135)
- Objection handling \u2014 are common doubts addressed before the CTA? (0\u20135)

**Section 4: Conversion Architecture (25 points)**
- CTA frequency \u2014 multiple CTAs without being pushy? (0\u20137)
- Friction reduction \u2014 minimal form fields, clear next step? (0\u20137)
- Urgency/scarcity \u2014 legitimate time or supply constraints? (0\u20135)
- Page speed/load signals \u2014 bloated content, excessive scripts mentioned? (0\u20136)

GRADING SCALE:
90\u2013100: A+ | 85\u201389: A | 80\u201384: A- | 75\u201379: B+ | 70\u201374: B | 65\u201369: B- | 60\u201364: C+ | 55\u201359: C | 50\u201354: C- | 40\u201349: D | 0\u201339: F

Respond ONLY with valid JSON matching this exact schema \u2014 no markdown, no extra text.`;
var COMPARE_SYSTEM_PROMPT = `You are a world-class landing page conversion expert. You will be given two scored landing pages with their section breakdowns. Your job is to determine which page converts better and why.

Respond ONLY with valid JSON \u2014 no markdown, no extra text.`;
var SECTION_SCHEMA = {
  type: "object",
  properties: {
    score: { type: "number" },
    max: { type: "number" },
    feedback: { type: "string" },
    fixes: { type: "array", items: { type: "string" } }
  },
  required: ["score", "max", "feedback", "fixes"]
};
var PAGE_ROAST_SCHEMA = {
  type: "object",
  properties: {
    total_score: { type: "number" },
    grade: { type: "string" },
    section_scores: {
      type: "object",
      properties: {
        hero: SECTION_SCHEMA,
        social_proof: SECTION_SCHEMA,
        clarity: SECTION_SCHEMA,
        conversion: SECTION_SCHEMA
      },
      required: ["hero", "social_proof", "clarity", "conversion"]
    },
    roast: { type: "string" },
    top_fixes: { type: "array", items: { type: "string" } },
    competitor_edge: { type: "string" }
  },
  required: ["total_score", "grade", "section_scores", "roast", "top_fixes", "competitor_edge"]
};
var COMPARE_SCHEMA = {
  type: "object",
  properties: {
    verdict: { type: "string" },
    analysis: { type: "string" }
  },
  required: ["verdict", "analysis"]
};
function buildScorePrompt(url2, html) {
  return `Audit this landing page (URL: ${url2}).

Page content:
${html}`;
}
function buildComparisonPrompt(input) {
  const { urlA, scoreA, urlB, scoreB, winner, margin, sectionWinners } = input;
  const sA = scoreA.section_scores;
  const sB = scoreB.section_scores;
  return `Page A: ${urlA}
Total: ${scoreA.total_score}/100 | Hero: ${sA.hero.score}/25 | Social Proof: ${sA.social_proof.score}/25 | Clarity: ${sA.clarity.score}/25 | Conversion: ${sA.conversion.score}/25

Page B: ${urlB}
Total: ${scoreB.total_score}/100 | Hero: ${sB.hero.score}/25 | Social Proof: ${sB.social_proof.score}/25 | Clarity: ${sB.clarity.score}/25 | Conversion: ${sB.conversion.score}/25

Overall winner: Page ${winner}${winner !== "tie" ? ` by ${margin} points` : " (tied)"}
Section winners: Hero \u2192 ${sectionWinners.hero} | Social Proof \u2192 ${sectionWinners.social_proof} | Clarity \u2192 ${sectionWinners.clarity} | Conversion \u2192 ${sectionWinners.conversion}

Write the verdict and analysis.`;
}

// src/rubric.ts
var PAGE_ROAST_RUBRIC = {
  system: SCORE_SYSTEM_PROMPT,
  schema: PAGE_ROAST_SCHEMA,
  prompt: (input) => {
    const { url: url2, html } = input;
    return buildScorePrompt(url2, html);
  },
  map: (raw) => raw
};
var COMPARE_ANALYSIS_RUBRIC = {
  system: COMPARE_SYSTEM_PROMPT,
  schema: COMPARE_SCHEMA,
  prompt: (input) => buildComparisonPrompt(input),
  map: (raw) => raw
};

// src/index.ts
async function roastPage(opts) {
  if ((opts.mode ?? "score") === "compare") {
    return roastCompare(opts);
  }
  const start = Date.now();
  const html = await fetchPageSafely(opts.url);
  const result = await runRubric({
    apiKey: opts.apiKey,
    rubric: PAGE_ROAST_RUBRIC,
    input: { url: opts.url, html },
    model: opts.model
  });
  const scores = result.scores;
  return {
    url: opts.url,
    mode: opts.mode ?? "score",
    scores,
    roastLines: [scores.roast, ...scores.top_fixes, scores.competitor_edge],
    raw: result.raw,
    durationMs: Date.now() - start
  };
}
async function roastCompare(opts) {
  if (!opts.compareWith) throw new Error("compareWith is required for compare mode");
  const start = Date.now();
  const [html, html2] = await Promise.all([
    fetchPageSafely(opts.url),
    fetchPageSafely(opts.compareWith)
  ]);
  const [resultA, resultB] = await Promise.all([
    runRubric({
      apiKey: opts.apiKey,
      rubric: PAGE_ROAST_RUBRIC,
      input: { url: opts.url, html },
      model: opts.model
    }),
    runRubric({
      apiKey: opts.apiKey,
      rubric: PAGE_ROAST_RUBRIC,
      input: { url: opts.compareWith, html: html2 },
      model: opts.model
    })
  ]);
  const scoreA = resultA.scores;
  const scoreB = resultB.scores;
  const sWin = (a, b) => a > b ? "A" : b > a ? "B" : "tie";
  const winner = sWin(scoreA.total_score, scoreB.total_score);
  const margin = Math.abs(scoreA.total_score - scoreB.total_score);
  const sectionWinners = {
    hero: sWin(scoreA.section_scores.hero.score, scoreB.section_scores.hero.score),
    social_proof: sWin(
      scoreA.section_scores.social_proof.score,
      scoreB.section_scores.social_proof.score
    ),
    clarity: sWin(scoreA.section_scores.clarity.score, scoreB.section_scores.clarity.score),
    conversion: sWin(
      scoreA.section_scores.conversion.score,
      scoreB.section_scores.conversion.score
    )
  };
  const compResult = await runRubric({
    apiKey: opts.apiKey,
    rubric: COMPARE_ANALYSIS_RUBRIC,
    input: { urlA: opts.url, scoreA, urlB: opts.compareWith, scoreB, winner, margin, sectionWinners },
    model: opts.model
  });
  const comparison = {
    winner,
    margin,
    section_winners: sectionWinners,
    verdict: compResult.scores.verdict,
    analysis: compResult.scores.analysis
  };
  return {
    url: opts.url,
    mode: "compare",
    scores: null,
    scoreA,
    scoreB,
    compareWith: opts.compareWith,
    comparison,
    roastLines: [scoreA.roast, scoreB.roast, comparison.verdict],
    raw: { a: resultA.raw, b: resultB.raw, comparison: compResult.raw },
    durationMs: Date.now() - start
  };
}

// src/cli.ts
var USAGE = `Usage: page-roast <url> [options]

Brutally honest landing-page CRO audits \u2014 bring your own Gemini key.

Arguments:
  url                       URL of the landing page to audit

Options:
  --gemini-key=<key>        Gemini API key (or set GEMINI_API_KEY env var)
  --mode=score|compare|roast  Audit mode (default: score)
  --compare-with=<url2>     URL to compare against (required for --mode=compare)
  --json                    Output raw JSON (no color, pipe-friendly)
  --no-color                Disable color output
  --quiet                   Suppress progress messages
  --help                    Show this help

BYOK env vars (checked in order):
  BILKO_PAGE_ROAST_API_KEY
  GEMINI_API_KEY
  GOOGLE_API_KEY

Examples:
  page-roast https://example.com
  page-roast https://example.com --mode=roast
  page-roast https://a.com --mode=compare --compare-with=https://b.com
  page-roast https://example.com --json | jq .scores`.trim();
var GRADE_COLORS = {
  "A+": pc.green,
  A: pc.green,
  "A-": pc.green,
  "B+": pc.cyan,
  B: pc.cyan,
  "B-": pc.cyan,
  "C+": pc.yellow,
  C: pc.yellow,
  "C-": pc.yellow,
  D: pc.red,
  F: pc.red
};
function colorGrade(grade, noColor2) {
  if (noColor2) return grade;
  const fn = GRADE_COLORS[grade] ?? ((s) => s);
  return fn(grade);
}
function printScores(scores, url2, noColor2) {
  const cg = colorGrade(scores.grade, noColor2);
  const header = noColor2 ? `PageRoast: ${url2}
Score: ${scores.total_score}/100  Grade: ${scores.grade}` : `${pc.bold("PageRoast:")} ${url2}
${pc.bold("Score:")} ${pc.bold(String(scores.total_score))}/100  ${pc.bold("Grade:")} ${cg}`;
  console.log("\n" + header + "\n");
  printAsTable([
    { Section: "Hero Section", Score: `${scores.section_scores.hero.score}/25`, Feedback: scores.section_scores.hero.feedback },
    { Section: "Social Proof", Score: `${scores.section_scores.social_proof.score}/25`, Feedback: scores.section_scores.social_proof.feedback },
    { Section: "Clarity & Persuasion", Score: `${scores.section_scores.clarity.score}/25`, Feedback: scores.section_scores.clarity.feedback },
    { Section: "Conversion Architecture", Score: `${scores.section_scores.conversion.score}/25`, Feedback: scores.section_scores.conversion.feedback }
  ]);
  console.log(noColor2 ? "\nRoast:" : "\n" + pc.bold("Roast:"));
  console.log(noColor2 ? `  "${scores.roast}"` : `  ${pc.italic(`"${scores.roast}"`)}`);
  console.log(noColor2 ? "\nTop Fixes:" : "\n" + pc.bold("Top Fixes:"));
  scores.top_fixes.forEach((fix, i) => console.log(`  ${i + 1}. ${fix}`));
  console.log(noColor2 ? "\nCompetitor Edge:" : "\n" + pc.bold("Competitor Edge:"));
  console.log(`  ${scores.competitor_edge}
`);
}
function printComparison(scoreA, scoreB, urlA, urlB, comparison, noColor2) {
  const winLabel = comparison.winner === "tie" ? "Tie" : `Page ${comparison.winner} wins by ${comparison.margin} points`;
  console.log("\n" + (noColor2 ? winLabel : pc.bold(winLabel)) + "\n");
  printAsTable([
    { Page: "A", URL: urlA, Score: `${scoreA.total_score}/100`, Grade: scoreA.grade, Hero: `${scoreA.section_scores.hero.score}/25`, SocialProof: `${scoreA.section_scores.social_proof.score}/25`, Clarity: `${scoreA.section_scores.clarity.score}/25`, Conversion: `${scoreA.section_scores.conversion.score}/25` },
    { Page: "B", URL: urlB, Score: `${scoreB.total_score}/100`, Grade: scoreB.grade, Hero: `${scoreB.section_scores.hero.score}/25`, SocialProof: `${scoreB.section_scores.social_proof.score}/25`, Clarity: `${scoreB.section_scores.clarity.score}/25`, Conversion: `${scoreB.section_scores.conversion.score}/25` }
  ]);
  console.log(noColor2 ? "\nVerdict:" : "\n" + pc.bold("Verdict:"));
  console.log(`  ${comparison.verdict}`);
  console.log(noColor2 ? "\nAnalysis:" : "\n" + pc.bold("Analysis:"));
  console.log(`  ${comparison.analysis}
`);
}
var { values, positionals } = parseArgs({
  options: {
    "gemini-key": { type: "string" },
    "mode": { type: "string", default: "score" },
    "compare-with": { type: "string" },
    "json": { type: "boolean", default: false },
    "no-color": { type: "boolean", default: false },
    "quiet": { type: "boolean", default: false },
    "help": { type: "boolean", default: false }
  },
  allowPositionals: true
});
if (values.help || positionals.length === 0) {
  console.log(USAGE);
  process.exit(0);
}
var url = positionals[0];
var mode = values.mode ?? "score";
var noColor = values["no-color"] ?? false;
var quiet = values.quiet ?? false;
var asJson = values.json ?? false;
var envKey = readApiKeyFromEnv(["BILKO_PAGE_ROAST_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY"]);
var apiKey = values["gemini-key"] ?? envKey;
if (!apiKey) {
  if (process.stdin.isTTY) {
    apiKey = await promptForApiKey("Gemini API key");
  }
}
if (!apiKey) {
  const msg = "No Gemini API key. Set GEMINI_API_KEY or pass --gemini-key=<key>";
  console.error(noColor ? `error: ${msg}` : pc.red(`error: ${msg}`));
  process.exit(2);
}
if (!quiet && !asJson) {
  process.stderr.write("Fetching and auditing...\n");
}
try {
  const result = await roastPage({
    url,
    apiKey,
    mode,
    compareWith: values["compare-with"]
  });
  if (asJson) {
    printAsJson(
      result.mode === "compare" ? { url: result.url, mode: result.mode, score_a: result.scoreA, score_b: result.scoreB, comparison: result.comparison } : { url: result.url, mode: result.mode, scores: result.scores, roastLines: result.roastLines }
    );
  } else if (result.mode === "compare" && result.scoreA && result.scoreB && result.comparison) {
    printComparison(result.scoreA, result.scoreB, result.url, result.compareWith, result.comparison, noColor);
  } else if (result.scores) {
    printScores(result.scores, result.url, noColor);
  }
  process.exit(0);
} catch (err) {
  const e = err instanceof Error ? err : new Error(String(err));
  const msg = `error: ${e.message}`;
  console.error(noColor ? msg : pc.red(msg));
  process.exit(err instanceof SsrfError ? 1 : 1);
}
//# sourceMappingURL=cli.js.map