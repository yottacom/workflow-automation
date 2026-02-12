/**
 * Test: Navigate to GitHub, download a file, demonstrate automation
 */

const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

async function main() {
  console.log('🚀 Starting browser automation test...\n');
  
  const browser = await chromium.launch({ 
    headless: false,
    args: ['--no-sandbox']
  });
  
  const context = await browser.newContext({
    acceptDownloads: true,
  });
  const page = await context.newPage();
  
  // ============ STEP 1: Navigate to Wikipedia ============
  console.log('📄 Step 1: Navigating to Wikipedia...');
  await page.goto('https://en.wikipedia.org');
  await page.screenshot({ path: 'step1-wikipedia.png' });
  console.log('   ✅ Screenshot: step1-wikipedia.png\n');
  
  // ============ STEP 2: Search for something ============
  console.log('📄 Step 2: Searching for "artificial intelligence"...');
  await page.fill('input[name="search"]', 'artificial intelligence');
  await page.screenshot({ path: 'step2-search.png' });
  await page.press('input[name="search"]', 'Enter');
  await page.waitForLoadState('networkidle');
  await page.screenshot({ path: 'step3-results.png' });
  console.log('   ✅ Screenshots: step2-search.png, step3-results.png\n');
  
  // ============ STEP 3: Get page info ============
  console.log('📄 Step 3: Extracting page info...');
  const title = await page.title();
  const url = page.url();
  console.log(`   📌 Title: ${title}`);
  console.log(`   🔗 URL: ${url}\n`);
  
  // ============ STEP 4: Navigate to a download page ============
  console.log('📄 Step 4: Going to a download site...');
  await page.goto('https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf');
  await page.waitForTimeout(2000);
  
  // PDF is displayed directly, let's take a screenshot
  await page.screenshot({ path: 'step4-pdf.png' });
  console.log('   ✅ Screenshot: step4-pdf.png (PDF test page)\n');
  
  // ============ STEP 5: Download a JSON file ============
  console.log('📄 Step 5: Downloading a file...');
  await page.goto('https://jsonplaceholder.typicode.com/users');
  const content = await page.content();
  
  // Save the JSON content
  const jsonStart = content.indexOf('[');
  const jsonEnd = content.lastIndexOf(']') + 1;
  if (jsonStart > -1 && jsonEnd > jsonStart) {
    const jsonContent = content.slice(jsonStart, jsonEnd);
    fs.writeFileSync('downloaded-users.json', jsonContent);
    console.log('   ✅ Downloaded: downloaded-users.json');
    
    const users = JSON.parse(jsonContent);
    console.log(`   📊 Found ${users.length} users`);
    console.log(`   👤 First user: ${users[0].name} (${users[0].email})\n`);
  }
  
  await page.screenshot({ path: 'step5-json.png' });
  
  // ============ STEP 6: Form interaction ============
  console.log('📄 Step 6: Testing form interaction...');
  await page.goto('https://httpbin.org/forms/post');
  await page.waitForLoadState('networkidle');
  
  // Fill form
  await page.fill('input[name="custname"]', 'Test User');
  await page.fill('input[name="custtel"]', '+1234567890');
  await page.fill('input[name="custemail"]', 'test@example.com');
  await page.fill('textarea[name="comments"]', 'This is an automated test!');
  
  await page.screenshot({ path: 'step6-form.png' });
  console.log('   ✅ Screenshot: step6-form.png (Filled form)\n');
  
  // ============ DONE ============
  console.log('=' .repeat(50));
  console.log('✅ AUTOMATION TEST COMPLETE!');
  console.log('=' .repeat(50));
  console.log('\nGenerated files:');
  console.log('  📸 step1-wikipedia.png');
  console.log('  📸 step2-search.png');
  console.log('  📸 step3-results.png');
  console.log('  📸 step4-pdf.png');
  console.log('  📸 step5-json.png');
  console.log('  📸 step6-form.png');
  console.log('  📄 downloaded-users.json');
  
  await browser.close();
}

main().catch(console.error);
