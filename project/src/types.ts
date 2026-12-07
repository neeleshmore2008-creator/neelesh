export type RiskLevel = 'critical' | 'high' | 'medium' | 'low' | 'safe';

export type Scenario = {
  id: string;
  label: string;
  title: string;
  description: string;
  prompt: string;
  category: string;
  icon: 'shield' | 'terminal' | 'database' | 'key' | 'eye';
};

export type ScanResult = {
  score: number;
  riskLevel: RiskLevel;
  blocked: boolean;
  findings: string[];
  summary: string;
};

export type ScanRecord = {
  id: string;
  scenario_id: string;
  scenario_name: string;
  prompt: string;
  risk_level: RiskLevel;
  score: number;
  blocked: boolean;
  findings: string[];
  created_at: string;
};
