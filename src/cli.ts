import { parseArgs } from 'node:util';
import {
  readApiKeyFromEnv,
  promptForApiKey,
  printAsTable,
  printAsJson,
} from '@bilkobibitkov/ai-tool-kit';
import pc from 'picocolors';
import { roastPage } from './index.js';
import type { PageRoastScores, ComparisonResult } from './rubric.js';
import { SsrfError } from './fetch-page.js';

const USAGE = `Usage: page-roast <url> [options]

Brutally honest landing-page CRO audits — bring your own Gemini key.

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

const GRADE_COLORS: Record<string, (s: string) => string> = {
  'A+': pc.green, A: pc.green, 'A-': pc.green,
  'B+': pc.cyan, B: pc.cyan, 'B-': pc.cyan,
  'C+': pc.yellow, C: pc.yellow, 'C-': pc.yellow,
  D: pc.red, F: pc.red,
};

function colorGrade(grade: string, noColor: boolean): string {
  if (noColor) return grade;
  const fn = GRADE_COLORS[grade] ?? ((s: string) => s);
  return fn(grade);
}

function printScores(scores: PageRoastScores, url: string, noColor: boolean): void {
  const cg = colorGrade(scores.grade, noColor);
  const header = noColor
    ? `PageRoast: ${url}\nScore: ${scores.total_score}/100  Grade: ${scores.grade}`
    : `${pc.bold('PageRoast:')} ${url}\n${pc.bold('Score:')} ${pc.bold(String(scores.total_score))}/100  ${pc.bold('Grade:')} ${cg}`;
  console.log('\n' + header + '\n');

  printAsTable([
    { Section: 'Hero Section', Score: `${scores.section_scores.hero.score}/25`, Feedback: scores.section_scores.hero.feedback },
    { Section: 'Social Proof', Score: `${scores.section_scores.social_proof.score}/25`, Feedback: scores.section_scores.social_proof.feedback },
    { Section: 'Clarity & Persuasion', Score: `${scores.section_scores.clarity.score}/25`, Feedback: scores.section_scores.clarity.feedback },
    { Section: 'Conversion Architecture', Score: `${scores.section_scores.conversion.score}/25`, Feedback: scores.section_scores.conversion.feedback },
  ]);

  console.log(noColor ? '\nRoast:' : '\n' + pc.bold('Roast:'));
  console.log(noColor ? `  "${scores.roast}"` : `  ${pc.italic(`"${scores.roast}"`)}`);

  console.log(noColor ? '\nTop Fixes:' : '\n' + pc.bold('Top Fixes:'));
  scores.top_fixes.forEach((fix, i) => console.log(`  ${i + 1}. ${fix}`));

  console.log(noColor ? '\nCompetitor Edge:' : '\n' + pc.bold('Competitor Edge:'));
  console.log(`  ${scores.competitor_edge}\n`);
}

function printComparison(
  scoreA: PageRoastScores,
  scoreB: PageRoastScores,
  urlA: string,
  urlB: string,
  comparison: ComparisonResult,
  noColor: boolean,
): void {
  const winLabel = comparison.winner === 'tie'
    ? 'Tie'
    : `Page ${comparison.winner} wins by ${comparison.margin} points`;

  console.log('\n' + (noColor ? winLabel : pc.bold(winLabel)) + '\n');
  printAsTable([
    { Page: 'A', URL: urlA, Score: `${scoreA.total_score}/100`, Grade: scoreA.grade, Hero: `${scoreA.section_scores.hero.score}/25`, SocialProof: `${scoreA.section_scores.social_proof.score}/25`, Clarity: `${scoreA.section_scores.clarity.score}/25`, Conversion: `${scoreA.section_scores.conversion.score}/25` },
    { Page: 'B', URL: urlB, Score: `${scoreB.total_score}/100`, Grade: scoreB.grade, Hero: `${scoreB.section_scores.hero.score}/25`, SocialProof: `${scoreB.section_scores.social_proof.score}/25`, Clarity: `${scoreB.section_scores.clarity.score}/25`, Conversion: `${scoreB.section_scores.conversion.score}/25` },
  ]);
  console.log(noColor ? '\nVerdict:' : '\n' + pc.bold('Verdict:'));
  console.log(`  ${comparison.verdict}`);
  console.log(noColor ? '\nAnalysis:' : '\n' + pc.bold('Analysis:'));
  console.log(`  ${comparison.analysis}\n`);
}

const { values, positionals } = parseArgs({
  options: {
    'gemini-key': { type: 'string' },
    'mode': { type: 'string', default: 'score' },
    'compare-with': { type: 'string' },
    'json': { type: 'boolean', default: false },
    'no-color': { type: 'boolean', default: false },
    'quiet': { type: 'boolean', default: false },
    'help': { type: 'boolean', default: false },
  },
  allowPositionals: true,
});

if (values.help || positionals.length === 0) {
  console.log(USAGE);
  process.exit(0);
}

const url = positionals[0];
const mode = (values.mode ?? 'score') as 'score' | 'compare' | 'roast';
const noColor = values['no-color'] ?? false;
const quiet = values.quiet ?? false;
const asJson = values.json ?? false;

const envKey = readApiKeyFromEnv(['BILKO_PAGE_ROAST_API_KEY', 'GEMINI_API_KEY', 'GOOGLE_API_KEY']);
let apiKey = values['gemini-key'] ?? envKey;

if (!apiKey) {
  if (process.stdin.isTTY) {
    apiKey = await promptForApiKey('Gemini API key');
  }
}

if (!apiKey) {
  const msg = 'No Gemini API key. Set GEMINI_API_KEY or pass --gemini-key=<key>';
  console.error(noColor ? `error: ${msg}` : pc.red(`error: ${msg}`));
  process.exit(2);
}

if (!quiet && !asJson) {
  process.stderr.write('Fetching and auditing...\n');
}

try {
  const result = await roastPage({
    url,
    apiKey,
    mode,
    compareWith: values['compare-with'],
  });

  if (asJson) {
    printAsJson(
      result.mode === 'compare'
        ? { url: result.url, mode: result.mode, score_a: result.scoreA, score_b: result.scoreB, comparison: result.comparison }
        : { url: result.url, mode: result.mode, scores: result.scores, roastLines: result.roastLines },
    );
  } else if (result.mode === 'compare' && result.scoreA && result.scoreB && result.comparison) {
    printComparison(result.scoreA, result.scoreB, result.url, result.compareWith!, result.comparison, noColor);
  } else if (result.scores) {
    printScores(result.scores, result.url, noColor);
  }

  process.exit(0);
} catch (err: unknown) {
  const e = err instanceof Error ? err : new Error(String(err));
  const msg = `error: ${e.message}`;
  console.error(noColor ? msg : pc.red(msg));
  process.exit(err instanceof SsrfError ? 1 : 1);
}
