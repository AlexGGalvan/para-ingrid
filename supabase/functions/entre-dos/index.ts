import { createClient } from 'npm:@supabase/supabase-js@2.121.0';

const secrets = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}');
const db = createClient(Deno.env.get('SUPABASE_URL')!, secrets.default || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession:false, autoRefreshToken:false, detectSessionInUrl:false }
});
const photos = db.storage.from('entre-dos');
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const maxBytes = 3 * 1024 * 1024;
const day = 86400000;
const fields = 'id,autor,tipo,texto,imagen,creado,comentarios:momento_comentarios(id,autor,texto,creado),corazones:momento_corazones(autor)';

// Sin credencial se entra como Panda. El navegador nunca decide el autor de un escrito.
async function profile(key: string | null) {
  if (key === null) return 'panda';
  if (!/^[a-f0-9]{64}$/.test(key)) return null;
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
  const hash = Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2,'0')).join('');
  const {data,error} = await db.from('entre_dos_acceso').select('perfil')
    .eq('perfil','perezoso').eq('huella',hash).maybeSingle();
  if (error) throw error;
  return data?.perfil;
}

// Si falla Storage se conserva la referencia para reintentar la limpieza.
async function remove(rows: {id:string; imagen:string|null}[]) {
  if (!rows.length) return;
  const paths = rows.flatMap(row => row.imagen ? [row.imagen] : []);
  if (paths.length && (await photos.remove(paths)).error) throw Error('storage');
  const {error} = await db.from('momentos').delete().in('id',rows.map(row => row.id));
  if (error) throw error;
}

async function expired(cutoff: string) {
  const {data} = await db.from('momentos').select('id,imagen').eq('tipo','historia').lte('creado',cutoff).limit(40);
  if (data?.length) await remove(data);
}

async function list(before: string | undefined, cutoff: string) {
  let feed = db.from('momentos').select(fields).eq('tipo','foto').order('creado',{ascending:false}).limit(17);
  if (before) feed = feed.lt('creado',before);
  const [posts,stories] = await Promise.all([
    feed,
    before ? {data:[],error:null} : db.from('momentos').select(fields).eq('tipo','historia')
      .gt('creado',cutoff).order('creado')
  ]);
  if (posts.error || stories.error) throw Error('list');
  const rows = [...stories.data, ...posts.data.slice(0,16)];
  const paths = rows.flatMap(row => row.imagen ? [row.imagen] : []);
  const urls = new Map<string,string>();
  if (paths.length) {
    const {data,error} = await photos.createSignedUrls(paths,300);
    if (error) throw error;
    for (const item of data) if (item.path && item.signedUrl) urls.set(item.path,item.signedUrl);
  }
  const items = rows.map(({imagen,...row}) => {
    if (imagen && !urls.has(imagen)) throw Error('photo');
    return {...row, photo:imagen ? urls.get(imagen) : null};
  });
  return {items,more:posts.data.length > 16};
}

async function tooMany(table: string, limit: number) {
  const {count,error} = await db.from(table).select('id',{count:'exact',head:true})
    .gte('creado',new Date(Date.now()-3600000).toISOString());
  if (error) throw error;
  return (count || 0) >= limit;
}

Deno.serve(async req => {
  const origin = req.headers.get('origin') || '';
  if (origin && origin !== 'https://alexggalvan.github.io' &&
      !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return new Response(null,{status:403});
  const headers = {
    'Access-Control-Allow-Origin': origin || 'https://alexggalvan.github.io',
    'Access-Control-Allow-Methods':'POST, OPTIONS',
    'Access-Control-Allow-Headers':'content-type, apikey, x-perezoso',
    'Vary':'Origin','Cache-Control':'no-store'
  };
  const reply = (status: number, body: unknown = {}) => Response.json(body,{status,headers});
  if (req.method === 'OPTIONS') return new Response(null,{status:204,headers});
  if (req.method !== 'POST') return reply(405);
  const format = req.headers.get('content-type')?.split(';')[0];
  const upload = format === 'multipart/form-data';
  if (!upload && format !== 'application/json') return reply(415);
  if (Number(req.headers.get('content-length')) > (upload ? maxBytes+16384 : 8192)) return reply(413);
  try {
    const autor = await profile(req.headers.get('x-perezoso'));
    if (!autor) return reply(401);
    const cutoff = new Date(Date.now()-day).toISOString();
    const body = upload ? Object.fromEntries(await req.formData()) : await req.json();
    if (!body || typeof body !== 'object') return reply(400);
    const {action,id,tipo,photo,before} = body;
    const texto = typeof body.texto === 'string' ? body.texto.trim() : '';
    if (texto.includes('\0')) return reply(400);
    if (action === 'list') {
      if (before !== undefined && (typeof before !== 'string' || !Number.isFinite(Date.parse(before)))) return reply(400);
      if (!before) await expired(cutoff).catch(() => {});
      return reply(200,{autor,now:Date.now(),...await list(before,cutoff)});
    }
    if (!uuid.test(id)) return reply(400);
    if (action === 'create') {
      if (!upload || !['historia','foto'].includes(tipo) || texto.length > 1000 || (!texto && !photo)) return reply(400);
      if (photo !== undefined) {
        if (!(photo instanceof File) || photo.type !== 'image/jpeg' || photo.size > maxBytes || photo.size < 4) return reply(415);
        const sig = new Uint8Array(await photo.slice(0,3).arrayBuffer());
        if (sig[0] !== 255 || sig[1] !== 216 || sig[2] !== 255) return reply(415);
      }
      const lookup = () => db.from('momentos').select('autor').eq('id',id).maybeSingle();
      const existing = await lookup();
      if (existing.error) return reply(503);
      if (existing.data) return reply(existing.data.autor === autor ? 200 : 409);
      if (await tooMany('momentos',40)) return reply(429);
      const imagen = photo ? crypto.randomUUID()+'.jpg' : null;
      if (imagen) {
        const {error} = await photos.upload(imagen,await photo.arrayBuffer(),{contentType:'image/jpeg',cacheControl:'0'});
        if (error) return reply(503);
      }
      const {error} = await db.from('momentos').insert({id,autor,tipo,texto,imagen});
      if (error) {
        const check = await db.from('momentos').select('imagen,autor').eq('id',id).maybeSingle();
        if (!check.error && imagen && check.data?.imagen !== imagen) await photos.remove([imagen]);
        if (check.data?.autor !== autor) return reply(503);
      }
      return reply(201,{id});
    }
    const {data:post,error} = await db.from('momentos').select('id,imagen,autor,creado,tipo').eq('id',id).maybeSingle();
    if (error) return reply(503);
    if (!post || (post.tipo === 'historia' && Date.parse(post.creado) <= Date.parse(cutoff))) return reply(404);
    if (action === 'delete') {
      if (post.autor !== autor) return reply(403);
      await remove([post]);
      return reply(200);
    }
    if (action === 'heart' && typeof body.on === 'boolean') {
      const hearts = db.from('momento_corazones');
      const result = body.on ? await hearts.insert({momento:id,autor}) : await hearts.delete().eq('momento',id).eq('autor',autor);
      return reply(!result.error || result.error.code === '23505' ? 200 : 503);
    }
    if (action === 'comment' && texto && texto.length <= 500 && uuid.test(body.commentId)) {
      if (await tooMany('momento_comentarios',180)) return reply(429);
      const {error} = await db.from('momento_comentarios').insert({id:body.commentId,momento:id,autor,texto});
      return reply(!error || error.code === '23505' ? 201 : 503);
    }
    if (action === 'uncomment' && uuid.test(body.commentId)) {
      const {data,error} = await db.from('momento_comentarios').delete().eq('momento',id)
        .eq('autor',autor).eq('id',body.commentId).select('id');
      return reply(error ? 503 : data.length ? 200 : 403);
    }
    return reply(400);
  } catch (err) {
    return reply(err instanceof SyntaxError ? 400 : 503);
  }
});
