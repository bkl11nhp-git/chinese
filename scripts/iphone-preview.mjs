// Mở app trong cửa sổ mô phỏng iPhone bằng WebKit (nhân của Safari) qua Playwright.
// Chạy: npm run dev (cổng 5174) rồi: node scripts/iphone-preview.mjs [địa chỉ] [máy]
// Ví dụ: node scripts/iphone-preview.mjs http://localhost:5174 "iPhone 15 Pro"
// Đóng cửa sổ để thoát. Không phải iPhone thật: không có giọng đọc, rung, cài app ra màn hình chính.
import { webkit, devices } from '@playwright/test';

const url = process.argv[2] || 'http://localhost:5174';
const name = process.argv[3] || 'iPhone 13';
if (!devices[name]) { console.log('Không có máy này. Ví dụ:', Object.keys(devices).filter((d) => /^iPhone 1[3-5]/.test(d)).join(', ')); process.exit(1); }

const browser = await webkit.launch({ headless: false });
const ctx = await browser.newContext({ ...devices[name], locale: 'vi-VN' });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('Lỗi trang:', e.message));
await page.goto(url);
console.log(`Đang mở ${url} trên ${name}. Đóng cửa sổ để thoát.`);
await new Promise((r) => page.on('close', r));
await browser.close();
