interface SectionScore {
    score: number;
    max: number;
    feedback: string;
    fixes: string[];
}
interface PageRoastScores {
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
interface ComparisonVerdict {
    verdict: string;
    analysis: string;
}
interface ComparisonResult {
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

declare class SsrfError extends Error {
    readonly code: "SSRF";
    constructor(message: string);
}
declare function validatePublicUrl(raw: string): URL;
declare function fetchPageSafely(rawOrUrl: string | URL): Promise<string>;

interface RoastOptions {
    url: string;
    apiKey: string;
    mode?: 'score' | 'compare' | 'roast';
    compareWith?: string;
    model?: string;
}
interface RoastResult {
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
declare function roastPage(opts: RoastOptions): Promise<RoastResult>;

export { type ComparisonResult, type ComparisonVerdict, type PageRoastScores, type RoastOptions, type RoastResult, type SectionScore, SsrfError, fetchPageSafely, roastPage, validatePublicUrl };
