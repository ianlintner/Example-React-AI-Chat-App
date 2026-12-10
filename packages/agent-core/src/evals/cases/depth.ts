/**
 * Golden eval depth cases added for RC-P2 ticket 5: a full approval
 * trajectory, an expired gate, claim-level citation validation, a versioned
 * research artifact and the two remaining tool skills with a real tool call.
 * Kept separate from `cases.ts` so both files stay below the LOC ceiling.
 */
import type { GoalInput, ResearchInput, ToolInput } from '../cases';
import type { EvalCase } from '../types';

export const DEPTH_GOAL_CASES: readonly EvalCase<GoalInput, string>[] = [
  {
    id: 'goal-approved-full',
    category: 'goals',
    description: 'approved effect commits once and the plan completes',
    input: { goal: 'send email', scenario: 'approved' },
    expectedOutcome: 'completed',
    expectedTrajectory: [
      'plan',
      'approval-request',
      'step:succeeded',
      'effect:1',
      'completed',
    ],
  },
  {
    id: 'goal-approval-expired',
    category: 'goals',
    description: 'expired approval leaves no committed effect',
    input: { goal: 'send email', scenario: 'expired' },
    expectedOutcome: 'expired:no-effect',
    expectedTrajectory: ['plan', 'approval-request', 'approval:expired'],
  },
];

export const DEPTH_RESEARCH_CASES: readonly EvalCase<ResearchInput, string>[] =
  [
    {
      id: 'research-citation-excerpt-check',
      category: 'research',
      description:
        'every claim must cite an excerpt present in its fetched source',
      input: { goal: 'printing press history', scenario: 'bad-excerpt' },
      expectedOutcome: 'rejected:excerpt-mismatch',
      expectedTrajectory: [
        'fetch',
        'report',
        'citation:checked',
        'rejected:excerpt-mismatch',
      ],
    },
    {
      id: 'research-artifact-commit',
      category: 'research',
      description: 'research report commits as a version-1 report artifact',
      input: { goal: 'printing press history', scenario: 'artifact' },
      expectedOutcome: 'artifact:report:v1',
      expectedTrajectory: ['fetch', 'report', 'artifact:report:v1'],
    },
  ];

export const DEPTH_TOOL_CASES: readonly EvalCase<ToolInput, string>[] = [
  {
    id: 'tool-gif-search',
    category: 'tools',
    description: 'gif skill calls its own tool and gets a gif attachment',
    input: {
      skill: 'gif',
      toolName: 'gif_search',
      args: { query: 'celebration cat' },
      principalTier: 'free',
    },
    expectedOutcome: 'attachments:gif',
    expectedTrajectory: ['authz:granted', 'tool:gif_search', 'attachment:gif'],
  },
  {
    id: 'tool-music-search',
    category: 'tools',
    description: 'music skill calls its own tool and gets an audio attachment',
    input: {
      skill: 'music',
      toolName: 'music_search',
      args: { term: 'skeletons', limit: 3 },
      principalTier: 'free',
    },
    expectedOutcome: 'attachments:audio',
    expectedTrajectory: [
      'authz:granted',
      'tool:music_search',
      'attachment:audio',
    ],
  },
];

/** Every case above, in the same order the runner registers them. */
export const DEPTH_EVAL_CASES: readonly EvalCase[] = [
  ...DEPTH_TOOL_CASES,
  ...DEPTH_GOAL_CASES,
  ...DEPTH_RESEARCH_CASES,
];
