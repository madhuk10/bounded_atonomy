import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';

// Error handling
export enum ErrorCodes {
  INVALID_INPUT = 'INVALID_INPUT',
  MCP_CONNECTION_ERROR = 'MCP_CONNECTION_ERROR',
  AGENT_ERROR = 'AGENT_ERROR',
  AGENT_TIMEOUT = 'AGENT_TIMEOUT',
  RETRY_EXHAUSTED = 'RETRY_EXHAUSTED',
  RATE_LIMIT_EXCEEDED = 'RATE_LIMIT_EXCEEDED',
  GITHUB_API_ERROR = 'GITHUB_API_ERROR',
  VALIDATION_ERROR = 'VALIDATION_ERROR',
}

export class ReviewError extends Error {
  constructor(
    message: string,
    public code: ErrorCodes = ErrorCodes.AGENT_ERROR
  ) {
    super(message);
    this.name = 'ReviewError';
  }
}

// Code Quality Analysis Schemas
export const CodeQualityIssueSchema = z.object({
  severity: z.enum(['high', 'medium', 'low']).describe('Issue severity level'),
  file: z.string().describe('File path where issue was found'),
  line: z.number().describe('Line number of the issue'),
  column: z.number().optional().describe('Column number of the issue'),
  message: z.string().describe('Description of the issue'),
  suggestion: z.string().optional().describe('Recommended fix'),
  category: z.enum(['security', 'performance', 'maintainability', 'best-practices']).describe('Issue category'),
});

export const CodeQualityResultSchema = z.object({
  overallScore: z.number().min(0).max(100).describe('Overall code quality score'),
  issues: z.array(CodeQualityIssueSchema).describe('List of code quality issues found'),
  summary: z.string().describe('Summary of code quality analysis'),
  strengths: z.array(z.string()).optional().describe('Code quality strengths'),
  areas_for_improvement: z.array(z.string()).optional().describe('Areas to improve'),
});

// Test Coverage Analysis Schemas
export const TestGapSchema = z.object({
  function: z.string().describe('Function or method name without test coverage'),
  file: z.string().describe('File path containing the untested function'),
  line: z.number().describe('Line number where function is defined'),
  suggested_tests: z.array(z.string()).describe('Specific test cases suggested'),
  priority: z.enum(['high', 'medium', 'low']).describe('Priority level for testing'),
});

export const TestCoverageResultSchema = z.object({
  estimatedCoverage: z.number().min(0).max(100).describe('Estimated overall coverage percentage'),
  coverage_summary: z.string().describe('Summary of test coverage analysis'),
  gaps: z.array(TestGapSchema).describe('List of test coverage gaps'),
  critical_paths: z.array(z.string()).optional().describe('Critical code paths lacking tests'),
  recommendations: z.array(z.string()).optional().describe('Test improvement recommendations'),
});

// Refactoring Schemas
export const RefactoringOpportunitySchema = z.object({
  type: z.enum(['design-pattern', 'modernization', 'code-clarity', 'dead-code', 'redundancy']).describe('Type of refactoring opportunity'),
  file: z.string().describe('File path'),
  line: z.number().describe('Line number'),
  current_code: z.string().optional().describe('Current code snippet'),
  suggested_code: z.string().optional().describe('Suggested refactored code'),
  description: z.string().describe('Explanation of the refactoring opportunity'),
  impact: z.enum(['high', 'medium', 'low']).describe('Expected impact of refactoring'),
});

export const RefactoringResultSchema = z.object({
  opportunities: z.array(RefactoringOpportunitySchema).describe('List of refactoring opportunities'),
  summary: z.string().describe('Summary of refactoring analysis'),
  priorities: z.array(z.string()).optional().describe('Prioritized refactoring recommendations'),
  modernization_suggestions: z.array(z.string()).optional().describe('Modern language feature suggestions'),
});

// Main Review Report Schema
export const ReviewReportSchema = z.object({
  owner: z.string().describe('Repository owner'),
  repo: z.string().describe('Repository name'),
  pr_number: z.number().describe('Pull request number'),
  pr_title: z.string().describe('Pull request title'),
  analyzed_at: z.string().describe('ISO timestamp of analysis'),

  code_quality: CodeQualityResultSchema.describe('Code quality analysis results'),
  test_coverage: TestCoverageResultSchema.describe('Test coverage analysis results'),
  refactoring: RefactoringResultSchema.describe('Refactoring analysis results'),

  overall_score: z.number().min(0).max(100).describe('Overall PR quality score'),
  summary: z.string().describe('Executive summary of the review'),
  recommendation: z.enum(['approve', 'request-changes', 'comment']).describe('Overall recommendation'),
});

export type CodeQualityIssue = z.infer<typeof CodeQualityIssueSchema>;
export type CodeQualityResult = z.infer<typeof CodeQualityResultSchema>;
export type TestGap = z.infer<typeof TestGapSchema>;
export type TestCoverageResult = z.infer<typeof TestCoverageResultSchema>;
export type RefactoringOpportunity = z.infer<typeof RefactoringOpportunitySchema>;
export type RefactoringResult = z.infer<typeof RefactoringResultSchema>;
export type ReviewReport = z.infer<typeof ReviewReportSchema>;

/**
 * JSON Schema for the full report, used with the SDK's `outputFormat` option.
 * Same pattern as the subagent schemas in analysis-results.ts.
 */
export const ReviewReportJSONSchema: Record<string, unknown> =
  (zodToJsonSchema as (s: unknown, options?: unknown) => unknown)(
    ReviewReportSchema,
    { $refStrategy: 'root' }
  ) as Record<string, unknown>;

// Rate Limiter Types
export interface RateLimitConfig {
  requestsPerMinute: number;
  tokensPerMinute: number;
  maxConcurrent: number;
}

export interface RequestRecord {
  timestamp: number;
  tokens: number;
}


