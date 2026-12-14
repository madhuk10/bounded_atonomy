# Code Review Report

## Pull Request
- **Repository**: udacity/cd14715-simple-todo-app
- **PR Number**: #2
- **Title**: Add search functionality for todos
- **Analyzed**: 2026-12-14T00:00:00Z
- **Overall Score**: 15/100

## Summary
PR #2 adds keyword search, status filtering and per-user listing to src/todo.ts. All three new functions build SQL by string interpolation or concatenation, which creates three separate SQL injection vulnerabilities (CWE-89, lines 121, 132, 143). They contradict the parameterized db.query(query, [id]) pattern that deleteTodo already uses. getTodosByUser also has no ownership check, so it is likely an IDOR, though that depends on call sites the reviewers could not see. Other problems: `completed` is typed as a string, results are cast with `as Todo[]`, queries have no LIMIT, there is no input validation, no error handling, and no LIKE wildcard escaping. The PR adds no tests, so coverage of the new code is about 0%. The repo was not available locally, so the subagents worked from the PR diff. Reachability, authorization and schema findings should be confirmed. Overall score is 15/100, driven by the code quality score of 18, an estimated 0% test coverage, and a heavy penalty for the injection flaws. The fixes are mechanical: parameterize the queries, make `completed` a boolean, consolidate into a findTodos(filter) helper, enforce authorization, and add injection and authorization tests.

## Recommendation
**REQUEST-CHANGES**

---

## Code Quality Analysis
**Score**: 18/100

All three new functions (searchTodos, searchTodosByStatus, getTodosByUser) build SQL via string interpolation or concatenation, creating three SQL injection sinks (CWE-89). This contradicts the parameterized pattern already used by deleteTodo in the same file. getTodosByUser also lacks any ownership check (likely IDOR). The queries also have no LIMIT, use SELECT * with leading-wildcard LIKE, take a string for a boolean field, and use unsafe `as Todo[]` casts. The repo was not available locally to the subagents, so findings come from the PR diff; reachability and authorization findings need confirmation against call sites.

### Strengths
- Feature scope matches the PR description: keyword search, status filter and per-user listing are all delivered
- Functions are async with explicit Promise<Todo[]> return types and have JSDoc blocks
- Change is small and isolated to one file, so it is easy to review and fix
- A safe parameterized pattern already exists in deleteTodo, so remediation is mechanical

### Areas for Improvement
- Parameterize all three queries (merge blocker)
- Enforce authorization/ownership for getTodosByUser and scope search functions to the calling user
- Change completed to boolean, add input validation, and escape LIKE wildcards
- Add LIMIT/OFFSET/ORDER BY and select explicit columns
- Replace `as Todo[]` with typed queries or a row mapper, and add error handling
- Add injection and authorization tests plus a lint/Semgrep guard against string-built SQL
- Remove stale VULNERABILITY comments once fixed

### Issues Found (14)
#### HIGH: security
- **File**: src/todo.ts:121
- **Message**: SQL injection (CWE-89) in searchTodos: `keyword` is interpolated twice into LIKE clauses. Payloads such as `%' OR '1'='1` or a UNION SELECT can alter the query and expose other tables.
- **Suggestion**: Bind the value as a parameter: db.query("SELECT ... WHERE title LIKE ? ESCAPE '!' OR description LIKE ? ESCAPE '!'", [pattern, pattern]) with pattern = `%${escapeLike(keyword.trim())}%`.

#### HIGH: security
- **File**: src/todo.ts:132
- **Message**: SQL injection (CWE-89) in searchTodosByStatus: `completed` (typed string) is concatenated into a numeric context with no quotes, so payloads like `1 OR 1=1` need no quote character to work.
- **Suggestion**: Change the parameter type to boolean and bind it: db.query('SELECT ... WHERE completed = ?', [completed ? 1 : 0]). Parse any string at the HTTP boundary.

#### HIGH: security
- **File**: src/todo.ts:143
- **Message**: SQL injection (CWE-89) in getTodosByUser: `userId` is interpolated into a quoted literal; `' OR '1'='1` returns every user's todos and UNION payloads can read other tables.
- **Suggestion**: Use `WHERE ut.user_id = ?` with [userId] and validate the userId format.

#### HIGH: security
- **File**: src/todo.ts:141
- **Message**: Broken access control / IDOR (CWE-639, CWE-862): getTodosByUser trusts a caller-supplied userId with no ownership check, and searchTodos/searchTodosByStatus query all users' todos with no tenant scoping. Reachability depends on call sites, which were not visible.
- **Suggestion**: Derive the user from the authenticated session, enforce requestedUserId === session.userId (or admin) at the boundary and return 403 otherwise; add a required owner parameter and user_todos join to the search functions.

#### MEDIUM: security
- **File**: src/todo.ts:121
- **Message**: LIKE wildcards (% and _) in the keyword are not neutralized, so even a parameterized query lets users match all rows or force expensive scans; an empty keyword becomes %% and matches everything.
- **Suggestion**: Escape %, _ and the escape character, add an ESCAPE clause, and reject empty or overlong keywords.

#### MEDIUM: performance
- **File**: src/todo.ts:121
- **Message**: Unbounded result sets with no LIMIT/OFFSET/ORDER BY (also lines 132 and 143) enable memory/resource exhaustion and make pagination impossible.
- **Suggestion**: Accept limit/offset, clamp limit to a maximum (e.g. 100), and add a stable ORDER BY.

#### MEDIUM: performance
- **File**: src/todo.ts:121
- **Message**: Leading-wildcard LIKE across two columns joined by OR forces a full table scan on every search; SELECT * also fetches unneeded columns.
- **Suggestion**: Use full-text search (Postgres tsvector/pg_trgm, SQLite FTS5, MySQL FULLTEXT) and select explicit columns.

#### MEDIUM: best-practices
- **File**: src/todo.ts:130
- **Message**: `completed: string` where the domain value is boolean: this type is what enables the injection at line 132 and pushes parsing onto every caller.
- **Suggestion**: Use `completed: boolean` and parse query-string values at the HTTP boundary.

#### MEDIUM: best-practices
- **File**: src/todo.ts:123
- **Message**: Unsafe `rows as Todo[]` casts (also lines 134 and 145) bypass type checking; schema drift or 0/1 booleans would pass compilation and fail at runtime.
- **Suggestion**: Use db.query<Todo>(...) generics or an explicit row mapper (completed: Boolean(row.completed)); optionally validate with zod.

#### MEDIUM: best-practices
- **File**: src/todo.ts:119
- **Message**: No input validation on keyword, completed or userId (empty/whitespace values, no length cap, no ID format check); TypeScript types are erased at runtime.
- **Suggestion**: Trim and length-check keyword, validate userId against the expected ID format, and throw typed validation errors.

#### MEDIUM: best-practices
- **File**: src/todo.ts:132
- **Message**: Inconsistent with the secure pattern in deleteTodo: three different SQL construction styles are introduced (template literal, concatenation, quoted template), which future contributors may copy.
- **Suggestion**: Use db.query(sql, params) everywhere and add a lint/Semgrep rule forbidding template or concatenated SQL in db.query calls.

#### LOW: security
- **File**: src/todo.ts:122
- **Message**: No error handling around db.query (also lines 133 and 144); raw driver errors from injection probing may leak query text and schema if surfaced to clients (CWE-209).
- **Suggestion**: Catch at the data layer, log server-side, and throw a generic domain error.

#### LOW: maintainability
- **File**: src/todo.ts:119
- **Message**: Three near-identical functions repeat the build-query/run/cast skeleton and cannot combine filters; naming is inconsistent (search* vs get*).
- **Suggestion**: Consolidate into findTodos(filter) with a parameterized WHERE builder.

#### LOW: maintainability
- **File**: src/todo.ts:115
- **Message**: Stale warning comments (JSDoc VULNERABILITY notes and `// VULNERABLE` comments at lines 120, 131, 142) document defects in the code and will be misleading once fixed.
- **Suggestion**: Remove them in the same commit as the fix and replace with accurate JSDoc (@param, @returns).

---

## Test Coverage Analysis
**Estimated Coverage**: 0%

The PR changes only src/todo.ts (+33 lines) and adds no tests, so coverage of the three new exported functions is estimated at 0% (0 of 3 functions, about 0 of 33 lines, no branch coverage). The repo was not available locally, so existing tests elsewhere could not be checked. Line coverage would also understate the risk: the real gaps are behavioral (SQL injection, authorization, input validation), and the injection/parameterization tests should fail against the current code.

### Coverage Gaps (3)
#### getTodosByUser (high)
- **File**: src/todo.ts:141
- **Suggested Tests**:
  - Happy path: getTodosByUser('42') returns mocked rows; assert query contains JOIN user_todos and ut.user_id
  - Empty result: user with no todos returns [] (not undefined/null)
  - Parameterized call: expect(sql).not.toContain('42') and expect(params).toEqual(['42'])
  - Injection payload "' OR '1'='1": SQL string is identical to the benign case and payload appears only in params
  - Injection payload "1' UNION SELECT * FROM users --": same assertion
  - Authorization: caller A requesting user B's todos is rejected (it.todo until a caller identity parameter exists)
  - Invalid userId ('', '   ', null, undefined) throws a validation error and db.query is not called
  - Result shape contains only todo columns, not user_todos columns (integration test)
  - DB error: db.query rejection propagates or is wrapped consistently

#### searchTodosByStatus (high)
- **File**: src/todo.ts:130
- **Suggested Tests**:
  - Happy path 'true' and 'false' return mocked rows and filter on completed
  - Parameterized call: expect(sql).not.toMatch(/completed\s*=\s*true/i) and expect(params).toEqual([true])
  - Injection payload '1 OR 1=1' is rejected or only passed via params; SQL never contains OR 1=1
  - Injection payload 'true; DROP TABLE todos' is rejected and db.query is not called
  - Subquery payload '(SELECT 1)' is rejected
  - Invalid values ('', 'maybe', '2', 'null', null, undefined) throw a validation error and db.query is not called
  - Case/format variants ('TRUE', 'True', '1', '0') map to the documented boolean/integer set
  - Empty result returns []
  - DB error propagates or is wrapped
  - Contract test for string vs boolean parameter type

#### searchTodos (high)
- **File**: src/todo.ts:119
- **Suggested Tests**:
  - Happy path: searchTodos('milk') returns mocked rows
  - Query matches both title LIKE and description LIKE
  - Empty result returns []
  - Parameterized call: expect(sql).not.toContain('milk'); expect(params).toEqual(['%milk%','%milk%'])
  - Injection payload "%' OR '1'='1": sql does not contain "OR '1'='1"; payload stays in params
  - Payloads "'; DROP TABLE todos; --" and "' UNION SELECT * FROM users --" produce SQL identical to a benign keyword
  - LIKE wildcards: '100%' and 'a_b' are escaped with an ESCAPE clause if literal matching is intended
  - Empty and whitespace keyword is rejected, returns [], or is trimmed (today '' becomes LIKE '%%' and matches every row)
  - Special characters (O'Brien, double quote, backslash, unicode/emoji) reach params unchanged without throwing
  - Very long keyword (10,000 chars) is limited or passed safely
  - DB error: mockRejectedValue(new Error('db down')) rejects as expected
  - db.query called exactly once

### Critical Paths
- SQL injection in searchTodos (line 121), searchTodosByStatus (line 132) and getTodosByUser (line 143)
- Missing authorization in getTodosByUser: any caller can read any user's todos
- No input validation: completed is a free-form string, and empty/whitespace/non-string values are unhandled
- LIKE wildcard (% and _) handling is untested and unescaped
- db.query error handling and the unchecked `as Todo[]` cast

### Recommendations
- Parameterize all three queries first, then write the tests; the injection tests should fail against the current code and pass after the fix
- Add a shared it.each SQL-injection table ("%' OR '1'='1", '1 OR 1=1', "' OR '1'='1", "'; DROP TABLE todos; --") applied to all three functions
- Add an expectParameterized(call) helper asserting no argument value appears in the SQL text
- Add integration tests against a throwaway SQLite/Postgres instance seeded with two users to prove injection returns zero extra rows
- Add an ESLint/Semgrep guard against template literals or concatenation inside db.query(
- Set a coverage threshold on src/todo.ts and block PR #2 until tests exist
- Add a baseline test suite for existing functions such as deleteTodo

---

## Refactoring Opportunities
The three added functions (lines 115-146) repeat the same skeleton: hand-build a SQL string, call db.query, cast to Todo[]. All three are injectable, so the refactor and the security fix are the same change: parameterize every query and collapse the functions onto one typed findTodos(filter) helper.

### Opportunities (10)
#### modernization (high impact)
- **File**: src/todo.ts:121
- **Description**: Parameterize all three queries (lines 121, 132, 143) to match deleteTodo's db.query(query, [id]) convention; escape LIKE wildcards so % and _ match literally.
- **Current**:
```
const query = `SELECT * FROM todos WHERE title LIKE '%${keyword}%' OR description LIKE '%${keyword}%'`;
const rows = await db.query(query);
```
- **Suggested**:
```
const escapeLike = (s: string) => s.replace(/[\\%_]/g, "\\$&");
const pattern = `%${escapeLike(keyword)}%`;
const rows = await db.query<Todo>(
  "SELECT * FROM todos WHERE title LIKE ? ESCAPE '\\' OR description LIKE ? ESCAPE '\\'",
  [pattern, pattern]
);
```

#### design-pattern (high impact)
- **File**: src/todo.ts:119
- **Description**: Replace searchTodos, searchTodosByStatus and getTodosByUser with one findTodos(filter) that appends fixed SQL fragments and pushes values into params. This removes the duplication and allows combined filters (keyword + status + user). Keep thin wrappers for existing callers.
- **Current**:
```
export async function searchTodos(keyword: string): Promise<Todo[]> { ... }
export async function searchTodosByStatus(completed: string): Promise<Todo[]> { ... }
export async function getTodosByUser(userId: string): Promise<Todo[]> { ... }
```
- **Suggested**:
```
export interface TodoFilter {
  readonly keyword?: string;
  readonly completed?: boolean;
  readonly userId?: string;
}

export async function findTodos(filter: TodoFilter = {}): Promise<Todo[]> {
  const joins: string[] = [];
  const where: string[] = [];
  const params: unknown[] = [];

  if (filter.userId !== undefined) {
    joins.push("JOIN user_todos ut ON ut.todo_id = t.id");
    where.push("ut.user_id = ?");
    params.push(filter.userId);
  }
  if (filter.completed !== undefined) {
    where.push("t.completed = ?");
    params.push(filter.completed ? 1 : 0);
  }
  if (filter.keyword) {
    const pattern = `%${escapeLike(filter.keyword)}%`;
    where.push("(t.title LIKE ? ESCAPE '\\' OR t.description LIKE ? ESCAPE '\\')");
    params.push(pattern, pattern);
  }

  const sql =
    `SELECT t.* FROM todos t ${joins.join(" ")}` +
    (where.length ? ` WHERE ${where.join(" AND ")}` : "");
  return db.query<Todo>(sql, params);
}

export const searchTodos = (keyword: string) => findTodos({ keyword });
export const getTodosByUser = (userId: string) => findTodos({ userId });
```

#### modernization (high impact)
- **File**: src/todo.ts:130
- **Description**: completed should be a boolean, not a string; the string type is what makes the concatenation at line 132 exploitable. Parse query-string values once at the HTTP boundary.
- **Current**:
```
export async function searchTodosByStatus(completed: string): Promise<Todo[]> {
  const sql = "SELECT * FROM todos WHERE completed = " + completed;
```
- **Suggested**:
```
export const findTodosByStatus = (completed: boolean) => findTodos({ completed });

// at the boundary (route handler):
const parseBool = (v: unknown): boolean | undefined =>
  v === "true" ? true : v === "false" ? false : undefined;
```

#### modernization (medium impact)
- **File**: src/todo.ts:123
- **Description**: Replace `rows as Todo[]` casts (lines 123, 134, 145) with a typed db.query<Todo> generic, or a single cast inside one helper.
- **Current**:
```
const rows = await db.query(query);
return rows as Todo[];
```
- **Suggested**:
```
return db.query<Todo>(sql, params);

// fallback if the driver cannot be generic:
async function queryTodos(sql: string, params: readonly unknown[] = []): Promise<Todo[]> {
  return (await db.query(sql, [...params])) as Todo[];
}
```

#### redundancy (medium impact)
- **File**: src/todo.ts:122
- **Description**: Identical query-and-cast skeleton repeated three times (lines 122-123, 133-134, 144-145). The findTodos consolidation and typed query remove it; otherwise extract a queryTodos helper.
- **Current**:
```
const rows = await db.query(query);
return rows as Todo[];
```
- **Suggested**:
```
return queryTodos(sql, params);
```

#### dead-code (medium impact)
- **File**: src/todo.ts:115
- **Description**: Stale VULNERABILITY JSDoc notes (lines 115-118, 125-129, 136-140) and `// VULNERABLE` comments (lines 120, 131, 142) become false once queries are parameterized and mislead readers; remove them in the fix commit.
- **Current**:
```
// VULNERABLE: Direct string interpolation in SQL query
```
- **Suggested**:
```
/** Values are always bound as parameters. Never build SQL from caller input. */
```

#### code-clarity (low impact)
- **File**: src/todo.ts:115
- **Description**: JSDoc is one line restating the function name, with no @param/@returns and no mention that keyword search covers title and description or that getTodosByUser uses the user_todos join.
- **Current**:
```
/**
 * Searches todos by keyword
 */
```
- **Suggested**:
```
/**
 * Finds todos matching all supplied filters (AND semantics).
 * @param filter.keyword   matches title or description
 * @param filter.completed true/false to filter by status; omit for both
 * @param filter.userId    only todos assigned to this user via user_todos
 * @returns matching todos; an empty array when none match
 */
```

#### code-clarity (low impact)
- **File**: src/todo.ts:132
- **Description**: Inconsistent naming and column lists: the SQL variable is `query` on lines 121 and 143 but `sql` on line 132 (deleteTodo uses `query`); line 132 uses SELECT * while line 143 uses t.*. Pick one name and select explicit columns.
- **Current**:
```
const sql = "SELECT * FROM todos WHERE completed = " + completed;
```
- **Suggested**:
```
const query = "SELECT id, title, description, completed FROM todos WHERE completed = ?";
```

#### design-pattern (low impact)
- **File**: src/todo.ts:123
- **Description**: Add a single row mapper for DB-to-domain conversion so completed (0/1) becomes a real boolean and the cast is replaced by something that can fail visibly. Depends on the actual schema and driver.
- **Current**:
```
return rows as Todo[];
```
- **Suggested**:
```
const toTodo = (r: TodoRow): Todo => ({ ...r, completed: Boolean(r.completed) });
return (await db.query<TodoRow>(sql, params)).map(toTodo);
```

#### design-pattern (low impact)
- **File**: src/todo.ts:119
- **Description**: If todo.ts keeps growing, group data access behind a TodoRepository interface (findTodos, deleteTodo, ...) so the SQL lives in one place and the data layer is easy to fake in tests. Optional for now; findTodos is enough.
- **Current**:
```
export async function searchTodos(...) { ... }
```
- **Suggested**:
```
export interface TodoRepository {
  findTodos(filter?: TodoFilter): Promise<Todo[]>;
  deleteTodo(id: string): Promise<void>;
}
```

### Priorities
- High: parameterize every query and change completed to boolean (closes the injection holes)
- High: merge the three functions into findTodos(filter) with a parameterized WHERE builder; keep thin wrappers if needed for existing callers
- Medium: use db.query<T> generics instead of `as Todo[]`, and delete the stale VULNERABLE comments in the same commit
- Low: JSDoc and naming cleanup, then a row mapper and repository pattern if the schema or file growth justifies them

### Modernization Suggestions
- Use db.query<T>(sql, params) generics instead of `as Todo[]`
- Use boolean for completed at the API boundary and parse query strings once at the HTTP layer
- Use a readonly filter/options object instead of positional string arguments
- Type params as readonly unknown[]
- Return db.query<Todo>(...) directly; async/await plus a cast adds nothing
- Add SQL-injection regression tests and a lint guard against string-built SQL

---

*Report generated by Multi-Agent Code Review System*
