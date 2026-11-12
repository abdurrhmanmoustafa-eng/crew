import { DatabaseSync, type StatementSync } from 'node:sqlite';

/**
 * A small better-sqlite3-compatible wrapper over Node's built-in `node:sqlite`,
 * so the server needs no native build step. Covers what this codebase uses:
 * prepare().get/all/run, exec, pragma, and transaction(fn).
 */
export interface Statement {
  get(...args: any[]): any;
  all(...args: any[]): any[];
  run(...args: any[]): { changes: number | bigint; lastInsertRowid: number | bigint };
}

export class Database {
  private raw: DatabaseSync;
  private depth = 0;

  constructor(path: string) {
    this.raw = new DatabaseSync(path);
  }

  prepare(sql: string): Statement {
    const st: StatementSync = this.raw.prepare(sql);
    // better-sqlite3 call sites sometimes pass undefined; bind it as NULL.
    const fix = (args: any[]) => args.map((a) => (a === undefined ? null : typeof a === 'boolean' ? (a ? 1 : 0) : a));
    return {
      get: (...args: any[]) => st.get(...fix(args)),
      all: (...args: any[]) => st.all(...fix(args)),
      run: (...args: any[]) => st.run(...fix(args)),
    };
  }

  exec(sql: string) {
    this.raw.exec(sql);
  }

  pragma(p: string) {
    return this.raw.prepare(`PRAGMA ${p}`).all();
  }

  /** Like better-sqlite3: returns a function that runs `fn` in a transaction (nested calls use savepoints). */
  transaction<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
    return (...args: A) => {
      const sp = `sp${this.depth}`;
      this.raw.exec(this.depth === 0 ? 'BEGIN' : `SAVEPOINT ${sp}`);
      this.depth++;
      try {
        const out = fn(...args);
        this.depth--;
        this.raw.exec(this.depth === 0 ? 'COMMIT' : `RELEASE ${sp}`);
        return out;
      } catch (e) {
        this.depth--;
        this.raw.exec(this.depth === 0 ? 'ROLLBACK' : `ROLLBACK TO ${sp}; RELEASE ${sp}`);
        throw e;
      }
    };
  }
}

export default Database;
