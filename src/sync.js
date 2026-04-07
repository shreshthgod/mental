// ============================
// Supabase Sync — Check-ins and Onboarding
// ============================
import { supabase } from './supabase.js';

/**
 * Writes a single check-in to Supabase `checkins` table.
 * Silently no-ops if no user is logged in (e.g. demo mode).
 */
export async function syncCheckinToSupabase(dateString, checkinData) {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    try {
        const { error } = await supabase.from('checkins').upsert({
            user_id: user.id,
            date_string: dateString,
            sleep: parseFloat(checkinData.sleep),
            stress: parseFloat(checkinData.stress),
            mood: checkinData.mood
        }, {
            onConflict: 'user_id, date_string'
        });
        
        if (error) throw error;
    } catch (err) {
        console.warn('[MindSync] Supabase checkin write failed:', err.message);
    }
}

/**
 * Pulls all check-ins for the current user from Supabase and writes them
 * into localStorage. 
 */
export async function pullCheckinsFromSupabase(providedUser) {
    let user = providedUser;
    if (!user) {
        const { data } = await supabase.auth.getUser();
        user = data?.user;
    }
    if (!user) return;

    try {
        const { data, error } = await supabase
            .from('checkins')
            .select('*')
            .eq('user_id', user.id);
            
        if (error) throw error;
        
        if (data) {
            data.forEach(row => {
                const checkinData = {
                    sleep: row.sleep,
                    stress: row.stress,
                    mood: row.mood
                };
                localStorage.setItem('dailyCheckIn_' + row.date_string, JSON.stringify(checkinData));
            });
        }
    } catch (err) {
        console.warn('[MindSync] Supabase checkin pull failed:', err.message);
    }
}

/**
 * Saves the baseline onboarding data to Supabase `onboarding` table.
 */
export async function syncOnboardingToSupabase(baselineCognitiveLoad) {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    try {
        const { error } = await supabase.from('onboarding').upsert({
            user_id: user.id,
            baseline_cognitive_load: parseInt(baselineCognitiveLoad)
        }, {
            onConflict: 'user_id'
        });
        
        if (error) throw error;
    } catch (err) {
        console.warn('[MindSync] Supabase onboarding write failed:', err.message);
    }
}

/**
 * Pulls the baseline onboarding from Supabase and stores it in localStorage.
 */
export async function pullOnboardingFromSupabase(providedUser) {
    let user = providedUser;
    if (!user) {
        const { data } = await supabase.auth.getUser();
        user = data?.user;
    }
    if (!user) return;

    try {
        const { data, error } = await supabase
            .from('onboarding')
            .select('*')
            .eq('user_id', user.id)
            .maybeSingle();
            
        if (error) throw error;
        
        if (data) {
            localStorage.setItem('baselineCognitiveLoad', data.baseline_cognitive_load);
        }
    } catch (err) {
        console.warn('[MindSync] Supabase onboarding pull failed:', err.message);
    }
}
