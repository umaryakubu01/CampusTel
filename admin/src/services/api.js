export const TOKEN_KEY = 'campustel_admin_token';
export const SESSION_EXPIRED = 'campustel:session-expired';

export function getToken() {
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
}

export function clearToken() {
  try { localStorage.removeItem(TOKEN_KEY); } catch { /* Storage may be disabled. */ }
}

export function saveToken(token) {
  try { localStorage.setItem(TOKEN_KEY, token); } catch {
    throw new Error('Please allow browser storage to sign in.');
  }
}

export async function request(path, { body, signal, authenticated = true, method, rawBody, responseType } = {}) {
  const baseUrl = import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, '');
  if (!baseUrl) throw new Error('The service address is not configured. Please contact your administrator.');
  const token = authenticated ? getToken() : null;
  let response;
  try {
    response = await fetch(baseUrl + path, {
      method: method || (body === undefined && rawBody === undefined ? 'GET' : 'POST'),
      headers: {
        Accept: 'application/json',
        'Content-Type': rawBody === undefined ? 'application/json' : 'application/octet-stream',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      body: rawBody === undefined ? (body === undefined ? undefined : JSON.stringify(body)) : rawBody,
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000),
      cache: 'no-store',
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error('Unable to connect to CampusTel. Please try again.');
  }
  if (authenticated && response.status === 401 && getToken() === token) {
    clearToken();
    window.dispatchEvent(new Event(SESSION_EXPIRED));
  }
  if (response.ok && responseType === 'blob') return response.blob();
  let data;
  try { data = await response.json(); } catch {
    throw new Error('The service returned an unexpected response. Please try again.');
  }
  if (!response.ok || data.success === false) {
    const contentRequest = /^\/api\/admin\/(announcements|opportunities|information)(?:\/|$)/.test(path);
    const messages = {
      400: contentRequest ? 'Please check all required fields, text lengths, category and deadline.' : authenticated ? 'Please check the status and note (maximum 1,000 characters).' : 'Please check your email and password.',
      404: 'Record not found.',
      409: contentRequest ? 'This category already has active information. Edit or deactivate that record first.' : 'This record changed. Refresh it and try again.',
      401: authenticated ? 'Your session has expired. Please sign in again.' : 'Invalid email or password.',
      403: data.message === 'Admin account is inactive.'
        ? 'Your administrator account is inactive. Please contact your administrator.'
        : data.message === 'Department access is inactive.'
          ? 'Your department access is inactive. Please contact a Super Admin.'
          : 'Access denied. Your administrator role does not have permission for this action.',
      429: 'Too many sign-in attempts. Please try again later.',
    };
    const managementRequest = /^\/api\/admin\/(departments|administrators|academic-settings|timetables|contacts)(?:[/?]|$)/.test(path);
    const publicValidation = managementRequest && [400, 404, 409].includes(response.status) && typeof data.message === 'string';
    const error = new Error(publicValidation ? data.message : messages[response.status] || 'The service is temporarily unavailable. Please try again.');
    error.status = response.status;
    throw error;
  }
  return data;
}
