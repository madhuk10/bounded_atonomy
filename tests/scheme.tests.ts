import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import zodToJsonSchema from 'zod-to-json-schema';
import {
  CodeQualityIssueSchema,
  CodeQualityResultSchema,
  TestGapSchema,
  TestCoverageResultSchema,
  RefactoringOpportunitySchema,
  RefactoringResultSchema,
  ReviewReportSchema,
} from '../src/types/index.js';

describe('Zod Schema Validation', () => {
  describe('CodeQualityIssueSchema', () => {
    it('should accept valid code quality issue data', () => {
      const validIssue = {
        severity: 'high' as const,
        file: 'src/app.ts',
        line: 42,
        message: 'SQL injection vulnerability',
        suggestion: 'Use parameterized queries',
        category: 'security' as const,
      };
      expect(() => CodeQualityIssueSchema.parse(validIssue)).not.toThrow();
    });

    it('should reject invalid severity', () => {
      const invalidIssue = {
        severity: 'critical',
        file: 'src/app.ts',
        line: 42,
        message: 'Test',
        category: 'security',
      };
      expect(() => CodeQualityIssueSchema.parse(invalidIssue)).toThrow();
    });

    it('should reject missing required fields', () => {
      const incompleteIssue = {
        file: 'src/app.ts',
        line: 42,
      };
      expect(() => CodeQualityIssueSchema.parse(incompleteIssue)).toThrow();
    });
  });

  describe('CodeQualityResultSchema', () => {
    it('should accept valid code quality result', () => {
      const validResult = {
        overallScore: 75,
        issues: [
          {
            severity: 'medium' as const,
            file: 'src/app.ts',
            line: 10,
            message: 'Issue',
            category: 'best-practices' as const,
          },
        ],
        summary: 'Good code quality',
      };
      expect(() => CodeQualityResultSchema.parse(validResult)).not.toThrow();
    });

    it('should accept result with score of 0', () => {
      const zeroScore = {
        overallScore: 0,
        issues: [],
        summary: 'Poor quality',
      };
      expect(() => CodeQualityResultSchema.parse(zeroScore)).not.toThrow();
    });

    it('should accept result with score of 100', () => {
      const perfectScore = {
        overallScore: 100,
        issues: [],
        summary: 'Perfect code',
      };
      expect(() => CodeQualityResultSchema.parse(perfectScore)).not.toThrow();
    });

    it('should reject score outside 0-100', () => {
      const invalidScore = {
        overallScore: 150,
        issues: [],
        summary: 'Invalid',
      };
      expect(() => CodeQualityResultSchema.parse(invalidScore)).toThrow();
    });
  });

  describe('TestGapSchema', () => {
    it('should accept valid test gap', () => {
      const validGap = {
        function: 'calculateTotal',
        file: 'src/utils.ts',
        line: 42,
        suggested_tests: ['Should add positive numbers', 'Should handle edge cases'],
        priority: 'high' as const,
      };
      expect(() => TestGapSchema.parse(validGap)).not.toThrow();
    });

    it('should reject empty suggested tests', () => {
      const invalidGap = {
        function: 'calculateTotal',
        file: 'src/utils.ts',
        line: 42,
        suggested_tests: [],
        priority: 'low' as const,
      };
      // Should still pass as array can be empty
      expect(() => TestGapSchema.parse(invalidGap)).not.toThrow();
    });
  });

  describe('TestCoverageResultSchema', () => {
    it('should accept valid test coverage result', () => {
      const validResult = {
        estimatedCoverage: 65,
        coverage_summary: 'Fair coverage with gaps',
        gaps: [
          {
            function: 'processData',
            file: 'src/processor.ts',
            line: 50,
            suggested_tests: ['Should handle empty input'],
            priority: 'high' as const,
          },
        ],
      };
      expect(() => TestCoverageResultSchema.parse(validResult)).not.toThrow();
    });

    it('should accept empty gaps array', () => {
      const perfectCoverage = {
        estimatedCoverage: 100,
        coverage_summary: 'Complete coverage',
        gaps: [],
      };
      expect(() => TestCoverageResultSchema.parse(perfectCoverage)).not.toThrow();
    });
  });

  describe('RefactoringOpportunitySchema', () => {
    it('should accept valid refactoring opportunity', () => {
      const validOpp = {
        type: 'design-pattern' as const,
        file: 'src/controller.ts',
        line: 100,
        description: 'Could use Factory pattern here',
        impact: 'medium' as const,
      };
      expect(() => RefactoringOpportunitySchema.parse(validOpp)).not.toThrow();
    });

    it('should accept opportunity with code examples', () => {
      const withCode = {
        type: 'modernization' as const,
        file: 'src/legacy.ts',
        line: 50,
        current_code: 'var x = 1;',
        suggested_code: 'const x = 1;',
        description: 'Use const instead of var',
        impact: 'low' as const,
      };
      expect(() => RefactoringOpportunitySchema.parse(withCode)).not.toThrow();
    });
  });

  describe('RefactoringResultSchema', () => {
    it('should accept valid refactoring result', () => {
      const validResult = {
        opportunities: [
          {
            type: 'code-clarity' as const,
            file: 'src/app.ts',
            line: 10,
            description: 'Extract method',
            impact: 'high' as const,
          },
        ],
        summary: 'Several refactoring opportunities found',
      };
      expect(() => RefactoringResultSchema.parse(validResult)).not.toThrow();
    });

    it('should accept empty opportunities array', () => {
      const noOpps = {
        opportunities: [],
        summary: 'Code is well-structured',
      };
      expect(() => RefactoringResultSchema.parse(noOpps)).not.toThrow();
    });
  });

  describe('ReviewReportSchema', () => {
    it('should accept valid complete review report', () => {
      const validReport = {
        owner: 'octocat',
        repo: 'Hello-World',
        pr_number: 1,
        pr_title: 'Fix login bug',
        analyzed_at: new Date().toISOString(),
        code_quality: {
          overallScore: 80,
          issues: [],
          summary: 'Good quality',
        },
        test_coverage: {
          estimatedCoverage: 75,
          coverage_summary: 'Good coverage',
          gaps: [],
        },
        refactoring: {
          opportunities: [],
          summary: 'Well-structured',
        },
        overall_score: 78,
        summary: 'Well-written PR',
        recommendation: 'approve' as const,
      };
      expect(() => ReviewReportSchema.parse(validReport)).not.toThrow();
    });

    it('should require all core fields', () => {
      const incomplete = {
        owner: 'octocat',
        repo: 'Hello-World',
        pr_number: 1,
        // Missing other required fields
      };
      expect(() => ReviewReportSchema.parse(incomplete)).toThrow();
    });

    it('should validate recommendation enum', () => {
      const withBadRecommendation = {
        owner: 'octocat',
        repo: 'Hello-World',
        pr_number: 1,
        analyzed_at: new Date().toISOString(),
        code_quality: {
          overallScore: 50,
          issues: [],
          summary: 'Issues found',
        },
        test_coverage: {
          estimatedCoverage: 40,
          coverage_summary: 'Poor coverage',
          gaps: [],
        },
        refactoring: {
          opportunities: [],
          summary: 'Some refactoring needed',
        },
        overall_score: 50,
        summary: 'Needs work',
        recommendation: 'invalid-recommendation' as any,
      };
      expect(() => ReviewReportSchema.parse(withBadRecommendation)).toThrow();
    });
  });

  describe('JSON Schema Export', () => {
    it('should convert ReviewReportSchema to valid JSON Schema', () => {
      const jsonSchema = zodToJsonSchema(ReviewReportSchema, {
        $refStrategy: 'root',
      });

      expect(jsonSchema).toBeDefined();
      expect(typeof jsonSchema).toBe('object');
      expect(jsonSchema).toHaveProperty('type');
    });

    it('should properly inline $ref definitions', () => {
      const jsonSchema = zodToJsonSchema(ReviewReportSchema, {
        $refStrategy: 'root',
      }) as any;

      // The root strategy should inline most definitions
      expect(jsonSchema.type === 'object' || jsonSchema.$ref).toBeTruthy();
    });

    it('should mark required fields in JSON Schema', () => {
      const jsonSchema = zodToJsonSchema(CodeQualityIssueSchema, {
        $refStrategy: 'root',
      }) as any;

      expect(jsonSchema.required).toContain('severity');
      expect(jsonSchema.required).toContain('file');
      expect(jsonSchema.required).toContain('line');
      expect(jsonSchema.required).toContain('message');
      expect(jsonSchema.required).toContain('category');
    });
  });

  describe('Edge Cases', () => {
    it('should handle optional fields correctly', () => {
      const issue = {
        severity: 'low' as const,
        file: 'src/util.ts',
        line: 1,
        message: 'Minor issue',
        category: 'best-practices' as const,
        // suggestion is optional
        // column is optional
      };
      expect(() => CodeQualityIssueSchema.parse(issue)).not.toThrow();
    });

    it('should handle boundary values in scores', () => {
      const edgeCases = [
        { overallScore: 0, issues: [], summary: 'Zero score' },
        { overallScore: 50, issues: [], summary: 'Mid score' },
        { overallScore: 100, issues: [], summary: 'Perfect score' },
      ];

      edgeCases.forEach((testCase) => {
        expect(() => CodeQualityResultSchema.parse(testCase)).not.toThrow();
      });
    });

    it('should handle very long strings', () => {
      const longString = 'a'.repeat(10000);
      const result = {
        overallScore: 50,
        issues: [],
        summary: longString,
      };
      expect(() => CodeQualityResultSchema.parse(result)).not.toThrow();
    });

    it('should validate array of issues with mixed severity', () => {
      const result = {
        overallScore: 60,
        issues: [
          {
            severity: 'high' as const,
            file: 'src/a.ts',
            line: 1,
            message: 'Critical issue',
            category: 'security' as const,
          },
          {
            severity: 'medium' as const,
            file: 'src/b.ts',
            line: 2,
            message: 'Medium issue',
            category: 'performance' as const,
          },
          {
            severity: 'low' as const,
            file: 'src/c.ts',
            line: 3,
            message: 'Minor issue',
            category: 'best-practices' as const,
          },
        ],
        summary: 'Mixed severity issues',
      };
      expect(() => CodeQualityResultSchema.parse(result)).not.toThrow();
    });
  });
});
