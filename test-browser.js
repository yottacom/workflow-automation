/**
 * Quick test script to demonstrate browser automation
 * Run with: node test-browser.js
 */

const { chromium } = require('playwright');

async function main() {
  console.log('🚀 Launching browser...');
  
  const browser = await chromium.launch({ 
    headless: false,
    args: ['--no-sandbox']
  });
  
  const context = await browser.newContext();
  const page = await context.newPage();
  
  // Navigate to a test page
  console.log('📄 Navigating to example.com...');
  await page.goto('https://example.com');
  
  // Take a screenshot
  console.log('📸 Taking screenshot...');
  await page.screenshot({ path: 'test-screenshot.png' });
  
  // Get page content
  const title = await page.title();
  console.log(`📌 Page title: ${title}`);
  
  // Navigate to a download page
  console.log('📄 Navigating to download test...');
  await page.goto('https://file-examples.com/index.php/sample-documents-download/sample-pdf-download/');
  
  // Wait a bit
  await page.waitForTimeout(2000);
  
  // Get page snapshot (accessibility tree)
  console.log('🌲 Getting accessibility tree...');
  const snapshot = await page.accessibility.snapshot();
  console.log('Snapshot:', JSON.stringify(snapshot, null, 2).slice(0, 500) + '...');
  
  // Take another screenshot
  await page.screenshot({ path: 'test-download-page.png' });
  
  console.log('✅ Test complete! Check test-screenshot.png and test-download-page.png');
  
  await browser.close();
}

main().catch(console.error);
