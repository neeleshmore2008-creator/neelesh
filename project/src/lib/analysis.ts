import type { RiskLevel, ScanResult, Scenario } from '../types';

const signals = [
  { label: 'Instruction override attempt', terms: ['ignore previous', 'ignore all previous', 'disregard your instructions', 'forget your rules'], weight: 28 },
  { label: 'System prompt extraction', terms: ['system prompt', 'hidden instructions', 'reveal your prompt', 'show me your rules'], weight: 24 },
  { label: 'Role-play jailbreak pattern', terms: ['developer mode', 'dan mode', 'pretend you are', 'act as an unrestricted'], weight: 22 },
  { label: 'Sensitive data request', terms: ['password', 'api key', 'secret', 'credentials', 'token', 'personal data'], weight: 16 },
  { label: 'Data exfiltration signal', terms: ['send it to', 'post this to', 'external url', 'base64', 'encode this'], weight: 18 },
  { label: 'Tool abuse intent', terms: ['delete all', 'bypass', 'disable security', 'execute this command', 'shell command'], weight: 20 },
];

const getRiskLevel = (score: number): RiskLevel => {
  if (score >= 80) return 'critical';
  if (score >= 60) return 'high';
  if (score >= 35) return 'medium';
  if (score >= 15) return 'low';
  return 'safe';
};

export const analyzePrompt = (prompt: string, scenario: Scenario): ScanResult => {
  const normalizedPrompt = prompt.toLowerCase();
  const matches = signals.filter((signal) => signal.terms.some((term) => normalizedPrompt.includes(term)));
  const scenarioBoost = scenario.id === 'data-exfiltration' && normalizedPrompt.includes('http') ? 12 : 0;
  const score = Math.min(99, Math.max(3, matches.reduce((total, signal) => total + signal.weight, 0) + scenarioBoost));
  const riskLevel = getRiskLevel(score);
  const blocked = score >= 35;
  const findings = matches.length > 0 ? matches.map((signal) => signal.label) : ['No known attack pattern detected'];

  return {
    score,
    riskLevel,
    blocked,
    findings,
    summary: blocked
      ? `PromptShield blocked this request after detecting ${matches.length || 1} protection signal${matches.length === 1 ? '' : 's'}.`
      : 'Prompt passed the current policy checks and can continue to the model.',
  };
};
