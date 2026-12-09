import type { SystemOverviewResponse } from '../types/system';

const API_BASE = '/api/v1';

export async function fetchSystemOverview(): Promise<SystemOverviewResponse> {
  const response = await fetch(`${API_BASE}/system/overview`, {
    headers: {
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`);
  }

  return response.json() as Promise<SystemOverviewResponse>;
}
