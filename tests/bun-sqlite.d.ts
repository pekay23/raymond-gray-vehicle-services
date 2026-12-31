declare module "bun:sqlite" {
  type Value = string | number | null;
  interface Query {
    get(...values: Value[]): Record<string, unknown> | null;
    all(...values: Value[]): Record<string, unknown>[];
    run(...values: Value[]): unknown;
  }
  export class Database {
    constructor(path: string);
    exec(sql: string): unknown;
    query(sql: string): Query;
    close(): void;
  }
}
