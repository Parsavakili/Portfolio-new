import assert from 'node:assert/strict';
import test from 'node:test';
import { buildOrchestrationResumeTargets } from './orchestrationResume';

test('restores checkpoint prompt metadata from persisted conversation order', () => {
  const targets = buildOrchestrationResumeTargets([
    { role: 'user', text: 'First task' },
    { role: 'assistant', text: 'Partial', orchestrationData: { jobId: 'job-a', mode: 'symphony-orchestrator' } },
    { role: 'user', text: 'Second task' },
    { role: 'assistant', text: 'Partial paper', orchestrationData: { jobId: 'job-b', mode: 'academic-writer' } },
    { role: 'assistant', text: 'No checkpoint state' },
  ]);
  assert.deepEqual(targets, {
    'job-a': { mode: 'symphony-orchestrator', prompt: 'First task' },
    'job-b': { mode: 'academic-writer', prompt: 'Second task' },
  });
});
