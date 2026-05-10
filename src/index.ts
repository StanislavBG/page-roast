import { runRubric } from '@bilkobibitkov/ai-tool-kit';
import { fetchPageSafely } from './fetch-page.js';
import {
  PAGE_ROAST_RUBRIC,
  COMPARE_ANALYSIS_RUBRIC,
  type PageRoastScores,
  type ComparisonResult,
} from './rubric.js';

export type { PageRoastScores, SectionScore, ComparisonResult, ComparisonVerdict } from './rubric.js';
export { validatePublicUrl, fetchPageSafely, SsrfError } from './fetch-page.js';

export interface RoastOptions {
  url: string;
  apiKey: string;
  mode?: 'score' | 'compare' | 'roast';
  compareWith?: string;
  model?: string;
}

export interface RoastResult {
  url: string;
  mode: 'score' | 'compare' | 'roast';
  /** Populated for score/roast modes; null for compare. */
  scores: PageRoastScores | null;
  scoreA?: PageRoastScores;
  scoreB?: PageRoastScores;
  compareWith?: string;
  comparison?: ComparisonResult;
  /** [roast, fix1, fix2, fix3, competitor_edge] for score/roast; [verdict] for compare. */
  roastLines: string[];
  raw: unknown;
  durationMs: number;
}

export async function roastPage(opts: RoastOptions): Promise<RoastResult> {
  if ((opts.mode ?? 'score') === 'compare') {
    return roastCompare(opts);
  }
  const start = Date.now();
  const html = await fetchPageSafely(opts.url);
  const result = await runRubric({
    apiKey: opts.apiKey,
    rubric: PAGE_ROAST_RUBRIC,
    input: { url: opts.url, html },
    model: opts.model,
  });
  const scores = result.scores;
  return {
    url: opts.url,
    mode: opts.mode ?? 'score',
    scores,
    roastLines: [scores.roast, ...scores.top_fixes, scores.competitor_edge],
    raw: result.raw,
    durationMs: Date.now() - start,
  };
}

async function roastCompare(opts: RoastOptions): Promise<RoastResult> {
  if (!opts.compareWith) throw new Error('compareWith is required for compare mode');
  const start = Date.now();

  const [html, html2] = await Promise.all([
    fetchPageSafely(opts.url),
    fetchPageSafely(opts.compareWith),
  ]);

  const [resultA, resultB] = await Promise.all([
    runRubric({
      apiKey: opts.apiKey,
      rubric: PAGE_ROAST_RUBRIC,
      input: { url: opts.url, html },
      model: opts.model,
    }),
    runRubric({
      apiKey: opts.apiKey,
      rubric: PAGE_ROAST_RUBRIC,
      input: { url: opts.compareWith, html: html2 },
      model: opts.model,
    }),
  ]);

  const scoreA = resultA.scores;
  const scoreB = resultB.scores;

  const sWin = (a: number, b: number): 'A' | 'B' | 'tie' =>
    a > b ? 'A' : b > a ? 'B' : 'tie';

  const winner: 'A' | 'B' | 'tie' = sWin(scoreA.total_score, scoreB.total_score);
  const margin = Math.abs(scoreA.total_score - scoreB.total_score);
  const sectionWinners = {
    hero: sWin(scoreA.section_scores.hero.score, scoreB.section_scores.hero.score),
    social_proof: sWin(
      scoreA.section_scores.social_proof.score,
      scoreB.section_scores.social_proof.score,
    ),
    clarity: sWin(scoreA.section_scores.clarity.score, scoreB.section_scores.clarity.score),
    conversion: sWin(
      scoreA.section_scores.conversion.score,
      scoreB.section_scores.conversion.score,
    ),
  };

  const compResult = await runRubric({
    apiKey: opts.apiKey,
    rubric: COMPARE_ANALYSIS_RUBRIC,
    input: { urlA: opts.url, scoreA, urlB: opts.compareWith, scoreB, winner, margin, sectionWinners },
    model: opts.model,
  });

  const comparison: ComparisonResult = {
    winner,
    margin,
    section_winners: sectionWinners,
    verdict: compResult.scores.verdict,
    analysis: compResult.scores.analysis,
  };

  return {
    url: opts.url,
    mode: 'compare',
    scores: null,
    scoreA,
    scoreB,
    compareWith: opts.compareWith,
    comparison,
    roastLines: [scoreA.roast, scoreB.roast, comparison.verdict],
    raw: { a: resultA.raw, b: resultB.raw, comparison: compResult.raw },
    durationMs: Date.now() - start,
  };
}
