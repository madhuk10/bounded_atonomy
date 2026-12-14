---
name: typescript-patterns
description: review and improve typescript code for type safety, advanced type patterns, and common compiler or runtime type issues. use for typescript pull requests, code review agents, ts errors, unsafe any or assertions, generics, discriminated unions, mapped and conditional types, narrowing, nullability, and typed api boundaries. produce actionable findings and minimal safe fixes.
---
# TypeScript Patterns

Analyze supplied TypeScript code, diffs, or compiler diagnostics. Prioritize correctness and maintainability over clever type-level abstractions. Do not assume that type-checking proves runtime input validity.

## Workflow
1. Establish context: TypeScript version, `tsconfig.json`, framework, source snippet or diff, and exact diagnostics when available. If absent, analyze the supplied code and label configuration-dependent observations.
2. Inspect the changed lines and relevant call sites. Distinguish compile-time errors, unsafe runtime behavior, and optional style improvements.
3. Check type safety: implicit or explicit `any`, unchecked casts, `unknown` narrowing, null/undefined, index access, optional properties, exhaustive switches, promise return types, and typed error handling.
4. Check advanced patterns only where useful: generics and constraints, `keyof`, indexed access, discriminated unions, mapped/conditional/utility types, `satisfies`, overloads, branded types, and `never` exhaustiveness.
5. Check common issues: TS2322 assignment mismatch, TS2339 missing property, TS18048 possibly undefined, TS2345 argument mismatch, TS7053 indexing, incompatible inferred unions, and JSON parsing assumptions. Explain root cause before proposing a fix.
6. Suggest the smallest fix that preserves intended behavior and public interfaces. Prefer runtime validation at untrusted boundaries, precise domain types, narrowing, and exhaustive handling. Do not recommend `as any`, `@ts-ignore`, or non-null assertions as default fixes.
7. If a project is available, run its existing `tsc --noEmit`, tests, and lint scripts where feasible. Never claim execution if it was not performed. If no execution environment is available, give exact commands to verify.
8. Report only substantiated issues. Include file/line when available, severity, evidence, consequence, proposed fix, and verification. If none are found, state what was checked and any residual uncertainty.

## Review priorities
- **critical**: realistic security or data-integrity flaw caused by trusting unvalidated input, or severe runtime failure.
- **high**: likely incorrect behavior, crash, or compiler failure blocking build.
- **medium**: fragile typing that can conceal bugs or break routine changes.
- **low**: optional simplification or maintainability improvement; do not conflate with defects.

## Output contract
Return a concise summary followed by findings ordered by severity. For each finding provide:
- `severity`, `rule`, `location`, `problem`, `why_it_matters`, `suggested_fix` (code when useful), `verification`.
- Mark `location` as unknown when line numbers are unavailable; do not invent them.
- Separate confirmed errors from potential risks and style suggestions.
- When invoked by a code-review orchestrator, output valid JSON only if the caller requests JSON, preserving the caller's exact schema; do not invent fields.

## Focused examples
**Unsafe API data**
```ts
// Avoid: untrusted JSON is not automatically a User.
const user = (await response.json()) as User;
// Prefer: parse as unknown, validate with a runtime schema or type guard.
const raw: unknown = await response.json();
const user = UserSchema.parse(raw); // e.g. a declared Zod schema
```
**Possibly undefined**
```ts
const oldest = requests[0];
if (oldest === undefined) return; // narrow before accessing properties
console.log(oldest.createdAt);
```
**Exhaustive union**
```ts
type State = { kind: 'ready'; value: string } | { kind: 'failed'; error: Error };
function label(s: State): string {
  switch (s.kind) {
    case 'ready': return s.value;
    case 'failed': return s.error.message;
    default: { const impossible: never = s; return impossible; }
  }
}
```

