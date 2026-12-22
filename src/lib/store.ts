import crypto from "crypto";
import fs from "fs";
import path from "path";
import type { Firestore } from "firebase-admin/firestore";
import { createSeededInitialLedger } from "@/data/seededMeetings";
import { getFirebaseFirestore, isFirebaseConfigured } from "@/lib/firebase";
import { nextLedgerId } from "@/lib/orchestrator";
import type {
  ClarificationItem,
  Decision,
  EventLogEntry,
  LedgerState,
  MeetingRecord,
  Person,
  Task,
} from "@/types/vachan";

export type StorageMode = "firestore" | "disk" | "memory";

export interface ContactSubmission {
  id: string;
  name: string;
  email: string;
  company: string;
  phone_whatsapp: string;
  message: string;
  source_language: string;
  status: "new" | "reviewed" | "replied";
  created_at: string;
}

export interface WhatsAppReviewItem {
  id: string;
  task_id: string;
  recipient: string;
  phone_e164: string;
  language: string;
  stage: 1 | 2 | 3;
  message: string;
  status: "pending_review" | "approved" | "sent";
  reviewed_by: string;
  created_at: string;
}

export interface AuditLogRecord {
  id: string;
  actor: string;
  action: string;
  resource: string;
  ip_hash: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface LocalUserRecord {
  id: string;
  email: string;
  fullName: string;
  role: "admin" | "member" | "viewer";
  passwordHash: string;
  createdAt: string;
}

export interface LedgerStore {
  getState(): Promise<LedgerState>;
  setState(state: LedgerState): Promise<void>;
  getTask(id: string): Promise<Task | null>;
  saveTask(task: Task): Promise<void>;
  updateTaskFields(id: string, patch: Partial<Task>): Promise<Task | null>;
  listTasks(): Promise<Task[]>;
  getDecision(id: string): Promise<Decision | null>;
  saveDecision(decision: Decision): Promise<void>;
  listDecisions(): Promise<Decision[]>;
  getClarification(id: string): Promise<ClarificationItem | null>;
  saveClarification(item: ClarificationItem): Promise<void>;
  listClarifications(): Promise<ClarificationItem[]>;
  saveMeeting(meeting: MeetingRecord): Promise<void>;
  listMeetings(): Promise<MeetingRecord[]>;
  getPeople(): Promise<Person[]>;
  savePerson(person: Person): Promise<void>;
  appendEvent(event: EventLogEntry): Promise<void>;
  listEvents(): Promise<EventLogEntry[]>;
  nextId(prefix: "T" | "D" | "C" | "P" | "M" | "E" | "A"): Promise<string>;
  resetAll(): Promise<LedgerState>;
  saveContactSubmission(
    entry: Omit<ContactSubmission, "id" | "status" | "created_at">
  ): Promise<ContactSubmission>;
  listContactSubmissions(): Promise<ContactSubmission[]>;
  saveWhatsAppReview(
    entry: Omit<WhatsAppReviewItem, "id" | "created_at">
  ): Promise<WhatsAppReviewItem>;
  listWhatsAppReviews(): Promise<WhatsAppReviewItem[]>;
  appendAuditLog(
    entry: Omit<AuditLogRecord, "id" | "created_at">
  ): Promise<void>;
  listAuditLogs(): Promise<AuditLogRecord[]>;
  findLocalUserByEmail(email: string): Promise<LocalUserRecord | null>;
  countLocalUsers(): Promise<number>;
  createLocalUser(
    user: Omit<LocalUserRecord, "id" | "createdAt">
  ): Promise<LocalUserRecord>;
}

const DEFAULT_LEDGER_SLUG = "default";

export function isPersistentStoreConfigured(): boolean {
  return isFirebaseConfigured();
}

export function isServerlessWithoutPersistence(): boolean {
  const isServerless =
    process.env.VERCEL === "1" ||
    process.env.NETLIFY === "true" ||
    Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME);
  return isServerless && !isPersistentStoreConfigured();
}

export function getStorageMode(): StorageMode {
  if (isPersistentStoreConfigured()) return "firestore";
  if (shouldPersistToDisk()) return "disk";
  return "memory";
}

interface DiskBundle {
  ledger: LedgerState;
  contacts: ContactSubmission[];
  whatsappReviews: WhatsAppReviewItem[];
  auditLogs: AuditLogRecord[];
  localUsers: LocalUserRecord[];
}

const DEV_STATE_FILE = path.join(process.cwd(), ".aftermeet-dev-state.json");

function shouldPersistToDisk(): boolean {
  return (
    process.env.VERCEL !== "1" &&
    process.env.NETLIFY !== "true" &&
    !process.env.AWS_LAMBDA_FUNCTION_NAME &&
    process.env.NODE_ENV !== "test"
  );
}

function loadInitialBundle(): DiskBundle {
  if (shouldPersistToDisk()) {
    try {
      if (fs.existsSync(DEV_STATE_FILE)) {
        const raw = fs.readFileSync(DEV_STATE_FILE, "utf-8");
        const parsed = JSON.parse(raw) as Partial<DiskBundle> & Partial<LedgerState>;
        if (parsed && parsed.ledger && Array.isArray(parsed.ledger.tasks)) {
          return {
            ledger: parsed.ledger,
            contacts: Array.isArray(parsed.contacts) ? parsed.contacts : [],
            whatsappReviews: Array.isArray(parsed.whatsappReviews)
              ? parsed.whatsappReviews
              : [],
            auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
            localUsers: Array.isArray(parsed.localUsers)
              ? parsed.localUsers
              : [],
          };
        }
        if (parsed && Array.isArray(parsed.tasks)) {
          return {
            ledger: parsed as LedgerState,
            contacts: [],
            whatsappReviews: [],
            auditLogs: [],
            localUsers: [],
          };
        }
      }
    } catch {
      // Fallback to seeded initial ledger
    }
  }
  return {
    ledger: createSeededInitialLedger(),
    contacts: [],
    whatsappReviews: [],
    auditLogs: [],
    localUsers: [],
  };
}

function persistBundleToDisk(bundle: DiskBundle): void {
  if (!shouldPersistToDisk()) return;
  try {
    fs.writeFileSync(DEV_STATE_FILE, JSON.stringify(bundle, null, 2), "utf-8");
  } catch {
    // Non-fatal in dev
  }
}

export class MemoryLedgerStore implements LedgerStore {
  private bundle: DiskBundle;

  constructor(initialState?: LedgerState) {
    this.bundle = initialState
      ? {
          ledger: initialState,
          contacts: [],
          whatsappReviews: [],
          auditLogs: [],
          localUsers: [],
        }
      : loadInitialBundle();
  }

  private commit(): void {
    persistBundleToDisk(this.bundle);
  }

  async getState(): Promise<LedgerState> {
    return JSON.parse(JSON.stringify(this.bundle.ledger)) as LedgerState;
  }

  async setState(state: LedgerState): Promise<void> {
    this.bundle.ledger = JSON.parse(JSON.stringify(state)) as LedgerState;
    this.commit();
  }

  async getTask(id: string): Promise<Task | null> {
    return this.bundle.ledger.tasks.find((t) => t.id === id) ?? null;
  }

  async saveTask(task: Task): Promise<void> {
    const idx = this.bundle.ledger.tasks.findIndex((t) => t.id === task.id);
    if (idx >= 0) this.bundle.ledger.tasks[idx] = task;
    else this.bundle.ledger.tasks.push(task);
    this.commit();
  }

  async updateTaskFields(id: string, patch: Partial<Task>): Promise<Task | null> {
    const idx = this.bundle.ledger.tasks.findIndex((t) => t.id === id);
    if (idx < 0) return null;
    this.bundle.ledger.tasks[idx] = {
      ...this.bundle.ledger.tasks[idx],
      ...patch,
    };
    this.commit();
    return this.bundle.ledger.tasks[idx];
  }

  async listTasks(): Promise<Task[]> {
    return [...this.bundle.ledger.tasks];
  }

  async getDecision(id: string): Promise<Decision | null> {
    return this.bundle.ledger.decisions.find((d) => d.id === id) ?? null;
  }

  async saveDecision(decision: Decision): Promise<void> {
    const idx = this.bundle.ledger.decisions.findIndex(
      (d) => d.id === decision.id
    );
    if (idx >= 0) this.bundle.ledger.decisions[idx] = decision;
    else this.bundle.ledger.decisions.push(decision);
    this.commit();
  }

  async listDecisions(): Promise<Decision[]> {
    return [...this.bundle.ledger.decisions];
  }

  async getClarification(id: string): Promise<ClarificationItem | null> {
    return this.bundle.ledger.clarifications.find((c) => c.id === id) ?? null;
  }

  async saveClarification(item: ClarificationItem): Promise<void> {
    const idx = this.bundle.ledger.clarifications.findIndex(
      (c) => c.id === item.id
    );
    if (idx >= 0) this.bundle.ledger.clarifications[idx] = item;
    else this.bundle.ledger.clarifications.push(item);
    this.commit();
  }

  async listClarifications(): Promise<ClarificationItem[]> {
    return [...this.bundle.ledger.clarifications];
  }

  async saveMeeting(meeting: MeetingRecord): Promise<void> {
    const idx = this.bundle.ledger.meetings.findIndex(
      (m) => m.id === meeting.id
    );
    if (idx >= 0) this.bundle.ledger.meetings[idx] = meeting;
    else this.bundle.ledger.meetings.push(meeting);
    this.commit();
  }

  async listMeetings(): Promise<MeetingRecord[]> {
    return [...this.bundle.ledger.meetings];
  }

  async getPeople(): Promise<Person[]> {
    return [...this.bundle.ledger.people];
  }

  async savePerson(person: Person): Promise<void> {
    const idx = this.bundle.ledger.people.findIndex(
      (p) => p.name.toLowerCase() === person.name.toLowerCase()
    );
    if (idx >= 0) this.bundle.ledger.people[idx] = person;
    else this.bundle.ledger.people.push(person);
    this.commit();
  }

  async appendEvent(event: EventLogEntry): Promise<void> {
    this.bundle.ledger.events.push(event);
    this.commit();
  }

  async listEvents(): Promise<EventLogEntry[]> {
    return [...this.bundle.ledger.events];
  }

  async nextId(
    prefix: "T" | "D" | "C" | "P" | "M" | "E" | "A"
  ): Promise<string> {
    const id = nextLedgerId(this.bundle.ledger.counters, prefix);
    this.commit();
    return id;
  }

  async resetAll(): Promise<LedgerState> {
    this.bundle.ledger = createSeededInitialLedger();
    this.commit();
    return this.getState();
  }

  async saveContactSubmission(
    entry: Omit<ContactSubmission, "id" | "status" | "created_at">
  ): Promise<ContactSubmission> {
    const record: ContactSubmission = {
      id: crypto.randomUUID(),
      ...entry,
      status: "new",
      created_at: new Date().toISOString(),
    };
    this.bundle.contacts.unshift(record);
    this.commit();
    return record;
  }

  async listContactSubmissions(): Promise<ContactSubmission[]> {
    return [...this.bundle.contacts];
  }

  async saveWhatsAppReview(
    entry: Omit<WhatsAppReviewItem, "id" | "created_at">
  ): Promise<WhatsAppReviewItem> {
    const record: WhatsAppReviewItem = {
      id: crypto.randomUUID(),
      ...entry,
      created_at: new Date().toISOString(),
    };
    this.bundle.whatsappReviews.unshift(record);
    this.commit();
    return record;
  }

  async listWhatsAppReviews(): Promise<WhatsAppReviewItem[]> {
    return [...this.bundle.whatsappReviews];
  }

  async appendAuditLog(
    entry: Omit<AuditLogRecord, "id" | "created_at">
  ): Promise<void> {
    this.bundle.auditLogs.unshift({
      id: crypto.randomUUID(),
      ...entry,
      created_at: new Date().toISOString(),
    });
    if (this.bundle.auditLogs.length > 200) {
      this.bundle.auditLogs = this.bundle.auditLogs.slice(0, 200);
    }
    this.commit();
  }

  async listAuditLogs(): Promise<AuditLogRecord[]> {
    return [...this.bundle.auditLogs];
  }

  async findLocalUserByEmail(email: string): Promise<LocalUserRecord | null> {
    const norm = email.trim().toLowerCase();
    return (
      this.bundle.localUsers.find((u) => u.email.toLowerCase() === norm) ?? null
    );
  }

  async countLocalUsers(): Promise<number> {
    return this.bundle.localUsers.length;
  }

  async createLocalUser(
    user: Omit<LocalUserRecord, "id" | "createdAt">
  ): Promise<LocalUserRecord> {
    const record: LocalUserRecord = {
      id: crypto.randomUUID(),
      ...user,
      email: user.email.trim().toLowerCase(),
      createdAt: new Date().toISOString(),
    };
    this.bundle.localUsers.push(record);
    this.commit();
    return record;
  }
}

export class FirestoreLedgerStore implements LedgerStore {
  private db: Firestore;
  private slug: string;

  constructor(db: Firestore, slug = DEFAULT_LEDGER_SLUG) {
    this.db = db;
    this.slug = slug;
  }

  private async readOrSeed(): Promise<LedgerState> {
    const docSnap = await this.db
      .collection("aftermeet_ledgers")
      .doc(this.slug)
      .get();

    const data = docSnap.data() as { state_json?: LedgerState } | undefined;
    if (
      docSnap.exists &&
      data?.state_json &&
      Array.isArray(data.state_json.tasks)
    ) {
      return data.state_json;
    }

    const seeded = createSeededInitialLedger();
    await this.setState(seeded);
    return seeded;
  }

  private async syncNormalizedCollections(state: LedgerState): Promise<void> {
    const writes: Array<{
      ref: FirebaseFirestore.DocumentReference;
      data: Record<string, unknown>;
    }> = [];

    for (const m of state.meetings) {
      writes.push({
        ref: this.db.collection("aftermeet_meetings").doc(`${this.slug}_${m.id}`),
        data: {
          id: m.id,
          ledger_slug: this.slug,
          title: m.title,
          date_ist: m.date_ist,
          summary: m.summary,
          languages: m.languages ?? [],
          demo_mode: m.demo_mode,
          ingested_at: m.ingested_at,
        },
      });
    }
    for (const t of state.tasks) {
      writes.push({
        ref: this.db.collection("aftermeet_tasks").doc(`${this.slug}_${t.id}`),
        data: {
          id: t.id,
          ledger_slug: this.slug,
          meeting_id: t.meeting_id,
          origin: t.origin,
          text: t.text,
          quote: t.quote,
          speaker: t.speaker,
          owner: t.owner,
          requester: t.requester,
          state: t.state,
          deadline_ist: t.deadline_ist,
          language: t.language ?? null,
          slip_days: t.slip_days,
          depends_on: t.depends_on,
          updated_at: new Date().toISOString(),
        },
      });
    }
    for (const d of state.decisions) {
      writes.push({
        ref: this.db.collection("aftermeet_decisions").doc(`${this.slug}_${d.id}`),
        data: {
          id: d.id,
          ledger_slug: this.slug,
          meeting_id: d.meeting_id,
          text: d.text,
          quote: d.quote,
          speaker: d.speaker,
          status: d.status,
          confidence: d.confidence,
          created_at: d.created_at,
        },
      });
    }
    for (const c of state.clarifications) {
      writes.push({
        ref: this.db
          .collection("aftermeet_clarifications")
          .doc(`${this.slug}_${c.id}`),
        data: {
          id: c.id,
          ledger_slug: this.slug,
          meeting_id: c.meeting_id,
          kind: c.kind,
          reason: c.reason,
          message: c.message,
          task_id: c.task_id,
          decision_id: c.decision_id,
          resolved: c.resolved,
          resolution_note: c.resolution_note ?? null,
        },
      });
    }

    const CHUNK_SIZE = 450;
    for (let i = 0; i < writes.length; i += CHUNK_SIZE) {
      const batch = this.db.batch();
      for (const item of writes.slice(i, i + CHUNK_SIZE)) {
        batch.set(item.ref, item.data, { merge: true });
      }
      await batch.commit();
    }
  }

  async getState(): Promise<LedgerState> {
    const state = await this.readOrSeed();
    return JSON.parse(JSON.stringify(state)) as LedgerState;
  }

  async setState(state: LedgerState): Promise<void> {
    const sanitized = JSON.parse(JSON.stringify(state)) as LedgerState;
    await this.db.collection("aftermeet_ledgers").doc(this.slug).set({
      slug: this.slug,
      state_json: sanitized,
      updated_at: new Date().toISOString(),
    });
    await this.syncNormalizedCollections(sanitized);
  }

  async getTask(id: string): Promise<Task | null> {
    return (await this.readOrSeed()).tasks.find((t) => t.id === id) ?? null;
  }

  async saveTask(task: Task): Promise<void> {
    const state = await this.readOrSeed();
    const idx = state.tasks.findIndex((t) => t.id === task.id);
    if (idx >= 0) state.tasks[idx] = task;
    else state.tasks.push(task);
    await this.setState(state);
  }

  async updateTaskFields(id: string, patch: Partial<Task>): Promise<Task | null> {
    const state = await this.readOrSeed();
    const idx = state.tasks.findIndex((t) => t.id === id);
    if (idx < 0) return null;
    state.tasks[idx] = { ...state.tasks[idx], ...patch };
    await this.setState(state);
    return state.tasks[idx];
  }

  async listTasks(): Promise<Task[]> {
    return (await this.readOrSeed()).tasks;
  }

  async getDecision(id: string): Promise<Decision | null> {
    return (await this.readOrSeed()).decisions.find((d) => d.id === id) ?? null;
  }

  async saveDecision(decision: Decision): Promise<void> {
    const state = await this.readOrSeed();
    const idx = state.decisions.findIndex((d) => d.id === decision.id);
    if (idx >= 0) state.decisions[idx] = decision;
    else state.decisions.push(decision);
    await this.setState(state);
  }

  async listDecisions(): Promise<Decision[]> {
    return (await this.readOrSeed()).decisions;
  }

  async getClarification(id: string): Promise<ClarificationItem | null> {
    return (
      (await this.readOrSeed()).clarifications.find((c) => c.id === id) ?? null
    );
  }

  async saveClarification(item: ClarificationItem): Promise<void> {
    const state = await this.readOrSeed();
    const idx = state.clarifications.findIndex((c) => c.id === item.id);
    if (idx >= 0) state.clarifications[idx] = item;
    else state.clarifications.push(item);
    await this.setState(state);
  }

  async listClarifications(): Promise<ClarificationItem[]> {
    return (await this.readOrSeed()).clarifications;
  }

  async saveMeeting(meeting: MeetingRecord): Promise<void> {
    const state = await this.readOrSeed();
    const idx = state.meetings.findIndex((m) => m.id === meeting.id);
    if (idx >= 0) state.meetings[idx] = meeting;
    else state.meetings.push(meeting);
    await this.setState(state);
  }

  async listMeetings(): Promise<MeetingRecord[]> {
    return (await this.readOrSeed()).meetings;
  }

  async getPeople(): Promise<Person[]> {
    return (await this.readOrSeed()).people;
  }

  async savePerson(person: Person): Promise<void> {
    const state = await this.readOrSeed();
    const idx = state.people.findIndex(
      (p) => p.name.toLowerCase() === person.name.toLowerCase()
    );
    if (idx >= 0) state.people[idx] = person;
    else state.people.push(person);
    await this.setState(state);
  }

  async appendEvent(event: EventLogEntry): Promise<void> {
    const state = await this.readOrSeed();
    state.events.push(event);
    await this.setState(state);
  }

  async listEvents(): Promise<EventLogEntry[]> {
    return (await this.readOrSeed()).events;
  }

  async nextId(prefix: "T" | "D" | "C" | "P" | "M" | "E" | "A"): Promise<string> {
    const state = await this.readOrSeed();
    const id = nextLedgerId(state.counters, prefix);
    await this.setState(state);
    return id;
  }

  async resetAll(): Promise<LedgerState> {
    const seeded = createSeededInitialLedger();
    await this.setState(seeded);
    return JSON.parse(JSON.stringify(seeded)) as LedgerState;
  }

  async saveContactSubmission(
    entry: Omit<ContactSubmission, "id" | "status" | "created_at">
  ): Promise<ContactSubmission> {
    const id = crypto.randomUUID();
    const record: ContactSubmission = {
      id,
      ...entry,
      status: "new",
      created_at: new Date().toISOString(),
    };
    await this.db
      .collection("aftermeet_contact_submissions")
      .doc(id)
      .set(record);
    return record;
  }

  async listContactSubmissions(): Promise<ContactSubmission[]> {
    const snap = await this.db
      .collection("aftermeet_contact_submissions")
      .orderBy("created_at", "desc")
      .limit(100)
      .get();
    return snap.docs.map((d) => d.data() as ContactSubmission);
  }

  async saveWhatsAppReview(
    entry: Omit<WhatsAppReviewItem, "id" | "created_at">
  ): Promise<WhatsAppReviewItem> {
    const id = crypto.randomUUID();
    const record: WhatsAppReviewItem = {
      id,
      ...entry,
      created_at: new Date().toISOString(),
    };
    await this.db.collection("aftermeet_whatsapp_reviews").doc(id).set(record);
    return record;
  }

  async listWhatsAppReviews(): Promise<WhatsAppReviewItem[]> {
    const snap = await this.db
      .collection("aftermeet_whatsapp_reviews")
      .orderBy("created_at", "desc")
      .limit(100)
      .get();
    return snap.docs.map((d) => d.data() as WhatsAppReviewItem);
  }

  async appendAuditLog(
    entry: Omit<AuditLogRecord, "id" | "created_at">
  ): Promise<void> {
    const id = crypto.randomUUID();
    await this.db.collection("aftermeet_audit_logs").doc(id).set({
      id,
      ...entry,
      created_at: new Date().toISOString(),
    });
  }

  async listAuditLogs(): Promise<AuditLogRecord[]> {
    const snap = await this.db
      .collection("aftermeet_audit_logs")
      .orderBy("created_at", "desc")
      .limit(100)
      .get();
    return snap.docs.map((d) => d.data() as AuditLogRecord);
  }

  async findLocalUserByEmail(email: string): Promise<LocalUserRecord | null> {
    const norm = email.trim().toLowerCase();
    const snap = await this.db
      .collection("aftermeet_users")
      .where("email", "==", norm)
      .limit(1)
      .get();
    if (snap.empty) return null;
    return snap.docs[0].data() as LocalUserRecord;
  }

  async countLocalUsers(): Promise<number> {
    const snap = await this.db.collection("aftermeet_users").count().get();
    return snap.data().count;
  }

  async createLocalUser(
    user: Omit<LocalUserRecord, "id" | "createdAt">
  ): Promise<LocalUserRecord> {
    const id = crypto.randomUUID();
    const record: LocalUserRecord = {
      id,
      ...user,
      email: user.email.trim().toLowerCase(),
      createdAt: new Date().toISOString(),
    };
    await this.db.collection("aftermeet_users").doc(id).set(record);
    return record;
  }
}

const globalForStore = globalThis as unknown as {
  __aftermeetLedgerStore?: LedgerStore;
  __aftermeetStoreTag?: string;
};

export function getLedgerStore(): LedgerStore {
  const db = getFirebaseFirestore();
  if (db) {
    const tag = `firestore:${DEFAULT_LEDGER_SLUG}`;
    if (
      !globalForStore.__aftermeetLedgerStore ||
      globalForStore.__aftermeetStoreTag !== tag
    ) {
      globalForStore.__aftermeetLedgerStore = new FirestoreLedgerStore(db);
      globalForStore.__aftermeetStoreTag = tag;
    }
    return globalForStore.__aftermeetLedgerStore;
  }

  if (
    !globalForStore.__aftermeetLedgerStore ||
    globalForStore.__aftermeetStoreTag !== "memory"
  ) {
    globalForStore.__aftermeetLedgerStore = new MemoryLedgerStore();
    globalForStore.__aftermeetStoreTag = "memory";
  }
  return globalForStore.__aftermeetLedgerStore;
}
