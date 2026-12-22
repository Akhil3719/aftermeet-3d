import { z } from "zod";

export const UtteranceKindEnum = z.enum([
  "promise",
  "request",
  "decision",
  "orphan",
  "parked",
  "chatter",
]);
export type UtteranceKind = z.infer<typeof UtteranceKindEnum>;

export const TenseEnum = z.enum(["future", "past", "none"]);
export type Tense = z.infer<typeof TenseEnum>;

export const UtteranceItemSchema = z.object({
  local_ref: z.string().min(1),
  kind: UtteranceKindEnum,
  text: z.string().min(1),
  quote: z.string().min(1),
  speaker: z.string().nullable(),
  owner_raw: z.string().nullable(),
  requester_raw: z.string().nullable(),
  date_phrase: z.string().nullable(),
  tense: TenseEnum,
  depends_on_quote: z.string().nullable(),
  depends_on_ref: z.string().nullable(),
  matches_ledger_id: z.string().nullable(),
  contradicts_decision_id: z.string().nullable(),
  confidence: z.number().min(0).max(1),
  language: z.string().nullable().optional(),
});
export type UtteranceItem = z.infer<typeof UtteranceItemSchema>;

export const SpeakerRoleSchema = z.object({
  name: z.string().min(1),
  role: z.string().min(1),
  responsibility: z.string().nullable().optional(),
});

export const GeminiExtractionSchema = z.object({
  meeting_summary: z.string(),
  full_transcript: z.string().nullable().optional(),
  detected_languages: z.array(z.string()).optional(),
  speaker_roles: z.array(SpeakerRoleSchema).optional(),
  items: z.array(UtteranceItemSchema),
});
export type GeminiExtraction = z.infer<typeof GeminiExtractionSchema>;

/**
 * OpenAPI-subset schema passed to Gemini `generationConfig.responseSchema`.
 * Strictly mirrors `GeminiExtractionSchema`.
 */
export const GEMINI_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    meeting_summary: { type: "STRING" },
    full_transcript: { type: "STRING", nullable: true },
    speaker_roles: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          name: { type: "STRING" },
          role: { type: "STRING" },
          responsibility: { type: "STRING", nullable: true },
        },
        required: ["name", "role"],
      },
    },
    items: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          local_ref: { type: "STRING" },
          kind: {
            type: "STRING",
            enum: ["promise", "request", "decision", "orphan", "parked", "chatter"],
          },
          text: { type: "STRING" },
          quote: { type: "STRING" },
          speaker: { type: "STRING", nullable: true },
          owner_raw: { type: "STRING", nullable: true },
          requester_raw: { type: "STRING", nullable: true },
          date_phrase: { type: "STRING", nullable: true },
          tense: {
            type: "STRING",
            enum: ["future", "past", "none"],
          },
          depends_on_quote: { type: "STRING", nullable: true },
          depends_on_ref: { type: "STRING", nullable: true },
          matches_ledger_id: { type: "STRING", nullable: true },
          contradicts_decision_id: { type: "STRING", nullable: true },
          confidence: { type: "NUMBER" },
          language: { type: "STRING", nullable: true },
        },
        required: [
          "local_ref",
          "kind",
          "text",
          "quote",
          "speaker",
          "owner_raw",
          "requester_raw",
          "date_phrase",
          "tense",
          "depends_on_quote",
          "depends_on_ref",
          "matches_ledger_id",
          "contradicts_decision_id",
          "confidence",
        ],
      },
    },
  },
  required: ["meeting_summary", "items"],
} as const;

export type TaskState =
  | "PendingAccept"
  | "Promised"
  | "Countered"
  | "Blocked"
  | "DeclaredDone"
  | "Confirmed";

export type TaskOrigin = "promise" | "request";

export type ReopenReasonCode = "creds" | "bug" | "scope";

export type GuardrailCode =
  | "GUARD_VAGUE_OWNER"
  | "GUARD_MULTI_OWNER"
  | "GUARD_MISSING_OR_AMBIGUOUS_DATE"
  | "GUARD_LOW_CONFIDENCE"
  | "GUARD_IMPOSSIBLE_PLAN"
  | "GUARD_DEPENDENCY_CYCLE"
  | "GUARD_DECISION_REVERSAL";

export interface StateHistoryEntry {
  timestamp: string;
  from: TaskState | null;
  to: TaskState;
  actor: string;
  note?: string;
  reason?: ReopenReasonCode;
}

export interface DependencyEdge {
  parent_id: string;
  confirmed: boolean;
  quote: string | null;
}

export interface Task {
  id: string;
  meeting_id: string;
  origin: TaskOrigin;
  text: string;
  quote: string;
  speaker: string | null;
  owner: string | null;
  requester: string | null;
  state: TaskState;
  accepted: boolean;
  deadline_ist: string | null;
  original_deadline_ist: string | null;
  proposed_deadline_ist: string | null;
  counter_waiting_on: string | null;
  waiting_on: string[];
  slip_days: number;
  meetings_unchanged: number;
  depends_on: string[];
  dependency_edges: DependencyEdge[];
  confidence: number;
  language?: string;
  guardrails: GuardrailCode[];
  date_trace: string;
  validator_logs: string[];
  state_history: StateHistoryEntry[];
  stage_sent?: number[];
  raw_item?: UtteranceItem;
}

export interface Decision {
  id: string;
  meeting_id: string;
  text: string;
  quote: string;
  speaker: string | null;
  status: "Active" | "Reopened";
  confidence: number;
  created_at: string;
}

export interface ParkedIdea {
  id: string;
  meeting_id: string;
  text: string;
  quote: string;
  speaker: string | null;
  created_at: string;
}

export type ClarificationKind =
  | "owner"
  | "date"
  | "impossible_plan"
  | "decision_reversal"
  | "low_confidence"
  | "cycle"
  | "not_mine"
  | "counter_sooner";

export interface ClarificationItem {
  id: string;
  meeting_id: string;
  kind: ClarificationKind;
  reason: GuardrailCode | "NOT_MINE" | "COUNTER_NEED_SOONER";
  message: string;
  task_id: string | null;
  decision_id: string | null;
  quote: string;
  speaker: string | null;
  suggested_owners?: string[];
  suggested_dates?: { label: string; dateIst: string }[];
  suggested_fix_date_ist?: string | null;
  resolved: boolean;
  resolution_note?: string;
  raw_item?: UtteranceItem;
}

export interface MeetingRecord {
  id: string;
  title: string;
  date_ist: string;
  transcript: string;
  summary: string;
  ingested_at: string;
  demo_mode: boolean;
  languages?: string[];
}

export interface Person {
  name: string;
  role: string;
  responsibility?: string;
  chat_id?: string | number | null;
  username?: string | null;
}

export interface EventLogEntry {
  id: string;
  timestamp: string;
  ts?: number;
  type: string;
  taskId?: string | null;
  actor: string;
  summary: string;
  entity_id?: string;
}

export interface CrossMeetingAlert {
  id: string;
  kind: "drift" | "contradiction" | "zombie";
  title: string;
  detail: string;
  task_id?: string;
  decision_id?: string;
  clarification_id?: string;
}

export interface LedgerState {
  tasks: Task[];
  decisions: Decision[];
  parkedIdeas: ParkedIdea[];
  clarifications: ClarificationItem[];
  meetings: MeetingRecord[];
  people: Person[];
  events: EventLogEntry[];
  counters: Record<string, number>;
  alerts: CrossMeetingAlert[];
}

export interface CriticalPathImpact {
  baselineLaunchDateIst: string | null;
  projectedLaunchDateIst: string | null;
  launchImpactDays: number;
  impactedTaskIds: string[];
  criticalPathIds: string[];
}

export interface FollowUpItem {
  id: string;
  task_id: string;
  stage: 1 | 2 | 3;
  stage_label: "Friendly Nudge" | "Support Check" | "Dependency Protection";
  recipient: string;
  recipient_role: "owner" | "downstream_owner";
  message: string;
  hours_to_deadline: number;
  reason: string;
}

export type TaskActionType =
  | "accept"
  | "not_mine"
  | "counter_24h"
  | "counter_ok"
  | "counter_sooner"
  | "block"
  | "unblock"
  | "declare_done"
  | "confirm_unblocked"
  | "confirm_on_behalf"
  | "reopen"
  | "confirm_edge";

export interface TaskActionPayload {
  action: TaskActionType;
  actor?: string;
  reason?: ReopenReasonCode;
  note?: string;
  parentId?: string;
}

export interface ClarificationResolutionPayload {
  owner?: string;
  dateIst?: string;
  decisionAction?: "reopen" | "keep";
  acceptLowConfidence?: boolean;
  discard?: boolean;
  removeDependencyParentId?: string;
}
