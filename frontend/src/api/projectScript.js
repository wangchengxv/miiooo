import { apiRequest } from './http';

function normalizeProjectScript(script) {
  return {
    id: script?.id || '',
    projectId: script?.project_id || script?.projectId || '',
    sourceType: script?.source_type || script?.sourceType || 'manual',
    title: script?.title || '',
    content: script?.content || '',
    parsedContent: script?.parsed_content || script?.parsedContent || '',
    status: script?.status || 'draft',
    lastUploadedFilename: script?.last_uploaded_filename || script?.lastUploadedFilename || '',
    lastUploadedFileType: script?.last_uploaded_file_type || script?.lastUploadedFileType || '',
    createdAt: script?.created_at || script?.createdAt || '',
    updatedAt: script?.updated_at || script?.updatedAt || '',
  };
}

function normalizeProjectScriptMessage(message) {
  return {
    id: message?.id || '',
    role: message?.role || 'assistant',
    content: message?.content || '',
    messageType: message?.message_type || message?.messageType || '',
    createdAt: message?.created_at || message?.createdAt || '',
  };
}

function normalizeSplitPreviewItem(item) {
  const episodeNumber = Number(item?.episode_number ?? item?.episodeNumber ?? 0) || 0;
  return {
    episodeNumber,
    title: item?.title || (episodeNumber ? `第${episodeNumber}集` : ''),
    summary: item?.summary || '',
    content: item?.content || '',
  };
}

function normalizeFinalizeResponse(response) {
  return {
    replacedCount: Number(response?.replaced_count ?? response?.replacedCount ?? 0) || 0,
    createdCount: Number(response?.created_count ?? response?.createdCount ?? 0) || 0,
    scriptStatus: response?.script_status || response?.scriptStatus || '',
    selectedEpisodeNumber: Number(response?.selected_episode_number ?? response?.selectedEpisodeNumber ?? 0) || null,
    backupHistoryId: response?.backup_history_id || response?.backupHistoryId || null,
    splitSource: response?.split_source || response?.splitSource || 'ai',
    extractedEpisodeCount: Number(response?.extracted_episode_count ?? response?.extractedEpisodeCount ?? 0) || 0,
    subjectCreatedCount: Number(response?.subject_created_count ?? response?.subjectCreatedCount ?? 0) || 0,
    subjectUpdatedCount: Number(response?.subject_updated_count ?? response?.subjectUpdatedCount ?? 0) || 0,
    failedEpisodeNumbers: Array.isArray(response?.failed_episode_numbers ?? response?.failedEpisodeNumbers)
      ? (response.failed_episode_numbers ?? response.failedEpisodeNumbers).map((item) => Number(item) || 0).filter(Boolean)
      : [],
    items: Array.isArray(response?.items) ? response.items.map(normalizeSplitPreviewItem) : [],
  };
}

function buildSplitPayload(data = {}) {
  const payload = {};

  if (data.episodeCount !== undefined && data.episodeCount !== null) {
    payload.episode_count = Number(data.episodeCount) || undefined;
  }
  if (data.model !== undefined) {
    payload.model = data.model || undefined;
  }
  if (data.splitMode !== undefined) {
    payload.split_mode = data.splitMode || 'rule_first';
  }

  return payload;
}

export async function apiGetProjectScriptWorkspace(projectId) {
  const response = await apiRequest(`/api/projects/${projectId}/script-workspace`);
  return {
    script: normalizeProjectScript(response?.script || {}),
    messages: Array.isArray(response?.messages) ? response.messages.map(normalizeProjectScriptMessage) : [],
  };
}

export async function apiUpdateProjectScript(projectId, data = {}) {
  const payload = {};

  if (data.title !== undefined) {
    payload.title = data.title?.trim() || null;
  }
  if (data.content !== undefined) {
    payload.content = data.content;
  }

  const response = await apiRequest(`/api/projects/${projectId}/script-workspace`, {
    method: 'PATCH',
    body: payload,
  });

  return normalizeProjectScript(response);
}

export async function apiPreviewProjectScriptSplit(projectId, data = {}) {
  const response = await apiRequest(`/api/projects/${projectId}/script-workspace/split-preview`, {
    method: 'POST',
    body: buildSplitPayload(data),
  });

  return {
    splitSource: response?.split_source || response?.splitSource || 'ai',
    items: Array.isArray(response?.items) ? response.items.map(normalizeSplitPreviewItem) : [],
  };
}

export async function apiFinalizeProjectScript(projectId, data = {}) {
  const response = await apiRequest(`/api/projects/${projectId}/script-workspace/finalize`, {
    method: 'POST',
    body: {
      ...buildSplitPayload(data),
      auto_extract_subjects: Boolean(data.autoExtractSubjects),
    },
  });

  return normalizeFinalizeResponse(response);
}
