import { test } from "@playwright/test";

export type Severity = "Critical" | "High" | "Medium" | "Low";

/**
 * Marks the current test as reproducing a known, tracked product defect.
 *
 * Wraps `test.fail()` (the test is expected to fail until the defect is fixed; an unexpected pass
 * fails the run so the stale marker gets removed) and records the defect ID and severity as
 * annotations. The dashboard uses the severity for release readiness: an open Critical/High
 * defect makes the release NOT READY even though the run itself is green.
 */
export function knownDefect(defect: { id: string; severity: Severity; summary: string }) {
    test.fail(true, `${defect.id}: ${defect.summary}`);
    test.info().annotations.push(
        { type: "defect-id", description: defect.id },
        { type: "severity", description: defect.severity },
    );
}
