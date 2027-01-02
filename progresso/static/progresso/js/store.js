// Camada de dados: tudo que o app lê e grava passa por aqui (API do Django).
function cookie(nome) {
  return document.cookie.split('; ').find(c => c.startsWith(nome + '='))?.split('=')[1] || '';
}

async function chamar(url, { method = 'GET', json, form } = {}) {
  const headers = { 'X-CSRFToken': decodeURIComponent(cookie('csrftoken')) };
  let body;
  if (json !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(json); }
  if (form) body = form;
  const r = await fetch(url, { method, headers, body, credentials: 'same-origin' });
  let dados = null;
  try { dados = await r.json(); } catch { /* sem corpo */ }
  if (!r.ok) {
    const e = new Error(dados?.erro || 'Falha na requisição.');
    e.status = r.status;
    throw e;
  }
  return dados;
}

export function createStore() {
  return {
    async loadAll() {
      const d = await chamar('/api/dados/');
      const urls = {};
      for (const c of d.checkins) {
        for (const m of c.media) urls[m.id] = m.url;
        c.media = c.media.map(m => ({ id: m.id, kind: m.kind }));
      }
      return { checkins: d.checkins, diary: d.diary, goal: d.goal, profile: d.profile, urls };
    },
    saveCheckin(r) {
      const body = { note: r.note || '', fat_estimated: !!r.fat_estimated, media: (r.media || []).map(m => m.id) };
      for (const k of ['weight', 'waist', 'hip', 'chest', 'arm', 'thigh', 'fat', 'train']) body[k] = r[k] ?? null;
      return chamar('/api/registros/' + encodeURIComponent(r.date) + '/', { method: 'PUT', json: body });
    },
    saveProfile(p) { return chamar('/api/perfil/', { method: 'PUT', json: p }); },
    deleteCheckin(date) { return chamar('/api/registros/' + encodeURIComponent(date) + '/', { method: 'DELETE' }); },
    saveDiary(id, r) { return chamar('/api/diario/' + id + '/', { method: 'PUT', json: { date: r.date, text: r.text } }); },
    deleteDiary(id) { return chamar('/api/diario/' + id + '/', { method: 'DELETE' }); },
    saveGoal(g) { return chamar('/api/meta/', { method: 'PUT', json: { goal: g.goal, date: g.date, height: g.height ?? null } }); },

    // Envia um arquivo. Devolve { id, url }.
    async upload(blob) {
      const ext = blob.type === 'image/jpeg' ? 'jpg' : blob.type === 'video/webm' ? 'webm' : 'mp4';
      const form = new FormData();
      form.append('file', new File([blob], 'arquivo.' + ext, { type: blob.type }));
      try {
        const m = await chamar('/api/midia/', { method: 'POST', form });
        return { id: m.id, url: m.url };
      } catch (e) {
        e.code = e.status === 413 ? 'too_large' : e.status === 400 ? 'unsupported_type' : 'x';
        throw e;
      }
    },
    async removeFiles(ids) {
      await Promise.all(ids.map(id => chamar('/api/midia/' + id + '/', { method: 'DELETE' })));
    }
  };
}
