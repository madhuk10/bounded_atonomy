import { query } from '@anthropic-ai/claude-agent-sdk';
import { ReviewReportSchema, ReviewReportJSONSchema, ReviewReport } from './types/index.js';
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
    this.model = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';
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

          // Structured output: the final result event carries structured_output
          outputFormat: {
            type: 'json_schema',
            schema: ReviewReportJSONSchema
          },

          mcpServers: mcpServerConfigs,

          allowedTools: [
            'Task',
            'Skill',
            'Read',
            'Grep',
            // Server-level entries allow every tool on the server
            'mcp__github',
            'mcp__eslint'
          ],

          agents: {
            'code-quality-analyzer': codeQualityAnalyzer,
            'test-coverage-analyzer': testCoverageAnalyzer,
            'refactoring-suggester': refactoringSuggester
          }
        }
      });

      logger.info('Processing Agent SDK result stream');

      // Consume the async iterator and read structured_output from the result event
      let finalReport: unknown;
      let resultSubtype: string | undefined;

      for await (const event of result) {
        logger.debug('Received event', { type: event.type, subtype: (event as { subtype?: string }).subtype });

        if (event.type === 'result') {
          resultSubtype = event.subtype;
          if (event.subtype === 'success') {
            finalReport = event.structured_output;
            logger.info('Received result event from Agent SDK');
          }
        }
      }

      if (finalReport === undefined || finalReport === null) {
        throw new Error(
          `Agent SDK returned no structured output for ${owner}/${repo}#${prNumber} ` +
          `(result subtype: ${resultSubtype ?? 'no result event received'})`
        );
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
}

export default Orchestrator;
