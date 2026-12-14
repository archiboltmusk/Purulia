/**
 * Minister Accountability Tracker — Scoring & Open Data Export
 */

/**
 * Compute a transparent 0–100 accountability score for a minister.
 * Starts at 100 and deducts weighted severity points for verified gaps.
 */
export function computeAccountabilityScore(gaps = []) {
  const verified = gaps.filter((g) => g.status === 'verified');
  const penalty = verified.reduce((sum, g) => sum + (Number(g.severity_score) || 0) * 2, 0);
  return Math.max(0, Math.min(100, 100 - penalty));
}

/**
 * Detect "silence" gaps: commitments with a passed deadline and no follow-up statement.
 */
export function detectSilenceGaps(statements = [], todayIso = new Date().toISOString().slice(0, 10)) {
  return statements
    .filter(
      (s) =>
        s.status === 'verified' &&
        (s.claim_type === 'promise' || s.claim_type === 'commitment') &&
        s.deadline_date &&
        s.deadline_date < todayIso
    )
    .map((s) => ({
      minister_id: s.minister_id,
      statement_id: s.id,
      gap_type: 'silence',
      severity_score: 6,
      summary: `Commitment deadline (${s.deadline_date}) passed with no verified follow-up on "${s.topic}".`,
      source_url: s.source_url,
      verbatim_quote: s.verbatim_quote,
      status: 'pending_verification',
    }));
}

/**
 * Export records as RFC 4180 CSV for journalists and researchers.
 */
export function toCsv(rows = []) {
  if (!rows.length) return '';
  const headers = Object.keys(rows[0]);
  const escape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [headers.join(','), ...rows.map((r) => headers.map((h) => escape(r[h])).join(','))];
  return lines.join('\n');
}
