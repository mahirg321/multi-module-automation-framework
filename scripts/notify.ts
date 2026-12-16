/** Sends test-summary.json to a chat webhook that accepts {"text": "..."}, such as Slack or Google Chat. */
import fs from 'node:fs';
import { toMessage } from './summary';

const url = process.env.NOTIFY_WEBHOOK_URL;
if (!url) {
  console.log('NOTIFY_WEBHOOK_URL is not set, nothing sent');
  process.exit();
}
const summary = JSON.parse(fs.readFileSync('test-summary.json', 'utf8'));
const response = await fetch(url, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ text: toMessage(summary, process.env.REPORT_URL) }),
});
if (!response.ok) throw new Error(`Webhook answered ${response.status}`);
