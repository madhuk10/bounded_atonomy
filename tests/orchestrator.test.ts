import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock the Agent SDK so no network / API key is needed
const queryMock = vi.fn();
vi.mock('@anthropic-ai/claude-agent-sdk', () => ({
  query: (args: unknown) => queryMock(args),
}));

vi.mock('../src/utils/index.js', () => ({
  logger: { info: vi.fn(), debug: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

import { Orchestrator } from '../src/orchestrator.js';
import { ReviewReportJSONSchema } from '../src/types/index.js';

const validReport = {
  owner: 'acme',
  repo: 'widgets',
  pr_number: 42,
  pr_title: 'Add feature',
  analyzed_at: '2026-01-01T00:00:00.000Z',
  code_quality: {
    overallScore: 80,
    issues: [
      { severity: 'high', file: 'src/a.ts', line: 3, message: 'SQL injection', category: 'security' },
    ],
    summary: 'Mostly fine',
  },
  test_coverage: { estimatedCoverage: 60, coverage_summary: 'Fair', gaps: [] },
  refactoring: { opportunities: [], summary: 'Nothing major' },
  overall_score: 75,
  summary: 'Good PR with one security issue',
  recommendation: 'request-changes',
};

/** Build a fake SDK result stream from a list of events. */
function stream(events: unknown[]) {
  return (async function* () {
    for (const e of events) yield e;
  })();
}

describe('Orchestrator.reviewPullRequest (SDK mocked)', () => {
  beforeEach(() => {
    queryMock.mockReset();
  });

  it('returns the validated report from structured_output', async () => {
    queryMock.mockReturnValue(
      stream([
        { type: 'system', subtype: 'init' },
        { type: 'result', subtype: 'success', structured_output: validReport },
      ])
    );

    const report = await new Orchestrator().reviewPullRequest('acme', 'widgets', 42);

    expect(report).toEqual(validReport);
  });

  it('passes the JSON schema, project settings and skills to the SDK', async () => {
    queryMock.mockReturnValue(
      stream([{ type: 'result', subtype: 'success', structured_output: validReport }])
    );

    await new Orchestrator().reviewPullRequest('acme', 'widgets', 42);

    const { options } = queryMock.mock.calls[0][0];
    expect(options.outputFormat).toEqual({ type: 'json_schema', schema: ReviewReportJSONSchema });
    expect(options.settingSources).toEqual(['project']);
    expect(options.allowedTools).toEqual(expect.arrayContaining(['Skill', 'Read', 'Grep', 'Task']));
    expect(Object.keys(options.agents)).toEqual([
      'code-quality-analyzer',
      'test-coverage-analyzer',
      'refactoring-suggester',
    ]);
  });

  it('throws a clear error when no structured output comes back', async () => {
    queryMock.mockReturnValue(
      stream([{ type: 'result', subtype: 'error_max_structured_output_retries' }])
    );

    await expect(new Orchestrator().reviewPullRequest('acme', 'widgets', 42)).rejects.toThrow(
      /no structured output.*acme\/widgets#42.*error_max_structured_output_retries/
    );
  });

  it('throws when the stream ends without a result event', async () => {
    queryMock.mockReturnValue(stream([{ type: 'system', subtype: 'init' }]));

    await expect(new Orchestrator().reviewPullRequest('acme', 'widgets', 42)).rejects.toThrow(
      /no result event received/
    );
  });

  it('throws when structured output fails schema validation', async () => {
    queryMock.mockReturnValue(
      stream([
        { type: 'result', subtype: 'success', structured_output: { ...validReport, overall_score: 500 } },
      ])
    );

    await expect(new Orchestrator().reviewPullRequest('acme', 'widgets', 42)).rejects.toThrow(
      /validation failed/
    );
  });
});
