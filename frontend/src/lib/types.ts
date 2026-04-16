export interface User {
  id: string;
  email: string;
  name: string;
  role: "admin" | "viewer";
}

export interface AgentStep {
  step:
    | "understand_question"
    | "find_relevant_tables"
    | "generate_sql"
    | "validate_sql"
    | "execute_sql"
    | "format_response"
    | "generate_visualization";
  status: "pending" | "running" | "done" | "error";
  /** Human-readable status; may include multiple lines (why / how). */
  detail?: string;
  durationMs?: number;
  sql?: string;
}

export interface QueryResult {
  questionId: string;
  question: string;
  /** Markdown (GFM); may include fenced blocks such as `mermaid` for diagrams (see ChatMarkdown). */
  answer: string;
  sql: string;
  rows: Record<string, unknown>[];
  columns: ColumnMeta[];
  chartType: "bar" | "line" | "pie" | "table" | "number";
  chartData: ChartDataPoint[];
  tablesUsed: string[];
  durationMs: number;
}

export interface ColumnMeta {
  name: string;
  type: "string" | "number" | "date" | "boolean";
}

export interface ChartDataPoint {
  label: string;
  value: number;
  group?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  /** Markdown when role is assistant (GFM + Mermaid in the chat UI). */
  content: string;
  result?: QueryResult;
  steps?: AgentStep[];
  createdAt: Date;
}

export interface SchemaTable {
  /** Table name without schema (e.g. users). */
  name: string;
  /** Postgres schema (e.g. public). */
  schema?: string;
  /** Unique node id for the map and sample API (e.g. public.users). */
  qualifiedName?: string;
  rowCount: number;
  columns: SchemaColumn[];
  position?: { x: number; y: number };
}

export interface SchemaColumn {
  name: string;
  type: string;
  /** Raw PostgreSQL `data_type` from information_schema (for display). */
  sqlType?: string;
  nullable: boolean;
  isPrimaryKey: boolean;
  isForeignKey: boolean;
  referencesTable?: string;
  referencesColumn?: string;
  columnDefault?: string | null;
}

export interface TableSampleResponse {
  rows: Record<string, unknown>[];
  columns: { name: string; type: string }[];
}

export interface SchemaRelationship {
  id: string;
  sourceTable: string;
  sourceColumn: string;
  targetTable: string;
  targetColumn: string;
}

export interface SchemaData {
  tables: SchemaTable[];
  relationships: SchemaRelationship[];
}

export interface Report {
  id: string;
  name: string;
  description: string;
  queryText: string;
  sql: string;
  schedule: "manual" | "daily" | "weekly" | "monthly";
  lastRunAt: string | null;
  createdAt: string;
  userId: string;
}

/** List response includes optional last run row count from latest saved result. */
export interface ReportListItem extends Report {
  lastRunRowCount?: number | null;
}

export interface ReportRunSummary {
  id: string;
  ranAt: string;
  rowCount: number;
}

export interface ReportDetail extends ReportListItem {
  lastResult: ReportResult | null;
  runHistory: ReportRunSummary[];
}

export interface ReportResult {
  id: string;
  reportId: string;
  ranAt: string;
  rowCount: number;
  rows: Record<string, unknown>[];
  columns: ColumnMeta[];
  chartType: QueryResult["chartType"];
  chartData: ChartDataPoint[];
  summary: string;
}

/** Minimal shape for `ResultChart` (chat answer or report run). */
export type ChartDisplay = Pick<QueryResult, "chartType" | "chartData">;

export interface ReportPreviewResponse {
  rows: Record<string, unknown>[];
  columns: ColumnMeta[];
}

export interface ApiError {
  error: string;
  code: string;
  details?: string;
}

export interface QueryHistoryEntry {
  id: string;
  question: string;
  /** Plain-text preview; fenced code blocks and extra whitespace stripped (see answerPreviewPlain). */
  answerPreview: string;
  sqlPreview: string;
  createdAt: string;
}

/** Admin: query_history row eligible for Vanna promotion (has feedback + SQL). */
export interface TrainingCandidate {
  id: string;
  userId: string;
  userEmail: string;
  question: string;
  sql: string;
  feedback: number;
  createdAt: string;
  promotedAt: string | null;
}

export interface TrainingCandidatesResponse {
  items: TrainingCandidate[];
  total: number;
}
