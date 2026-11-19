export interface ReportingPeriod {
  start: string;
  end: string;
}

export type AnalyticsReport =
  | { status: 'not_configured' | 'unavailable' }
  | {
    status: 'connected';
    visitors: number;
    pageviews: number;
    daily: { date: string; visitors?: number; pageviews: number }[];
  };

export interface AdminAnalytics {
  period: ReportingPeriod;
  google: AnalyticsReport;
  vercel: AnalyticsReport;
  fetchedAt: string;
}

export interface AnalyticsBreakdown {
  name: string;
  visitors: number;
  pageviews: number;
  vehicleLabel?: string;
}

export type AdminAnalyticsDay =
  | { status: 'invalid_date' | 'not_configured' | 'unavailable' }
  | { status: 'connected'; day: string; routes: AnalyticsBreakdown[]; countries: AnalyticsBreakdown[] };
