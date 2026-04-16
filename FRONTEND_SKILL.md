# FRONTEND SKILL — ChatSQL NL Database Agent
> Cursor: read this entire file before touching any frontend code. It is the law.

---

## Stack & Versions

```json
{
  "framework": "Next.js 15 (App Router)",
  "language": "TypeScript 5 (strict mode)",
  "styling": "Tailwind CSS 4",
  "components": "shadcn/ui",
  "state": "Zustand (global) + TanStack Query (server state)",
  "forms": "react-hook-form + zod",
  "charts": "Recharts",
  "node-canvas": "@xyflow/react",
  "pdf": "@react-pdf/renderer",
  "excel": "xlsx (SheetJS)",
  "agent-ui": "CopilotKit (@copilotkit/react-core @copilotkit/react-ui)",
  "auth": "NextAuth.js v5",
  "icons": "lucide-react",
  "notifications": "sonner (toast)"
}
```

---

## Design System

### Color Tokens (Tailwind CSS Variables)
Define in `src/app/globals.css`:

```css
:root {
  --brand-50: #f0f4ff;
  --brand-100: #e0e9ff;
  --brand-500: #4361ee;
  --brand-600: #3451d1;
  --brand-700: #2d44b5;

  --surface-0: #ffffff;
  --surface-1: #f8f9fb;
  --surface-2: #f0f2f5;
  --surface-3: #e4e7ec;

  --text-primary: #0d1117;
  --text-secondary: #4b5563;
  --text-muted: #9ca3af;

  --border: #e4e7ec;
  --border-strong: #d1d5db;

  --success: #10b981;
  --warning: #f59e0b;
  --error: #ef4444;
  --info: #3b82f6;

  --agent-step-running: #f59e0b;
  --agent-step-done: #10b981;
  --agent-step-error: #ef4444;
}

[data-theme="dark"] {
  --surface-0: #0d1117;
  --surface-1: #161b22;
  --surface-2: #21262d;
  --surface-3: #30363d;
  --text-primary: #e6edf3;
  --text-secondary: #8b949e;
  --text-muted: #484f58;
  --border: #30363d;
  --border-strong: #484f58;
}
```

### Typography Scale
```css
/* Use these classes, never arbitrary font sizes */
.text-display  { font-size: 2.25rem; font-weight: 700; line-height: 1.2; }
.text-heading  { font-size: 1.5rem;  font-weight: 600; line-height: 1.3; }
.text-title    { font-size: 1.125rem; font-weight: 600; line-height: 1.4; }
.text-body     { font-size: 0.9375rem; font-weight: 400; line-height: 1.6; }
.text-small    { font-size: 0.8125rem; font-weight: 400; line-height: 1.5; }
.text-micro    { font-size: 0.6875rem; font-weight: 500; line-height: 1.4; letter-spacing: 0.04em; }
```

### Spacing Rules
- Page padding: `px-6 py-6` (desktop), `px-4 py-4` (mobile)
- Section gaps: `gap-6` between major sections, `gap-3` between items
- Card padding: `p-5`
- Sidebar width: `w-60` expanded, `w-14` collapsed

---

## Folder Structure

```
src/
├── app/
│   ├── (auth)/
│   │   └── login/page.tsx
│   ├── (dashboard)/
│   │   ├── layout.tsx          ← sidebar + top nav shell
│   │   ├── chat/
│   │   │   ├── page.tsx
│   │   │   └── _components/
│   │   │       ├── ChatInput.tsx
│   │   │       ├── MessageList.tsx
│   │   │       ├── AgentStepsPanel.tsx
│   │   │       ├── QueryResult.tsx
│   │   │       ├── ResultChart.tsx
│   │   │       ├── ResultTable.tsx
│   │   │       └── SqlPreview.tsx
│   │   ├── schema/
│   │   │   ├── page.tsx
│   │   │   └── _components/
│   │   │       ├── SchemaCanvas.tsx
│   │   │       ├── TableNode.tsx
│   │   │       ├── TableDetailPanel.tsx
│   │   │       └── SchemaControls.tsx
│   │   └── reports/
│   │       ├── page.tsx
│   │       ├── [id]/page.tsx
│   │       └── _components/
│   │           ├── ReportCard.tsx
│   │           ├── ReportForm.tsx
│   │           ├── ReportResult.tsx
│   │           ├── PdfExport.tsx
│   │           └── ExcelExport.tsx
│   ├── api/
│   │   └── copilotkit/route.ts
│   ├── globals.css
│   └── layout.tsx
├── components/
│   ├── ui/                     ← shadcn components (auto-generated, do not edit)
│   ├── AppSidebar.tsx
│   ├── TopNav.tsx
│   ├── ErrorBoundary.tsx
│   ├── LoadingSkeleton.tsx
│   └── EmptyState.tsx
├── lib/
│   ├── api.ts                  ← all backend API calls
│   ├── types.ts                ← all shared TypeScript interfaces
│   ├── utils.ts                ← cn(), formatNumber(), formatDate()
│   └── constants.ts            ← API_URL, route paths
├── hooks/
│   ├── useQuery.ts             ← useQuery wrapping TanStack Query
│   ├── useAgentStream.ts       ← SSE streaming hook
│   ├── useSchema.ts
│   └── useReports.ts
└── store/
    ├── chatStore.ts            ← Zustand: message history, current query state
    └── schemaStore.ts          ← Zustand: highlighted tables from last query
```

---

## TypeScript Interfaces (src/lib/types.ts)

```typescript
// Every API response shape must be defined here. No 'any' allowed.

export interface User {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'viewer';
}

export interface AgentStep {
  step: 'understand_question' | 'find_relevant_tables' | 'generate_sql' |
        'validate_sql' | 'execute_sql' | 'format_response' | 'generate_visualization';
  status: 'pending' | 'running' | 'done' | 'error';
  detail: string;
  durationMs?: number;
  sql?: string; // only on generate_sql step
}

export interface QueryResult {
  questionId: string;
  question: string;
  answer: string;
  sql: string;
  rows: Record<string, unknown>[];
  columns: ColumnMeta[];
  chartType: 'bar' | 'line' | 'pie' | 'table' | 'number';
  chartData: ChartDataPoint[];
  tablesUsed: string[];
  durationMs: number;
}

export interface ColumnMeta {
  name: string;
  type: 'string' | 'number' | 'date' | 'boolean';
}

export interface ChartDataPoint {
  label: string;
  value: number;
  group?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  result?: QueryResult;
  steps?: AgentStep[];
  createdAt: Date;
}

export interface SchemaTable {
  name: string;
  rowCount: number;
  columns: SchemaColumn[];
  position?: { x: number; y: number };
}

export interface SchemaColumn {
  name: string;
  type: string;
  nullable: boolean;
  isPrimaryKey: boolean;
  isForeignKey: boolean;
  referencesTable?: string;
  referencesColumn?: string;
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
  schedule: 'manual' | 'daily' | 'weekly' | 'monthly';
  lastRunAt: string | null;
  createdAt: string;
  userId: string;
}

export interface ReportResult {
  id: string;
  reportId: string;
  ranAt: string;
  rowCount: number;
  rows: Record<string, unknown>[];
  columns: ColumnMeta[];
}

export interface ApiError {
  error: string;
  code: string;
  details?: string;
}
```

---

## API Client (src/lib/api.ts)

```typescript
// All backend communication goes through this file. Never use fetch() directly in components.

const API_URL = process.env.NEXT_PUBLIC_API_URL!;

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
    credentials: 'include',
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({ error: 'Unknown error', code: 'UNKNOWN' }));
    throw new Error(error.error ?? `HTTP ${res.status}`);
  }

  return res.json() as Promise<T>;
}

export const api = {
  schema: {
    get: () => apiFetch<SchemaData>('/schema'),
  },
  reports: {
    list: () => apiFetch<Report[]>('/reports'),
    get: (id: string) => apiFetch<Report>(`/reports/${id}`),
    create: (data: Omit<Report, 'id' | 'createdAt' | 'userId' | 'lastRunAt'>) =>
      apiFetch<Report>('/reports', { method: 'POST', body: JSON.stringify(data) }),
    run: (id: string) => apiFetch<ReportResult>(`/reports/${id}/run`, { method: 'POST' }),
    delete: (id: string) => apiFetch<void>(`/reports/${id}`, { method: 'DELETE' }),
  },
};

// SSE streaming for agent queries — use this hook, not fetch directly
export function streamQuery(question: string, onStep: (step: AgentStep) => void): Promise<QueryResult> {
  return new Promise((resolve, reject) => {
    const es = new EventSource(`${API_URL}/query/stream?q=${encodeURIComponent(question)}`, {
      withCredentials: true,
    });

    es.onmessage = (e) => {
      const data = JSON.parse(e.data) as AgentStep | { done: true; result: QueryResult };
      if ('done' in data) {
        es.close();
        resolve(data.result);
      } else {
        onStep(data);
      }
    };

    es.onerror = (e) => {
      es.close();
      reject(new Error('Stream connection failed'));
    };
  });
}
```

---

## Component Rules

### Every Component MUST:
1. Be a named export (never default export except for `page.tsx`)
2. Have a `Props` interface defined above it
3. Use `cn()` from `lib/utils.ts` for class merging (never string concatenation)
4. Handle its own loading and error states — never assume data is available
5. Be wrapped in an `ErrorBoundary` when used at the page level

### Forbidden Patterns:
```typescript
// ❌ NEVER DO THIS
const data: any = await fetch('/api/...')   // use typed api.ts functions
style={{ color: '#4361ee' }}                // use Tailwind classes
<div onClick={...} />                       // non-interactive elements must not have click handlers
throw new Error(...)                        // inside React components — use error state instead
console.log(...)                            // remove all console.log before commit

// ✅ ALWAYS DO THIS
const data = await api.schema.get()                     // typed
<div className={cn('text-brand-500', isActive && 'font-bold')}> // Tailwind + cn()
<button onClick={...}>                                  // semantic interactive element
setError('Something went wrong. Try rephrasing.')       // user-facing error state
```

---

## Chat Screen: AgentStepsPanel Component

```typescript
// src/app/(dashboard)/chat/_components/AgentStepsPanel.tsx
// This component streams live agent steps. Each step must update in place, not append.

import { AgentStep } from '@/lib/types';
import { cn } from '@/lib/utils';
import { CheckCircle2, Loader2, XCircle, ChevronDown } from 'lucide-react';
import { useState } from 'react';

const STEP_LABELS: Record<AgentStep['step'], string> = {
  understand_question: 'Understanding your question',
  find_relevant_tables: 'Finding relevant tables',
  generate_sql: 'Generating SQL query',
  validate_sql: 'Validating SQL',
  execute_sql: 'Running query',
  format_response: 'Formatting answer',
  generate_visualization: 'Choosing visualization',
};

interface Props {
  steps: AgentStep[];
  isStreaming: boolean;
}

export function AgentStepsPanel({ steps, isStreaming }: Props) {
  const [showSql, setShowSql] = useState(false);
  const sqlStep = steps.find((s) => s.step === 'generate_sql' && s.sql);

  return (
    <div className="rounded-xl border border-border bg-surface-1 p-4 space-y-2">
      {steps.map((step) => (
        <div key={step.step} className="flex items-start gap-3">
          <div className="mt-0.5 shrink-0">
            {step.status === 'running' && (
              <Loader2 className="h-4 w-4 text-warning animate-spin" />
            )}
            {step.status === 'done' && (
              <CheckCircle2 className="h-4 w-4 text-success" />
            )}
            {step.status === 'error' && (
              <XCircle className="h-4 w-4 text-error" />
            )}
            {step.status === 'pending' && (
              <div className="h-4 w-4 rounded-full border-2 border-border" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <p className={cn(
              'text-small font-medium',
              step.status === 'pending' && 'text-muted',
              step.status === 'running' && 'text-text-primary',
              step.status === 'done' && 'text-text-secondary',
              step.status === 'error' && 'text-error',
            )}>
              {STEP_LABELS[step.step]}
            </p>
            {step.detail && step.status !== 'pending' && (
              <p className="text-micro text-muted mt-0.5">{step.detail}</p>
            )}
          </div>
          {step.durationMs && (
            <span className="text-micro text-muted shrink-0">
              {(step.durationMs / 1000).toFixed(1)}s
            </span>
          )}
        </div>
      ))}

      {sqlStep?.sql && (
        <div className="border-t border-border pt-3 mt-3">
          <button
            onClick={() => setShowSql((v) => !v)}
            className="flex items-center gap-1 text-micro text-muted hover:text-text-secondary transition-colors"
          >
            <ChevronDown className={cn('h-3 w-3 transition-transform', showSql && 'rotate-180')} />
            View SQL
          </button>
          {showSql && (
            <pre className="mt-2 p-3 rounded-lg bg-surface-2 text-micro font-mono overflow-x-auto text-text-secondary">
              {sqlStep.sql}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}
```

---

## Schema Map: TableNode Component

```typescript
// src/app/(dashboard)/schema/_components/TableNode.tsx
import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { Key, Link } from 'lucide-react';
import { type SchemaTable } from '@/lib/types';
import { cn } from '@/lib/utils';

interface TableNodeData extends SchemaTable {
  isHighlighted?: boolean;
}

export const TableNode = memo(function TableNode({ data, selected }: NodeProps<TableNodeData>) {
  return (
    <div className={cn(
      'rounded-xl border bg-surface-0 shadow-sm min-w-[200px] overflow-hidden transition-all',
      selected ? 'border-brand-500 shadow-brand-100' : 'border-border',
      data.isHighlighted && 'border-brand-500 shadow-[0_0_0_3px] shadow-brand-100 animate-pulse',
    )}>
      <div className="px-3 py-2 bg-surface-1 border-b border-border flex items-center justify-between">
        <span className="text-small font-semibold text-text-primary truncate">{data.name}</span>
        <span className="text-micro text-muted ml-2 shrink-0">
          {data.rowCount.toLocaleString()} rows
        </span>
      </div>
      <div className="divide-y divide-border">
        {data.columns.slice(0, 8).map((col) => (
          <div key={col.name} className="px-3 py-1.5 flex items-center gap-2 relative">
            <Handle type="target" position={Position.Left} id={col.name} className="!w-2 !h-2" />
            {col.isPrimaryKey && <Key className="h-3 w-3 text-warning shrink-0" />}
            {col.isForeignKey && !col.isPrimaryKey && <Link className="h-3 w-3 text-info shrink-0" />}
            {!col.isPrimaryKey && !col.isForeignKey && <div className="w-3" />}
            <span className="text-micro text-text-secondary truncate flex-1">{col.name}</span>
            <span className="text-micro text-muted shrink-0">{col.type}</span>
            <Handle type="source" position={Position.Right} id={col.name} className="!w-2 !h-2" />
          </div>
        ))}
        {data.columns.length > 8 && (
          <div className="px-3 py-1.5 text-micro text-muted">
            +{data.columns.length - 8} more columns
          </div>
        )}
      </div>
    </div>
  );
});
```

---

## PDF Export Pattern

```typescript
// src/app/(dashboard)/reports/_components/PdfExport.tsx
import { Document, Page, Text, View, StyleSheet, pdf } from '@react-pdf/renderer';
import type { Report, ReportResult, ColumnMeta } from '@/lib/types';

const styles = StyleSheet.create({
  page: { padding: 40, fontFamily: 'Helvetica' },
  header: { marginBottom: 24 },
  title: { fontSize: 20, fontWeight: 'bold', color: '#0d1117' },
  subtitle: { fontSize: 11, color: '#6b7280', marginTop: 4 },
  section: { marginBottom: 16 },
  sectionTitle: { fontSize: 13, fontWeight: 'bold', color: '#0d1117', marginBottom: 8 },
  table: { borderRadius: 4, overflow: 'hidden' },
  tableHeader: { flexDirection: 'row', backgroundColor: '#f0f2f5' },
  tableRow: { flexDirection: 'row', borderBottomWidth: 0.5, borderBottomColor: '#e4e7ec' },
  tableCell: { flex: 1, padding: '6px 8px', fontSize: 9, color: '#374151' },
  tableCellHeader: { flex: 1, padding: '6px 8px', fontSize: 9, fontWeight: 'bold', color: '#0d1117' },
  footer: { position: 'absolute', bottom: 30, left: 40, right: 40, textAlign: 'center', fontSize: 9, color: '#9ca3af' },
});

interface Props {
  report: Report;
  result: ReportResult;
}

function ReportPdfDocument({ report, result }: Props) {
  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <Text style={styles.title}>{report.name}</Text>
          <Text style={styles.subtitle}>
            Generated: {new Date(result.ranAt).toLocaleString()} · {result.rowCount.toLocaleString()} records
          </Text>
        </View>

        {report.description && (
          <View style={styles.section}>
            <Text style={{ fontSize: 11, color: '#4b5563', lineHeight: 1.6 }}>
              {report.description}
            </Text>
          </View>
        )}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Results</Text>
          <View style={styles.table}>
            <View style={styles.tableHeader}>
              {result.columns.map((col) => (
                <Text key={col.name} style={styles.tableCellHeader}>{col.name}</Text>
              ))}
            </View>
            {result.rows.slice(0, 500).map((row, i) => (
              <View key={i} style={[styles.tableRow, i % 2 === 0 ? {} : { backgroundColor: '#f8f9fb' }]}>
                {result.columns.map((col) => (
                  <Text key={col.name} style={styles.tableCell}>
                    {String(row[col.name] ?? '')}
                  </Text>
                ))}
              </View>
            ))}
          </View>
        </View>

        <Text style={styles.footer} render={({ pageNumber, totalPages }) =>
          `${report.name} · Page ${pageNumber} of ${totalPages}`
        } fixed />
      </Page>
    </Document>
  );
}

export async function downloadReportPdf(report: Report, result: ReportResult) {
  const blob = await pdf(<ReportPdfDocument report={report} result={result} />).toBlob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${report.name.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.pdf`;
  a.click();
  URL.revokeObjectURL(url);
}
```

---

## Error Handling Rules

### Rule 1: Every async operation has a try/catch
```typescript
// ✅ Correct pattern for all data fetching
const [data, setData] = useState<QueryResult | null>(null);
const [error, setError] = useState<string | null>(null);
const [loading, setLoading] = useState(false);

async function runQuery(question: string) {
  setLoading(true);
  setError(null);
  try {
    const result = await streamQuery(question, handleStep);
    setData(result);
  } catch (err) {
    setError(err instanceof Error ? err.message : 'Query failed. Please try again.');
  } finally {
    setLoading(false);
  }
}
```

### Rule 2: Error boundaries on every page
```typescript
// src/app/(dashboard)/layout.tsx
import { ErrorBoundary } from '@/components/ErrorBoundary';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen">
      <AppSidebar />
      <main className="flex-1 overflow-auto">
        <ErrorBoundary>{children}</ErrorBoundary>
      </main>
    </div>
  );
}
```

### Rule 3: Never show raw error messages to users
```typescript
// ❌ BAD
setError(err.message) // might be "ECONNREFUSED" or a Python traceback

// ✅ GOOD — map to user-friendly messages
const ERROR_MESSAGES: Record<string, string> = {
  'Failed to fetch': 'Could not connect to the server. Check your connection.',
  'Stream connection failed': 'The query timed out. Try a simpler question.',
  'INVALID_SQL': 'Could not generate a valid query. Try rephrasing your question.',
};
setError(ERROR_MESSAGES[err.message] ?? 'Something went wrong. Please try again.');
```

---

## Performance Rules

1. **React Flow nodes must be memoized** — always use `memo()` on custom node components
2. **TanStack Query for all server state** — never store API responses in `useState` directly
3. **Virtualize long lists** — use `@tanstack/react-virtual` for tables with > 100 rows
4. **Debounce search inputs** — 300ms debounce on any input that triggers API calls
5. **Lazy load heavy components**:
```typescript
const SchemaCanvas = dynamic(() => import('./_components/SchemaCanvas'), {
  ssr: false,
  loading: () => <LoadingSkeleton className="h-full" />,
});
```

---

## No-Warning Checklist (run before every commit)

```bash
# Frontend must pass ALL of these with zero output:
npx tsc --noEmit
npx eslint src/ --max-warnings 0
npx next build   # must complete with no errors
```

If any of these fail, do not commit. Fix the issue first.
