import { test, expect } from '@playwright/test';

test('login flow', async ({ page }) => {
    page.on('console', msg => console.log('BROWSER CONSOLE:', msg.text()));
    page.on('pageerror', error => console.log('BROWSER ERROR:', error.message));

    await page.goto('http://localhost:3000');
    
    // Fill credentials
    await page.fill('#login-email', 'makan@gmail.com');
    await page.fill('#login-password', 'makan@123');
    
    // Click button
    await page.click('#page-landing form button[type="submit"]');

    // Wait 3 seconds to see what happens
    await page.waitForTimeout(3000);
});
