export interface SummaryResult {
  oneLiner: string;
  points: string[];
  keywords: string[];
  rawText: string;
}

export interface SummaryRequest {
  action: "summarize";
  url: string;
  title: string;
}

export interface SummaryResponse {
  success: boolean;
  content?: string;
  error?: string;
  remaining?: number;
}
