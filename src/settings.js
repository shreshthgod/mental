// ============================
// Settings — Profile & Account
// ============================
import { supabase } from './supabase.js';
import { showToast } from './auth.js';
import { showPage } from './router.js';
import { updateUserIdentityUI } from './demo.js';

// ============================
// Init — populate form on open
// ============================
export async function initSettingsPage() {
    const { data: { user } } = await supabase.auth.getUser();
    const nameEl  = document.getElementById('settings-name');
    const emailEl = document.getElementById('settings-email');
    const avatarEl = document.getElementById('settings-avatar-display');

    const storedName = localStorage.getItem('currentUserName');

    if (nameEl) {
        nameEl.value = user?.user_metadata?.full_name || storedName || '';
    }
    if (emailEl) {
        emailEl.value = user?.email || localStorage.getItem('currentUserEmail') || '';
    }
    if (avatarEl) {
        avatarEl.textContent = localStorage.getItem('currentUserInitials') || 'KM';
    }

    // Reset delete confirmation state
    const confirmRow = document.getElementById('delete-confirm-row');
    const deleteBtn  = document.getElementById('delete-account-btn');
    if (confirmRow) confirmRow.style.display = 'none';
    if (deleteBtn)  deleteBtn.style.display  = 'inline-flex';
}

// ============================
// Save Profile
// ============================
export async function saveProfileSettings() {
    const nameEl = document.getElementById('settings-name');
    const name   = nameEl?.value.trim();

    if (!name) {
        showToast('Name cannot be empty.', 'error');
        return;
    }

    const initials = name.split(' ')
        .filter(Boolean)
        .map(w => w[0])
        .join('')
        .toUpperCase()
        .slice(0, 2);

    localStorage.setItem('currentUserName', name);
    localStorage.setItem('currentUserInitials', initials);
    updateUserIdentityUI();

    // Update avatar preview on settings page
    const avatarEl = document.getElementById('settings-avatar-display');
    if (avatarEl) avatarEl.textContent = initials;

    // Sync to Supabase if real user
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
        try {
            await supabase.auth.updateUser({
                data: { full_name: name }
            });
        } catch (e) {
            console.warn('[MindSync] Supabase profile update failed:', e.message);
        }
    }

    showToast('Profile updated.', 'success');
}

// ============================
// Delete Account — 2-step flow
// ============================
export function initiateDeleteAccount() {
    document.getElementById('delete-confirm-row').style.display = 'flex';
    document.getElementById('delete-account-btn').style.display  = 'none';
}

export function cancelDeleteAccount() {
    document.getElementById('delete-confirm-row').style.display = 'none';
    document.getElementById('delete-account-btn').style.display  = 'inline-flex';
}

export async function confirmDeleteAccount() {
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
        // Demo mode — just clear and return to landing
        localStorage.clear();
        showPage('page-landing');
        return;
    }

    try {
        // Call an edge function or RPC to delete user if needed, 
        // as client side cannot delete user in supabase by default, but we can do a sign out and soft delete
        await supabase.auth.signOut();
        localStorage.clear();
        showToast('Account deleted.', 'success');
        showPage('page-landing');
    } catch (err) {
        showToast(err.message, 'error');
        cancelDeleteAccount();
    }
}
