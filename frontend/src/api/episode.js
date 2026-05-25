import {
  ApiError,
  apiRequest,
  buildApiUrl,
  getStoredAccessToken,
  refreshAccessToken,
} from './http';

export function buildEpisodeTitle(episodeNumber) {
  return `第${episodeNumber}集`;
}

export function getNextEpisodeNumber(episodes = []) {
  return episodes.reduce((maxNumber, episode) => {
    const currentNumber = Number(episode?.episodeNumber) || 0;
    return Math.max(maxNumber, currentNumber);
  }, 0) + 1;
}

export function normalizeEpisode(episode) {
  const episodeNumber = Number(episode?.episode_number ?? episode?.episodeNumber ?? 0);

  return {
    id: episode?.id || '',
    projectId: episode?.project_id || episode?.projectId || '',
    title: episode?.title || buildEpisodeTitle(episodeNumber || 1),
    episodeNumber: episodeNumber || 1,
    label: buildEpisodeTitle(episodeNumber || 1),
    content: episode?.content || '',
    summary: episode?.summary || '',
    status: episode?.status || 'draft',
    createdAt: episode?.created_at || episode?.createdAt || '',
    updatedAt: episode?.updated_at || episode?.updatedAt || '',
  };
}

function sortEpisodes(episodes) {
  return [...episodes].sort((left, right) => left.episodeNumber - right.episodeNumber);
}

function buildCreatePayload(data, fallbackEpisodeNumber) {
  const episodeNumber = Number(data?.episodeNumber) || fallbackEpisodeNumber || 1;

  return {
    title: data?.title?.trim() || buildEpisodeTitle(episodeNumber),
    episode_number: episodeNumber,
    content: data?.content ?? '',
    summary: data?.summary ?? '',
  };
}

function buildUpdatePayload(data = {}) {
  const payload = {};

  if (data.title !== undefined) {
    payload.title = data.title?.trim() || '';
  }
  if (data.content !== undefined) {
    payload.content = data.content;
  }
  if (data.summary !== undefined) {
    payload.summary = data.summary;
  }
  if (data.status !== undefined) {
    payload.status = data.status;
  }

  return payload;
}

async function parseErrorResponse(response) {
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return response.json();
  }

  const text = await response.text();
  return text || null;
}

function buildStreamRequestHeaders(accessToken) {
  const headers = new Headers({
    'Content-Type': 'application/json',
  });

  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }

  return headers;
}

async function openEpisodeScriptStream(projectId, episodeId, { prompt, model, signal, accessToken }) {
  return fetch(
    buildApiUrl(`/api/projects/${projectId}/episodes/${episodeId}/generate/stream`),
    {
      method: 'POST',
      headers: buildStreamRequestHeaders(accessToken),
      credentials: 'include',
      body: JSON.stringify({ prompt, model }),
      signal,
    },
  );
}

function extractSseData(rawEvent) {
  return rawEvent
    .split('\n')
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.replace(/^data:\s?/, ''))
    .join('\n')
    .trim();
}

function parseSseChunk(rawData) {
  if (!rawData || rawData === '[DONE]') {
    return '';
  }

  try {
    const parsed = JSON.parse(rawData);
    if (parsed?.error) {
      throw new ApiError(parsed.error, 502, parsed);
    }

    return (
      parsed?.choices?.[0]?.delta?.content ||
      parsed?.choices?.[0]?.message?.content ||
      parsed?.content ||
      ''
    );
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    return rawData;
  }
}

export async function apiGetEpisodes(projectId) {
  const response = await apiRequest(`/api/projects/${projectId}/episodes`);
  return sortEpisodes(response.map(normalizeEpisode));
}

export async function apiCreateEpisode(projectId, data = {}, existingEpisodes = []) {
  const response = await apiRequest(`/api/projects/${projectId}/episodes`, {
    method: 'POST',
    body: buildCreatePayload(data, getNextEpisodeNumber(existingEpisodes)),
  });

  return normalizeEpisode(response);
}

export async function apiUpdateEpisode(projectId, episodeId, data = {}) {
  const response = await apiRequest(`/api/projects/${projectId}/episodes/${episodeId}`, {
    method: 'PATCH',
    body: buildUpdatePayload(data),
  });

  return normalizeEpisode(response);
}

export async function apiDeleteEpisode(projectId, episodeId) {
  return apiRequest(`/api/projects/${projectId}/episodes/${episodeId}`, {
    method: 'DELETE',
  });
}

export async function apiUploadEpisodeScript(projectId, episodeId, file) {
  const body = new FormData();
  body.append('file', file);

  const response = await apiRequest(`/api/projects/${projectId}/episodes/${episodeId}/upload`, {
    method: 'POST',
    body,
  });

  return normalizeEpisode(response);
}

export async function apiGenerateEpisodeScript(projectId, episodeId, { prompt, model } = {}) {
  const response = await apiRequest(`/api/projects/${projectId}/episodes/${episodeId}/generate`, {
    method: 'POST',
    body: {
      prompt,
      model,
    },
  });

  return normalizeEpisode(response);
}

export async function apiGenerateEpisodeScriptStream(projectId, episodeId, options = {}) {
  const {
    prompt,
    model,
    signal,
    onChunk,
    onOpen,
  } = options;

  let response = await openEpisodeScriptStream(projectId, episodeId, {
    prompt,
    model,
    signal,
    accessToken: getStoredAccessToken(),
  });

  if (response.status === 401) {
    try {
      const refreshedAccessToken = await refreshAccessToken();
      response = await openEpisodeScriptStream(projectId, episodeId, {
        prompt,
        model,
        signal,
        accessToken: refreshedAccessToken,
      });
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      throw new ApiError(error?.message || '登录已过期，请重新登录', 401, null);
    }
  }

  if (!response.ok) {
    const responseBody = await parseErrorResponse(response);
    const message =
      (responseBody && typeof responseBody === 'object' && responseBody.detail) ||
      (typeof responseBody === 'string' && responseBody) ||
      `请求失败 (${response.status})`;
    throw new ApiError(message, response.status, responseBody);
  }

  if (!response.body) {
    throw new ApiError('流式响应不可用', response.status, null);
  }

  onOpen?.();

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let content = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');

    while (buffer.includes('\n\n')) {
      const eventBoundaryIndex = buffer.indexOf('\n\n');
      const rawEvent = buffer.slice(0, eventBoundaryIndex);
      buffer = buffer.slice(eventBoundaryIndex + 2);

      const rawData = extractSseData(rawEvent);
      const textChunk = parseSseChunk(rawData);
      if (!textChunk) continue;

      content += textChunk;
      onChunk?.(textChunk, content);
    }
  }

  const lastRawData = extractSseData(buffer.trim());
  if (lastRawData) {
    const textChunk = parseSseChunk(lastRawData);
    if (textChunk) {
      content += textChunk;
      onChunk?.(textChunk, content);
    }
  }

  return content;
}
