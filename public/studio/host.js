/*
 * Opens the original application (appstudio.html, unchanged) and gives it a place to store its workspace.
 * The original looks for window.claude.use("db") and use("user"). This file provides both on top of /api/v1/studio.
 */
(async () => {
  const say = text => { document.getElementById('state').textContent = text; };
  const user = JSON.parse(sessionStorage.getItem('appstudio.user') || 'null');
  if (!user || !sessionStorage.getItem('appstudio.token')) {
    say('Sign in first.');
    return;
  }
  const api = async (method, path, body) => {
    const answer = await fetch('/api/v1/studio/documents' + path, {
      method,
      headers: { Authorization: 'Bearer ' + sessionStorage.getItem('appstudio.token'), 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    if (!answer.ok) {
      parent.postMessage({ studio: 'failed', status: answer.status }, location.origin);
      throw new Error('Saving the workspace failed with status ' + answer.status);
    }
    if (method !== 'GET') parent.postMessage({ studio: 'saved' }, location.origin);
    return answer;
  };
  try {
    // The original keeps a copy in the browser. On a shared computer it must not show the workspace of someone else.
    if (localStorage.getItem('appstudio.studio-owner') !== user.id) {
      Object.keys(localStorage).filter(key => key.startsWith('gxp-')).forEach(key => localStorage.removeItem(key));
      localStorage.setItem('appstudio.studio-owner', user.id);
    }
    const saved = await (await api('GET', '')).json();
    const file = await fetch('appstudio.html', { headers: { Authorization: 'Bearer ' + sessionStorage.getItem('appstudio.token') } });
    if (!file.ok) throw new Error('The server answered with status ' + file.status + '.');
    const page = await file.text();
    const database = {
      collection: () => ({
        get: async () => ({
          docs: Object.entries(saved).map(([id, content]) => ({ id, data: () => ({ j: content }) })),
          metadata: { fromCache: false }
        }),
        doc: key => ({
          set: value => api('PUT', '/' + encodeURIComponent(key), { content: value.j }),
          delete: () => api('DELETE', '/' + encodeURIComponent(key))
        })
      })
    };
    window.claude = {
      use: async name => {
        if (name === 'db') return database;
        if (name === 'user') return { id: async () => user.id };
        throw new Error(name + ' is not available');
      }
    };
    // The person has signed in to the platform, so the sign-in of the design workspace is not shown again.
    sessionStorage.setItem('gxp-logged-in', '1');
    document.open();
    document.write(page);
    document.close();
  } catch (error) {
    say('The Studio could not be opened. ' + error.message);
  }
})();
