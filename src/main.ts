import { Orchestrator } from './orchestrator.js';
import { ReportGenerator } from './utils/report-generator.js';
import { RateLimiter } from './utils/rate-limiter.js';
import { logger } from './utils/logger.js';


import dotenv from "dotenv";

// Load environment variables from .env
dotenv.config();

/**
 * CLI Entry Point for Multi-Agent Code Review System
 */
async function main(): Promise<void> {
  try {
    // Parse command-line arguments
    const [owner, repo, prNumberStr] = process.argv.slice(2);

    // Validate arguments
    if (!owner || !repo || !prNumberStr) {
      console.error('Usage: npm run dev -- <owner> <repo> <pr-number>');
      console.error('Example: npm run dev -- octocat Hello-World 1');
      process.exit(1);
    }

    // Validate PR number
    const prNumber = parseInt(prNumberStr, 10);
    if (isNaN(prNumber) || prNumber <= 0) {
      console.error('Error: PR number must be a positive integer');
      process.exit(1);
    }

    logger.info(`Code Review CLI: ${owner}/${repo}#${prNumber}`);

    // Validate GitHub token for MCP access
    if (!process.env.GITHUB_TOKEN) {
      console.error('Configuration Error: GITHUB_TOKEN is required for GitHub MCP access');
      console.error('Please set the GITHUB_TOKEN environment variable');
      process.exit(1);
    }

    // Validate authentication
    const hasAnthropicAPI = !!process.env.ANTHROPIC_API_KEY;
    const hasAWSCredentials = !!(
      process.env.AWS_ACCESS_KEY_ID &&
      process.env.AWS_SECRET_ACCESS_KEY &&
      process.env.AWS_REGION
    );

    if (!hasAnthropicAPI && !hasAWSCredentials) {
      console.error('Authentication Error: Missing API credentials');
      console.error('Please configure one of:');
      console.error('  Anthropic API: Set ANTHROPIC_API_KEY');
      console.error('  AWS Bedrock: Set AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_REGION');
      process.exit(1);
    }

    if (hasAnthropicAPI) {
      logger.info('Using Anthropic API authentication');
    } else {
      logger.info('Using AWS Bedrock authentication');
    }

    // Validate model configuration
    if (!process.env.ANTHROPIC_MODEL) {
      console.error('Configuration Error: ANTHROPIC_MODEL not set');
      console.error('Examples:');
      console.error('  Anthropic: ANTHROPIC_MODEL=claude-opus-4-5-20251101');
      console.error('  AWS Bedrock: ANTHROPIC_MODEL=bedrock-claude-opus');
      process.exit(1);
    }

    logger.info(`Model: ${process.env.ANTHROPIC_MODEL}`);

    // Initialize rate limiter
    const rateLimiter = new RateLimiter({
      requestsPerMinute: parseInt(process.env.RATE_LIMIT_REQUESTS_PER_MINUTE || '30', 10),
      tokensPerMinute: parseInt(process.env.RATE_LIMIT_TOKENS_PER_MINUTE || '200000', 10),
      maxConcurrent: parseInt(process.env.MAX_CONCURRENT_REQUESTS || '5', 10),
    });

    // Acquire rate limit slot
    await rateLimiter.acquire(100000);

    try {
      // Create orchestrator and run review
      const orchestrator = new Orchestrator();
      logger.info('Starting pull request analysis...');

      const report = await orchestrator.reviewPullRequest(owner, repo, prNumber);

      // Generate reports
      logger.info('Generating report files...');
      const reportGenerator = new ReportGenerator('reports');
      const reportFiles = await reportGenerator.generateReports(report);

      logger.info('Reports generated successfully:');
      reportFiles.forEach((file) => {
        console.log(`  ✓ ${file}`);
      });

      console.log('\n✓ Code review completed successfully!');
      console.log(`Overall Score: ${report.overall_score}/100`);
      console.log(`Recommendation: ${report.recommendation}`);
    } finally {
      rateLimiter.release();
    }
  } catch (error) {
    // Handle errors gracefully
    if (error instanceof Error) {
      logger.error('Application Error:', error.message);
      console.error(`\n✗ Error: ${error.message}`);

      if (error.message.includes('MCP') || error.message.includes('connection')) {
        console.error('Troubleshooting: Check MCP server configuration and GitHub token');
      }
    } else {
      logger.error('Unknown Error:', error);
      console.error('\n✗ An unexpected error occurred');
    }

    process.exit(1);
  }
}

// Run the CLI
main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
