require('dotenv').config();
const axios = require('axios');

const USERNAME = process.env.USERNAME;
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID;
const CHECK_INTERVAL_SECONDS = parseInt(process.env.CHECK_INTERVAL_SECONDS || '60', 10);
const USER_AGENT = process.env.USER_AGENT || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)';

if (!USERNAME || !TELEGRAM_BOT_TOKEN || !TELEGRAM_CHAT_ID) {
  console.error('Please set USERNAME, TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in .env');
  process.exit(1);
}

const profileUrl = `https://www.instagram.com/${USERNAME}/`;

async function sendTelegramMessage(text) {
  const url = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`;
  try {
    await axios.post(url, {
      chat_id: TELEGRAM_CHAT_ID,
      text,
      disable_web_page_preview: true,
      parse_mode: 'Markdown'
    }, { timeout: 10000 });
    console.log(new Date().toISOString(), 'Telegram sent');
  } catch (err) {
    console.error(new Date().toISOString(), 'Failed to send Telegram message:', err?.response?.data || err.message);
  }
}

let stopped = false;
let consecutive429 = 0;

async function checkUsername() {
  if (stopped) return;

  try {
    const res = await axios.get(profileUrl, {
      headers: { 'User-Agent': USER_AGENT },
      validateStatus: () => true,
      timeout: 10000
    });

    const now = new Date().toISOString();
    console.log(now, 'status', res.status);

    if (res.status === 404) {
      const msg = `🔥 Username *${USERNAME}* appears AVAILABLE now!\n${profileUrl}`;
      await sendTelegramMessage(msg);
      console.log(now, 'Notified — stopping checks.');
      stopped = true;
      return;
    }

    if (res.status === 200) {
      consecutive429 = 0;
      // still taken; nothing to do
      return;
    }

    if (res.status === 429) {
      consecutive429 += 1;
      console.warn(new Date().toISOString(), `Rate limited (429). consecutive429=${consecutive429}`);
      // exponential backoff: skip next few checks based on consecutive 429s
      const backoffSeconds = Math.min(300, Math.pow(2, consecutive429) * 5);
      console.log(new Date().toISOString(), `Backing off for ${backoffSeconds} seconds`);
      // schedule next run after backoff
      setTimeout(checkUsername, backoffSeconds * 1000 + Math.floor(Math.random() * 5000));
      return;
    }

    console.warn(new Date().toISOString(), 'Unexpected status', res.status);

  } catch (err) {
    console.error(new Date().toISOString(), 'Check error:', err.message);
  }
}

// start immediately and then schedule interval with small jitter
checkUsername();
setInterval(() => {
  // small random jitter to avoid perfectly regular polling
  const jitterMs = Math.floor(Math.random() * 3000);
  setTimeout(checkUsername, jitterMs);
}, CHECK_INTERVAL_SECONDS * 1000);
