// O app em si: início, medidas, histórico, comparar, diário, meta.
// Os dados vêm de js/store.js (API do Django). Chamado por js/main.js.
import { createStore } from './store.js';
import { estimarGordura } from './estimativa.js';

export function start() {
  const store = createStore();
  const $ = i => document.getElementById(i), M = [['waist', 'Cintura', 'cm'], ['hip', 'Quadril', 'cm'], ['chest', 'Peito', 'cm'], ['arm', 'Braço', 'cm'], ['thigh', 'Coxa', 'cm'], ['fat', 'Gordura', '%']];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const n = (v, d = 1) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: d });
  const sg = v => (v > 0 ? '+' : v < 0 ? '−' : '') + n(Math.abs(v));
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const D = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const add = (s, k) => { const d = D(s); d.setDate(d.getDate() + k); return iso(d); };
  const fd = (s, o = { day: 'numeric', month: 'short' }) => D(s).toLocaleDateString('pt-BR', o);
  const days = (a, b) => Math.round((D(b) - D(a)) / 864e5);
  const num = s => { s = s.trim().replace(',', '.'); return s === '' ? null : /^\d+(\.\d+)?$/.test(s) ? +s : NaN; };
  let P = [], gone = [], doneF = null, C = [], J = [], G = null, editC = null, editD = null, undoF = null, tt, loaded = false, urls = {}, Pf = null, fatEst = false, fatAuto = false;
  const allLoaded = () => loaded;
  const plan = s => { if (!G || !G.date || !C.length) return null; const a = C[0], t = days(a.date, G.date); return t <= 0 ? G.goal : a.weight + (G.goal - a.weight) * Math.min(1, Math.max(0, days(a.date, s) / t)); };

  const src = m => urls[m.id] || '';
  const pic = (u, k) => k === 'video' ? '<video src="' + esc(u) + '#t=0.1" preload="metadata" muted playsinline></video><span>Vídeo</span>' : '<img src="' + esc(u) + '" alt="" loading="lazy">';
  const th = (m, c) => '<button class="th" data-v="' + esc(m.id) + '" data-d="' + esc(c.date) + '" aria-label="Abrir ' + (m.kind === 'video' ? 'vídeo' : 'foto') + ' de ' + esc(fd(c.date)) + '">' + pic(src(m), m.kind) + '</button>';
  const thumbs = c => c.media.map(m => th(m, c)).join('');
  function pend() { $('pend').innerHTML = P.map((m, i) => '<div class="box"><div class="th">' + pic(m.url || src(m), m.kind) + '</div><button type="button" class="rm" data-rm="' + i + '" aria-label="Remover arquivo">×</button></div>').join(''); }
  async function shrink(f) { const u = URL.createObjectURL(f), im = new Image(); try { im.src = u; await im.decode(); const k = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .86)); if (!b) throw 0; return b; } finally { URL.revokeObjectURL(u); } }
  $('c_media').onchange = async e => {
    const fs = [...e.target.files]; e.target.value = ''; let er = '';
    for (const f of fs) {
      if (f.type.startsWith('image/')) { try { const b = await shrink(f); P.push({ kind: 'image', blob: b, url: URL.createObjectURL(b) }); } catch (x) { er = 'Não consegui abrir uma das fotos. Tente em JPG ou PNG.'; } }
      else if (!['video/mp4', 'video/webm'].includes(f.type)) er = 'Formato não aceito: ' + f.name + '. Use vídeo em MP4 ou WebM.';
      else if (f.size > 32 * 1048576) er = f.name + ' passa de 32 MB. Corte o vídeo ou grave em qualidade menor.';
      else P.push({ kind: 'video', blob: f, url: URL.createObjectURL(f) });
    }
    $('ec').textContent = er; pend();
  };
  const drop = ids => { if (ids.length) store.removeFiles(ids).catch(() => {}); };
  $('dc').addEventListener('close', () => { if ($('dc').open) return; drop(P.filter(m => m.fresh).map(m => m.id)); P.forEach(m => m.url && URL.revokeObjectURL(m.url)); P = []; gone = []; });
  const ALL = [['weight', 'Peso', 'kg'], ...M, ['train', 'Treinos', '']], un = (v, u) => n(v) + (u === '%' ? '%' : u ? ' ' + u : '');
  const chg = (d, u) => { d = Math.round(d * 10) / 10; return d ? '<span class="' + (d < 0 ? 'down' : '') + '">' + (d < 0 ? '↓ ' : '↑ ') + un(Math.abs(d), u) + '</span>' : 'Igual'; };
  let curD = null;
  function detail(date) {
    const c = C.find(x => x.date === date); if (!c) { $('det').close(); return; } curD = date; const prev = C.slice(0, C.indexOf(c)).reverse();
    $('dett').textContent = fd(date, { day: 'numeric', month: 'long', year: 'numeric' });
    const rows = ALL.slice(1).filter(m => c[m[0]] != null).map(([k, l, u]) => { const q = prev.find(x => x[k] != null); return '<tr><th scope="row">' + l + '</th><td style="font-weight:700">' + (k === 'fat' && c.fat_estimated ? '~' + un(c[k], u) + ' <small class="soft">(estimada)</small>' : un(c[k], u)) + '</td><td style="font-weight:400">' + (q ? chg(c[k] - q[k], u) : '') + '</td></tr>'; }).join('');
    $('dbox').innerHTML = '<p class="big2">' + n(c.weight) + ' kg</p>' + (prev[0] ? '<p>' + chg(c.weight - prev[0].weight, 'kg') + ' em relação ao registro anterior</p>' : '<p class="soft">Primeiro registro</p>') + (rows ? '<table style="margin-top:16px">' + rows + '</table>' : '') + (c.note ? '<h2 style="margin-top:20px">Como foi a semana</h2><p style="white-space:pre-wrap;overflow-wrap:anywhere">' + esc(c.note) + '</p>' : '') + '<h2 style="margin-top:20px">Fotos e vídeos</h2>' + (c.media?.length ? '<div class="thumbs">' + thumbs(c) + '</div>' : '<p class="soft">Nenhum arquivo. Toque em Editar para adicionar.</p>') + '<div class="act" style="margin-top:22px"><button class="btn btn-danger-ghost" data-xc="' + esc(date) + '">Excluir</button><button class="main" data-ec="' + esc(date) + '">Editar</button></div>';
  }
  function compare() {
    const [a, b] = [$('s_a').value, $('s_b').value].sort().map(d => C.find(c => c.date === d)); if (!a || !b) return;
    if (a === b) { $('cout').innerHTML = '<p class="card soft">Escolha duas datas diferentes.</p>'; return; }
    const L = ALL.filter(m => a[m[0]] != null || b[m[0]] != null), D2 = L.filter(m => a[m[0]] != null && b[m[0]] != null).map(m => [m[1], Math.round((b[m[0]] - a[m[0]]) * 10) / 10]), nm = f => D2.filter(f).map(x => x[0]).join(', ') || 'nada';
    const mx = Math.max(a.media?.length || 0, b.media?.length || 0), cell = (c, i) => { const m = c.media?.[i]; return '<div>' + (m ? th(m, c) : '<div class="th soft" style="display:grid;place-items:center">Sem foto</div>') + '</div>'; };
    $('cout').innerHTML = '<div class="card"><p><strong class="down">↓ Diminuiu:</strong> ' + nm(x => x[1] < 0) + '</p><p><strong>↑ Aumentou:</strong> ' + nm(x => x[1] > 0) + '</p><p class="soft">' + days(a.date, b.date) + ' dias entre os registros</p></div><div class="card"><table><thead><tr><th scope="col">Medida</th><th scope="col">' + esc(fd(a.date)) + '</th><th scope="col">' + esc(fd(b.date)) + '</th><th scope="col">Mudança</th></tr></thead>' + L.map(([k, l, u]) => '<tr><th scope="row">' + l + (u && u !== '%' ? ' (' + u + ')' : u === '%' ? ' (%)' : '') + '</th><td>' + (a[k] != null ? (k === 'fat' && a.fat_estimated ? '~' : '') + n(a[k]) : '–') + '</td><td style="font-weight:400">' + (b[k] != null ? (k === 'fat' && b.fat_estimated ? '~' : '') + n(b[k]) : '–') + '</td><td>' + (a[k] != null && b[k] != null ? chg(b[k] - a[k], '') : '–') + '</td></tr>').join('') + '</table></div><div class="card"><h2>Fotos e vídeos</h2>' + (mx ? '<div class="cmp"><p>' + esc(fd(a.date)) + '</p><p>' + esc(fd(b.date)) + '</p>' + Array.from({ length: mx }, (_, i) => cell(a, i) + cell(b, i)).join('') + '</div>' : '<p class="soft">Nenhum dos dois registros tem fotos.</p>') + '</div>';
  }
  for (const i of ['s_a', 's_b']) $(i).onchange = e => { e.target.dataset.set = 1; compare(); };
  function render() {
    if (!allLoaded()) return;
    const a = C[0], z = C[C.length - 1];
    $('big').firstChild.data = z ? n(z.weight) : '–';
    if (!z) { $('say').textContent = 'Faça o primeiro registro para começar.'; $('next').textContent = $('e1').textContent = $('ep').textContent = $('e2').textContent = ''; $('fill').style.width = '0'; }
    else {
      const left = G ? z.weight - G.goal : null, tot = G ? a.weight - G.goal : 0, pc = G ? (left <= 0 ? 100 : tot > 0 ? Math.max(0, Math.min(100, (a.weight - z.weight) / tot * 100)) : 0) : 0;
      $('say').textContent = !G ? 'Defina uma meta para ver o progresso.' : left <= 0 ? 'Meta batida. Parabéns!' : 'Faltam ' + n(left) + ' kg para a meta.';
      $('fill').style.width = pc + '%'; $('pb').setAttribute('aria-valuenow', Math.round(pc));
      $('e1').textContent = 'Início ' + n(a.weight); $('ep').textContent = G ? Math.round(pc) + '%' : ''; $('e2').textContent = G ? 'Meta ' + n(G.goal) : '';
      const nx = add(z.date, 7), late = days(nx, iso(new Date()));
      $('next').textContent = (late > 0 ? 'Registro em aberto desde ' : 'Próximo registro: ') + fd(nx, { weekday: 'long', day: 'numeric', month: 'long' });
    }
    let cs = G && G.date ? 'Meta para ' + fd(G.date, { day: 'numeric', month: 'long', year: 'numeric' }) + '.' : '';
    if (z && C.length > 1) {
      const pl = plan(z.date), df = pl == null ? 0 : z.weight - pl; if (pl != null) cs += Math.abs(df) < .3 ? ' Você está no ritmo do plano.' : df < 0 ? ' Você está ' + n(-df) + ' kg à frente do plano.' : ' Você está ' + n(df) + ' kg acima do plano.';
      const r = [...C].reverse().find(c => days(c.date, z.date) >= 20); if (r) { const w = (r.weight - z.weight) / days(r.date, z.date) * 7; if (w > 1) cs += ' O ritmo está em ' + n(w) + ' kg por semana, rápido demais: vale comer um pouco mais.'; }
    }
    if (!C.length) cs = 'O gráfico aparece depois do primeiro registro.'; $('cs').textContent = cs; $('chart').toggleAttribute('hidden', !C.length); // SVG não tem a propriedade .hidden
    const span = C.length > 1 ? 'Mudança desde ' + fd(a.date, { day: 'numeric', month: 'long' }) + '.' : 'A comparação aparece a partir do segundo registro.'; $('ms').textContent = span;
    $('mlist').innerHTML = M.map(([k, l, u]) => {
      const v = C.filter(c => c[k] != null), e = v[v.length - 1], f = v[0]; let sp = '';
      if (v.length > 1) { const y = v.map(c => c[k]), lo = Math.min(...y), hi = Math.max(...y), t = days(f.date, e.date) || 1, P2 = v.map(c => [4 + 80 * days(f.date, c.date) / t, hi === lo ? 18 : 5 + 26 * (hi - c[k]) / (hi - lo)]); sp = '<svg aria-hidden="true"><polyline fill="none" stroke="var(--hot)" stroke-width="3" stroke-linejoin="round" points="' + P2.map(q => q.join()).join(' ') + '"/><circle r="4" fill="var(--ink)" cx="' + P2[P2.length - 1][0] + '" cy="' + P2[P2.length - 1][1] + '"/></svg>'; }
      return '<div class="row"><span>' + l + '</span><div><b>' + (e ? (k === 'fat' && e.fat_estimated ? '~' : '') + n(e[k]) + ' ' + u : '–') + '</b>' + (v.length > 1 ? '<div class="soft">' + sg(e[k] - f[k]) + ' ' + u + '</div>' : '') + '</div>' + sp + '</div>';
    }).join('');
    $('dlist').innerHTML = J.length ? J.map(j => '<div class="item"><div class="t"><b>' + esc(fd(j.date, { weekday: 'long', day: 'numeric', month: 'long' })) + '</b><span><button class="btn btn-ghost btn-sm" data-ej="' + esc(j.id) + '">Editar</button><button class="btn btn-danger-ghost btn-sm" data-xj="' + esc(j.id) + '">Excluir</button></span></div><p>' + esc(j.text) + '</p></div>').join('') : '<p class="card soft">Conte como foi seu dia: o que comeu, o treino, o sono. Pode escrever quando quiser, não só no dia da pesagem.</p>';
    $('hlist').innerHTML = C.length ? [...C].reverse().map(c => { const q = C[C.indexOf(c) - 1], k = c.media?.length; return '<button class="item reg" data-det="' + esc(c.date) + '"><span>' + esc(fd(c.date, { day: 'numeric', month: 'long', year: 'numeric' })) + '<small>' + (k ? k + (k > 1 ? ' arquivos' : ' arquivo') + ' de foto ou vídeo' : 'Sem fotos') + '</small></span><span><strong>' + n(c.weight) + ' kg</strong>' + (q ? '<small style="text-align:right">' + sg(c.weight - q.weight) + ' kg</small>' : '') + '</span></button>'; }).join('') : '<p class="card soft">Seus registros semanais aparecem aqui.</p>';
    if ($('det').open) detail(curD);
    $('cno').hidden = C.length > 1; $('cyes').hidden = C.length < 2;
    if (C.length > 1) { for (const [i, df] of [['s_a', a.date], ['s_b', z.date]]) { const e = $(i), v = e.dataset.set && C.some(c => c.date === e.value) ? e.value : df; e.innerHTML = C.map(c => '<option value="' + esc(c.date) + '">' + esc(fd(c.date, { day: '2-digit', month: '2-digit', year: 'numeric' })) + '</option>').join(''); e.value = v; } compare(); }
    draw();
  }
  function draw() {
    const s = $('chart'), W = s.clientWidth, H = 250; if (!W || !allLoaded()) return; if (!C.length) { s.innerHTML = ''; return; }
    const a = C[0], z = C[C.length - 1], g = G ? G.goal : null, end = [z.date, G && G.date || '', add(a.date, 28)].sort().pop(), T = days(a.date, end);
    const ys = C.map(c => c.weight).concat(g ?? []), lo = Math.floor(Math.min(...ys) - 1), hi = Math.ceil(Math.max(...ys) + 1);
    const X = d => 38 + (W - 54) * days(a.date, d) / T, Y = v => 12 + (H - 46) * (hi - v) / (hi - lo), st = Math.max(1, Math.ceil((hi - lo) / 5)); let o = '';
    for (let v = lo; v <= hi; v += st) o += '<line x1="38" x2="' + (W - 8) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="var(--line)"/><text x="0" y="' + (Y(v) + 4) + '">' + v + '</text>';
    if (g != null && G.date && days(a.date, G.date) > 0) o += '<line x1="' + X(a.date) + '" y1="' + Y(a.weight) + '" x2="' + X(G.date) + '" y2="' + Y(g) + '" stroke="var(--soft)" stroke-width="2" stroke-dasharray="3 6" stroke-linecap="round"/><circle cx="' + X(G.date) + '" cy="' + Y(g) + '" r="7" fill="#fff" stroke="var(--ink)" stroke-width="3"/><text x="' + (X(G.date) - 12) + '" y="' + (Y(g) + 20) + '" text-anchor="end">Meta ' + n(g) + '</text>';
    o += '<polyline fill="none" stroke="var(--hot)" stroke-width="4" stroke-linejoin="round" points="' + C.map(c => X(c.date) + ',' + Y(c.weight)).join(' ') + '"/>' + C.map(c => '<circle cx="' + X(c.date) + '" cy="' + Y(c.weight) + '" r="' + (c === z ? 7 : 4) + '" fill="' + (c === z ? 'var(--ink)' : 'var(--hot)') + '"><title>' + esc(fd(c.date)) + ': ' + n(c.weight) + ' kg</title></circle>').join('');
    o += '<text x="38" y="' + (H - 6) + '">' + esc(fd(a.date)) + '</text><text x="' + (W - 8) + '" y="' + (H - 6) + '" text-anchor="end">' + esc(fd(end)) + '</text>';
    s.innerHTML = o;
  }
  const ro = new ResizeObserver(draw); ro.observe($('chart'));
  const V = ['inicio', 'medidas', 'historico', 'comparar', 'diario']; // Celular: menu em gaveta (hambúrguer). Computador (>= 900px): menu fixo na lateral.
  const desk = matchMedia('(min-width: 900px)');
  const closeMenu = () => { if (!desk.matches) $('menu').close(); };
  const syncMenu = () => { if (desk.matches) { if (!$('menu').open) $('menu').show(); } else if ($('menu').open) $('menu').close(); };
  desk.addEventListener('change', syncMenu);
  $('menu').addEventListener('close', () => { if (desk.matches) $('menu').show(); });
  syncMenu();
  $('menuBtn').onclick = () => $('menu').showModal(); $('menu').onclick = e => { if (e.target === $('menu') || e.target.closest('a')) closeMenu(); }; $('view').addEventListener('close', () => $('vbox').textContent = '');
  function route() { const v = V.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'inicio'; V.forEach(x => $(x).hidden = x !== v); document.querySelectorAll('nav a').forEach(x => x.getAttribute('href') === '#' + v ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current')); $('where').textContent = document.querySelector('nav a[aria-current]').textContent; scrollTo(0, 0); draw(); }
  addEventListener('hashchange', route);
  const F = ['weight', ...M.map(m => m[0]), 'train'];
  function openC(c) {
    editC = c ? c.date : null; $('dct').textContent = c ? 'Editar registro' : 'Registrar semana'; $('c_date').value = c ? c.date : iso(new Date()); $('c_date').max = iso(new Date()); setProg(''); const z = C[C.length - 1];
    F.forEach(k => { $('c_' + k).value = c && c[k] != null ? String(c[k]).replace('.', ',') : ''; $('c_' + k).placeholder = k === 'fat' ? 'Opcional' : !c && z && z[k] != null ? 'Último: ' + n(z[k]) : ''; });
    fatEst = !!(c && c.fat_estimated && c.fat != null); fatAuto = c ? fatEst : true; fatSync();
    $('c_note').value = c && c.note || ''; P = (c?.media || []).map(m => ({ ...m })); gone = []; pend(); $('ec').textContent = ''; snap('dc'); $('dc').showModal();
  }
  function openD(j) { editD = j ? j.id : null; $('d_date').value = j ? j.date : iso(new Date()); $('d_text').value = j ? j.text : ''; $('ed').textContent = ''; snap('dd'); $('dd').showModal(); }
  function toast(m, f, done) { doneF?.(); doneF = done; undoF = f; $('tmsg').textContent = m; $('undo').hidden = !f; $('toast').hidden = false; clearTimeout(tt); tt = setTimeout(() => { $('toast').hidden = true; doneF?.(); doneF = null; }, 7000); }
  const FAIL = 'Não consegui salvar. Confira a conexão e tente de novo.';
  const setProg = t => { $('pc').textContent = t; $('pc').hidden = !t; };
  async function save(form, err, fn, okMsg = 'Salvo.') {
    const b = form.querySelector('.main'); if (!allLoaded()) { $(err).textContent = 'Seus dados ainda não carregaram. Tente de novo em instantes.'; return; }
    const rotulo = b.textContent; b.disabled = true; b.classList.add('loading'); b.textContent = 'Salvando…';
    try { await fn(); await refresh().catch(() => {}); form.closest('dialog').close(); toast(okMsg); }
    catch (e) { $(err).textContent = e?.up ? ({ too_large: 'Um dos arquivos é grande demais.', quota_or_state: 'O espaço para fotos e vídeos acabou. Apague alguns para continuar.', unsupported_type: 'Um dos arquivos tem um formato não aceito.' }[e.up] || 'Não consegui enviar um dos arquivos. Toque em Salvar para tentar de novo.') : (e?.status === 400 && e.message ? e.message : FAIL); }
    setProg(''); b.classList.remove('loading'); b.textContent = rotulo; b.disabled = false;
  }

  // Marca o campo com problema (borda vermelha + foco) e mostra a mensagem perto dele.
  function invalido(form, errId, msg, campo) {
    $(errId).textContent = msg;
    form.querySelectorAll('[aria-invalid]').forEach(i => i.removeAttribute('aria-invalid'));
    if (campo) { const i = $(campo); i.setAttribute('aria-invalid', 'true'); i.setAttribute('aria-describedby', errId); i.focus(); }
  }
  $('fc').onsubmit = e => {
    e.preventDefault(); const r = { date: $('c_date').value, note: $('c_note').value.trim() }, E = (m, campo) => invalido($('fc'), 'ec', m, campo);
    if (!r.date) return E('Escolha a data.', 'c_date'); if (r.date > iso(new Date())) return E('A data não pode ser no futuro.', 'c_date');
    for (const k of F) {
      const v = num($('c_' + k).value); if (v === null) { if (k === 'weight') return E('Informe o peso.', 'c_weight'); r[k] = null; continue; }
      const [lo, hi] = k === 'weight' ? [30, 300] : k === 'fat' ? [3, 70] : k === 'train' ? [0, 21] : [15, 250]; if (!(v >= lo && v <= hi) || (k === 'train' && v % 1)) return E('Confira este valor: ' + $('c_' + k).closest('label').firstChild.data.trim() + '.', 'c_' + k); r[k] = v;
    }
    r.fat_estimated = fatEst && r.fat != null;
    if (r.date !== editC && C.some(c => c.date === r.date)) return E('Já existe um registro nesta data. Edite pelo Histórico ou escolha outra.', 'c_date');
    save($('fc'), 'ec', async () => {
      const q = P.filter(m => !m.id);
      for (let i = 0; i < q.length; i++) { setProg('Enviando arquivo ' + (i + 1) + ' de ' + q.length + '…'); try { const u = await store.upload(q[i].blob); q[i].id = u.id; urls[u.id] = u.url; q[i].fresh = 1; } catch (x) { throw { up: x?.code || 'x' }; } }
      setProg(''); r.media = P.map(m => ({ id: m.id, kind: m.kind })); const g = gone;
      await store.saveCheckin(r); if (editC && editC !== r.date) await store.deleteCheckin(editC);
      P.forEach(m => m.fresh = 0); drop(g);
    }, 'Registro salvo.');
  };
  $('fd').onsubmit = e => {
    e.preventDefault(); const r = { date: $('d_date').value, text: $('d_text').value.trim() };
    if (!r.date || !r.text) { invalido($('fd'), 'ed', r.date ? 'Escreva algo antes de salvar.' : 'Escolha a data.', r.date ? 'd_text' : 'd_date'); return; }
    editD = editD || crypto.randomUUID(); // mesmo id se precisar tentar de novo: não duplica
    save($('fd'), 'ed', () => store.saveDiary(editD, r), 'Anotação salva.');
  };
  $('fg').onsubmit = e => {
    e.preventDefault(); const goal = num($('g_goal').value), height = Pf?.height ?? G?.height ?? null, date = $('g_date').value, E = (m, campo) => invalido($('fg'), 'eg', m, campo); const min = height ? 18.5 * (height / 100) ** 2 : 40;
    if (!(goal <= 300)) return E('Informe o peso desejado.', 'g_goal'); if (goal < min) return E('Essa meta fica abaixo da faixa saudável (mínimo de ' + n(Math.ceil(min * 10) / 10) + ' kg para a sua altura).', 'g_goal'); if (!date) return E('Escolha a data alvo.', 'g_date'); if (C.length && date <= C[0].date) return E('A data alvo precisa ser depois do início.', 'g_date');
    save($('fg'), 'eg', () => store.saveGoal(G?.height ? { goal, date, height: G.height } : { goal, date }), 'Meta salva.');
  };
  const openG = () => { $('g_goal').value = G ? String(G.goal).replace('.', ',') : ''; $('g_date').value = G ? G.date : ''; $('eg').textContent = ''; snap('dg'); $('dg').showModal(); };
  $('newDay').onclick = () => openD(); $('undo').onclick = async () => { $('toast').hidden = true; clearTimeout(tt); doneF = null; try { await undoF(); } catch (e) { toast(FAIL); } };
  document.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if ('new' in d) openC(C.find(c => c.date === iso(new Date()))); else if ('goal' in d) { closeMenu(); openG(); } else if ('profile' in d) { closeMenu(); openP(); } else if ('fatuse' in d) { fatAuto = true; fatSync(); } else if (d.rm) { const m = P.splice(+d.rm, 1)[0]; if (m.id && !m.fresh) gone.push(m.id); else if (m.id) drop([m.id]); pend(); } else if (d.v) { const c = C.find(c => c.date === d.d), m = c?.media.find(m => m.id === d.v); if (!m) return; $('vbox').innerHTML = m.kind === 'video' ? '<video controls playsinline src="' + esc(src(m)) + '"></video>' : '<img alt="Foto de ' + esc(fd(c.date)) + '" src="' + esc(src(m)) + '">'; $('vcap').textContent = fd(c.date, { day: 'numeric', month: 'long', year: 'numeric' }) + ', ' + n(c.weight) + ' kg'; $('view').showModal(); } else if ('x' in d) tentarFechar(b.closest('dialog')); else if ('retry' in d) { b.disabled = true; refresh().catch(() => bad('Não consegui carregar seus dados. Confira se o servidor está rodando.')); } else if (d.det) { detail(d.det); $('det').showModal(); } else if (d.ec) { $('det').close(); openC(C.find(c => c.date === d.ec)); } else if (d.ej) openD(J.find(j => j.id === d.ej));
    else if (d.xc || d.xj) {
      const o = d.xc ? C.find(c => c.date === d.xc) : J.find(j => j.id === d.xj); if (!o) return; const { id, ...keep } = o;
      const ok = await confirmar(d.xc
        ? { titulo: 'Excluir este registro?', texto: 'O registro de ' + fd(o.date, { day: 'numeric', month: 'long', year: 'numeric' }) + ' será removido, com as fotos e vídeos dele. Você poderá desfazer por alguns segundos.' }
        : { titulo: 'Excluir esta anotação?', texto: 'A anotação de ' + fd(o.date, { day: 'numeric', month: 'long', year: 'numeric' }) + ' será removida. Você poderá desfazer por alguns segundos.' });
      if (!ok) return;
      if (d.xc) $('det').close();
      try {
        if (d.xc) await store.deleteCheckin(d.xc); else await store.deleteDiary(d.xj); await refresh().catch(() => {});
        toast('Excluído.', async () => { if (d.xc) await store.saveCheckin(keep); else await store.saveDiary(d.xj, keep); await refresh(); }, () => drop((o.media || []).map(m => m.id)));
      } catch (x) { toast('Não consegui excluir. Tente de novo.'); }
    }
  });

  // ---- perfil e estimativa de gordura ----
  const fmtN = v => String(v).replace('.', ',');
  function estimativa() {
    if (!Pf) return null;
    const peso = num($('c_weight').value), cint = num($('c_waist').value), data = $('c_date').value;
    if (!(peso >= 30 && peso <= 300) || !data) return null;
    return estimarGordura({ sexo: Pf.sex, altura: Pf.height, nascimento: Pf.birth, peso, cintura: cint >= 15 && cint <= 250 ? cint : null, data });
  }
  function fatSync() {
    const est = estimativa(), f = $('c_fat'), h = $('fat_help');
    if (fatAuto) { if (est) { f.value = fmtN(est.valor); fatEst = true; } else { f.value = ''; fatEst = false; } }
    const btn = (attr, txt) => ' <button type="button" class="btn btn-ghost btn-sm" ' + attr + '>' + txt + '</button>';
    let t;
    if (!Pf) t = 'Pode deixar em branco. Se quiser uma estimativa, preencha seu perfil.' + btn('data-profile', 'Preencher perfil');
    else if (fatEst && est) t = 'Estimativa automática: ~' + n(est.valor) + '% (com ' + est.fontes.join(', ') + '). Não é uma medição: se não bater com a realidade, altere o valor ou apague.' + btn('data-profile', 'Editar perfil');
    else if (f.value.trim()) t = 'Valor informado por você.' + (est ? ' Estimativa do app: ~' + n(est.valor) + '%.' + btn('data-fatuse', 'Usar estimativa') : '');
    else if (est) t = 'Pode deixar em branco. Estimativa do app: ~' + n(est.valor) + '%.' + btn('data-fatuse', 'Usar estimativa') + btn('data-profile', 'Editar perfil');
    else t = 'Pode deixar em branco. A estimativa aparece quando você informar o peso (e para maiores de 18 anos).' + btn('data-profile', 'Editar perfil');
    h.innerHTML = t;
  }
  ['c_weight', 'c_waist', 'c_date'].forEach(i => $(i).addEventListener('input', fatSync));
  $('c_fat').addEventListener('input', () => { fatAuto = false; fatEst = false; fatSync(); });
  function pEst() {
    const z = C[C.length - 1], h = num($('p_height').value), s = $('p_sex').value, b = $('p_birth').value, el = $('p_est');
    if (!z || !s || !(h >= 100 && h <= 250) || !b) { el.textContent = ''; return; }
    const e = estimarGordura({ sexo: s, altura: h, nascimento: b, peso: z.weight, cintura: z.waist, data: z.date });
    el.textContent = e ? 'Com o seu último registro, a estimativa de gordura fica em ~' + n(e.valor) + '%.' : 'Estimativa indisponível (só para maiores de 18 anos).';
  }
  ['p_sex', 'p_height', 'p_birth'].forEach(i => $(i).addEventListener('input', pEst));
  function openP() { $('p_sex').value = Pf?.sex || ''; $('p_height').value = Pf ? fmtN(Pf.height) : ''; $('p_birth').value = Pf?.birth || ''; $('ep').textContent = ''; pEst(); snap('dp'); $('dp').showModal(); }
  $('fp').onsubmit = e => {
    e.preventDefault(); const sex = $('p_sex').value, height = num($('p_height').value), birth = $('p_birth').value, E = (m, campo) => invalido($('fp'), 'ep', m, campo);
    if (!sex) return E('Escolha o sexo.', 'p_sex'); if (!(height >= 100 && height <= 250)) return E('Informe a altura em centímetros, entre 100 e 250. Ex.: 175.', 'p_height'); if (!birth || birth > iso(new Date())) return E('Informe a data de nascimento.', 'p_birth');
    save($('fp'), 'ep', () => store.saveProfile({ sex, height, birth }), 'Perfil salvo.');
  };

  // ---- caixa de confirmação ----
  function confirmar({ titulo, texto, ok = 'Excluir', nao = 'Cancelar' }) {
    const d = $('conf'); $('conf_t').textContent = titulo; $('conf_p').textContent = texto; $('conf_ok').textContent = ok; $('conf_no').textContent = nao; d.returnValue = '';
    return new Promise(res => { d.addEventListener('close', () => res(d.returnValue === 'ok'), { once: true }); d.showModal(); $('conf_no').focus(); });
  }

  // ---- não perder o que foi digitado ----
  // Se a caixa tem alterações, tocar fora, Esc ou Cancelar pedem confirmação antes de descartar.
  const FORMS = { dc: 'fc', dd: 'fd', dg: 'fg', dp: 'fp' }, snaps = {};
  const estado = id => JSON.stringify([...$(FORMS[id]).querySelectorAll('input:not([type=file]),select,textarea')].map(i => i.value)) + (id === 'dc' ? '|' + P.length + '|' + gone.length : '');
  const snap = id => { snaps[id] = estado(id); $(FORMS[id]).querySelectorAll('[aria-invalid]').forEach(i => i.removeAttribute('aria-invalid')); };
  const sujo = id => id in FORMS && snaps[id] !== undefined && snaps[id] !== estado(id);
  async function tentarFechar(dlg) {
    if (dlg.querySelector('.main:disabled')) return; // salvando: não interromper
    if (!sujo(dlg.id) || await confirmar({ titulo: 'Descartar alterações?', texto: 'O que você preencheu nesta janela será perdido.', ok: 'Descartar', nao: 'Continuar editando' })) dlg.close();
  }
  for (const id of Object.keys(FORMS)) {
    const dlg = $(id), form = $(FORMS[id]);
    dlg.addEventListener('cancel', e => { if (dlg.querySelector('.main:disabled')) { e.preventDefault(); return; } if (sujo(id)) { e.preventDefault(); tentarFechar(dlg); } });
    dlg.addEventListener('close', () => { if (!dlg.open) delete snaps[id]; }); // se já reabriu, não apaga o estado novo
    // editar um campo marcado como inválido limpa a marca e a mensagem
    form.addEventListener('input', e => { if (e.target.hasAttribute?.('aria-invalid')) { e.target.removeAttribute('aria-invalid'); form.querySelector('.err').textContent = ''; } });
  }

  // ---- fechar as caixas ao tocar fora delas (como nos apps de celular) ----
  // Só fecha se o toque começou e terminou fora da caixa (arrastar para selecionar texto não fecha)
  // e não enquanto estiver salvando/enviando arquivos.
  let downFora = null;
  for (const id of ['dc', 'dd', 'dg', 'dp', 'det', 'view', 'conf']) {
    const dlg = $(id);
    const fora = e => { const r = dlg.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; };
    dlg.addEventListener('pointerdown', e => { downFora = e.target === dlg && fora(e) ? dlg : null; });
    dlg.addEventListener('click', e => { if (e.target === dlg && downFora === dlg && fora(e)) tentarFechar(dlg); downFora = null; });
  }

  // ---- carregar dados ----
  const bad = m => { $('status').innerHTML = esc(m) + ' <button class="btn btn-ghost btn-sm" data-retry>Tentar de novo</button>'; $('status').hidden = false; if (!allLoaded()) $('say').textContent = 'Seus dados não carregaram.'; };
  async function refresh() {
    const d = await store.loadAll();
    C = d.checkins.filter(c => c.date && c.weight != null).sort((a, b) => a.date < b.date ? -1 : 1); J = d.diary; G = d.goal; Pf = d.profile; urls = d.urls; loaded = true;
    $('status').hidden = true; render(); if ($('dc').open) fatSync();
  }
  const timer = setTimeout(() => { if (!allLoaded()) bad('Está demorando para carregar. Confira se o servidor (manage.py runserver) está rodando.'); }, 10000);
  refresh().then(() => clearTimeout(timer)).catch(() => { clearTimeout(timer); bad('Não consegui carregar seus dados. Recarregue a página.'); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && loaded) refresh().catch(() => {}); });
  route();
}
