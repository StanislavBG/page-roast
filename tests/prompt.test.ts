import { describe, it, expect } from 'vitest';
import {
  buildScorePrompt,
  buildComparisonPrompt,
  SCORE_SYSTEM_PROMPT,
  PAGE_ROAST_SCHEMA,
  COMPARE_SCHEMA,
} from '../src/prompt.js';

describe('buildScorePrompt', () => {
  it('includes URL in prompt', () => {
    const p = buildScorePrompt('https://example.com', 'Hello world copy here');
    expect(p).toContain('https://example.com');
    expect(p).toContain('Hello world copy here');
  });

  it('prefixes with Audit instruction', () => {
    const p = buildScorePrompt('https://example.com', 'text');
    expect(p.startsWith('Audit this landing page')).toBe(true);
  });
});

describe('SCORE_SYSTEM_PROMPT', () => {
  it('covers all four CRO sections', () => {
    expect(SCORE_SYSTEM_PROMPT).toContain('Hero Section');
    expect(SCORE_SYSTEM_PROMPT).toContain('Social Proof');
    expect(SCORE_SYSTEM_PROMPT).toContain('Clarity');
    expect(SCORE_SYSTEM_PROMPT).toContain('Conversion Architecture');
  });

  it('includes grading scale', () => {
    expect(SCORE_SYSTEM_PROMPT).toContain('A+');
    expect(SCORE_SYSTEM_PROMPT).toContain('F');
  });

  it('sums to 100 points', () => {
    // 4 sections × 25 = 100
    const matches = SCORE_SYSTEM_PROMPT.match(/\(25 points\)/g);
    expect(matches).toHaveLength(4);
  });
});

describe('PAGE_ROAST_SCHEMA', () => {
  it('requires total_score', () => {
    expect((PAGE_ROAST_SCHEMA as { required: string[] }).required).toContain('total_score');
  });

  it('requires grade', () => {
    expect((PAGE_ROAST_SCHEMA as { required: string[] }).required).toContain('grade');
  });

  it('requires section_scores with all four sections', () => {
    const ss = (PAGE_ROAST_SCHEMA as any).properties.section_scores;
    expect(ss.required).toContain('hero');
    expect(ss.required).toContain('social_proof');
    expect(ss.required).toContain('clarity');
    expect(ss.required).toContain('conversion');
  });

  it('requires roast, top_fixes, competitor_edge', () => {
    const req = (PAGE_ROAST_SCHEMA as { required: string[] }).required;
    expect(req).toContain('roast');
    expect(req).toContain('top_fixes');
    expect(req).toContain('competitor_edge');
  });
});

describe('COMPARE_SCHEMA', () => {
  it('requires verdict and analysis', () => {
    const req = (COMPARE_SCHEMA as { required: string[] }).required;
    expect(req).toContain('verdict');
    expect(req).toContain('analysis');
  });
});

describe('buildComparisonPrompt', () => {
  const scoreA = {
    total_score: 75,
    section_scores: { hero: { score: 20 }, social_proof: { score: 18 }, clarity: { score: 20 }, conversion: { score: 17 } },
  };
  const scoreB = {
    total_score: 65,
    section_scores: { hero: { score: 15 }, social_proof: { score: 16 }, clarity: { score: 18 }, conversion: { score: 16 } },
  };

  it('includes both URLs', () => {
    const p = buildComparisonPrompt({
      urlA: 'https://a.com', scoreA,
      urlB: 'https://b.com', scoreB,
      winner: 'A', margin: 10,
      sectionWinners: { hero: 'A', social_proof: 'A', clarity: 'A', conversion: 'A' },
    });
    expect(p).toContain('https://a.com');
    expect(p).toContain('https://b.com');
  });

  it('states the winner', () => {
    const p = buildComparisonPrompt({
      urlA: 'https://a.com', scoreA,
      urlB: 'https://b.com', scoreB,
      winner: 'A', margin: 10,
      sectionWinners: { hero: 'A', social_proof: 'A', clarity: 'A', conversion: 'A' },
    });
    expect(p).toContain('Page A');
    expect(p).toContain('10 points');
  });

  it('handles tie', () => {
    const p = buildComparisonPrompt({
      urlA: 'https://a.com', scoreA: { ...scoreA, total_score: 70 },
      urlB: 'https://b.com', scoreB: { ...scoreB, total_score: 70 },
      winner: 'tie', margin: 0,
      sectionWinners: { hero: 'tie', social_proof: 'tie', clarity: 'tie', conversion: 'tie' },
    });
    expect(p).toContain('tied');
  });
});
