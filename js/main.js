// Entrada do app: login, cadastro, recuperação de senha e Google (Supabase Auth).
// Depois do login, carrega js/app.js.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/+esm';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from '../config.js';

const $ = i => document.getElementById(i);
const configOk =
  /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(SUPABASE_URL) &&
  !SUPABASE_URL.includes('SEU-PROJETO') &&
  /^sb_publishable_[A-Za-z0-9_-]+$/.test(SUPABASE_PUBLISHABLE_KEY) &&
  !SUPABASE_PUBLISHABLE_KEY.includes('COLE_AQUI');

let mode = 'in'; // in | up | re | np (nova senha)
let appStarted = false;
let sb = null;

const T = {
  in: ['Entrar', 'Acesse seus registros.', 'Entrar', 'Ainda não tem conta?', 'Criar conta'],
  up: ['Criar conta', 'Leva menos de um minuto.', 'Criar conta', 'Já tem conta?', 'Entrar'],
  re: ['Recuperar senha', 'Enviaremos um link para o seu e-mail.', 'Enviar link', 'Lembrou a senha?', 'Entrar'],
  np: ['Nova senha', 'Escolha uma nova senha para a sua conta.', 'Salvar senha', '', '']
};

const err = (i, m) => { $('a_e_' + i).textContent = m; $(i === 'name' ? 'a_name' : i === 'email' ? 'a_email' : 'a_pass').setAttribute('aria-invalid', !!m); };
const say = (m, ok) => { $('a_msg').textContent = m || ''; $('a_msg').hidden = !m; $('a_msg').className = ok ? 'ok' : ''; };
const hide = h => { $('a_pass').type = h ? 'password' : 'text'; $('a_eye').textContent = h ? 'Mostrar' : 'Ocultar'; $('a_eye').setAttribute('aria-pressed', !h); };

function setMode(m) {
  mode = m;
  ['a_t', 'a_s', 'a_go', 'a_q', 'a_sw'].forEach((id, k) => { $(id).textContent = T[m][k]; });
  $('a_L_name').hidden = m !== 'up';
  $('a_L_email').hidden = m === 'np';
  $('a_L_pass').hidden = m === 're';
  $('a_forgot').hidden = m !== 'in';
  $('a_L_google').hidden = m === 're' || m === 'np';
  $('a_L_sw').hidden = m === 'np';
  $('a_pass_l').textContent = m === 'np' ? 'Nova senha' : 'Senha';
  $('a_pass').autocomplete = m === 'in' ? 'current-password' : 'new-password';
  $('a_pass').value = '';
  hide(true);
  ['name', 'email', 'pass'].forEach(i => err(i, ''));
  say('');
  $('a_f').hidden = false;
  $('a_ok').hidden = true;
}

function done(title, text) {
  $('a_okt').textContent = title;
  $('a_oks').textContent = text;
  $('a_pass').value = '';
  $('a_f').hidden = true;
  $('a_ok').hidden = false;
  $('a_back').focus();
}

function showAuth(m) { $('app').hidden = true; $('auth').hidden = false; setMode(m || 'in'); }

function friendly(e, where) {
  const m = String(e?.message || '');
  const code = e?.code || '';
  if (e?.status === 429 || /rate.?limit/i.test(code + m)) return 'Muitas tentativas. Aguarde alguns minutos e tente de novo.';
  if (/invalid login/i.test(m)) return 'E-mail ou senha incorretos.';
  if (/not confirmed/i.test(m)) return 'Confirme seu e-mail antes de entrar. Procure o link na sua caixa de entrada.';
  if (/database error|saving new user|not allowed|signups? not allowed/i.test(m) && where === 'up')
    return 'Não foi possível criar a conta com este e-mail. Ele precisa estar liberado pelo dono do app.';
  if (/password/i.test(m) && /(at least|weak|short|characters)/i.test(m)) return 'Use uma senha mais forte, com pelo menos 8 caracteres.';
  if (/same.*password|different from the old/i.test(m)) return 'A nova senha precisa ser diferente da anterior.';
  if (/failed to fetch|network/i.test(m)) return 'Sem conexão. Confira a internet e tente de novo.';
  return 'Não deu certo. Tente de novo em instantes.';
}

async function submit(e) {
  e.preventDefault();
  const bad = [];
  const ck = (i, m) => { err(i, m); if (m) bad.push(i); };
  const email = $('a_email').value.trim().toLowerCase();
  const pass = $('a_pass').value;
  const name = $('a_name').value.trim();
  say('');
  if (mode === 'up') ck('name', name ? '' : 'Informe seu nome.');
  if (mode !== 'np') ck('email', /^\S+@\S+\.\S+$/.test(email) ? '' : 'Informe um e-mail válido.');
  if (mode !== 're') ck('pass', !pass ? 'Informe a senha.' : mode !== 'in' && pass.length < 8 ? 'Use pelo menos 8 caracteres.' : '');
  if (bad.length) return $({ name: 'a_name', email: 'a_email', pass: 'a_pass' }[bad[0]]).focus();

  const btn = $('a_go');
  btn.disabled = true;
  try {
    const back = location.origin + location.pathname;
    if (mode === 'in') {
      const { error } = await sb.auth.signInWithPassword({ email, password: pass });
      if (error) throw error; // sucesso: onAuthStateChange abre o app
    } else if (mode === 'up') {
      const { data, error } = await sb.auth.signUp({ email, password: pass, options: { data: { name }, emailRedirectTo: back } });
      if (error) throw error;
      if (!data.session) done('Confira seu e-mail', 'Se o e-mail estiver liberado, enviamos um link de confirmação. Confirme e depois entre.');
    } else if (mode === 're') {
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: back });
      if (error) throw error;
      done('Confira seu e-mail', 'Se existir uma conta com este e-mail, o link de recuperação está a caminho.');
    } else if (mode === 'np') {
      const { error } = await sb.auth.updateUser({ password: pass });
      if (error) throw error;
      const { data } = await sb.auth.getSession();
      $('a_pass').value = '';
      mode = 'in';
      if (data.session) enter(data.session); else showAuth('in');
    }
  } catch (x) {
    say(friendly(x, mode));
  }
  btn.disabled = false;
}

async function google() {
  say('');
  const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
  if (error) say(friendly(error, 'in'));
}

async function logout() {
  try { await sb.auth.signOut(); } catch { /* sai mesmo assim */ }
  location.reload(); // limpa tudo o que estava em memória
}

async function enter(session) {
  $('auth').hidden = true;
  $('app').hidden = false;
  if (appStarted) return;
  appStarted = true;
  try {
    const { start } = await import('./app.js');
    start(sb, session.user, logout);
  } catch (x) {
    console.error(x);
    appStarted = false;
    showAuth('in');
    say('Não consegui abrir o app. Recarregue a página.');
  }
}

function urlError() {
  const q = new URLSearchParams(location.search);
  const h = new URLSearchParams(location.hash.replace(/^#/, ''));
  const d = q.get('error_description') || h.get('error_description');
  if (!d) return;
  history.replaceState(null, '', location.pathname);
  const bloqueado = /database error|saving new user|not allowed/i.test(d);
  say(bloqueado ? 'Não foi possível criar a conta com este e-mail. Ele precisa estar liberado pelo dono do app.' : 'Não consegui concluir o acesso. Tente de novo.');
}

// ---- inicialização ----
$('a_eye').onclick = () => hide($('a_pass').type === 'text');
$('a_sw').onclick = () => setMode(mode === 'in' ? 'up' : 'in');
$('a_forgot').onclick = () => setMode('re');
$('a_back').onclick = () => setMode('in');
$('a_google').onclick = google;
$('a_f').onsubmit = submit;
['a_name', 'a_email', 'a_pass'].forEach(id => { $(id).oninput = () => err(id.slice(2), ''); });
$('logout').onclick = logout;
setMode('in');

if (!configOk) {
  $('a_f').hidden = true;
  done('Falta configurar', 'Abra o arquivo config.js e coloque a URL do projeto e a chave publishable do Supabase (veja o README). Depois recarregue esta página.');
  $('a_back').hidden = true;
} else {
  sb = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, { auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true } });
  urlError();
  sb.auth.onAuthStateChange((event, session) => {
    // sem await aqui dentro: chamadas ao Supabase dentro do callback podem travar
    setTimeout(() => {
      if (event === 'PASSWORD_RECOVERY') { showAuth('np'); return; }
      if (event === 'SIGNED_OUT') { if (appStarted) location.reload(); return; }
      if (session && mode !== 'np') enter(session);
    }, 0);
  });
}
