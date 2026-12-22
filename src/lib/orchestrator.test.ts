import { describe, expect, it } from "vitest";
import {
  MULTILINGUAL_PRESETS,
  SEEDED_MEETINGS,
  createSeededInitialLedger,
} from "@/data/seededMeetings";
import { resolveDatePhrase } from "@/lib/dateResolver";
import {
  detectAllIndicLanguages,
  detectIndicLanguage,
} from "@/lib/languages";
import {
  hashPassword,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from "@/lib/auth";
import {
  sanitizeMultilineText,
  sanitizePhoneE164,
  sanitizeText,
} from "@/lib/security";
import {
  applyTaskAction,
  computeCriticalPathImpact,
  createEmptyLedger,
  evaluateFollowUps,
  ingestExtraction,
  normalizeOwner,
  resolveClarification,
} from "@/lib/orchestrator";
import {
  GEMINI_RESPONSE_SCHEMA,
  GeminiExtractionSchema,
  type GeminiExtraction,
} from "@/types/vachan";

function validateAgainstOpenApiSchema(
  value: unknown,
  schema: Record<string, unknown>,
  path = "root"
): void {
  if (value === null) {
    expect(schema.nullable, `${path} should be nullable`).toBe(true);
    return;
  }

  const t = schema.type as string;
  if (t === "OBJECT") {
    expect(typeof value, `${path} should be object`).toBe("object");
    expect(Array.isArray(value), `${path} should not be array`).toBe(false);
    const obj = value as Record<string, unknown>;
    const props = (schema.properties ?? {}) as Record<
      string,
      Record<string, unknown>
    >;
    const required = (schema.required ?? []) as string[];
    for (const req of required) {
      expect(req in obj, `${path}.${req} is required`).toBe(true);
    }
    for (const [k, propSchema] of Object.entries(props)) {
      if (k in obj) {
        validateAgainstOpenApiSchema(obj[k], propSchema, `${path}.${k}`);
      }
    }
  } else if (t === "ARRAY") {
    expect(Array.isArray(value), `${path} should be array`).toBe(true);
    const itemSchema = schema.items as Record<string, unknown>;
    (value as unknown[]).forEach((item, idx) => {
      validateAgainstOpenApiSchema(item, itemSchema, `${path}[${idx}]`);
    });
  } else if (t === "STRING") {
    expect(typeof value, `${path} should be string`).toBe("string");
    if (Array.isArray(schema.enum)) {
      expect(schema.enum).toContain(value);
    }
  } else if (t === "NUMBER") {
    expect(typeof value, `${path} should be number`).toBe("number");
  }
}

describe("1. Bidirectional Schema Parity", () => {
  it("validates M1, M2, M3 payloads against Zod AND GEMINI_RESPONSE_SCHEMA", () => {
    expect(
      GEMINI_RESPONSE_SCHEMA.properties.items.items.properties.confidence.type
    ).toBe("NUMBER");
    expect(
      GEMINI_RESPONSE_SCHEMA.properties.items.items.properties.local_ref.type
    ).toBe("STRING");

    for (const key of ["M1", "M2", "M3"] as const) {
      const extraction = SEEDED_MEETINGS[key].extraction;
      const parsed = GeminiExtractionSchema.parse(extraction);
      expect(parsed.items.length).toBeGreaterThan(0);
      for (const item of parsed.items) {
        expect(item.local_ref).toBeTruthy();
      }
      validateAgainstOpenApiSchema(
        extraction,
        GEMINI_RESPONSE_SCHEMA as unknown as Record<string, unknown>,
        key
      );
    }
  });
});

describe("2. IST Hinglish & English Date Resolver (>= 16 tests)", () => {
  const MON_NOV_30 = "2026-11-30"; // Monday
  const WED_DEC_02 = "2026-12-02"; // Wednesday

  it("resolves 'kal' with future tense -> +1d", () => {
    const r = resolveDatePhrase("kal", "future", MON_NOV_30);
    expect(r.needsClarification).toBe(false);
    expect(r.dateIst).toBe("2026-12-01");
  });

  it("resolves 'kal' with past tense -> -1d", () => {
    const r = resolveDatePhrase("kal", "past", MON_NOV_30);
    expect(r.needsClarification).toBe(false);
    expect(r.dateIst).toBe("2026-11-29");
  });

  it("flags 'kal' with tense='none' for clarification", () => {
    const r = resolveDatePhrase("kal", "none", MON_NOV_30);
    expect(r.needsClarification).toBe(true);
    expect(r.reason).toBe("AMBIGUOUS_KAL_NO_TENSE");
  });

  it("resolves 'parso' with future tense -> +2d", () => {
    const r = resolveDatePhrase("parso", "future", MON_NOV_30);
    expect(r.needsClarification).toBe(false);
    expect(r.dateIst).toBe("2026-12-02");
    expect(r.trace).toContain("2026-12-02");
  });

  it("resolves 'parso' with past tense -> -2d", () => {
    const r = resolveDatePhrase("parso", "past", MON_NOV_30);
    expect(r.needsClarification).toBe(false);
    expect(r.dateIst).toBe("2026-11-28");
  });

  it("resolves 'aaj' -> meetingDateIst", () => {
    const r = resolveDatePhrase("aaj", "future", MON_NOV_30);
    expect(r.needsClarification).toBe(false);
    expect(r.dateIst).toBe(MON_NOV_30);
  });

  it("resolves 'EOD' and 'aaj sham tak' -> meetingDateIst", () => {
    expect(resolveDatePhrase("EOD", "future", MON_NOV_30).dateIst).toBe(
      MON_NOV_30
    );
    expect(resolveDatePhrase("aaj sham tak", "future", MON_NOV_30).dateIst).toBe(
      MON_NOV_30
    );
  });

  it("resolves 'by Friday' on Monday -> 2026-12-04", () => {
    const r = resolveDatePhrase("by Friday", "future", MON_NOV_30);
    expect(r.needsClarification).toBe(false);
    expect(r.dateIst).toBe("2026-12-04");
  });

  it("resolves 'is Wednesday' on Monday -> 2026-12-02", () => {
    const r = resolveDatePhrase("is Wednesday", "future", MON_NOV_30);
    expect(r.needsClarification).toBe(false);
    expect(r.dateIst).toBe("2026-12-02");
  });

  it("flags 'agle Monday' on Monday with 2 suggestedDates", () => {
    const r = resolveDatePhrase("agle Monday", "future", MON_NOV_30);
    expect(r.needsClarification).toBe(true);
    expect(r.reason).toBe("AMBIGUOUS_NEXT_WEEKDAY");
    expect(r.suggestedDates).toHaveLength(2);
    expect(r.suggestedDates?.[0].dateIst).toBe("2026-11-30");
    expect(r.suggestedDates?.[1].dateIst).toBe("2026-12-07");
  });

  it("flags 'next Friday' on Wednesday with 2 suggestedDates", () => {
    const r = resolveDatePhrase("next Friday", "future", WED_DEC_02);
    expect(r.needsClarification).toBe(true);
    expect(r.reason).toBe("AMBIGUOUS_NEXT_WEEKDAY");
    expect(r.suggestedDates).toHaveLength(2);
    expect(r.suggestedDates?.[0].dateIst).toBe("2026-12-04");
    expect(r.suggestedDates?.[1].dateIst).toBe("2026-12-11");
  });

  it("resolves 'agle Monday' on Wednesday Dec 2 -> 2026-12-07 cleanly", () => {
    const r = resolveDatePhrase("agle Monday", "future", WED_DEC_02);
    expect(r.needsClarification).toBe(false);
    expect(r.dateIst).toBe("2026-12-07");
  });

  it("flags 'next week' as vague", () => {
    const r = resolveDatePhrase("next week", "future", MON_NOV_30);
    expect(r.needsClarification).toBe(true);
    expect(r.reason).toBe("VAGUE_OR_UNPARSEABLE_DATE");
  });

  it("resolves explicit '2 Dec' -> 2026-12-02", () => {
    const r = resolveDatePhrase("2 Dec", "future", MON_NOV_30);
    expect(r.needsClarification).toBe(false);
    expect(r.dateIst).toBe("2026-12-02");
  });

  it("rejects impossible calendar date '2026-02-30'", () => {
    const r = resolveDatePhrase("2026-02-30", "future", MON_NOV_30);
    expect(r.needsClarification).toBe(true);
    expect(r.dateIst).toBeNull();
  });

  it("flags unparseable phrase for clarification", () => {
    const r = resolveDatePhrase("kabhi bhi jab free ho", "future", MON_NOV_30);
    expect(r.needsClarification).toBe(true);
    expect(r.reason).toBe("VAGUE_OR_UNPARSEABLE_DATE");
  });
});

describe("3. Owner Normaliser & All Guardrails", () => {
  it("normalizes role tags and detects vague/multi owners", () => {
    expect(normalizeOwner("Priya (BE)")).toEqual({
      owner: "Priya",
      isVague: false,
      isMulti: false,
      candidates: [],
    });
    expect(normalizeOwner("Priya, Backend")).toEqual({
      owner: "Priya",
      isVague: false,
      isMulti: false,
      candidates: [],
    });
    expect(normalizeOwner("koi").isVague).toBe(true);
    expect(normalizeOwner("hum log").isVague).toBe(true);
    const multi = normalizeOwner("Priya and Rohan");
    expect(multi.isMulti).toBe(true);
    expect(multi.candidates).toEqual(["Priya", "Rohan"]);
  });

  it("enforces GUARD_LOW_CONFIDENCE, GUARD_IMPOSSIBLE_PLAN, GUARD_DEPENDENCY_CYCLE, GUARD_DECISION_REVERSAL", () => {
    let ledger = createEmptyLedger();
    const extraction: GeminiExtraction = {
      meeting_summary: "Guardrail test",
      items: [
        {
          local_ref: "ITEM-1",
          kind: "promise",
          text: "Low confidence task",
          quote: "Maybe I can do something",
          speaker: "Priya",
          owner_raw: "Priya",
          requester_raw: null,
          date_phrase: "Friday",
          tense: "future",
          depends_on_quote: null,
          depends_on_ref: null,
          matches_ledger_id: null,
          contradicts_decision_id: null,
          confidence: 0.6,
        },
        {
          local_ref: "ITEM-2",
          kind: "promise",
          text: "Upstream task",
          quote: "Priya: I will finish API Thursday.",
          speaker: "Priya",
          owner_raw: "Priya",
          requester_raw: null,
          date_phrase: "Thursday",
          tense: "future",
          depends_on_quote: null,
          depends_on_ref: null,
          matches_ledger_id: null,
          contradicts_decision_id: null,
          confidence: 0.95,
        },
        {
          local_ref: "ITEM-3",
          kind: "promise",
          text: "Downstream impossible plan",
          quote: "Meera: I will test it Tuesday.",
          speaker: "Meera",
          owner_raw: "Meera",
          requester_raw: null,
          date_phrase: "Tuesday",
          tense: "future",
          depends_on_quote: "after API",
          depends_on_ref: "ITEM-2",
          matches_ledger_id: null,
          contradicts_decision_id: null,
          confidence: 0.95,
        },
        {
          local_ref: "ITEM-4",
          kind: "promise",
          text: "Self cycle",
          quote: "Rohan: depends on itself",
          speaker: "Rohan",
          owner_raw: "Rohan",
          requester_raw: null,
          date_phrase: "Friday",
          tense: "future",
          depends_on_quote: "self",
          depends_on_ref: "ITEM-4",
          matches_ledger_id: null,
          contradicts_decision_id: null,
          confidence: 0.9,
        },
        {
          local_ref: "ITEM-5",
          kind: "decision",
          text: "Use Postgres",
          quote: "We lock Postgres",
          speaker: "Aarav",
          owner_raw: null,
          requester_raw: null,
          date_phrase: null,
          tense: "none",
          depends_on_quote: null,
          depends_on_ref: null,
          matches_ledger_id: null,
          contradicts_decision_id: null,
          confidence: 0.95,
        },
      ],
    };

    const res1 = ingestExtraction(ledger, extraction, {
      meetingTitle: "Test M1",
      meetingDateIst: "2026-11-30",
      transcript: "...",
      demoMode: true,
    });
    ledger = res1.state;

    const reasons = ledger.clarifications.map((c) => c.reason);
    expect(reasons).toContain("GUARD_LOW_CONFIDENCE");
    expect(reasons).toContain("GUARD_IMPOSSIBLE_PLAN");
    expect(reasons).toContain("GUARD_DEPENDENCY_CYCLE");

    // 1-tap fix for GUARD_IMPOSSIBLE_PLAN sets upstream + 1d
    const impClar = ledger.clarifications.find(
      (c) => c.reason === "GUARD_IMPOSSIBLE_PLAN"
    )!;
    expect(impClar.suggested_fix_date_ist).toBe("2026-12-04");
    ledger = resolveClarification(ledger, impClar.id, {
      dateIst: impClar.suggested_fix_date_ist!,
    });
    const fixedTask = ledger.tasks.find((t) => t.id === impClar.task_id)!;
    expect(fixedTask.deadline_ist).toBe("2026-12-04");

    // Decision reversal
    const res2 = ingestExtraction(
      ledger,
      {
        meeting_summary: "Reversal",
        items: [
          {
            local_ref: "ITEM-1",
            kind: "decision",
            text: "Switch to Mongo",
            quote: "Let's use Mongo instead",
            speaker: "Rohan",
            owner_raw: null,
            requester_raw: null,
            date_phrase: null,
            tense: "future",
            depends_on_quote: null,
            depends_on_ref: null,
            matches_ledger_id: null,
            contradicts_decision_id: "D1",
            confidence: 0.9,
          },
        ],
      },
      {
        meetingTitle: "Test M2",
        meetingDateIst: "2026-12-01",
        transcript: "...",
        demoMode: true,
      }
    );
    expect(
      res2.state.clarifications.some(
        (c) => c.reason === "GUARD_DECISION_REVERSAL"
      )
    ).toBe(true);
    expect(res2.state.decisions[0].status).toBe("Active");
  });
});

describe("4. Strict ID Validator", () => {
  it("drops unknown matches_ledger_id & contradicts_decision_id, logs them, and wires local_ref cleanly", () => {
    const ledger = createSeededInitialLedger();
    const extraction: GeminiExtraction = {
      meeting_summary: "ID validator test",
      items: [
        {
          local_ref: "ITEM-1",
          kind: "promise",
          text: "API task",
          quote: "Priya: API parso tak",
          speaker: "Priya",
          owner_raw: "Priya",
          requester_raw: null,
          date_phrase: "parso",
          tense: "future",
          depends_on_quote: null,
          depends_on_ref: null,
          matches_ledger_id: "T99",
          contradicts_decision_id: "D99",
          confidence: 0.95,
        },
        {
          local_ref: "ITEM-2",
          kind: "request",
          text: "UI task",
          quote: "Aarav: Rohan UI Thursday tak",
          speaker: "Aarav",
          owner_raw: "Rohan",
          requester_raw: "Aarav",
          date_phrase: "Thursday",
          tense: "future",
          depends_on_quote: "after API",
          depends_on_ref: "ITEM-1",
          matches_ledger_id: null,
          contradicts_decision_id: null,
          confidence: 0.95,
        },
      ],
    };

    const { state } = ingestExtraction(ledger, extraction, {
      meetingTitle: "ID Test",
      meetingDateIst: "2026-11-30",
      transcript: "...",
      demoMode: true,
    });

    const t1 = state.tasks.find((t) => t.id === "T1")!;
    const t2 = state.tasks.find((t) => t.id === "T2")!;
    expect(t1).toBeDefined();
    expect(t1.validator_logs).toContain(
      "Dropped unknown ledger ID 'T99' from model"
    );
    expect(t1.validator_logs).toContain(
      "Dropped unknown decision ID 'D99' from model"
    );
    expect(t2.depends_on).toEqual(["T1"]);
  });
});

describe("5. Satisfaction Loop & Zero Dead-End Rules", () => {
  it("handles T1 counter +24h to Rohan, Done -> DeclaredDone -> Confirmed, T2 requester wins, T3 leaf auto-confirm, confirm_on_behalf, reopen & terminal no-op", () => {
    let ledger = createSeededInitialLedger();
    ledger = ingestExtraction(ledger, SEEDED_MEETINGS.M1.extraction, {
      meetingTitle: SEEDED_MEETINGS.M1.title,
      meetingDateIst: SEEDED_MEETINGS.M1.dateIst,
      transcript: SEEDED_MEETINGS.M1.transcript,
      demoMode: true,
    }).state;

    // T1: counter +24h from PendingAccept -> counter_waiting_on = "Rohan"
    let s = applyTaskAction(ledger, "T1", {
      action: "counter_24h",
      actor: "Priya",
    });
    let t1 = s.tasks.find((t) => t.id === "T1")!;
    expect(t1.state).toBe("Countered");
    expect(t1.counter_waiting_on).toBe("Rohan");
    expect(t1.proposed_deadline_ist).toBe("2026-12-03");

    // Rohan accepts counter -> Promised
    s = applyTaskAction(s, "T1", { action: "counter_ok", actor: "Rohan" });
    t1 = s.tasks.find((t) => t.id === "T1")!;
    expect(t1.state).toBe("Promised");
    expect(t1.deadline_ist).toBe("2026-12-03");

    // Priya declares T1 Done -> DeclaredDone waiting_on ["Rohan"]
    s = applyTaskAction(s, "T1", { action: "declare_done", actor: "Priya" });
    t1 = s.tasks.find((t) => t.id === "T1")!;
    expect(t1.state).toBe("DeclaredDone");
    expect(t1.waiting_on).toEqual(["Rohan"]);

    // Rohan reopens T1 with reason 'creds' -> Promised
    s = applyTaskAction(s, "T1", {
      action: "reopen",
      actor: "Rohan",
      reason: "creds",
    });
    t1 = s.tasks.find((t) => t.id === "T1")!;
    expect(t1.state).toBe("Promised");
    expect(t1.waiting_on).toEqual([]);
    expect(t1.state_history.some((h) => h.note === "Reopened(creds)")).toBe(
      true
    );

    // Priya declares T1 Done again, Rohan confirms unblocked -> Confirmed
    s = applyTaskAction(s, "T1", { action: "declare_done", actor: "Priya" });
    s = applyTaskAction(s, "T1", {
      action: "confirm_unblocked",
      actor: "Rohan",
    });
    t1 = s.tasks.find((t) => t.id === "T1")!;
    expect(t1.state).toBe("Confirmed");

    // Confirmed is terminal: further actions are strict no-ops
    const afterNoOp = applyTaskAction(s, "T1", {
      action: "block",
      actor: "Priya",
    });
    expect(afterNoOp.tasks.find((t) => t.id === "T1")!.state).toBe(
      "Confirmed"
    );

    // T2 has requester Aarav AND Meera downstream -> Aarav wins
    s = applyTaskAction(s, "T2", { action: "accept", actor: "Rohan" });
    s = applyTaskAction(s, "T2", { action: "declare_done", actor: "Rohan" });
    const t2 = s.tasks.find((t) => t.id === "T2")!;
    expect(t2.state).toBe("DeclaredDone");
    expect(t2.waiting_on).toEqual(["Aarav"]);

    // Host confirm_on_behalf closes T2 -> Confirmed with Host (Override)
    s = applyTaskAction(s, "T2", { action: "confirm_on_behalf" });
    const t2Closed = s.tasks.find((t) => t.id === "T2")!;
    expect(t2Closed.state).toBe("Confirmed");
    expect(
      t2Closed.state_history[t2Closed.state_history.length - 1].actor
    ).toBe("Host (Override)");

    // T3 is a leaf task (requester: null, no open downstream) -> Done transitions directly to Confirmed
    s = applyTaskAction(s, "T3", { action: "accept", actor: "Meera" });
    s = applyTaskAction(s, "T3", { action: "declare_done", actor: "Meera" });
    const t3 = s.tasks.find((t) => t.id === "T3")!;
    expect(t3.state).toBe("Confirmed");
  });
});

describe("6. Critical Path, Follow-Ups & Cross-Meeting Memory", () => {
  it("computes launchImpactDays === 1 when T1 counters +24h, evaluates follow-ups 0h..96h, and detects M2 drift, contradiction & zombie", () => {
    let ledger = createSeededInitialLedger();
    ledger = ingestExtraction(ledger, SEEDED_MEETINGS.M1.extraction, {
      meetingTitle: SEEDED_MEETINGS.M1.title,
      meetingDateIst: SEEDED_MEETINGS.M1.dateIst,
      transcript: SEEDED_MEETINGS.M1.transcript,
      demoMode: true,
    }).state;

    // Baseline launch date = 2026-12-04
    const baseImpact = computeCriticalPathImpact(ledger);
    expect(baseImpact.baselineLaunchDateIst).toBe("2026-12-04");
    expect(baseImpact.launchImpactDays).toBe(0);

    // T1 counter +24h pushes T1->T2->T3 -> launchImpactDays === 1
    const countered = applyTaskAction(ledger, "T1", {
      action: "counter_24h",
      actor: "Priya",
    });
    const counterImpact = computeCriticalPathImpact(countered);
    expect(counterImpact.launchImpactDays).toBe(1);
    expect(counterImpact.projectedLaunchDateIst).toBe("2026-12-05");

    // Follow-Ups across 0h..96h from M1 base clock (2026-11-30T10:00:00+05:30)
    // At 0h, T2->T4 has an unresolved schedule inversion, so Stage 3 alerts Meera.
    const fu0WithInversion = evaluateFollowUps(ledger, "2026-11-30T10:00:00+05:30");
    expect(fu0WithInversion.some((f) => f.task_id === "T2" && f.stage === 3 && f.recipient === "Meera")).toBe(true);

    // After resolving T4's impossible plan to 2026-12-04, 0h has 0 follow-ups
    const impClar = ledger.clarifications.find((c) => c.reason === "GUARD_IMPOSSIBLE_PLAN")!;
    const resolvedLedger = resolveClarification(ledger, impClar.id, { dateIst: "2026-12-04" });
    const fu0 = evaluateFollowUps(resolvedLedger, "2026-11-30T10:00:00+05:30");
    expect(fu0.length).toBe(0);

    // +48h -> 2026-12-02T10:00:00+05:30: T1 due 18:00 (+8h -> Stage 1)
    const fu48 = evaluateFollowUps(resolvedLedger, "2026-12-02T10:00:00+05:30");
    expect(fu48.some((f) => f.task_id === "T1" && f.stage === 1)).toBe(true);

    // +72h -> 2026-12-03T10:00:00+05:30: T1 is -16h (Stage 2), T2 is +8h (Stage 1)
    // And if T1 is Blocked, Stage 3 notifies downstream owner Rohan ONLY
    const blockedT1 = applyTaskAction(resolvedLedger, "T1", {
      action: "block",
      actor: "Priya",
    });
    const fuBlocked = evaluateFollowUps(
      blockedT1,
      "2026-12-03T10:00:00+05:30"
    );
    const s3 = fuBlocked.filter((f) => f.task_id === "T1" && f.stage === 3);
    expect(s3.length).toBe(1);
    expect(s3[0].recipient).toBe("Rohan");
    expect(s3[0].recipient_role).toBe("downstream_owner");

    // Ingest M2 (2026-12-03): T3 slips +3d to 2026-12-07, D1 contradiction, T0 zombie
    const afterM2 = ingestExtraction(ledger, SEEDED_MEETINGS.M2.extraction, {
      meetingTitle: SEEDED_MEETINGS.M2.title,
      meetingDateIst: SEEDED_MEETINGS.M2.dateIst,
      transcript: SEEDED_MEETINGS.M2.transcript,
      demoMode: true,
    }).state;

    const t3 = afterM2.tasks.find((t) => t.id === "T3")!;
    expect(t3.deadline_ist).toBe("2026-12-07");
    expect(t3.slip_days).toBe(3);

    const t0 = afterM2.tasks.find((t) => t.id === "T0")!;
    expect(t0.meetings_unchanged).toBe(2);

    expect(afterM2.alerts.some((a) => a.kind === "drift")).toBe(true);
    expect(afterM2.alerts.some((a) => a.kind === "contradiction")).toBe(true);
    expect(afterM2.alerts.some((a) => a.kind === "zombie")).toBe(true);
  });
});

describe("7. Pan-Indian Multi-Language Support & Time-Travel Projection", () => {
  const MON_NOV_30 = "2026-11-30";

  it("resolves Marathish, Telgish, Tamilish, Kannadish, Benglish, Gujlish, Manglish & native scripts", () => {
    expect(resolveDatePhrase("udya", "future", MON_NOV_30).dateIst).toBe("2026-12-01");
    expect(resolveDatePhrase("parva", "future", MON_NOV_30).dateIst).toBe("2026-12-02");
    expect(resolveDatePhrase("Shukrawar paryant", "future", MON_NOV_30).dateIst).toBe("2026-12-04");
    expect(resolveDatePhrase("repu", "future", MON_NOV_30).dateIst).toBe("2026-12-01");
    expect(resolveDatePhrase("ellundi lopu", "future", MON_NOV_30).dateIst).toBe("2026-12-02");
    expect(resolveDatePhrase("naalaikku", "future", MON_NOV_30).dateIst).toBe("2026-12-01");
    expect(resolveDatePhrase("marunaal-kulla", "future", MON_NOV_30).dateIst).toBe("2026-12-02");
    expect(resolveDatePhrase("Velli-kulla", "future", MON_NOV_30).dateIst).toBe("2026-12-04");
    expect(resolveDatePhrase("naale", "future", MON_NOV_30).dateIst).toBe("2026-12-01");
    expect(resolveDatePhrase("naadiddu olage", "future", MON_NOV_30).dateIst).toBe("2026-12-02");
    expect(resolveDatePhrase("Shukravaara olage", "future", MON_NOV_30).dateIst).toBe("2026-12-04");
    expect(resolveDatePhrase("porshu moddhe", "future", MON_NOV_30).dateIst).toBe("2026-12-02");
    expect(resolveDatePhrase("paramdivse", "future", MON_NOV_30).dateIst).toBe("2026-12-02");
    expect(resolveDatePhrase("mattennaal", "future", MON_NOV_30).dateIst).toBe("2026-12-02");
    expect(resolveDatePhrase("రేపు", "future", MON_NOV_30).dateIst).toBe("2026-12-01");
    expect(resolveDatePhrase("நாளை", "future", MON_NOV_30).dateIst).toBe("2026-12-01");
    expect(resolveDatePhrase("ನಾಳೆ", "future", MON_NOV_30).dateIst).toBe("2026-12-01");
  });

  it("flags regional vague owners & multi-owner connectors to Clarification Queue", () => {
    expect(normalizeOwner("koni").isVague).toBe(true);
    expect(normalizeOwner("evaraina").isVague).toBe(true);
    expect(normalizeOwner("yaaravadhu").isVague).toBe(true);
    expect(normalizeOwner("yaaradaru").isVague).toBe(true);
    expect(normalizeOwner("Priya ani Rohan").isMulti).toBe(true);
    expect(normalizeOwner("Priya mariyu Rohan").candidates).toEqual(["Priya", "Rohan"]);
  });

  it("detects languages and ingests Pan-India & regional presets with localized follow-ups", () => {
    expect(detectIndicLanguage("Nenu service repu lopu chestanu")).toBe("telgish");
    expect(detectIndicLanguage("Me API udya paryant deploy karte")).toBe("marathish");
    expect(detectIndicLanguage("Naan cluster naalaikku deploy panren")).toBe("tamilish");
    expect(detectIndicLanguage("Naanu screen naale olage madtini")).toBe("kannadish");

    const panLangs = detectAllIndicLanguages(MULTILINGUAL_PRESETS.PAN_INDIA.transcript);
    expect(panLangs).toContain("marathish");
    expect(panLangs).toContain("telgish");
    expect(panLangs).toContain("tamilish");
    expect(panLangs).toContain("kannadish");

    const ledger = createSeededInitialLedger();
    const { state } = ingestExtraction(
      ledger,
      MULTILINGUAL_PRESETS.TELGISH.extraction,
      {
        meetingTitle: MULTILINGUAL_PRESETS.TELGISH.title,
        meetingDateIst: MULTILINGUAL_PRESETS.TELGISH.dateIst,
        transcript: MULTILINGUAL_PRESETS.TELGISH.transcript,
        demoMode: true,
        languageHint: "telgish",
      }
    );

    const t1 = state.tasks.find((t) => t.id === "T1")!;
    expect(t1.language).toBe("telgish");
    expect(t1.deadline_ist).toBe("2026-12-01");

    const fu = evaluateFollowUps(state, "2026-12-01T10:00:00+05:30");
    expect(fu.some((f) => f.task_id === "T1" && f.message.includes("garu"))).toBe(true);
  });

  it("projects overdue critical-path slip forward when simulatedNowIso is past deadline", () => {
    let ledger = createSeededInitialLedger();
    ledger = ingestExtraction(ledger, SEEDED_MEETINGS.M1.extraction, {
      meetingTitle: SEEDED_MEETINGS.M1.title,
      meetingDateIst: SEEDED_MEETINGS.M1.dateIst,
      transcript: SEEDED_MEETINGS.M1.transcript,
      demoMode: true,
    }).state;

    // At 0h, On Track (0d slip)
    expect(computeCriticalPathImpact(ledger, "2026-11-30T10:00:00+05:30").launchImpactDays).toBe(0);

    // At +96h (Fri 4 Dec 10:00 IST), T1 (due 2 Dec) and T2 (due 3 Dec) are overdue -> launch slips!
    const impact96 = computeCriticalPathImpact(ledger, "2026-12-04T10:00:00+05:30");
    expect(impact96.launchImpactDays).toBeGreaterThan(0);
    expect(impact96.impactedTaskIds).toContain("T3");
  });
});

describe("8. Security: Scrypt Hashing, Signed Sessions & XSS Sanitization", () => {
  it("hashes and verifies passwords via scrypt and rejects wrong passwords", () => {
    const hash = hashPassword("StrongPass99");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(verifyPassword("StrongPass99", hash)).toBe(true);
    expect(verifyPassword("WrongPass99", hash)).toBe(false);
  });

  it("signs and verifies session tokens and rejects tampered payloads", () => {
    const token = signSessionToken({
      id: "u-1",
      email: "admin@aftermeet.in",
      fullName: "Admin User",
      role: "admin",
      provider: "local",
    });
    const decoded = verifySessionToken(token);
    expect(decoded?.role).toBe("admin");
    expect(verifySessionToken(`${token}tampered`)).toBeNull();
  });

  it("strips XSS script tags and javascript URIs while preserving safe text", () => {
    expect(sanitizeText('<script>alert(1)</script>Hello <b>World</b>')).toBe("Hello World");
    expect(sanitizeMultilineText("javascript:alert(1)\nLine 2")).toBe("alert(1)\nLine 2");
    expect(sanitizePhoneE164("+91 98765-43210")).toBe("919876543210");
  });

  it("assigns and updates speaker roles in ledger.people during ingestion", () => {
    const ledger = createSeededInitialLedger();
    const extraction = {
      ...SEEDED_MEETINGS.M1.extraction,
      speaker_roles: [
        { name: "Vikram", role: "DevOps" },
        { name: "Priya", role: "Lead BE" },
      ],
    };
    const { state } = ingestExtraction(ledger, extraction, {
      meetingTitle: "Role Test",
      meetingDateIst: "2026-11-30",
      transcript: "Vikram: I will deploy.",
      demoMode: false,
    });
    expect(state.people.find((p) => p.name === "Vikram")?.role).toBe("DEVOPS");
    expect(state.people.find((p) => p.name === "Priya")?.role).toBe("LEAD BE");

    // Also infers role automatically when speaker_roles is omitted
    const inferredLedger = createSeededInitialLedger();
    const { state: s2 } = ingestExtraction(
      inferredLedger,
      {
        meeting_summary: "New devops member",
        items: [
          {
            local_ref: "NEW-1",
            kind: "promise",
            text: "Deploy Docker pipeline on Kubernetes cluster",
            quote: "Karthik: I will deploy Docker pipeline on Kubernetes cluster tomorrow",
            speaker: "Karthik",
            owner_raw: "Karthik",
            requester_raw: null,
            date_phrase: "tomorrow",
            tense: "future",
            depends_on_quote: null,
            depends_on_ref: null,
            matches_ledger_id: null,
            contradicts_decision_id: null,
            confidence: 0.94,
          },
        ],
      },
      {
        meetingTitle: "Inferred Role Test",
        meetingDateIst: "2026-11-30",
        transcript: "Karthik: I will deploy Docker pipeline on Kubernetes cluster tomorrow",
        demoMode: false,
      }
    );
    expect(s2.people.find((p) => p.name === "Karthik")?.role).toBe("DEVOPS");
  });
});
