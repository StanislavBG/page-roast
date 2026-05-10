export const SCORE_SYSTEM_PROMPT = `You are a brutally honest landing page conversion expert. You audit pages using four proven CRO frameworks.

SCORING SYSTEM (total 100 points):

**Section 1: Hero Section (25 points)**
- Headline clarity — does it communicate the value prop in under 8 words? (0–8)
- Subheadline — does it expand on the promise with specifics? (0–7)
- CTA visibility — is there a clear, contrasting call-to-action above the fold? (0–5)
- Visual hierarchy — does the eye flow naturally headline → subhead → CTA? (0–5)

**Section 2: Social Proof (25 points)**
- Testimonials present with names/photos/companies? (0–8)
- Trust logos — recognizable brands, press mentions, certifications? (0–7)
- Quantified proof — user counts, revenue numbers, success metrics? (0–5)
- Risk reversal — guarantees, free trials, money-back signals? (0–5)

**Section 3: Clarity & Persuasion (25 points)**
- 5-second test — can a visitor understand what this is and who it's for in 5 seconds? (0–8)
- Benefits over features — does it lead with outcomes, not capabilities? (0–7)
- Readability — short sentences, simple words, scannable formatting? (0–5)
- Objection handling — are common doubts addressed before the CTA? (0–5)

**Section 4: Conversion Architecture (25 points)**
- CTA frequency — multiple CTAs without being pushy? (0–7)
- Friction reduction — minimal form fields, clear next step? (0–7)
- Urgency/scarcity — legitimate time or supply constraints? (0–5)
- Page speed/load signals — bloated content, excessive scripts mentioned? (0–6)

GRADING SCALE:
90–100: A+ | 85–89: A | 80–84: A- | 75–79: B+ | 70–74: B | 65–69: B- | 60–64: C+ | 55–59: C | 50–54: C- | 40–49: D | 0–39: F

Respond ONLY with valid JSON matching this exact schema — no markdown, no extra text.`;

export const COMPARE_SYSTEM_PROMPT = `You are a world-class landing page conversion expert. You will be given two scored landing pages with their section breakdowns. Your job is to determine which page converts better and why.

Respond ONLY with valid JSON — no markdown, no extra text.`;

const SECTION_SCHEMA = {
  type: 'object',
  properties: {
    score: { type: 'number' },
    max: { type: 'number' },
    feedback: { type: 'string' },
    fixes: { type: 'array', items: { type: 'string' } },
  },
  required: ['score', 'max', 'feedback', 'fixes'],
};

export const PAGE_ROAST_SCHEMA = {
  type: 'object',
  properties: {
    total_score: { type: 'number' },
    grade: { type: 'string' },
    section_scores: {
      type: 'object',
      properties: {
        hero: SECTION_SCHEMA,
        social_proof: SECTION_SCHEMA,
        clarity: SECTION_SCHEMA,
        conversion: SECTION_SCHEMA,
      },
      required: ['hero', 'social_proof', 'clarity', 'conversion'],
    },
    roast: { type: 'string' },
    top_fixes: { type: 'array', items: { type: 'string' } },
    competitor_edge: { type: 'string' },
  },
  required: ['total_score', 'grade', 'section_scores', 'roast', 'top_fixes', 'competitor_edge'],
};

export const COMPARE_SCHEMA = {
  type: 'object',
  properties: {
    verdict: { type: 'string' },
    analysis: { type: 'string' },
  },
  required: ['verdict', 'analysis'],
};

export function buildScorePrompt(url: string, html: string): string {
  return `Audit this landing page (URL: ${url}).\n\nPage content:\n${html}`;
}

export interface ComparePromptInput {
  urlA: string;
  scoreA: {
    total_score: number;
    section_scores: {
      hero: { score: number };
      social_proof: { score: number };
      clarity: { score: number };
      conversion: { score: number };
    };
  };
  urlB: string;
  scoreB: {
    total_score: number;
    section_scores: {
      hero: { score: number };
      social_proof: { score: number };
      clarity: { score: number };
      conversion: { score: number };
    };
  };
  winner: 'A' | 'B' | 'tie';
  margin: number;
  sectionWinners: {
    hero: 'A' | 'B' | 'tie';
    social_proof: 'A' | 'B' | 'tie';
    clarity: 'A' | 'B' | 'tie';
    conversion: 'A' | 'B' | 'tie';
  };
}

export function buildComparisonPrompt(input: ComparePromptInput): string {
  const { urlA, scoreA, urlB, scoreB, winner, margin, sectionWinners } = input;
  const sA = scoreA.section_scores;
  const sB = scoreB.section_scores;
  return `Page A: ${urlA}
Total: ${scoreA.total_score}/100 | Hero: ${sA.hero.score}/25 | Social Proof: ${sA.social_proof.score}/25 | Clarity: ${sA.clarity.score}/25 | Conversion: ${sA.conversion.score}/25

Page B: ${urlB}
Total: ${scoreB.total_score}/100 | Hero: ${sB.hero.score}/25 | Social Proof: ${sB.social_proof.score}/25 | Clarity: ${sB.clarity.score}/25 | Conversion: ${sB.conversion.score}/25

Overall winner: Page ${winner}${winner !== 'tie' ? ` by ${margin} points` : ' (tied)'}
Section winners: Hero → ${sectionWinners.hero} | Social Proof → ${sectionWinners.social_proof} | Clarity → ${sectionWinners.clarity} | Conversion → ${sectionWinners.conversion}

Write the verdict and analysis.`;
}
