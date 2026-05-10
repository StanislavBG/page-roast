import type { Rubric } from '@bilkobibitkov/ai-tool-kit';
import {
  SCORE_SYSTEM_PROMPT,
  COMPARE_SYSTEM_PROMPT,
  PAGE_ROAST_SCHEMA,
  COMPARE_SCHEMA,
  buildScorePrompt,
  buildComparisonPrompt,
  type ComparePromptInput,
} from './prompt.js';

export interface SectionScore {
  score: number;
  max: number;
  feedback: string;
  fixes: string[];
}

export interface PageRoastScores {
  total_score: number;
  grade: string;
  section_scores: {
    hero: SectionScore;
    social_proof: SectionScore;
    clarity: SectionScore;
    conversion: SectionScore;
  };
  roast: string;
  top_fixes: string[];
  competitor_edge: string;
}

export interface ComparisonVerdict {
  verdict: string;
  analysis: string;
}

export interface ComparisonResult {
  winner: 'A' | 'B' | 'tie';
  margin: number;
  section_winners: {
    hero: 'A' | 'B' | 'tie';
    social_proof: 'A' | 'B' | 'tie';
    clarity: 'A' | 'B' | 'tie';
    conversion: 'A' | 'B' | 'tie';
  };
  verdict: string;
  analysis: string;
}

type ScoreInput = { url: string; html: string };

export const PAGE_ROAST_RUBRIC: Rubric<PageRoastScores> = {
  system: SCORE_SYSTEM_PROMPT,
  schema: PAGE_ROAST_SCHEMA,
  prompt: (input) => {
    const { url, html } = input as ScoreInput;
    return buildScorePrompt(url, html);
  },
  map: (raw) => raw as PageRoastScores,
};

export const COMPARE_ANALYSIS_RUBRIC: Rubric<ComparisonVerdict> = {
  system: COMPARE_SYSTEM_PROMPT,
  schema: COMPARE_SCHEMA,
  prompt: (input) => buildComparisonPrompt(input as ComparePromptInput),
  map: (raw) => raw as ComparisonVerdict,
};
