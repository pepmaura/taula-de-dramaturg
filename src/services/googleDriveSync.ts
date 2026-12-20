import type { DraftPhase, Play } from '../types/play';

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3';

interface DriveFileMeta {
  id: string;
  name: string;
  modifiedTime?: string;
}

async function driveFetch(token: string, url: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    const msg = await res.text();
    throw new Error(`Google Drive API (${res.status}): ${msg.slice(0, 180)}`);
  }
  return res;
}

export async function ensureVisibleFolder(
  token: string,
  folderName: string,
  parentId?: string
): Promise<string> {
  const escaped = folderName.replace(/'/g, "\\'");
  const parentClause = parentId ? ` and '${parentId}' in parents` : ` and 'root' in parents`;
  const q = `mimeType='application/vnd.google-apps.folder' and name='${escaped}' and trashed=false${parentClause}`;

  const listRes = await driveFetch(
    token,
    `${DRIVE_API}/files?q=${encodeURIComponent(q)}&fields=files(id,name)&spaces=drive`
  );
  const data = await listRes.json();
  if (data.files && data.files.length > 0) {
    return data.files[0].id as string;
  }

  const createRes = await driveFetch(token, `${DRIVE_API}/files?fields=id`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder',
      ...(parentId ? { parents: [parentId] } : {}),
    }),
  });
  const created = await createRes.json();
  return created.id as string;
}

async function upsertJsonFile(
  token: string,
  folderId: string,
  fileName: string,
  payload: unknown,
  existingFileId?: string
): Promise<DriveFileMeta> {
  const boundary = 'taula_dramaturg_boundary_42';
  const metadata = existingFileId
    ? { name: fileName, mimeType: 'application/json' }
    : { name: fileName, mimeType: 'application/json', parents: [folderId] };

  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(payload, null, 2)}\r\n` +
    `--${boundary}--`;

  const url = existingFileId
    ? `${DRIVE_UPLOAD_API}/files/${existingFileId}?uploadType=multipart&fields=id,name,modifiedTime`
    : `${DRIVE_UPLOAD_API}/files?uploadType=multipart&fields=id,name,modifiedTime`;

  const res = await driveFetch(token, url, {
    method: existingFileId ? 'PATCH' : 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body,
  });
  return (await res.json()) as DriveFileMeta;
}

export async function syncPlayToGoogleDrive(
  token: string,
  folderName: string,
  play: Play
): Promise<{ driveFileId: string; driveModifiedTime: string }> {
  const rootFolderId = await ensureVisibleFolder(token, folderName || 'Taula de dramaturg');
  const safeName = `${play.title.replace(/[\\/:*?"<>|]/g, '_')} [${play.id.slice(0, 8)}].taula.json`;

  // Conflict check if we already have a driveFileId
  if (play.driveFileId && play.driveModifiedTime) {
    try {
      const checkRes = await driveFetch(token, `${DRIVE_API}/files/${play.driveFileId}?fields=id,modifiedTime,trashed`);
      const remote = await checkRes.json();
      if (
        !remote.trashed &&
        remote.modifiedTime &&
        new Date(remote.modifiedTime).getTime() > new Date(play.driveModifiedTime).getTime() + 2000
      ) {
        throw new Error('CONFLICT_DETECTED');
      }
    } catch (err) {
      if (err instanceof Error && err.message === 'CONFLICT_DETECTED') throw err;
      // If file was deleted remotely, fall through and recreate
    }
  }

  const saved = await upsertJsonFile(token, rootFolderId, safeName, play, play.driveFileId);
  return {
    driveFileId: saved.id,
    driveModifiedTime: saved.modifiedTime || new Date().toISOString(),
  };
}

export async function syncDraftToGoogleDrive(
  token: string,
  folderName: string,
  playTitle: string,
  draft: DraftPhase
): Promise<{ driveFileId: string }> {
  const rootFolderId = await ensureVisibleFolder(token, folderName || 'Taula de dramaturg');
  const draftsFolderId = await ensureVisibleFolder(token, 'Esborranys', rootFolderId);
  const safeName = `${playTitle.replace(/[\\/:*?"<>|]/g, '_')} — ${draft.phaseName.replace(/[\\/:*?"<>|]/g, '_')} [${draft.id.slice(0, 6)}].draft.json`;
  const saved = await upsertJsonFile(token, draftsFolderId, safeName, draft, draft.driveFileId);
  return { driveFileId: saved.id };
}

export async function pullPlaysFromGoogleDrive(
  token: string,
  folderName: string
): Promise<{ plays: Play[]; drafts: DraftPhase[] }> {
  const rootFolderId = await ensureVisibleFolder(token, folderName || 'Taula de dramaturg');
  const q = `'${rootFolderId}' in parents and trashed=false and mimeType='application/json'`;
  const listRes = await driveFetch(token, `${DRIVE_API}/files?q=${encodeURIComponent(q)}&fields=files(id,name,modifiedTime)`);
  const listData = await listRes.json();

  const plays: Play[] = [];
  for (const f of (listData.files || []) as DriveFileMeta[]) {
    if (!f.name.endsWith('.taula.json')) continue;
    const dlRes = await driveFetch(token, `${DRIVE_API}/files/${f.id}?alt=media`);
    const playData = (await dlRes.json()) as Play;
    plays.push({ ...playData, driveFileId: f.id, driveModifiedTime: f.modifiedTime });
  }

  const drafts: DraftPhase[] = [];
  const draftsFolderId = await ensureVisibleFolder(token, 'Esborranys', rootFolderId);
  const dq = `'${draftsFolderId}' in parents and trashed=false and mimeType='application/json'`;
  const dListRes = await driveFetch(token, `${DRIVE_API}/files?q=${encodeURIComponent(dq)}&fields=files(id,name)`);
  const dListData = await dListRes.json();
  for (const f of (dListData.files || []) as DriveFileMeta[]) {
    if (!f.name.endsWith('.draft.json')) continue;
    const dlRes = await driveFetch(token, `${DRIVE_API}/files/${f.id}?alt=media`);
    const draftData = (await dlRes.json()) as DraftPhase;
    drafts.push({ ...draftData, driveFileId: f.id });
  }

  return { plays, drafts };
}

export async function trashDriveFile(token: string, fileId: string): Promise<void> {
  await driveFetch(token, `${DRIVE_API}/files/${fileId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ trashed: true }),
  });
}

/**
 * Uploads any styled .docx blob and asks Google Drive to convert it natively into a Google Docs document
 * inside the user's visible "Taula de dramaturg/" folder.
 */
export async function uploadDocxAsGoogleDoc(
  token: string,
  folderName: string,
  docName: string,
  docxBlob: Blob
): Promise<{ id: string; name: string; webViewLink: string }> {
  const rootFolderId = await ensureVisibleFolder(token, folderName || 'Taula de dramaturg');
  const boundary = 'taula_gdocs_boundary_99';

  const metadata = {
    name: docName,
    mimeType: 'application/vnd.google-apps.document',
    parents: [rootFolderId],
  };

  const preamble =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/vnd.openxmlformats-officedocument.wordprocessingml.document\r\n\r\n`;

  const epilogue = `\r\n--${boundary}--`;
  const multipartBody = new Blob([preamble, docxBlob, epilogue], {
    type: `multipart/related; boundary=${boundary}`,
  });

  const res = await driveFetch(
    token,
    `${DRIVE_UPLOAD_API}/files?uploadType=multipart&fields=id,name,webViewLink`,
    {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body: multipartBody,
    }
  );
  const created = (await res.json()) as { id: string; name: string; webViewLink?: string };
  return {
    id: created.id,
    name: created.name,
    webViewLink: created.webViewLink || `https://docs.google.com/document/d/${created.id}/edit`,
  };
}

export async function exportPlayAsGoogleDoc(
  token: string,
  folderName: string,
  play: Play,
  docxBlob: Blob
): Promise<{ id: string; name: string; webViewLink: string }> {
  return uploadDocxAsGoogleDoc(token, folderName, `${play.title} (${play.currentPhaseLabel})`, docxBlob);
}
