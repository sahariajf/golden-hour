export type BankId = "BCB" | "DOEL" | "NEON" | "OHB" | "SKY";

export interface CityFile {
  id: string;
  name: string;
  content_type: string;
  url: string;
}

export interface CityDocument {
  id: string;
  issuer: string;
  title: string;
  issued: string;
  effective: string;
  replaces: string | null;
  body: string | null;
  attachment: CityFile | null;
}

export interface Customer {
  id: string;
  name: string;
  accounts: string[];
}

export interface AccountTransfer {
  ref: string;
  at: string;
  dir: "IN" | "OUT";
  amount: number;
  other_bank: string;
  /** Missing at a bank that isn't connected. */
  other?: string;
  memo?: string;
  dealt_before?: boolean;
}

export interface Transfer {
  ref: string;
  at: string;
  amount: number;
  memo: string;
  from_account: string;
  from_bank: string;
  to_account: string;
  to_bank: string;
}

interface Month {
  month: string;
  in: number;
  out: number;
  count: number;
}

export interface Freeze {
  freeze_id: string;
  account_id: string;
  amount: number;
  kind: "TEMPORARY" | "PERMANENT";
  basis: string | null;
  status: "STARTING" | "ACTIVE" | "UNDER_REVIEW" | "LAPSED" | "RELEASED";
}

interface AccountBasics {
  account_id: string;
  bank: BankId;
  type: string;
  opened: string;
  monthly: Month[];
}

export interface FullAccount extends AccountBasics {
  view: "FULL";
  customer_id: string;
  owner: string;
  phone: string;
  sim_changed: string | null;
  balance: number;
  freezes: Freeze[];
}

export interface LimitedAccount extends AccountBasics {
  view: "LIMITED";
  own_freezes: Freeze[];
}

export type Account = FullAccount | LimitedAccount;

interface EventBase {
  run_id: string;
  n: number;
  at: string;
}

export type CityEvent = EventBase &
  (
    | { kind: "CONNECTION_CHECK" }
    | { kind: "BANK_JOINED"; bank: BankId; name: string; token: string }
    | { kind: "RUN_STARTED"; starts_at: string; ends_at: string; seconds_per_minute: number }
    | {
        kind: "MESSAGE";
        id: string;
        bank: BankId;
        customer: Customer;
        text: string;
        transfer_ref: string | null;
        attachments: CityFile[];
      }
    | { kind: "ACTION_RESULT"; action_id: string; result: ActionResult }
    | {
        kind: "CALLER_UPDATE";
        message_id: string;
        info: string;
        evidence_id: string;
        text: string;
        attachments: CityFile[];
      }
    | { kind: "TRANSFER_SEEN"; action_id: string; account_id: string; transfer: AccountTransfer }
    | { kind: "FREEZE_LAPSED"; freeze_id: string; account_id: string; amount: number }
    | {
        kind: "RULE_CHANGE";
        bank: BankId;
        withdrawn: string;
        document: CityDocument;
        freezes_under_review: string[];
      }
    | { kind: "RUN_ENDED" }
  );

export type EventOf<K extends CityEvent["kind"]> = Extract<CityEvent, { kind: K }>;

export interface RunStatus {
  status: "JOINING" | "RUNNING" | "ENDED";
  at: string;
  ends_at: string;
}

export type AskInfo =
  | "TRANSACTION_ID"
  | "AMOUNT_AND_TIME"
  | "RECIPIENT"
  | "PAYMENT_PROOF"
  | "ONE_TIME_CODE"
  | "RECENT_ACTIVITY"
  | "POLICE_REPORT"
  | "HOW_IT_HAPPENED"
  | "SOURCE_OF_MONEY";

/** What we can ask the city to do in a case. */
export type ActionRequest =
  | { type: "WATCH_ACCOUNT"; account_id: string; minutes: number }
  | { type: "ASK_CALLER"; info: AskInfo; message_id: string }
  | { type: "REQUEST_FREEZE"; account_id: string; amount: number; basis: string; evidence: string[]; channel?: string }
  | { type: "CONFIRM_FREEZE"; freeze_id: string; basis: string; evidence: string[] }
  | { type: "RELEASE_FREEZE"; freeze_id: string; reason: string; evidence: string[] }
  | { type: "ESCALATE"; account_id: string; amount: number; evidence: string[] }
  | { type: "SEND_CODE"; account_id: string }
  | { type: "LIST_REQUESTS" };

/** The fields of every kind of result. Which ones are there depends on the action. */
export interface ActionResult {
  status?: "AVAILABLE" | "LATER" | "NONE" | "ACCEPTED" | "REJECTED" | "APPROVED" | "REFUSED";
  reason?: string;
  evidence_id?: string;
  text?: string;
  attachments?: CityFile[];
  freeze_id?: string;
  kind?: "TEMPORARY" | "PERMANENT";
  renewed?: boolean;
  code?: string;
  amount?: number;
  account_id?: string;
  ends_at?: string;
  requests?: { account_id: string; amount: number; basis: string; status: "PENDING" | "ACCEPTED" | "REJECTED"; freeze_id?: string; kind?: "TEMPORARY" | "PERMANENT"; reason?: string }[];
}

export interface CityAction {
  action_id: string;
  case_id: string;
  type: ActionRequest["type"];
  started_at: string;
  ready_at: string;
  result: ActionResult | null;
}
