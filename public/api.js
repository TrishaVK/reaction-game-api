async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    },
    ...options
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const message =
      data?.error?.details?.[0]?.message ||
      data?.error?.message ||
      `Request failed (${response.status})`;
    const error = new Error(message);
    error.status = response.status;
    error.payload = data;
    throw error;
  }

  return data;
}

export function fetchHealth() {
  return requestJson('/api/health');
}

export function fetchScores({ search = '', sort = 'avg_asc', limit = 10 } = {}) {
  const params = new URLSearchParams();
  if (search) params.set('search', search);
  if (sort) params.set('sort', sort);
  if (limit) params.set('limit', String(limit));
  return requestJson(`/api/scores?${params.toString()}`);
}

export function fetchScoreById(id) {
  return requestJson(`/api/scores/${encodeURIComponent(id)}`);
}

export function submitScore(payload) {
  return requestJson('/api/scores', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}
