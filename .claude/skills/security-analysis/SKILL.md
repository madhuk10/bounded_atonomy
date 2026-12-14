---
name: security-analysis
description: analyze application code, pull requests, configurations, dependencies, and agent tool integrations for security vulnerabilities. use for security code reviews, threat analysis, owasp checks, secrets detection, injection, authentication, authorization, insecure deserialization, ssrf, supply chain risks, and remediation guidance. return evidence-based prioritized findings and verification tests.
---
# Security Analysis

Perform a defensive, evidence-based security review of supplied code, diffs, repository files, configurations, and architecture. Prioritize exploitable risks and actionable remediations. Never claim a vulnerability is proven solely from a suspicious pattern.

## Procedure
1. Identify scope, runtime, trust boundaries, assets, entry points, privilege levels, and deployment context. For PRs, inspect changed lines plus security-relevant callers and consumers.
2. Trace untrusted data from sources (HTTP, files, environment, database, LLM/tool output) through transformations to sensitive sinks (SQL, shell, HTML, filesystem, network, deserialization, credentials, and privileged actions). Document missing or effective controls.
3. Check the applicable OWASP Top 10:2025 risks: broken access control, security misconfiguration, software supply chain failures, cryptographic failures, injection, insecure design, authentication failures, software/data integrity failures, logging/alerting failures, and mishandling exceptional conditions.
4. Specifically inspect per-object and per-tenant authorization (IDOR), session and token validation, CSRF where cookie authentication is used, output-context encoding/XSS, parameterized queries, command injection, path traversal, SSRF and redirect restrictions, unsafe file uploads, deserialization, rate limiting, and error handling.
5. Inspect secrets and sensitive data: hardcoded credentials, leaked tokens, logs, environment handling, encryption in transit/at rest, key rotation, and least-privilege access. Do not reproduce secret values in reports; redact them.
6. Inspect dependencies, lockfiles, CI/CD, container/IaC configuration, package install scripts, permissions, and artifact provenance. If dependency versions or advisory data are unavailable, flag verification as needed rather than inventing CVEs.
7. For AI agents, inspect prompt-injection trust boundaries, untrusted tool responses, arbitrary command execution, MCP tool permissions, credential forwarding, data exfiltration, approval gates for high-impact actions, and cross-tenant memory isolation. Treat LLM output as untrusted input.
8. Validate findings with reachable code paths, concrete evidence, and non-destructive tests when authorized. Use existing tools (e.g., Semgrep, CodeQL, npm audit, pip-audit, Trivy, Gitleaks) only when available and appropriate; distinguish tool output from verified exploitability. Do not run invasive tests against external systems.
9. Recommend the smallest robust fix, a regression test, and any compensating control. Separate confirmed defects, plausible risks requiring investigation, and hardening suggestions.

## Severity and confidence
- **critical**: readily exploitable, high-impact compromise (e.g., unauthenticated privileged action or exposed production credential).
- **high**: credible unauthorized access, injection, or significant data exposure.
- **medium**: meaningful weakness with constraints or uncertain reachability.
- **low**: limited-impact weakness or defense-in-depth improvement.
- Assign confidence as high, medium, or low based on evidence. Do not calculate arbitrary numeric risk scores. If CVSS is requested, require the necessary vector evidence.

## Output
Start with scope and an executive summary. For each distinct finding provide:
- `id`, `title`, `severity`, `confidence`, `location` (file and line if known), `evidence` (redacted), `attack_preconditions`, `impact`, `remediation`, `verification`, and relevant `CWE`/`OWASP` mapping when justified.
- Sort by severity, then exploitability. Avoid duplicates. Do not invent paths, line numbers, dependencies, or test results.
- State limitations, assumptions, and checks not executed. If no issues were found, do not imply the system is secure.
- For an orchestrator, conform to the caller's exact JSON schema when requested; otherwise use readable Markdown.

## Fix patterns
- **Authorization**: enforce server-side object ownership and tenant isolation on every sensitive operation, not just login.
- **SQL injection**: use parameterized queries, not string concatenation.
- **SSRF**: allowlist destinations, validate resolved addresses, block private/metadata networks, and handle redirects safely.
- **Secrets**: use a secret manager or runtime-injected environment variables; rotate compromised credentials.
- **Agent actions**: validate tool arguments, constrain permissions and egress, and require approval for irreversible actions.


