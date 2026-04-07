// ============================
// Auth — Login, Signup, Toasts
// ============================

import { supabase } from './supabase.js';
import { showPage } from './router.js';
import { loadChatHistory } from './coach.js';
import { isDemoCredentials, seedDemoUserData, updateUserIdentityUI } from './demo.js';

function clearDemoUserData() {
    localStorage.removeItem('isDemoUser');
    localStorage.removeItem('currentUserName');
    localStorage.removeItem('currentUserInitials');
    localStorage.removeItem('currentUserEmail');
    if (typeof updateUserIdentityUI === 'function') {
        updateUserIdentityUI();
    }
}

// Hydrate localStorage from Supabase onboarding table
export async function hydrateUserState(user) {
  console.log('[Auth] hydrateUserState invoked for user id:', user?.id);
  
  try {
    console.log('[Auth] Preparing supabase query for onboarding...');
    const query = supabase
      .from('onboarding')
      .select('*')
      .eq('user_id', user.id)
      .single();

    console.log('[Auth] Awaiting supabase query...');
    
    // Fallback timeout in case the promise hangs forever
    const timeoutPromise = new Promise((_, reject) => 
      setTimeout(() => reject(new Error('Supabase query timed out after 10 seconds')), 10000)
    );
    
    const { data: onboarding, error } = await Promise.race([query, timeoutPromise]);

    console.log('[Auth] onboarding fetch result - data:', onboarding, 'error:', error);

    // 1. Always extract the best available name from the session user right away
    const baseUserName = user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'User';
    let finalUserName = baseUserName;

    if (!error && onboarding) {
        // If onboarding exists, prefer their chosen full_name
        finalUserName = onboarding?.full_name || onboarding?.name || onboarding?.display_name || baseUserName;
        localStorage.setItem('baselineCognitiveLoad', onboarding.baseline_cognitive_load || '50');
    }

    // 2. Unconditionally update localStorage and the UI so stale hardcoded names are wiped
    localStorage.setItem('currentUserName', finalUserName);
    if (typeof window.updateSidebarUser === 'function') {
        window.updateSidebarUser(finalUserName);
    }

    // 3. Now handle routing depending on onboarding status
    if (error || !onboarding) {
      console.warn('[Auth] Redirecting to page-onboarding. Cause:', error || 'No onboarding data found');
      showPage('page-onboarding');
      return;
    }

    console.log('[Auth] Onboarding found. Redirecting to dashboard');
    showPage('page-dashboard');

  } catch (err) {
    console.error('[Auth] Fatal error inside hydrateUserState:', err);
    // In case of error (like timeout), fallback to onboarding to avoid getting stuck
    showPage('page-onboarding');
  }
}

// Show inline error inside the auth card — no alert() ever
function showAuthError(message) {
  const els = document.querySelectorAll('#auth-error');
  els.forEach(el => {
      el.textContent = message;
      el.style.display = 'block';
  });

  const successEls = document.querySelectorAll('#auth-success');
  successEls.forEach(el => el.style.display = 'none');
}

// Show inline success message inside the auth card
function showAuthSuccess(message) {
  const els = document.querySelectorAll('#auth-success');
  els.forEach(el => {
      el.textContent = message;
      el.style.display = 'block';
  });

  const errEls = document.querySelectorAll('#auth-error');
  errEls.forEach(el => el.style.display = 'none');
}

// ============================
// Login — Supabase Auth
// ============================
export async function handleLogin(e) {
    e.preventDefault();
    const email = document.getElementById('login-email').value;
    const pass  = document.getElementById('login-password').value;

    const btn = e.target.querySelector('button[type="submit"]');
    btn.innerHTML = '<span class="typing-indicator"><span class="typing-dot"></span><span class="typing-dot"></span><span class="typing-dot"></span></span>';

    try {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password: pass });

        if (error) {
            btn.innerHTML = 'Sign In <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M3 8H13M13 8L9 4M13 8L9 12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
            if (error.message.toLowerCase().includes('email not confirmed')) {
                showAuthError('Please confirm your email first. Check your inbox for the confirmation link.');
            } else if (
                error.message.toLowerCase().includes('invalid login') ||
                error.message.toLowerCase().includes('invalid credentials')
            ) {
                showAuthError('Incorrect email or password. Please try again.');
            } else {
                showAuthError(error.message || 'Login failed. Please try again.');
            }
            return;
        }

        clearDemoUserData();
        // Login success — check if user has completed onboarding
        console.log('[Auth] Login successful. Data:', data);
        console.log('[Auth] Calling hydrateUserState with user:', data.user);
        await hydrateUserState(data.user);

    } catch (err) {
        btn.innerHTML = 'Sign In <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M3 8H13M13 8L9 4M13 8L9 12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
        showAuthError('Service temporarily unavailable. Please try again shortly.');
    }
}

// ============================
// Sign Up — Supabase Auth
// ============================
export async function handleSignup(e) {
    e.preventDefault();
    const email = document.getElementById('signup-email').value;
    const pass  = document.getElementById('signup-password').value;
    const fullName = document.getElementById('signup-fullname')?.value || '';

    const btn = e.target.querySelector('button[type="submit"]');
    btn.innerHTML = '<span class="typing-indicator"><span class="typing-dot"></span><span class="typing-dot"></span><span class="typing-dot"></span></span>';

    try {
        const { data, error } = await supabase.auth.signUp({ 
            email, 
            password: pass,
            options: {
                data: { full_name: fullName }
            }
        });

        if (error) {
            btn.innerHTML = 'Initialize Profile <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M3 8H13M13 8L9 4M13 8L9 12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
            if (error.status === 422 || error.message.toLowerCase().includes('already registered')) {
                showAuthError('This email is already registered. Please sign in instead.');
            } else {
                showAuthError(error.message || 'Signup failed. Please try again.');
            }
            return;
        }
        
        clearDemoUserData();
        
        if (data?.user && !data?.session) {
            // Email confirmation is ON — user must confirm before logging in
            btn.innerHTML = 'Initialize Profile <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M3 8H13M13 8L9 4M13 8L9 12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
            showAuthSuccess('Account created! Please check your email to confirm before signing in.');
        } else if (data?.session) {
            // Email confirmation is OFF — auto logged in, go to onboarding
            console.log('[Auth] Handling signup auto-login session for user:', data.user);
            await hydrateUserState(data.user);
        }

    } catch (err) {
        btn.innerHTML = 'Initialize Profile <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M3 8H13M13 8L9 4M13 8L9 12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
        showAuthError('Service temporarily unavailable. Please try again shortly.');
    }
}

// ============================
// Logout
// ============================
export async function handleLogout() {
    try {
        const { error } = await supabase.auth.signOut();
        if (error) throw error;
        clearDemoUserData();
        showPage('page-login'); /* Fallback wrapper */ showPage('page-landing');
    } catch (err) {
        showToast(err.message, 'error');
    }
}

// ============================
// Google Sign-In
// ============================
export async function handleGoogleSignIn() {
    const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
            redirectTo: window.location.origin
        }
    });

    if (error) {
        showAuthError('Google sign-in failed. Please try again.');
    }
}

// ============================
// Password Toggle
// ============================
export function togglePassword(inputId, btn) {
    const input = document.getElementById(inputId);
    if (input.type === 'password') {
        input.type = 'text';
        btn.innerHTML = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M1 8S4 3 8 3S15 8 15 8S12 13 8 13S1 8 1 8Z" stroke="currentColor" stroke-width="1.2"/><path d="M2 2L14 14" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>';
    } else {
        input.type = 'password';
        btn.innerHTML = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M1 8S4 3 8 3S15 8 15 8S12 13 8 13S1 8 1 8Z" stroke="currentColor" stroke-width="1.2"/><circle cx="8" cy="8" r="2" stroke="currentColor" stroke-width="1.2"/></svg>';
    }
}

// ============================
// Toast Notifications
// ============================
export function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `
        <div class="toast-icon">${type === 'success' ? '✓' : '⚠️'}</div>
        <div class="toast-message">${message}</div>
    `;

    container.appendChild(toast);
    setTimeout(() => toast.classList.add('show'), 10);
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}
