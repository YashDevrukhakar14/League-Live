/**
 * Strict numeric-fact validator for generated narration.
 * Any generated sentence may only contain numbers that appear in its `facts` object.
 * If an ungrounded number is detected, validation rejects it so the caller falls
 * back to the deterministic template.
 */

export function collectAllowedNumbers(facts: unknown, bucket = new Set<string>()): Set<string> {
  if (facts === null || facts === undefined) return bucket;

  if (typeof facts === 'number' && Number.isFinite(facts)) {
    bucket.add(String(facts));
    bucket.add(String(Math.abs(facts)));
    bucket.add(String(Math.round(facts)));
    bucket.add(String(Math.abs(Math.round(facts))));
    if (!Number.isInteger(facts)) {
      bucket.add(facts.toFixed(1));
      bucket.add(facts.toFixed(2));
    }
    return bucket;
  }

  if (typeof facts === 'string') {
    const matches = facts.match(/\d+(?:\.\d+)?/g);
    if (matches) {
      for (const m of matches) {
        bucket.add(m);
        const asNum = Number(m);
        if (Number.isFinite(asNum)) {
          bucket.add(String(asNum));
        }
      }
    }
    return bucket;
  }

  if (Array.isArray(facts)) {
    for (const item of facts) {
      collectAllowedNumbers(item, bucket);
    }
    return bucket;
  }

  if (typeof facts === 'object') {
    for (const val of Object.values(facts as Record<string, unknown>)) {
      collectAllowedNumbers(val, bucket);
    }
  }

  return bucket;
}

export interface ValidationResult {
  valid: boolean;
  unexpectedNumbers: string[];
}

export function validateSentenceNumbers(
  text: string,
  facts: unknown,
): ValidationResult {
  const trimmed = text.trim();
  if (!trimmed) {
    return { valid: false, unexpectedNumbers: [] };
  }

  const allowed = collectAllowedNumbers(facts);
  // Also allow standard cricket format literals like "20" overs if referenced? No—strictly check every number against facts!
  const found = trimmed.match(/\d+(?:\.\d+)?/g) ?? [];
  const unexpected: string[] = [];

  for (const rawNum of found) {
    const normalized = String(Number(rawNum));
    if (!allowed.has(rawNum) && !allowed.has(normalized)) {
      unexpected.push(rawNum);
    }
  }

  return {
    valid: unexpected.length === 0,
    unexpectedNumbers: unexpected,
  };
}

/**
 * Validate candidate text against `facts`, returning `fallbackTemplate` if any
 * ungrounded number appears or candidate is empty.
 */
export function validateOrFallback(
  candidate: string | null | undefined,
  facts: unknown,
  fallbackTemplate: string,
): string {
  if (!candidate || !candidate.trim()) return fallbackTemplate;
  const check = validateSentenceNumbers(candidate, facts);
  return check.valid ? candidate.trim() : fallbackTemplate;
}
