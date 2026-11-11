/**
 * Guardrails the current code does not pass yet are skipped unless ADLC_GUARDRAILS_ALL=1.
 * Their violations are listed in docs/reviews/guardrail-violations.md.
 */
export const strict = process.env.ADLC_GUARDRAILS_ALL === '1';
