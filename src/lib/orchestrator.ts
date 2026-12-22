import {
  addDaysIst,
  diffDaysIst,
  resolveDatePhrase,
} from "@/lib/dateResolver";
import {
  detectAllIndicLanguages,
  detectIndicLanguage,
  formatLocalizedFollowUp,
  type IndicLanguageId,
} from "@/lib/languages";
import type {
  ClarificationItem,
  ClarificationResolutionPayload,
  CriticalPathImpact,
  Decision,
  FollowUpItem,
  GeminiExtraction,
  GuardrailCode,
  LedgerState,
  MeetingRecord,
  ParkedIdea,
  Task,
  TaskActionPayload,
  TaskState,
  UtteranceItem,
} from "@/types/vachan";

const VAGUE_OWNERS = new Set([
  "someone",
  "somebody",
  "anyone",
  "anybody",
  "everyone",
  "team",
  "the team",
  "we",
  "koi",
  "hum",
  "hum log",
  "sab",
  "koni",
  "aamhi",
  "sagle",
  "evaraina",
  "memu",
  "andariki",
  "yaaravadhu",
  "naanga",
  "ellaru",
  "yaaradaru",
  "naavu",
  "keu",
  "aamra",
  "sobai",
  "ame",
  "aarenkilum",
  "njangal",
  "assi",
  "unassigned",
  "tbd",
  "null",
  "none",
]);

const ROLE_TAGS = new Set([
  "be",
  "fe",
  "qa",
  "pm",
  "backend",
  "frontend",
  "design",
  "devops",
  "infra",
  "lead",
  "eng",
  "engineer",
  "manager",
]);

export const DEFAULT_ROSTER = ["Aarav", "Priya", "Rohan", "Meera"];

export function inferRoleFromContext(text: string): string {
  const lower = text.toLowerCase();
  if (/\b(qa|test|regression|load test|smoke|sign-off|bug|verify|audit)\b/.test(lower)) {
    return "QA";
  }
  if (/\b(ui|ux|react|next|css|modal|screen|dashboard|frontend|fe|button|page)\b/.test(lower)) {
    return "FE";
  }
  if (/\b(api|webhook|database|postgres|redis|sql|jwt|auth|oauth|backend|be|migration|server)\b/.test(lower)) {
    return "BE";
  }
  if (/\b(deploy|docker|kubernetes|k8s|ci\/cd|cluster|infra|devops|pipeline|release)\b/.test(lower)) {
    return "DEVOPS";
  }
  if (/\b(design|figma|mockup|prototype|brand|typography)\b/.test(lower)) {
    return "DESIGN";
  }
  if (/\b(analytics|csv|data|ml|model|embeddings|pipeline)\b/.test(lower)) {
    return "DATA";
  }
  if (/\b(sprint|kickoff|roadmap|launch|priority|stakeholder|timeline|pm|product)\b/.test(lower)) {
    return "PM";
  }
  return "TEAM";
}

export function toTitleCase(input: string): string {
  return input
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

export function titleCaseUnique(names: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const name of names) {
    const tc = toTitleCase(name);
    if (!tc) continue;
    const key = tc.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(tc);
    }
  }
  return out;
}

export interface OwnerNormalizationResult {
  owner: string | null;
  isVague: boolean;
  isMulti: boolean;
  candidates: string[];
}

/**
 * Strips parenthetical & trailing role tags, detects vague or multi-person owners.
 */
export function normalizeOwner(raw: string | null): OwnerNormalizationResult {
  if (!raw || !raw.trim()) {
    return { owner: null, isVague: true, isMulti: false, candidates: [] };
  }

  // Strip parenthetical role tags like "Priya (BE)"
  let cleaned = raw.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();

  // Strip trailing comma role tag like "Priya, Backend"
  const commaMatch = /^([^,]+),\s*([^,]+)$/.exec(cleaned);
  if (commaMatch && ROLE_TAGS.has(commaMatch[2].trim().toLowerCase())) {
    cleaned = commaMatch[1].trim();
  }

  // Check multi-person separators across Indian languages: "and", "aur", "ani", "mariyu", "matrum", "mattu", "ar", "ane", "pinne", "te", "&", "/", "+"
  const multiParts = cleaned
    .split(/\s+(?:and|aur|ani|mariyu|matrum|mattu|ar|ane|pinne|te)\s+|\s*[&/+]\s*/i)
    .map((p) => p.trim())
    .filter(Boolean);

  if (multiParts.length > 1) {
    const candidates = titleCaseUnique(
      multiParts.filter((p) => !VAGUE_OWNERS.has(p.toLowerCase()))
    );
    return {
      owner: null,
      isVague: candidates.length === 0,
      isMulti: true,
      candidates,
    };
  }

  const lower = cleaned.toLowerCase();
  if (!cleaned || VAGUE_OWNERS.has(lower)) {
    return { owner: null, isVague: true, isMulti: false, candidates: [] };
  }

  return {
    owner: toTitleCase(cleaned),
    isVague: false,
    isMulti: false,
    candidates: [],
  };
}

export function nextLedgerId(
  counters: Record<string, number>,
  prefix: "T" | "D" | "C" | "P" | "M" | "E" | "A"
): string {
  const next = (counters[prefix] ?? 0) + 1;
  counters[prefix] = next;
  return `${prefix}${next}`;
}

export function createEmptyLedger(): LedgerState {
  return {
    tasks: [],
    decisions: [],
    parkedIdeas: [],
    clarifications: [],
    meetings: [],
    people: [
      { name: "Aarav", role: "PM" },
      { name: "Priya", role: "BE" },
      { name: "Rohan", role: "FE" },
      { name: "Meera", role: "QA" },
    ],
    events: [],
    counters: { T: 0, D: 0, C: 0, P: 0, M: 0, E: 0, A: 0 },
    alerts: [],
  };
}

function cloneLedger(state: LedgerState): LedgerState {
  return JSON.parse(JSON.stringify(state)) as LedgerState;
}

function logEvent(
  ledger: LedgerState,
  timestamp: string,
  type: string,
  actor: string,
  summary: string,
  entityId?: string
): void {
  const parsedTs = Date.parse(timestamp);
  ledger.events.push({
    id: nextLedgerId(ledger.counters, "E"),
    timestamp,
    ts: Number.isNaN(parsedTs) ? Date.now() : parsedTs,
    type,
    taskId: entityId ?? null,
    actor,
    summary,
    entity_id: entityId,
  });
}

/**
 * Cycle-safe DFS check: returns true if `tasks` dependency graph contains a cycle.
 */
export function hasDependencyCycle(tasks: Task[]): boolean {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const color = new Map<string, 0 | 1 | 2>(); // 0=unvisited, 1=visiting, 2=done

  function dfs(id: string): boolean {
    const c = color.get(id) ?? 0;
    if (c === 1) return true;
    if (c === 2) return false;
    color.set(id, 1);
    const task = byId.get(id);
    if (task) {
      for (const parentId of task.depends_on) {
        if (dfs(parentId)) return true;
      }
    }
    color.set(id, 2);
    return false;
  }

  for (const t of tasks) {
    if ((color.get(t.id) ?? 0) === 0 && dfs(t.id)) {
      return true;
    }
  }
  return false;
}

/**
 * Checks if adding `parentId` to `childId.depends_on` creates a cycle.
 */
export function wouldCreateCycle(
  tasks: Task[],
  childId: string,
  parentId: string
): boolean {
  if (childId === parentId) return true;
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const visited = new Set<string>();
  const stack = [parentId];
  while (stack.length > 0) {
    const curr = stack.pop()!;
    if (curr === childId) return true;
    if (visited.has(curr)) continue;
    visited.add(curr);
    const t = byId.get(curr);
    if (t) {
      for (const p of t.depends_on) {
        stack.push(p);
      }
    }
  }
  return false;
}

export function getDirectDownstreamTasks(
  ledger: LedgerState,
  parentId: string
): Task[] {
  return ledger.tasks.filter(
    (t) => t.state !== "Confirmed" && t.depends_on.includes(parentId)
  );
}

export function getDirectDownstreamOwners(
  ledger: LedgerState,
  parentId: string,
  excludeOwner?: string | null
): string[] {
  const downstream = getDirectDownstreamTasks(ledger, parentId);
  const owners = downstream
    .map((t) => t.owner)
    .filter((o): o is string => Boolean(o))
    .filter((o) => !excludeOwner || o.toLowerCase() !== excludeOwner.toLowerCase());
  return titleCaseUnique(owners);
}

export interface IngestOptions {
  meetingTitle: string;
  meetingDateIst: string;
  transcript: string;
  demoMode: boolean;
  nowIso?: string;
  languageHint?: IndicLanguageId;
}

/**
 * Deterministic orchestrator: ingests a validated GeminiExtraction into LedgerState.
 * Pure function — returns a new LedgerState without mutating the input.
 */
export function ingestExtraction(
  prevState: LedgerState,
  extraction: GeminiExtraction,
  options: IngestOptions
): { state: LedgerState; meeting: MeetingRecord } {
  const ledger = cloneLedger(prevState);
  const nowIso = options.nowIso ?? `${options.meetingDateIst}T10:00:00+05:30`;
  const meetingId = nextLedgerId(ledger.counters, "M");
  const detectedLanguages =
    extraction.detected_languages && extraction.detected_languages.length > 0
      ? extraction.detected_languages
      : detectAllIndicLanguages(options.transcript);

  const meeting: MeetingRecord = {
    id: meetingId,
    title: options.meetingTitle,
    date_ist: options.meetingDateIst,
    transcript: options.transcript,
    summary: extraction.meeting_summary,
    ingested_at: nowIso,
    demo_mode: options.demoMode,
    languages: detectedLanguages,
  };
  ledger.meetings.push(meeting);

  // Sync discovered speakers & assigned roles into ledger.people
  if (Array.isArray(extraction.speaker_roles)) {
    for (const sr of extraction.speaker_roles) {
      const cleanName = toTitleCase(sr.name);
      const cleanRole = sr.role.trim().toUpperCase().slice(0, 24) || "TEAM";
      if (!cleanName) continue;
      const existingPerson = ledger.people.find(
        (p) => p.name.toLowerCase() === cleanName.toLowerCase()
      );
      if (existingPerson) {
        existingPerson.role = cleanRole;
        if (sr.responsibility) existingPerson.responsibility = sr.responsibility;
      } else {
        ledger.people.push({
          name: cleanName,
          role: cleanRole,
          responsibility: sr.responsibility ?? undefined,
        });
      }
    }
  }

  // Also infer & assign roles for any speaker/owner discovered in extracted items who isn't yet in roster
  for (const item of extraction.items) {
    const ownerCandidate = item.owner_raw ? normalizeOwner(item.owner_raw).owner : null;
    const speakerCandidate = item.speaker ? normalizeOwner(item.speaker).owner : null;
    for (const personName of [ownerCandidate, speakerCandidate]) {
      if (!personName) continue;
      const exists = ledger.people.find(
        (p) => p.name.toLowerCase() === personName.toLowerCase()
      );
      if (!exists) {
        ledger.people.push({
          name: personName,
          role: inferRoleFromContext(`${item.text} ${item.quote}`),
          responsibility: item.text,
        });
      }
    }
  }

  const existingTaskIds = new Set(ledger.tasks.map((t) => t.id));
  const existingDecisionIds = new Set(ledger.decisions.map((d) => d.id));
  const touchedExistingTaskIds = new Set<string>();
  const refToTaskId = new Map<string, string>();
  const createdTasksForPass2: { task: Task; item: UtteranceItem }[] = [];

  for (const rawItem of extraction.items) {
    if (rawItem.kind === "chatter") {
      continue;
    }

    // Strict ID Validator
    const validatorLogs: string[] = [];
    let matchesLedgerId = rawItem.matches_ledger_id;
    if (matchesLedgerId && !existingTaskIds.has(matchesLedgerId)) {
      validatorLogs.push(
        `Dropped unknown ledger ID '${matchesLedgerId}' from model`
      );
      matchesLedgerId = null;
    }

    let contradictsDecisionId = rawItem.contradicts_decision_id;
    if (contradictsDecisionId && !existingDecisionIds.has(contradictsDecisionId)) {
      validatorLogs.push(
        `Dropped unknown decision ID '${contradictsDecisionId}' from model`
      );
      contradictsDecisionId = null;
    }

    // Decision Reversal Check (never auto-overwrites)
    if (contradictsDecisionId) {
      const targetDecision = ledger.decisions.find(
        (d) => d.id === contradictsDecisionId
      );
      if (targetDecision) {
        const cId = nextLedgerId(ledger.counters, "C");
        const clarification: ClarificationItem = {
          id: cId,
          meeting_id: meetingId,
          kind: "decision_reversal",
          reason: "GUARD_DECISION_REVERSAL",
          message: `Potential reversal of ${targetDecision.id}: "${targetDecision.text}"`,
          task_id: null,
          decision_id: targetDecision.id,
          quote: rawItem.quote,
          speaker: rawItem.speaker,
          resolved: false,
          raw_item: {
            ...rawItem,
            matches_ledger_id: matchesLedgerId,
            contradicts_decision_id: contradictsDecisionId,
          },
        };
        ledger.clarifications.push(clarification);
        ledger.alerts.push({
          id: nextLedgerId(ledger.counters, "A"),
          kind: "contradiction",
          title: `Decision Contradiction (${targetDecision.id})`,
          detail: rawItem.quote,
          decision_id: targetDecision.id,
          clarification_id: cId,
        });
        logEvent(
          ledger,
          nowIso,
          "GUARD_DECISION_REVERSAL",
          rawItem.speaker ?? "System",
          `Flagged contradiction against ${targetDecision.id}`,
          cId
        );
        continue;
      }
    }

    if (rawItem.kind === "parked") {
      const pId = nextLedgerId(ledger.counters, "P");
      const parked: ParkedIdea = {
        id: pId,
        meeting_id: meetingId,
        text: rawItem.text,
        quote: rawItem.quote,
        speaker: rawItem.speaker,
        created_at: nowIso,
      };
      ledger.parkedIdeas.push(parked);
      logEvent(ledger, nowIso, "PARKED_IDEA", rawItem.speaker ?? "System", rawItem.text, pId);
      continue;
    }

    if (rawItem.kind === "decision") {
      const dId = nextLedgerId(ledger.counters, "D");
      const decision: Decision = {
        id: dId,
        meeting_id: meetingId,
        text: rawItem.text,
        quote: rawItem.quote,
        speaker: rawItem.speaker,
        status: "Active",
        confidence: rawItem.confidence,
        created_at: nowIso,
      };
      ledger.decisions.push(decision);
      logEvent(ledger, nowIso, "DECISION_LOCKED", rawItem.speaker ?? "System", rawItem.text, dId);
      continue;
    }

    // Existing ledger task match (cross-meeting drift / update)
    if (matchesLedgerId) {
      const existingTask = ledger.tasks.find((t) => t.id === matchesLedgerId);
      if (existingTask) {
        touchedExistingTaskIds.add(existingTask.id);
        existingTask.meetings_unchanged = 0;
        if (validatorLogs.length > 0) {
          existingTask.validator_logs.push(...validatorLogs);
        }

        if (rawItem.date_phrase) {
          const dateRes = resolveDatePhrase(
            rawItem.date_phrase,
            rawItem.tense,
            options.meetingDateIst
          );
          if (
            !dateRes.needsClarification &&
            dateRes.dateIst &&
            dateRes.dateIst !== existingTask.deadline_ist &&
            existingTask.state !== "Confirmed"
          ) {
            const oldDate = existingTask.deadline_ist;
            existingTask.deadline_ist = dateRes.dateIst;
            existingTask.date_trace = dateRes.trace;
            if (existingTask.original_deadline_ist) {
              existingTask.slip_days = Math.max(
                0,
                diffDaysIst(existingTask.original_deadline_ist, dateRes.dateIst)
              );
            }
            existingTask.state_history.push({
              timestamp: nowIso,
              from: existingTask.state,
              to: existingTask.state,
              actor: rawItem.speaker ?? existingTask.owner ?? "Meeting",
              note: `Deadline updated from ${oldDate} to ${dateRes.dateIst} (${dateRes.trace})`,
            });
            if (existingTask.slip_days > 0) {
              ledger.alerts.push({
                id: nextLedgerId(ledger.counters, "A"),
                kind: "drift",
                title: `Deadline Drift on ${existingTask.id} (+${existingTask.slip_days}d)`,
                detail: `${existingTask.owner ?? "Owner"}: "${existingTask.text}" moved from ${existingTask.original_deadline_ist} to ${dateRes.dateIst}`,
                task_id: existingTask.id,
              });
            }
            logEvent(
              ledger,
              nowIso,
              "TASK_DRIFT",
              rawItem.speaker ?? "System",
              `${existingTask.id} slipped to ${dateRes.dateIst}`,
              existingTask.id
            );
          }
        }
        refToTaskId.set(rawItem.local_ref, existingTask.id);
        continue;
      }
    }

    // New promise / request / orphan
    const ownerRes = normalizeOwner(rawItem.owner_raw);
    const requesterRes = normalizeOwner(rawItem.requester_raw);
    const dateRes = resolveDatePhrase(
      rawItem.date_phrase,
      rawItem.tense,
      options.meetingDateIst
    );

    const guardrails: GuardrailCode[] = [];
    if (ownerRes.isMulti) {
      guardrails.push("GUARD_MULTI_OWNER");
    } else if (ownerRes.isVague || !ownerRes.owner) {
      guardrails.push("GUARD_VAGUE_OWNER");
    }

    const deadlineInPast =
      !dateRes.needsClarification &&
      dateRes.dateIst !== null &&
      diffDaysIst(options.meetingDateIst, dateRes.dateIst) < 0;

    if (dateRes.needsClarification || !dateRes.dateIst || deadlineInPast) {
      guardrails.push("GUARD_MISSING_OR_AMBIGUOUS_DATE");
    }

    if (rawItem.confidence < 0.75) {
      guardrails.push("GUARD_LOW_CONFIDENCE");
    }

    // If any pre-task guardrail fired (or kind === "orphan"), route to Clarification Queue
    if (guardrails.length > 0 || rawItem.kind === "orphan") {
      const primaryReason: GuardrailCode =
        guardrails[0] ?? "GUARD_VAGUE_OWNER";
      const kind =
        primaryReason === "GUARD_MULTI_OWNER" || primaryReason === "GUARD_VAGUE_OWNER"
          ? "owner"
          : primaryReason === "GUARD_MISSING_OR_AMBIGUOUS_DATE"
            ? "date"
            : "low_confidence";

      const cId = nextLedgerId(ledger.counters, "C");
      const rosterNames = titleCaseUnique(ledger.people.map((p) => p.name));
      const clarification: ClarificationItem = {
        id: cId,
        meeting_id: meetingId,
        kind,
        reason: primaryReason,
        message: `${rawItem.text} (${guardrails.join(", ") || "ORPHAN"})`,
        task_id: null,
        decision_id: null,
        quote: rawItem.quote,
        speaker: rawItem.speaker,
        suggested_owners: ownerRes.isMulti
          ? ownerRes.candidates
          : ownerRes.owner
            ? [ownerRes.owner]
            : rosterNames.length > 0
              ? rosterNames
              : DEFAULT_ROSTER,
        suggested_dates: dateRes.suggestedDates,
        resolved: false,
        raw_item: {
          ...rawItem,
          matches_ledger_id: matchesLedgerId,
          contradicts_decision_id: contradictsDecisionId,
        },
      };
      ledger.clarifications.push(clarification);
      logEvent(
        ledger,
        nowIso,
        primaryReason,
        rawItem.speaker ?? "System",
        `Clarification ${cId}: ${rawItem.text}`,
        cId
      );
      continue;
    }

    // Valid new Task -> PendingAccept
    const tId = nextLedgerId(ledger.counters, "T");
    const origin = rawItem.kind === "request" ? "request" : "promise";
    const resolvedRequester =
      origin === "request"
        ? requesterRes.owner ??
          (rawItem.speaker ? normalizeOwner(rawItem.speaker).owner : null)
        : requesterRes.owner;

    const task: Task = {
      id: tId,
      meeting_id: meetingId,
      origin,
      text: rawItem.text,
      quote: rawItem.quote,
      speaker: rawItem.speaker,
      owner: ownerRes.owner,
      requester:
        resolvedRequester &&
        ownerRes.owner &&
        resolvedRequester.toLowerCase() === ownerRes.owner.toLowerCase()
          ? null
          : resolvedRequester,
      state: "PendingAccept",
      accepted: false,
      deadline_ist: dateRes.dateIst,
      original_deadline_ist: dateRes.dateIst,
      proposed_deadline_ist: null,
      counter_waiting_on: null,
      waiting_on: [],
      slip_days: 0,
      meetings_unchanged: 0,
      depends_on: [],
      dependency_edges: [],
      confidence: rawItem.confidence,
      language:
        rawItem.language ??
        detectIndicLanguage(rawItem.quote, options.languageHint),
      guardrails: [],
      date_trace: dateRes.trace,
      validator_logs: validatorLogs,
      state_history: [
        {
          timestamp: nowIso,
          from: null,
          to: "PendingAccept",
          actor: rawItem.speaker ?? ownerRes.owner ?? "System",
          note: `Extracted from ${meetingId}`,
        },
      ],
      raw_item: {
        ...rawItem,
        matches_ledger_id: matchesLedgerId,
        contradicts_decision_id: contradictsDecisionId,
      },
    };

    ledger.tasks.push(task);
    refToTaskId.set(rawItem.local_ref, tId);
    createdTasksForPass2.push({ task, item: rawItem });
    logEvent(
      ledger,
      nowIso,
      "TASK_CREATED",
      ownerRes.owner ?? "System",
      `${tId}: ${task.text} (due ${task.deadline_ist})`,
      tId
    );
  }

  // Pass 2: Wire intra-meeting depends_on_ref + check cycles & impossible plans
  for (const { task, item } of createdTasksForPass2) {
    if (!item.depends_on_ref) continue;
    const parentId =
      refToTaskId.get(item.depends_on_ref) ??
      (existingTaskIds.has(item.depends_on_ref) ? item.depends_on_ref : null);

    if (!parentId) {
      task.validator_logs.push(
        `Ignored unresolved depends_on_ref '${item.depends_on_ref}'`
      );
      continue;
    }

    if (wouldCreateCycle(ledger.tasks, task.id, parentId)) {
      task.guardrails.push("GUARD_DEPENDENCY_CYCLE");
      const cId = nextLedgerId(ledger.counters, "C");
      ledger.clarifications.push({
        id: cId,
        meeting_id: meetingId,
        kind: "cycle",
        reason: "GUARD_DEPENDENCY_CYCLE",
        message: `Dependency cycle detected between ${task.id} and ${parentId}`,
        task_id: task.id,
        decision_id: null,
        quote: task.quote,
        speaker: task.speaker,
        resolved: false,
      });
      continue;
    }

    const confirmed = Boolean(item.depends_on_quote && item.depends_on_quote.trim());
    task.depends_on.push(parentId);
    task.dependency_edges.push({
      parent_id: parentId,
      confirmed,
      quote: item.depends_on_quote,
    });

    const parentTask = ledger.tasks.find((t) => t.id === parentId);
    if (
      parentTask &&
      parentTask.deadline_ist &&
      task.deadline_ist &&
      diffDaysIst(parentTask.deadline_ist, task.deadline_ist) < 0
    ) {
      task.guardrails.push("GUARD_IMPOSSIBLE_PLAN");
      const suggestedFix = addDaysIst(parentTask.deadline_ist, 1);
      const cId = nextLedgerId(ledger.counters, "C");
      ledger.clarifications.push({
        id: cId,
        meeting_id: meetingId,
        kind: "impossible_plan",
        reason: "GUARD_IMPOSSIBLE_PLAN",
        message: `${task.id} (${task.deadline_ist}) is scheduled before upstream ${parentTask.id} (${parentTask.deadline_ist})`,
        task_id: task.id,
        decision_id: null,
        quote: task.quote,
        speaker: task.speaker,
        suggested_fix_date_ist: suggestedFix,
        suggested_dates: [
          {
            label: `Set to ${suggestedFix} (${parentTask.id} + 1d)`,
            dateIst: suggestedFix,
          },
        ],
        resolved: false,
      });
      logEvent(
        ledger,
        nowIso,
        "GUARD_IMPOSSIBLE_PLAN",
        "System",
        `${task.id} (${task.deadline_ist}) < ${parentTask.id} (${parentTask.deadline_ist})`,
        cId
      );
    }
  }

  // Pass 3: Zombie tracking for pre-existing open tasks not touched in this meeting
  for (const t of ledger.tasks) {
    if (
      existingTaskIds.has(t.id) &&
      !touchedExistingTaskIds.has(t.id) &&
      t.state !== "Confirmed"
    ) {
      t.meetings_unchanged += 1;
      if (t.meetings_unchanged >= 2) {
        const alreadyAlerted = ledger.alerts.some(
          (a) => a.kind === "zombie" && a.task_id === t.id
        );
        if (!alreadyAlerted) {
          ledger.alerts.push({
            id: nextLedgerId(ledger.counters, "A"),
            kind: "zombie",
            title: `Zombie Task Alert: ${t.id}`,
            detail: `"${t.text}" (${t.owner ?? "Unassigned"}) unchanged for ${t.meetings_unchanged} meetings`,
            task_id: t.id,
          });
        }
      }
    }
  }

  return { state: ledger, meeting };
}

/**
 * Resolves a ClarificationItem and updates/promotes the underlying Task or Decision.
 */
export function resolveClarification(
  prevState: LedgerState,
  clarificationId: string,
  payload: ClarificationResolutionPayload,
  nowIso: string = new Date().toISOString()
): LedgerState {
  const ledger = cloneLedger(prevState);
  const item = ledger.clarifications.find((c) => c.id === clarificationId);
  if (!item || item.resolved) return ledger;

  if (payload.discard) {
    item.resolved = true;
    item.resolution_note = "Discarded by host";
    logEvent(ledger, nowIso, "CLARIFICATION_DISCARDED", "Host", item.id, item.id);
    return ledger;
  }

  // Decision reversal resolution
  if (item.kind === "decision_reversal" && item.decision_id) {
    const decision = ledger.decisions.find((d) => d.id === item.decision_id);
    if (decision) {
      if (payload.decisionAction === "reopen") {
        decision.status = "Reopened";
        item.resolved = true;
        item.resolution_note = `Reopened ${decision.id}`;
        logEvent(
          ledger,
          nowIso,
          "DECISION_REOPENED",
          "Host",
          `Reopened ${decision.id}`,
          decision.id
        );
      } else {
        item.resolved = true;
        item.resolution_note = `Kept ${decision.id} active`;
        logEvent(
          ledger,
          nowIso,
          "DECISION_KEPT",
          "Host",
          `Kept ${decision.id} active`,
          decision.id
        );
      }
    }
    return ledger;
  }

  // Existing task clarification (impossible_plan, cycle, not_mine, counter_sooner)
  if (item.task_id) {
    const task = ledger.tasks.find((t) => t.id === item.task_id);
    if (task) {
      if (payload.dateIst) {
        task.deadline_ist = payload.dateIst;
        if (!task.original_deadline_ist) {
          task.original_deadline_ist = payload.dateIst;
        }
        task.slip_days = task.original_deadline_ist
          ? Math.max(0, diffDaysIst(task.original_deadline_ist, payload.dateIst))
          : 0;
        task.date_trace = `Resolved via clarification ${item.id} -> ${payload.dateIst}`;
        task.guardrails = task.guardrails.filter(
          (g) => g !== "GUARD_IMPOSSIBLE_PLAN" && g !== "GUARD_MISSING_OR_AMBIGUOUS_DATE"
        );
      }
      if (payload.owner) {
        const norm = normalizeOwner(payload.owner);
        task.owner = norm.owner ?? toTitleCase(payload.owner);
        task.guardrails = task.guardrails.filter(
          (g) => g !== "GUARD_VAGUE_OWNER" && g !== "GUARD_MULTI_OWNER"
        );
      }
      if (payload.removeDependencyParentId) {
        task.depends_on = task.depends_on.filter(
          (p) => p !== payload.removeDependencyParentId
        );
        task.dependency_edges = task.dependency_edges.filter(
          (e) => e.parent_id !== payload.removeDependencyParentId
        );
        task.guardrails = task.guardrails.filter(
          (g) => g !== "GUARD_DEPENDENCY_CYCLE"
        );
      }
      task.state_history.push({
        timestamp: nowIso,
        from: task.state,
        to: task.state,
        actor: "Host",
        note: `Clarification ${item.id} resolved`,
      });
    }
    item.resolved = true;
    item.resolution_note = "Resolved on task";
    return ledger;
  }

  // Orphan / pre-task clarification -> promote to Task once owner & date are present
  if (item.raw_item) {
    const ownerRes = payload.owner
      ? normalizeOwner(payload.owner)
      : normalizeOwner(item.raw_item.owner_raw);

    const meeting = ledger.meetings.find((m) => m.id === item.meeting_id);
    const meetingDateIst = meeting?.date_ist ?? nowIso.slice(0, 10);

    let resolvedDate = payload.dateIst ?? null;
    let dateTrace = resolvedDate ? `Clarified -> ${resolvedDate} IST` : "";
    if (!resolvedDate && item.raw_item.date_phrase) {
      const dr = resolveDatePhrase(
        item.raw_item.date_phrase,
        item.raw_item.tense,
        meetingDateIst
      );
      if (!dr.needsClarification && dr.dateIst) {
        resolvedDate = dr.dateIst;
        dateTrace = dr.trace;
      }
    }

    // Update raw_item in place if still missing one field
    if (payload.owner) {
      item.raw_item.owner_raw = payload.owner;
    }
    if (resolvedDate) {
      item.raw_item.date_phrase = resolvedDate;
    }

    const canPromote =
      Boolean(ownerRes.owner) &&
      !ownerRes.isVague &&
      !ownerRes.isMulti &&
      Boolean(resolvedDate) &&
      (item.kind !== "low_confidence" || payload.acceptLowConfidence === true);

    if (canPromote && ownerRes.owner && resolvedDate) {
      const tId = nextLedgerId(ledger.counters, "T");
      const newTask: Task = {
        id: tId,
        meeting_id: item.meeting_id,
        origin: item.raw_item.kind === "request" ? "request" : "promise",
        text: item.raw_item.text,
        quote: item.raw_item.quote,
        speaker: item.raw_item.speaker,
        owner: ownerRes.owner,
        requester: normalizeOwner(item.raw_item.requester_raw).owner,
        state: "PendingAccept",
        accepted: false,
        deadline_ist: resolvedDate,
        original_deadline_ist: resolvedDate,
        proposed_deadline_ist: null,
        counter_waiting_on: null,
        waiting_on: [],
        slip_days: 0,
        meetings_unchanged: 0,
        depends_on: [],
        dependency_edges: [],
        confidence: item.raw_item.confidence,
        language:
          item.raw_item.language ?? detectIndicLanguage(item.raw_item.quote),
        guardrails: [],
        date_trace: dateTrace,
        validator_logs: [],
        state_history: [
          {
            timestamp: nowIso,
            from: null,
            to: "PendingAccept",
            actor: "Host",
            note: `Promoted from clarification ${item.id}`,
          },
        ],
        raw_item: item.raw_item,
      };
      ledger.tasks.push(newTask);
      item.task_id = tId;
      item.resolved = true;
      item.resolution_note = `Promoted to ${tId} (${ownerRes.owner}, ${resolvedDate})`;
      logEvent(
        ledger,
        nowIso,
        "CLARIFICATION_PROMOTED",
        "Host",
        `Promoted ${item.id} -> ${tId}`,
        tId
      );
    }
  }

  return ledger;
}

/**
 * Satisfaction Loop State Machine.
 * `Confirmed` is terminal: all further state transitions are strict no-ops.
 */
export function applyTaskAction(
  prevState: LedgerState,
  taskId: string,
  payload: TaskActionPayload,
  nowIso: string = new Date().toISOString()
): LedgerState {
  const ledger = cloneLedger(prevState);
  const task = ledger.tasks.find((t) => t.id === taskId);
  if (!task) return ledger;

  if (payload.action === "confirm_edge" && payload.parentId) {
    const edge = task.dependency_edges.find(
      (e) => e.parent_id === payload.parentId
    );
    if (edge) {
      edge.confirmed = true;
      logEvent(
        ledger,
        nowIso,
        "EDGE_CONFIRMED",
        payload.actor ?? "Host",
        `Confirmed dependency ${payload.parentId} -> ${task.id}`,
        task.id
      );
    }
    return ledger;
  }

  // Confirmed is terminal — strict no-op for all state transitions
  if (task.state === "Confirmed") {
    return ledger;
  }

  const actor = payload.actor ?? task.owner ?? "Host";
  const prev = task.state;

  const computeCounterRecipient = (): string => {
    if (task.requester && task.requester !== task.owner) {
      return task.requester;
    }
    const downstreamOwners = getDirectDownstreamOwners(
      ledger,
      task.id,
      task.owner
    );
    if (downstreamOwners.length > 0) {
      return downstreamOwners[0];
    }
    return "Aarav";
  };

  const transition = (to: TaskState, note?: string, overrideActor?: string) => {
    task.state = to;
    task.state_history.push({
      timestamp: nowIso,
      from: prev,
      to,
      actor: overrideActor ?? actor,
      note,
      reason: payload.reason,
    });
  };

  switch (payload.action) {
    case "accept": {
      if (prev !== "PendingAccept") return ledger;
      task.accepted = true;
      transition("Promised", "Promise accepted");
      break;
    }

    case "not_mine": {
      if (prev !== "PendingAccept") return ledger;
      const oldOwner = task.owner;
      task.owner = null;
      const cId = nextLedgerId(ledger.counters, "C");
      ledger.clarifications.push({
        id: cId,
        meeting_id: task.meeting_id,
        kind: "not_mine",
        reason: "NOT_MINE",
        message: `${oldOwner ?? "Owner"} flagged ${task.id} as "Not mine": "${task.text}"`,
        task_id: task.id,
        decision_id: null,
        quote: task.quote,
        speaker: task.speaker,
        suggested_owners: DEFAULT_ROSTER.filter((n) => n !== oldOwner),
        resolved: false,
      });
      task.state_history.push({
        timestamp: nowIso,
        from: prev,
        to: prev,
        actor,
        note: `Flagged "Not mine" -> Clarification ${cId}`,
      });
      break;
    }

    case "counter_24h": {
      if (
        prev !== "PendingAccept" &&
        prev !== "Promised" &&
        prev !== "Blocked"
      ) {
        return ledger;
      }
      if (!task.deadline_ist) return ledger;
      task.proposed_deadline_ist = addDaysIst(task.deadline_ist, 1);
      task.counter_waiting_on = computeCounterRecipient();
      transition(
        "Countered",
        `Proposed +24h to ${task.proposed_deadline_ist} (waiting on ${task.counter_waiting_on})`
      );
      break;
    }

    case "counter_ok": {
      if (prev !== "Countered" || !task.proposed_deadline_ist) return ledger;
      task.deadline_ist = task.proposed_deadline_ist;
      task.proposed_deadline_ist = null;
      task.counter_waiting_on = null;
      task.accepted = true;
      if (task.original_deadline_ist) {
        task.slip_days = Math.max(
          0,
          diffDaysIst(task.original_deadline_ist, task.deadline_ist)
        );
      }
      transition("Promised", `Counter accepted -> ${task.deadline_ist}`);
      break;
    }

    case "counter_sooner": {
      if (prev !== "Countered") return ledger;
      const cId = nextLedgerId(ledger.counters, "C");
      ledger.clarifications.push({
        id: cId,
        meeting_id: task.meeting_id,
        kind: "counter_sooner",
        reason: "COUNTER_NEED_SOONER",
        message: `${actor} needs ${task.id} sooner than ${task.proposed_deadline_ist}`,
        task_id: task.id,
        decision_id: null,
        quote: task.quote,
        speaker: task.speaker,
        resolved: false,
      });
      task.proposed_deadline_ist = null;
      task.counter_waiting_on = null;
      transition("Promised", `Counter rejected (need it sooner -> ${cId})`);
      break;
    }

    case "block": {
      if (prev !== "PendingAccept" && prev !== "Promised") return ledger;
      transition("Blocked", payload.note ?? "Marked blocked");
      break;
    }

    case "unblock": {
      if (prev !== "Blocked") return ledger;
      transition("Promised", payload.note ?? "Unblocked & resumed");
      break;
    }

    case "declare_done": {
      if (prev !== "Promised" && prev !== "Blocked") return ledger;
      // Exact Confirmer Precedence Rule:
      // 1. Distinct requester wins
      if (task.requester && task.requester !== task.owner) {
        task.waiting_on = [task.requester];
        transition(
          "DeclaredDone",
          `Declared done; waiting on requester ${task.requester}`
        );
        break;
      }
      // 2. Else open direct downstream owner(s)
      const downstreamOwners = getDirectDownstreamOwners(
        ledger,
        task.id,
        task.owner
      );
      if (downstreamOwners.length > 0) {
        task.waiting_on = downstreamOwners;
        transition(
          "DeclaredDone",
          `Declared done; waiting on downstream ${downstreamOwners.join(", ")}`
        );
        break;
      }
      // 3. Else leaf/solo task -> directly Confirmed
      task.waiting_on = [];
      transition(
        "Confirmed",
        "Auto-confirmed: no distinct requester or downstream dependent"
      );
      break;
    }

    case "confirm_unblocked": {
      if (prev !== "DeclaredDone") return ledger;
      task.waiting_on = [];
      transition("Confirmed", `Confirmed unblocked by ${actor}`);
      break;
    }

    case "confirm_on_behalf": {
      if (prev !== "DeclaredDone") return ledger;
      task.waiting_on = [];
      transition("Confirmed", "Host override confirmation", "Host (Override)");
      break;
    }

    case "reopen": {
      if (prev !== "DeclaredDone") return ledger;
      const reason = payload.reason ?? "bug";
      task.waiting_on = [];
      transition("Promised", `Reopened(${reason})`);
      break;
    }
  }

  logEvent(
    ledger,
    nowIso,
    `TASK_${payload.action.toUpperCase()}`,
    task.state_history[task.state_history.length - 1]?.actor ?? actor,
    `${task.id}: ${prev} -> ${task.state}`,
    task.id
  );

  return ledger;
}

/**
 * Critical Path & Launch Impact Calculator.
 */
export function computeCriticalPathImpact(
  ledger: LedgerState,
  simulatedNowIso?: string
): CriticalPathImpact {
  const datedTasks = ledger.tasks.filter((t) => Boolean(t.original_deadline_ist));
  if (datedTasks.length === 0) {
    return {
      baselineLaunchDateIst: null,
      projectedLaunchDateIst: null,
      launchImpactDays: 0,
      impactedTaskIds: [],
      criticalPathIds: [],
    };
  }

  const safeDiff = (fromIst: string, toIst: string): number => {
    try {
      return diffDaysIst(fromIst, toIst);
    } catch {
      return 0;
    }
  };

  let baselineLaunchDateIst = datedTasks[0].original_deadline_ist!;
  for (const t of datedTasks) {
    if (safeDiff(baselineLaunchDateIst, t.original_deadline_ist!) > 0) {
      baselineLaunchDateIst = t.original_deadline_ist!;
    }
  }

  const byId = new Map(ledger.tasks.map((t) => [t.id, t]));
  const effectiveCache = new Map<string, string | null>();
  const visiting = new Set<string>();

  const simNowMs = simulatedNowIso ? Date.parse(simulatedNowIso) : NaN;
  const simDateIst =
    simulatedNowIso && !Number.isNaN(simNowMs)
      ? simulatedNowIso.slice(0, 10)
      : null;

  const getOwnEffectiveDate = (t: Task): string | null => {
    let base: string | null;
    if (t.state === "Countered" && t.proposed_deadline_ist) {
      base = t.proposed_deadline_ist;
    } else {
      base = t.deadline_ist ?? t.original_deadline_ist;
    }

    if (
      base &&
      simDateIst &&
      !Number.isNaN(simNowMs) &&
      t.state !== "Confirmed"
    ) {
      const deadlineMs = Date.parse(`${base}T18:00:00+05:30`);
      if (!Number.isNaN(deadlineMs) && deadlineMs < simNowMs) {
        const projectedMin = addDaysIst(simDateIst, 1);
        if (safeDiff(base, projectedMin) > 0) {
          return projectedMin;
        }
      }
    }
    return base;
  };

  const computeEffectiveFinish = (id: string): string | null => {
    if (effectiveCache.has(id)) return effectiveCache.get(id)!;
    if (visiting.has(id)) return byId.get(id)?.deadline_ist ?? null;
    visiting.add(id);

    const task = byId.get(id);
    if (!task) {
      visiting.delete(id);
      return null;
    }

    let best = getOwnEffectiveDate(task);
    if (task.state !== "Confirmed") {
      for (const parentId of task.depends_on) {
        const parent = byId.get(parentId);
        if (!parent || parent.state === "Confirmed") continue;
        const parentFinish = computeEffectiveFinish(parentId);
        if (!parentFinish) continue;

        const originalGapDays =
          parent.original_deadline_ist && task.original_deadline_ist
            ? Math.max(
                1,
                safeDiff(parent.original_deadline_ist, task.original_deadline_ist)
              )
            : 1;

        const propagated = addDaysIst(parentFinish, originalGapDays);
        if (!best || safeDiff(best, propagated) > 0) {
          best = propagated;
        }
      }
    }

    visiting.delete(id);
    effectiveCache.set(id, best);
    return best;
  };

  let projectedLaunchDateIst = baselineLaunchDateIst;
  const impactedTaskIds: string[] = [];

  for (const t of ledger.tasks) {
    const eff = computeEffectiveFinish(t.id);
    if (!eff) continue;
    if (safeDiff(projectedLaunchDateIst, eff) > 0) {
      projectedLaunchDateIst = eff;
    }
    if (
      t.state !== "Confirmed" &&
      t.original_deadline_ist &&
      safeDiff(t.original_deadline_ist, eff) > 0
    ) {
      impactedTaskIds.push(t.id);
    }
  }

  const launchImpactDays = Math.max(
    0,
    safeDiff(baselineLaunchDateIst, projectedLaunchDateIst)
  );

  // Critical path IDs: tasks whose effective finish equals projectedLaunchDateIst or their ancestors
  const criticalSet = new Set<string>();
  const markCritical = (id: string) => {
    if (criticalSet.has(id)) return;
    criticalSet.add(id);
    const t = byId.get(id);
    if (!t) return;
    for (const pId of t.depends_on) {
      markCritical(pId);
    }
  };
  for (const t of ledger.tasks) {
    const eff = computeEffectiveFinish(t.id);
    if (eff && eff === projectedLaunchDateIst) {
      markCritical(t.id);
    }
  }

  return {
    baselineLaunchDateIst,
    projectedLaunchDateIst,
    launchImpactDays,
    impactedTaskIds,
    criticalPathIds: Array.from(criticalSet),
  };
}

/**
 * Pure Follow-Up Engine (`evaluateFollowUps`).
 * Base clock: 10:00+05:30 on latestMeetingDateIst; deadlines: 18:00+05:30 on deadline_ist.
 * Stage 3 (Dependency Protection): downstream owners ONLY — never a manager.
 */
export function evaluateFollowUps(
  ledger: LedgerState,
  nowIstIso: string
): FollowUpItem[] {
  const nowMs = Date.parse(nowIstIso);
  if (Number.isNaN(nowMs)) return [];

  const items: FollowUpItem[] = [];

  for (const task of ledger.tasks) {
    if (task.state === "Confirmed" || !task.deadline_ist || !task.owner) {
      continue;
    }

    const deadlineMs = Date.parse(`${task.deadline_ist}T18:00:00+05:30`);
    if (Number.isNaN(deadlineMs)) continue;

    const hoursToDeadline = (deadlineMs - nowMs) / 3_600_000;
    const downstreamTasks = getDirectDownstreamTasks(ledger, task.id);
    const hasScheduleInversion = downstreamTasks.some(
      (d) =>
        d.deadline_ist !== null &&
        diffDaysIst(task.deadline_ist!, d.deadline_ist) < 0
    );

    // Stage 3: Dependency Protection (downstream owners ONLY — never a manager)
    if (
      task.state === "Blocked" ||
      hoursToDeadline < -24 ||
      hasScheduleInversion
    ) {
      const downstreamOwners = getDirectDownstreamOwners(
        ledger,
        task.id,
        task.owner
      );
      const reason =
        task.state === "Blocked"
          ? "Upstream task is Blocked"
          : hasScheduleInversion
            ? "Schedule inversion with downstream task"
            : "Overdue by more than 24h";

      for (const recipient of downstreamOwners) {
        items.push({
          id: `FU-${task.id}-S3-${recipient}`,
          task_id: task.id,
          stage: 3,
          stage_label: "Dependency Protection",
          recipient,
          recipient_role: "downstream_owner",
          message: formatLocalizedFollowUp({
            stage: 3,
            recipient,
            taskId: task.id,
            taskText: task.text,
            deadlineIst: task.deadline_ist,
            hoursToDeadline,
            upstreamOwner: task.owner,
            reason,
            language: task.language,
          }),
          hours_to_deadline: Math.round(hoursToDeadline),
          reason,
        });
      }
    }

    // Stage 2: Support Check (-24 <= hoursToDeadline <= 0)
    if (hoursToDeadline >= -24 && hoursToDeadline <= 0) {
      items.push({
        id: `FU-${task.id}-S2-${task.owner}`,
        task_id: task.id,
        stage: 2,
        stage_label: "Support Check",
        recipient: task.owner,
        recipient_role: "owner",
        message: formatLocalizedFollowUp({
          stage: 2,
          recipient: task.owner,
          taskId: task.id,
          taskText: task.text,
          deadlineIst: task.deadline_ist,
          hoursToDeadline,
          language: task.language,
        }),
        hours_to_deadline: Math.round(hoursToDeadline),
        reason: "Deadline reached or within 24h overdue window",
      });
    }

    // Stage 1: Friendly Nudge (0 < hoursToDeadline <= 24)
    if (hoursToDeadline > 0 && hoursToDeadline <= 24) {
      items.push({
        id: `FU-${task.id}-S1-${task.owner}`,
        task_id: task.id,
        stage: 1,
        stage_label: "Friendly Nudge",
        recipient: task.owner,
        recipient_role: "owner",
        message: formatLocalizedFollowUp({
          stage: 1,
          recipient: task.owner,
          taskId: task.id,
          taskText: task.text,
          deadlineIst: task.deadline_ist,
          hoursToDeadline,
          language: task.language,
        }),
        hours_to_deadline: Math.round(hoursToDeadline),
        reason: "Within 24h before deadline",
      });
    }
  }

  // Sort Stage 3 -> Stage 2 -> Stage 1
  return items.sort((a, b) => b.stage - a.stage);
}

/**
 * Cycle-safe DFS layout for React Flow Blast-Radius Graph:
 * x = depth * 320 + 40, y = row * 160 + 40.
 */
export function computeGraphLayout(
  tasks: Task[]
): Record<string, { x: number; y: number }> {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const depthMap = new Map<string, number>();
  const visiting = new Set<string>();

  const getDepth = (id: string): number => {
    if (depthMap.has(id)) return depthMap.get(id)!;
    if (visiting.has(id)) return 0; // cycle guard
    visiting.add(id);

    const task = byId.get(id);
    let maxParentDepth = -1;
    if (task) {
      for (const pId of task.depends_on) {
        if (byId.has(pId)) {
          maxParentDepth = Math.max(maxParentDepth, getDepth(pId));
        }
      }
    }

    visiting.delete(id);
    const depth = maxParentDepth + 1;
    depthMap.set(id, depth);
    return depth;
  };

  for (const t of tasks) {
    getDepth(t.id);
  }

  const rowByDepth = new Map<number, number>();
  const positions: Record<string, { x: number; y: number }> = {};

  for (const t of tasks) {
    const depth = depthMap.get(t.id) ?? 0;
    const row = rowByDepth.get(depth) ?? 0;
    rowByDepth.set(depth, row + 1);
    positions[t.id] = {
      x: depth * 320 + 40,
      y: row * 160 + 40,
    };
  }

  return positions;
}
