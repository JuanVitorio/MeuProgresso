// Camada de dados: tudo que o app lê e grava no Supabase passa por aqui.
// A segurança de verdade está no banco (RLS, veja supabase/schema.sql);
// aqui só montamos as consultas.
const BUCKET = 'progresso';
const NUMS = ['weight', 'waist', 'hip', 'chest', 'arm', 'thigh', 'fat', 'train'];
const n = v => (v == null ? null : Number(v));

function fail(error) {
  throw error;
}

export function createStore(sb, uid) {
  return {
    async loadAll() {
      const [c, j, g] = await Promise.all([
        sb.from('checkins').select('date,weight,waist,hip,chest,arm,thigh,fat,train,note,media').order('date', { ascending: true }),
        sb.from('diary').select('id,date,text').order('date', { ascending: false }),
        sb.from('goals').select('goal,date,height').maybeSingle()
      ]);
      for (const r of [c, j, g]) if (r.error) fail(r.error);

      const checkins = c.data.map(r => {
        const o = { date: r.date, note: r.note || '' };
        for (const k of NUMS) o[k] = n(r[k]);
        o.media = (Array.isArray(r.media) ? r.media : [])
          .filter(m => m && typeof m.id === 'string' && (m.kind === 'image' || m.kind === 'video'))
          .map(m => ({ id: m.id, kind: m.kind }));
        return o;
      });
      const diary = j.data.map(r => ({ id: r.id, date: r.date, text: r.text }));
      const goal = g.data ? { goal: n(g.data.goal), date: g.data.date, ...(g.data.height != null ? { height: n(g.data.height) } : {}) } : null;

      // Links assinados (expiram em 1 h): o bucket é privado.
      const urls = {};
      const paths = [...new Set(checkins.flatMap(r => r.media.map(m => m.id)))];
      if (paths.length) {
        const { data, error } = await sb.storage.from(BUCKET).createSignedUrls(paths, 3600);
        if (!error) for (const s of data) if (s.signedUrl) urls[s.path] = s.signedUrl;
      }
      return { checkins, diary, goal, urls };
    },

    async saveCheckin(r) {
      const row = { user_id: uid, date: r.date, note: r.note || null, media: r.media || [] };
      for (const k of NUMS) row[k] = r[k] ?? null;
      const { error } = await sb.from('checkins').upsert(row, { onConflict: 'user_id,date' });
      if (error) fail(error);
    },
    async deleteCheckin(date) {
      const { error } = await sb.from('checkins').delete().eq('date', date);
      if (error) fail(error);
    },

    async saveDiary(id, r) {
      const { error } = await sb.from('diary').upsert({ id, user_id: uid, date: r.date, text: r.text }, { onConflict: 'id' });
      if (error) fail(error);
    },
    async deleteDiary(id) {
      const { error } = await sb.from('diary').delete().eq('id', id);
      if (error) fail(error);
    },

    async saveGoal(g) {
      const { error } = await sb.from('goals').upsert({ user_id: uid, goal: g.goal, date: g.date, height: g.height ?? null }, { onConflict: 'user_id' });
      if (error) fail(error);
    },

    // Envia um arquivo para a pasta do próprio usuário. Devolve { id } (= caminho).
    async upload(blob) {
      const ext = blob.type === 'image/jpeg' ? 'jpg' : blob.type === 'video/webm' ? 'webm' : 'mp4';
      const path = `${uid}/${crypto.randomUUID()}.${ext}`;
      const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: blob.type, upsert: false });
      if (error) {
        const m = String(error.message || '');
        const e = new Error(m);
        e.code = /exceed|too large|size/i.test(m) ? 'too_large' : /mime|type/i.test(m) ? 'unsupported_type' : /quota|storage/i.test(m) ? 'quota_or_state' : 'x';
        throw e;
      }
      return { id: path };
    },
    async removeFiles(paths) {
      const own = paths.filter(p => typeof p === 'string' && p.startsWith(uid + '/'));
      if (!own.length) return;
      const { error } = await sb.storage.from(BUCKET).remove(own);
      if (error) fail(error);
    }
  };
}
