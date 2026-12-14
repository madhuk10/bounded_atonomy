import { query } from '@anthropic-ai/claude-agent-sdk';
import { ReviewReportSchema, ReviewReport } from './types/index.js';
import { orchestratorPrompt } from './prompts/index.js';
import { logger } from './utils/index.js';
import mcpServersConfigs from './config/mcp.config.js';
import {
  codeQualityAnalyzer,
  testCoverageAnalyzer,
  refactoringSuggester
} from './agents/index.js';

/**
 * Main Orchestrator for Multi-Agent Code Review System
 */
export class Orchestrator {
  private model: string;

  constructor() {
    this.model = process.env.ANTHROPIC_MODEL || 'claude-opus-4-5-20251101';
  }

  /**
   * Review a pull request using multi-agent analysis
   */
  async reviewPullRequest(
    owner: string,
    repo: string,
    prNumber: number
  ): Promise<ReviewReport> {
    logger.info(`Starting PR review: ${owner}/${repo}#${prNumber}`);

    try {
      logger.info('Invoking Agent SDK with orchestrator prompt and subagents');

      // Get MCP server configurations
      const mcpServerConfigs = mcpServersConfigs;

      // Execute the orchestrator prompt with the Agent SDK
      const result = query({
        prompt: orchestratorPrompt(owner, repo, prNumber),
        options: {
          model: this.model,
          maxTurns: 20,

          // Resolve .claude/ (skills, settings) relative to the project root
          cwd: process.cwd(),
          // Required for the SDK to load .claude/skills from the project
          settingSources: ['project'],

          mcpServers: mcpServerConfigs,

          allowedTools: [
            'Task',
            'Skill',
            'Read',
            'Grep',
            'mcp__github__*',
            'mcp__eslint__*'
          ],

          agents: {
            'code-quality-analyzer': codeQualityAnalyzer,
            'test-coverage-analyzer': testCoverageAnalyzer,
            'refactoring-suggester': refactoringSuggester
          }
        }
      });

      logger.info('Processing Agent SDK result stream');

      // Consume the async iterator and extract the final result
      let finalReport: unknown;
      let lastError: Error | null = null;

      try {
        for await (const event of result) {
          logger.debug('Received event', { type: event.type, subtype: (event as any).subtype });

          // Look for the successful result event
          if (event.type === 'result') {
            const resultEvent = event as any;
            if (resultEvent.subtype === 'success') {
              // Extract structured output or parsed result
              finalReport = resultEvent.structured_output ??
                           (resultEvent.result ? JSON.parse(resultEvent.result) : undefined);
              logger.info('Successfully received final result from Agent SDK');
            } else if (resultEvent.subtype === 'error') {
              lastError = new Error(`Agent execution error: ${resultEvent.error || 'Unknown error'}`);
              logger.error('Agent execution error', resultEvent.error);
            }
          }
        }
      } catch (streamError) {
        logger.error('Error consuming result stream', streamError);
        if (!lastError) {
          lastError = streamError instanceof Error ? streamError : new Error(String(streamError));
        }
      }

      // Validate the final report
      if (!finalReport) {
        logger.warn('No final report received from Agent SDK execution');
        if (lastError) {
          throw lastError;
        }
        // Create a default report as fallback
        return this.createDefaultReport(owner, repo, prNumber, 'No analysis completed');
      }

      logger.debug('Validating final report against schema');
      const validated = ReviewReportSchema.safeParse(finalReport);

      if (validated.success) {
        logger.info('Successfully validated review report');
        return validated.data;
      } else {
        logger.error('Review report validation failed', { message: validated.error.message });
        throw new Error(
          `Review report validation failed: ${validated.error.message}`
        );
      }
    } catch (error) {
      logger.error('Orchestrator error', error);
      throw error;
    }
  }

  /**
   * Create a default report when analysis fails
   */
  private createDefaultReport(owner: string, repo: string, prNumber: number, analysis: string): ReviewReport {
    return {
      owner,
      repo,
      pr_number: prNumber,
      pr_title: `PR #${prNumber}`,
      analyzed_at: new Date().toISOString(),
      code_quality: {
        overallScore: 50,
        issues: [],
        summary: 'Code quality analysis pending',
      },
      test_coverage: {
        estimatedCoverage: 50,
        coverage_summary: 'Test coverage analysis pending',
        gaps: [],
      },
      refactoring: {
        opportunities: [],
        summary: 'Refactoring analysis pending',
      },
      overall_score: 50,
      summary: analysis.substring(0, 500),

      recommendation: 'comment',
    };
  }
}

export default Orchestrator;
