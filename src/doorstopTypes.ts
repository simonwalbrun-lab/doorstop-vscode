export interface LinkInfo {
  uid: string;
  suspect: boolean;
}

export interface ItemNode {
  uid: string;
  path: string;
  level: string;
  header?: string;
  text?: string;
  ref?: string;
  active: boolean;
  normative: boolean;
  derived: boolean;
  reviewed: boolean;
  cleared: boolean;
  links: LinkInfo[];
  /** Only the `doorstop.documentView.fields` the item has, single-line (spec 030). */
  fields?: Record<string, string>;
  /** Owning document; filled in by the document view for scoped snapshots (spec 030). */
  documentPrefix?: string;
}

export interface DocumentNode {
  prefix: string;
  markerPath: string;
  parentPrefix?: string;
  digits?: number;
  separator?: string;
  itemFormat?: string;
  items: ItemNode[];
}

/** A document Doorstop skips because of its `.doorstop.skip` file (spec 031). */
export interface SkippedDocument {
  prefix: string;
  markerPath: string;
}

export interface TreeResponse {
  documents: DocumentNode[];
  skippedDocuments?: SkippedDocument[];
}

/** Semantic anchor hint from the server: which field a problem belongs on. */
export type FieldAnchor =
  | 'document'
  | 'level'
  | 'text'
  | 'reviewed'
  | 'links'
  | 'link_entry'
  | 'derived'
  | 'ref';

/**
 * One problem Doorstop reports, classified server-side.
 *
 * `uids` carries the fan-out: a problem naming several items (a duplicate level,
 * say) is ONE record listing them all, which the extension renders as one
 * diagnostic per item with identical message and severity.
 */
export interface ValidationIssue {
  severity: 'error' | 'warning' | 'info';
  /** Stable check id, or 'unknown' when the message matched no known template. */
  check: string;
  /** Doorstop's own wording, with the item-UID prefix already stripped. */
  message: string;
  documentPrefix: string;
  uids: string[];
  /** The other item named by the message - selects which link entry to anchor to. */
  relatedUid: string | null;
  field: FieldAnchor | null;
}

export interface ValidationResponse {
  issues: ValidationIssue[];
}

/** One row of a filter notebook result (spec 022, `POST /filter`). */
export interface FilterItem {
  uid: string;
  documentPrefix: string;
  level: string;
  header?: string | null;
  text?: string | null;
  path: string;
  /** One display value per `FilterResponse.columns` entry, already formatted by the server. */
  values: string[];
}

export interface FilterResponse {
  /** Table columns after UID: the cell's `order:` or the defaults (document, level, header). */
  columns: string[];
  items: FilterItem[];
  /** The cell has a valid `edit:` section (spec 036): the table offers "Apply to selected". */
  editable?: boolean;
}

/** One ticked item's outcome of `POST /batch` (spec 036); for generateChildren `uid` is the parent. */
export interface BatchItemResult {
  uid: string;
  status: 'changed' | 'created' | 'overwritten' | 'skipped' | 'failed';
  reason?: string | null;
  /** generateChildren: the child's UID. */
  created?: string | null;
}

export interface BatchResponse {
  results: BatchItemResult[];
  /** The edit's operations in words ("set testrun"), for the confirmation. */
  operations: string[];
}

export interface FilterVocabulary {
  /** Custom attribute name -> its distinct scalar values (filter autocomplete, spec 022 FR-016). */
  attributes: Record<string, string[]>;
}

/** POST /matrix and /matrix/check (spec 038, contracts/matrix-api.md). */
export interface MatrixError {
  message: string;
  line: number | null;
}

export interface MatrixColumn {
  sha: string;
  label: string;
  date: string;
}

export interface MatrixCell {
  state: 'absent' | 'empty' | 'valid' | 'invalid';
  value: string;
  causes: string[];
}

export interface MatrixRow {
  uid: string;
  path: string;
  text: string;
  cells: MatrixCell[];
}

export interface MatrixHeader {
  at: string;
  axes: string[];
  rowCount: number;
  columnCount: number;
  evaluatedAt: string;
}

export interface MatrixResponse {
  header: MatrixHeader | null;
  columns: MatrixColumn[];
  rows: MatrixRow[];
  editable: boolean;
  errors: MatrixError[];
}
