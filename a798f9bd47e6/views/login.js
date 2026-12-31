import { act, api, field, h } from '../lib.js';
import { mark } from '../icons.js';

export function login(onDone) {
  const root = h('main', { class: 'login' });
  const card = h('div', { class: 'login-card' });
  root.append(card);

  function askEmail(value = '') {
    const email = h('input', { type: 'email', required: true, autocomplete: 'email', value });
    const button = h('button', { class: 'primary' }, 'Email me a code');
    card.replaceChildren(h('div', { class: 'login-brand' }, mark(), h('h1', {}, 'PlusOneDeal')), h('p', {}, 'Property posts from your WhatsApp groups, in one place.'),
      h('form', { onsubmit: async (e) => { e.preventDefault(); if (await act(button, () => api('/auth/request', { method: 'POST', body: { email: email.value } }))) askCode(email.value); } }, field('Email', email), button));
    email.focus();
  }
  function askCode(email) {
    const code = h('input', { type: 'text', inputMode: 'numeric', autocomplete: 'one-time-code', maxLength: 6, required: true, class: 'code' });
    const button = h('button', { class: 'primary' }, 'Log in');
    card.replaceChildren(h('h1', {}, 'Check your email'), h('p', {}, `If ${email} has access, a 6-digit code is on its way. It works for 10 minutes. No email after a minute? Ask your admin for a login link.`),
      h('form', { onsubmit: async (e) => { e.preventDefault(); if (await act(button, () => api('/auth/verify', { method: 'POST', body: { email, code: code.value } }))) onDone(); } }, field('Code', code), button),
      h('button', { class: 'link', onclick: () => askEmail(email) }, 'Use another email or get a new code'));
    code.focus();
  }
  askEmail();
  return root;
}
