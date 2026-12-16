const layout = (title: string, body: string) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${title}</title>
<style>body{font:16px system-ui;margin:2rem auto;max-width:44rem}li{padding:.5rem 0}[hidden]{display:none!important}</style>
</head><body>${body}</body></html>`;

/** Email first, password next, then "Stay signed in?", like common SSO pages. */
export const ssoPage = () => layout('Sign in', `
<main><h1>Sign in</h1>
<form id="email-step"><label>Email <input type="email" required></label> <button>Next</button></form>
<form id="password-step" hidden><label>Password <input type="password" required></label> <button>Sign in</button></form>
<div id="stay-step" hidden><p>Stay signed in?</p><button id="yes">Yes</button> <button id="no">No</button></div>
<p role="alert"></p></main>
<script type="module">
const $ = (s) => document.querySelector(s);
const show = (id) => { for (const s of ['email', 'password', 'stay']) $('#' + s + '-step').hidden = s !== id; };
$('#email-step').onsubmit = (e) => { e.preventDefault(); show('password'); };
$('#password-step').onsubmit = (e) => { e.preventDefault(); show('stay'); };
$('#yes').onclick = $('#no').onclick = async () => {
  const reply = await fetch('/sso/login', { method: 'POST', body: JSON.stringify({
    email: $('input[type=email]').value, password: $('input[type=password]').value }) });
  if (reply.ok) location.href = '/portal/inbox';
  else { show('email'); $('[role=alert]').textContent = 'Email or password is wrong'; }
};
</script>`);

export const inboxPage = () => layout('Inbox', `
<main><h1>Inbox</h1>
<div role="tablist">
  <button role="tab" data-status="open" aria-selected="true">Open</button>
  <button role="tab" data-status="closed" aria-selected="false">Closed</button>
</div>
<label>Search <input type="search"></label>
<ul aria-label="Messages" aria-busy="true"></ul>
<p id="empty" hidden>No messages found</p>
<article aria-label="Message" hidden><h2></h2><p></p></article></main>
<script type="module">
const $ = (s) => document.querySelector(s);
const list = $('ul'); let messages = [];
function draw() {
  const text = $('input').value.toLowerCase();
  const shown = messages.filter((m) => m.subject.toLowerCase().includes(text));
  list.replaceChildren(...shown.map((m) => {
    const item = document.createElement('li'); const button = document.createElement('button');
    button.textContent = m.subject;
    button.onclick = () => { $('article').hidden = false; $('article h2').textContent = m.subject; $('article p').textContent = m.body; };
    item.append(button); return item;
  }));
  $('#empty').hidden = shown.length > 0;
}
async function load(status) {
  list.setAttribute('aria-busy', 'true'); $('article').hidden = true;
  const reply = await fetch('/portal/api/messages?status=' + status);
  messages = (await reply.json()).data; draw(); list.setAttribute('aria-busy', 'false');
}
for (const tab of document.querySelectorAll('[role=tab]')) tab.onclick = () => {
  for (const t of document.querySelectorAll('[role=tab]')) t.setAttribute('aria-selected', String(t === tab));
  load(tab.dataset.status);
};
$('input').oninput = draw; load('open');
</script>`);
