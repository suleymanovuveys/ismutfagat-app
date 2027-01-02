export interface AdminWarningRecord {
  id: string;
  recipientId: string; // user UID or '*' for broadcast
  recipientLabel: string;
  targetType: 'account' | 'channel' | 'video' | 'short' | 'broadcast';
  targetId: string;
  message: string;
  actorName: string;
  createdAtMs: number;
  readByUids: string[];
  deletedByUids: string[];
}

export interface AdminControlState {
  deletedVideoIds: string[];
  deletedAccountUids: string[];
  deletedChannelIds: string[];
  warnings: AdminWarningRecord[];
}

const STORAGE_KEY = 'ismutfagat_admin_control_v1';

const EMPTY_STATE: AdminControlState = {
  deletedVideoIds: [],
  deletedAccountUids: [],
  deletedChannelIds: [],
  warnings: [],
};

export function loadAdminControlState(): AdminControlState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...EMPTY_STATE };
    const parsed = JSON.parse(raw) as Partial<AdminControlState>;
    return {
      deletedVideoIds: Array.isArray(parsed.deletedVideoIds) ? parsed.deletedVideoIds : [],
      deletedAccountUids: Array.isArray(parsed.deletedAccountUids) ? parsed.deletedAccountUids : [],
      deletedChannelIds: Array.isArray(parsed.deletedChannelIds) ? parsed.deletedChannelIds : [],
      warnings: Array.isArray(parsed.warnings) ? parsed.warnings : [],
    };
  } catch {
    return { ...EMPTY_STATE };
  }
}

export function saveAdminControlState(next: AdminControlState): AdminControlState {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota limits
  }
  return next;
}

export function markVideoDeletedByAdmin(videoId: string): AdminControlState {
  const cur = loadAdminControlState();
  if (cur.deletedVideoIds.includes(videoId)) return cur;
  return saveAdminControlState({
    ...cur,
    deletedVideoIds: [videoId, ...cur.deletedVideoIds].slice(0, 500),
  });
}

export function restoreVideoDeletedByAdmin(videoId: string): AdminControlState {
  const cur = loadAdminControlState();
  return saveAdminControlState({
    ...cur,
    deletedVideoIds: cur.deletedVideoIds.filter((id) => id !== videoId),
  });
}

export function markAccountDeletedByAdmin(uid: string, channelId?: string): AdminControlState {
  const cur = loadAdminControlState();
  const nextUids = cur.deletedAccountUids.includes(uid)
    ? cur.deletedAccountUids
    : [uid, ...cur.deletedAccountUids].slice(0, 500);
  const nextChs =
    channelId && !cur.deletedChannelIds.includes(channelId)
      ? [channelId, ...cur.deletedChannelIds].slice(0, 500)
      : cur.deletedChannelIds;
  return saveAdminControlState({
    ...cur,
    deletedAccountUids: nextUids,
    deletedChannelIds: nextChs,
  });
}

export function restoreAccountDeletedByAdmin(uid: string, channelId?: string): AdminControlState {
  const cur = loadAdminControlState();
  return saveAdminControlState({
    ...cur,
    deletedAccountUids: cur.deletedAccountUids.filter((id) => id !== uid),
    deletedChannelIds: channelId
      ? cur.deletedChannelIds.filter((id) => id !== channelId)
      : cur.deletedChannelIds,
  });
}

export function addAdminWarningRecord(params: {
  recipientId: string;
  recipientLabel: string;
  targetType: AdminWarningRecord['targetType'];
  targetId: string;
  message: string;
  actorName?: string;
}): AdminControlState {
  const cur = loadAdminControlState();
  const record: AdminWarningRecord = {
    id: `aw_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    recipientId: params.recipientId,
    recipientLabel: params.recipientLabel.slice(0, 80),
    targetType: params.targetType,
    targetId: params.targetId.slice(0, 128),
    message: params.message.trim().slice(0, 500),
    actorName: (params.actorName || 'Admin').slice(0, 60),
    createdAtMs: Date.now(),
    readByUids: [],
    deletedByUids: [],
  };
  return saveAdminControlState({
    ...cur,
    warnings: [record, ...cur.warnings].slice(0, 200),
  });
}

export function markAdminWarningRead(warningId: string, uid: string): AdminControlState {
  const cur = loadAdminControlState();
  return saveAdminControlState({
    ...cur,
    warnings: cur.warnings.map((w) =>
      w.id === warningId && !w.readByUids.includes(uid)
        ? { ...w, readByUids: [...w.readByUids, uid] }
        : w
    ),
  });
}

export function deleteAdminWarningForUser(warningId: string, uid: string): AdminControlState {
  const cur = loadAdminControlState();
  return saveAdminControlState({
    ...cur,
    warnings: cur.warnings.map((w) =>
      w.id === warningId && !w.deletedByUids.includes(uid)
        ? { ...w, deletedByUids: [...w.deletedByUids, uid] }
        : w
    ),
  });
}
