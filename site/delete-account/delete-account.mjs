const signIn = document.querySelector('#sign-in');
const signedOut = document.querySelector('#signed-out');
const form = document.querySelector('#delete-form');
const email = document.querySelector('#account-email');
const confirmation = document.querySelector('#confirm-deletion');
const submit = document.querySelector('#delete-button');
const switchAccount = document.querySelector('#switch-account');
const status = document.querySelector('#status');
const storageKey = 'torto-account-deletion';
let client;
let account;
let busy = false;

function showAccount(user) {
  account = user;
  signedOut.hidden = Boolean(user);
  form.hidden = !user;
  email.textContent = user?.email ?? '';
  confirmation.checked = false;
  updateControls(false);
}

function updateControls(isBusy) {
  busy = isBusy;
  signIn.disabled = busy || !client;
  confirmation.disabled = busy;
  submit.disabled = busy || !account || !confirmation.checked;
  switchAccount.disabled = busy;
}

async function clearSession() {
  try {
    await client.auth.signOut({ scope: 'local' });
  } finally {
    sessionStorage.removeItem(storageKey);
    sessionStorage.removeItem(storageKey + '-code-verifier');
  }
}

signIn.addEventListener('click', async () => {
  if (busy || !client) return;
  updateControls(true);
  status.textContent = 'Opening Google sign-in…';
  try {
    const callback = new URL(location.href);
    callback.search = '';
    callback.hash = '';
    const { error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: callback.href, queryParams: { prompt: 'select_account' } },
    });
    if (error) throw error;
  } catch {
    status.textContent = 'Google sign-in could not open. Try again.';
    updateControls(false);
  }
});

confirmation.addEventListener('change', () => updateControls(busy));

switchAccount.addEventListener('click', async () => {
  if (busy || !account) return;
  updateControls(true);
  await clearSession().catch(() => undefined);
  showAccount(null);
  status.textContent = '';
  signIn.focus();
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (busy || !confirmation.checked || !account) return;
  const expectedId = account.id;
  updateControls(true);
  status.textContent = 'Deleting your Torto account…';
  try {
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError || user?.id !== expectedId) {
      await clearSession().catch(() => undefined);
      showAccount(null);
      status.textContent = 'Sign in again to confirm which account to delete.';
      signIn.focus();
      return;
    }
    const { error, response } = await client.functions.invoke('delete-account', {
      body: { expectedUserId: expectedId },
    });
    if (error || response?.status !== 204) throw error ?? new Error('Unexpected deletion response');
    await clearSession().catch(() => undefined);
    showAccount(null);
    signedOut.hidden = true;
    status.textContent = 'Your Torto account and associated cloud data were deleted.';
  } catch {
    status.textContent = 'Account deletion could not be confirmed. Try again or contact Torto through the Privacy page.';
    updateControls(false);
  }
});

async function initialize() {
  updateControls(true);
  try {
    const response = await fetch('../site-config.json');
    if (!response.ok) throw new Error('Missing site configuration');
    const config = await response.json();
    if (!config.supabaseUrl || !config.supabasePublishableKey) {
      status.textContent = 'Online deletion is unavailable in this preview. You can still open Settings → Account in Torto.';
      updateControls(false);
      return;
    }
    client = globalThis.supabase.createClient(config.supabaseUrl, config.supabasePublishableKey, {
      auth: {
        flowType: 'pkce',
        detectSessionInUrl: false,
        storageKey,
        storage: sessionStorage,
        autoRefreshToken: false,
      },
    });
    const query = new URL(location.href).searchParams;
    if (query.has('code') || query.has('error') || query.has('error_code')) {
      history.replaceState(null, '', location.pathname);
      const code = query.get('code');
      if (!code) throw new Error('Sign-in cancelled');
      const { error } = await client.auth.exchangeCodeForSession(code);
      if (error) throw error;
    }
    const { data: { session } } = await client.auth.getSession();
    if (!session) {
      showAccount(null);
      return;
    }
    const { data: { user }, error } = await client.auth.getUser();
    if (error || !user?.email) throw new Error('Account could not be verified');
    showAccount(user);
  } catch {
    if (client) {
      await clearSession().catch(() => undefined);
      showAccount(null);
      status.textContent = 'Sign-in could not be verified. Try again.';
    } else {
      status.textContent = 'Online deletion is unavailable right now. Try again later or use Settings → Account in Torto.';
      updateControls(false);
    }
  }
}

void initialize();
