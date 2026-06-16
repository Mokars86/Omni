// src/drive.js

// Mocked Client ID for prototyping. In production, this would be a real Google Cloud Client ID.
const CLIENT_ID = 'YOUR_GOOGLE_CLIENT_ID_HERE.apps.googleusercontent.com';
const SCOPES = 'https://www.googleapis.com/auth/drive.appdata';

let tokenClient;
let accessToken = null;

// Mock backup logic since we don't have a real Client ID set up.
// We simulate Google Drive API calls using a delay and localStorage, 
// but expose the actual interface so it can be cleanly swapped out later.
const USE_MOCK = true;

export async function initGoogleDrive() {
  if (USE_MOCK) return;

  return new Promise((resolve) => {
    tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPES,
      callback: (tokenResponse) => {
        if (tokenResponse && tokenResponse.access_token) {
          accessToken = tokenResponse.access_token;
          resolve(true);
        }
      },
    });
  });
}

export async function authenticateGoogleDrive() {
  if (USE_MOCK) {
    // Simulate auth delay
    await new Promise(r => setTimeout(r, 1000));
    localStorage.setItem('omni_mock_drive_email', 'user@gmail.com');
    return { email: 'user@gmail.com', name: 'Mock User' };
  }

  return new Promise((resolve, reject) => {
    try {
      tokenClient.callback = async (resp) => {
        if (resp.error !== undefined) {
          reject(resp);
        }
        accessToken = resp.access_token;
        // Fetch user profile info
        const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
          headers: { Authorization: `Bearer ${accessToken}` }
        });
        const profile = await res.json();
        resolve(profile);
      };

      if (!accessToken) {
        tokenClient.requestAccessToken({prompt: 'consent'});
      } else {
        tokenClient.requestAccessToken({prompt: ''});
      }
    } catch (err) {
      reject(err);
    }
  });
}

export function isDriveConnected() {
  if (USE_MOCK) {
    return !!localStorage.getItem('omni_mock_drive_email');
  }
  return !!accessToken;
}

export function getConnectedEmail() {
  if (USE_MOCK) {
    return localStorage.getItem('omni_mock_drive_email');
  }
  return null; // For real auth, we'd store it in state
}

export function disconnectGoogleDrive() {
  if (USE_MOCK) {
    localStorage.removeItem('omni_mock_drive_email');
    return;
  }
  accessToken = null;
}

export async function uploadBackupToDrive(stateData) {
  if (USE_MOCK) {
    await new Promise(r => setTimeout(r, 2000));
    localStorage.setItem('omni_mock_drive_backup', JSON.stringify(stateData));
    localStorage.setItem('omni_mock_drive_backup_time', Date.now().toString());
    return true;
  }

  // Real Drive logic using fetch
  const fileContent = JSON.stringify(stateData);
  const file = new Blob([fileContent], { type: 'application/json' });
  const metadata = {
    name: 'omni_backup.json',
    parents: ['appDataFolder']
  };

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', file);

  const res = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`
    },
    body: form
  });

  if (!res.ok) throw new Error('Upload failed');
  return true;
}

export async function fetchBackupsFromDrive() {
  if (USE_MOCK) {
    await new Promise(r => setTimeout(r, 1000));
    const time = localStorage.getItem('omni_mock_drive_backup_time');
    const data = localStorage.getItem('omni_mock_drive_backup');
    if (time && data) {
      const sizeMB = (data.length / (1024 * 1024)).toFixed(2);
      return [{ id: 'mock123', name: 'omni_backup.json', time: parseInt(time), sizeMB }];
    }
    return [];
  }

  const res = await fetch('https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&fields=files(id,name,modifiedTime,size)', {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  
  const data = await res.json();
  if (data.files && data.files.length > 0) {
    return data.files.map(f => ({
      id: f.id,
      name: f.name,
      time: new Date(f.modifiedTime).getTime(),
      sizeMB: f.size ? (parseInt(f.size) / (1024*1024)).toFixed(2) : '0.00'
    }));
  }
  return [];
}

export async function downloadBackupFromDrive(fileId) {
  if (USE_MOCK) {
    await new Promise(r => setTimeout(r, 1500));
    const data = localStorage.getItem('omni_mock_drive_backup');
    return JSON.parse(data);
  }

  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  return await res.json();
}
