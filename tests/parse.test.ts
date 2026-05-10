import { describe, it, expect } from 'vitest';
import { PAGE_ROAST_RUBRIC, COMPARE_ANALYSIS_RUBRIC } from '../src/rubric.js';

const SCORE_FIXTURE = {
  total_score: 72,
  grade: 'B',
  section_scores: {
    hero: { score: 18, max: 25, feedback: 'Good headline.', fixes: ['Add subheadline'] },
    social_proof: { score: 17, max: 25, feedback: 'Missing logos.', fixes: ['Add trust logos'] },
    clarity: { score: 20, max: 25, feedback: 'Clear copy.', fixes: ['Shorten sentences'] },
    conversion: { score: 17, max: 25, feedback: 'Weak CTA.', fixes: ['Make CTA larger'] },
  },
  roast: 'Your page looks like it was designed by a committee of confused marketers.',
  top_fixes: ['Fix CTA button contrast', 'Add social proof logos', 'Shorten hero copy'],
  competitor_edge: 'A full rewrite could unlock 20% more trial conversions.',
};

const COMPARE_FIXTURE = {
  verdict: 'Page A wins clearly on Hero and Social Proof, driving 10 points more overall.',
  analysis: 'Page A has a compelling headline. Page B could steal the urgency language.',
};

describe('PAGE_ROAST_RUBRIC.map', () => {
  it('passes through total_score', () => {
    expect(PAGE_ROAST_RUBRIC.map(SCORE_FIXTURE).total_score).toBe(72);
  });

  it('passes through grade', () => {
    expect(PAGE_ROAST_RUBRIC.map(SCORE_FIXTURE).grade).toBe('B');
  });

  it('passes through section scores', () => {
    const scores = PAGE_ROAST_RUBRIC.map(SCORE_FIXTURE);
    expect(scores.section_scores.hero.score).toBe(18);
    expect(scores.section_scores.social_proof.score).toBe(17);
    expect(scores.section_scores.clarity.score).toBe(20);
    expect(scores.section_scores.conversion.score).toBe(17);
  });

  it('passes through section feedback', () => {
    const scores = PAGE_ROAST_RUBRIC.map(SCORE_FIXTURE);
    expect(scores.section_scores.hero.feedback).toBe('Good headline.');
  });

  it('passes through roast line', () => {
    expect(PAGE_ROAST_RUBRIC.map(SCORE_FIXTURE).roast).toContain('committee');
  });

  it('passes through top_fixes array', () => {
    expect(PAGE_ROAST_RUBRIC.map(SCORE_FIXTURE).top_fixes).toHaveLength(3);
  });

  it('passes through competitor_edge', () => {
    expect(PAGE_ROAST_RUBRIC.map(SCORE_FIXTURE).competitor_edge).toContain('20%');
  });
});

describe('PAGE_ROAST_RUBRIC.prompt', () => {
  it('generates prompt from url and html input', () => {
    const p = PAGE_ROAST_RUBRIC.prompt({ url: 'https://test.com', html: 'content here' });
    expect(p).toContain('https://test.com');
    expect(p).toContain('content here');
  });
});

describe('COMPARE_ANALYSIS_RUBRIC.map', () => {
  it('passes through verdict', () => {
    expect(COMPARE_ANALYSIS_RUBRIC.map(COMPARE_FIXTURE).verdict).toContain('Page A wins');
  });

  it('passes through analysis', () => {
    expect(COMPARE_ANALYSIS_RUBRIC.map(COMPARE_FIXTURE).analysis).toContain('Page A has');
  });
});
