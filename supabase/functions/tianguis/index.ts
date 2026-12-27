import { createClient } from 'npm:@supabase/supabase-js@2.121.0';

const secrets = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}');
const db = createClient(Deno.env.get('SUPABASE_URL')!, secrets.default || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
});
const bucket = db.storage.from('wardrobe-requests');
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const plushies = ['ingrid', 'ethan', 'ringo', 'alejandro'];
const slots = ['conjunto', 'superior', 'inferior', 'calzado', 'accesorio'];
const maxBytes = 8 * 1024 * 1024;

async function digest(value: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, '0')).join('');
}

async function extension(photo: File) {
  const magic = String.fromCharCode(...new Uint8Array(await photo.slice(0, 12).arrayBuffer()));
  if (photo.type === 'image/jpeg' && magic.startsWith('\xff\xd8\xff')) return 'jpg';
  if (photo.type === 'image/png' && magic.startsWith('\x89PNG\r\n\x1a\n')) return 'png';
  if (photo.type === 'image/webp' && magic.startsWith('RIFF') && magic.slice(8) === 'WEBP') return 'webp';
}

Deno.serve(async req => {
  const origin = req.headers.get('origin') || '';
  if (!['', 'null', 'https://alexggalvan.github.io'].includes(origin) &&
      !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return new Response(null, { status:403 });
  const headers = {
    'Access-Control-Allow-Origin': origin || '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'content-type, apikey, x-wardrobe-key',
    'Vary':'Origin',
    'Cache-Control':'no-store'
  };
  const reply = (status: number, body: unknown = {}) => Response.json(body, { status, headers });
  if (req.method === 'OPTIONS') return new Response(null, { status:204, headers });
  if (req.method !== 'POST') return reply(405);

  // Los límites y la detección de reintentos siguen siendo por navegador.
  const key = req.headers.get('x-wardrobe-key');
  if (!key || !uuid.test(key)) return reply(400);
  const guest_hash = await digest(key);
  try {
    if (new URL(req.url).searchParams.get('action') === 'shared') {
      const { data, error } = await db.from('wardrobe_orders')
        .select('id,plush_id,slot,status,instructions,image_path')
        .eq('compartido',true).not('guest_hash','is',null)
        .order('created_at',{ascending:false}).limit(100);
      if (error) return reply(503);
      if (!data.length) return reply(200,[]);
      const photos = await bucket.createSignedUrls(data.map(row => row.image_path), 900);
      if (photos.error) return reply(503);
      const urls = new Map(photos.data.map(item => [item.path,item.signedUrl]));
      return reply(200,data.map(({image_path,...row}) => ({...row,photo:urls.get(image_path)})));
    }
    if (new URL(req.url).searchParams.get('action') === 'history') {
      const { data, error } = await db.from('wardrobe_orders').select('plush_id,slot,status')
        .eq('guest_hash', guest_hash).order('created_at', { ascending:false }).limit(100);
      return error ? reply(503) : reply(200, data);
    }

    if (!req.headers.get('content-type')?.startsWith('multipart/form-data')) return reply(415);
    if (Number(req.headers.get('content-length')) > maxBytes + 16384) return reply(413);
    const form = await req.formData().catch(() => null);
    if (!form) return reply(400);
    const id = form.get('id');
    const plush_id = form.get('plush_id');
    const slot = form.get('slot');
    const instructions = form.get('instructions') || '';
    const file = form.get('photo');
    if (typeof id !== 'string' || !uuid.test(id) ||
        typeof plush_id !== 'string' || !plushies.includes(plush_id) ||
        typeof slot !== 'string' || !slots.includes(slot) ||
        typeof instructions !== 'string' || instructions.length > 500 || instructions.includes('\0') ||
        !(file instanceof File) || !file.size) return reply(400);
    if (file.size > maxBytes) return reply(413);
    const ext = await extension(file);
    if (!ext) return reply(415);
    const image_path = 'tianguis/' + id + '.' + ext;
    const findOrder = () => db.from('wardrobe_orders').select('id')
      .eq('id', id).eq('guest_hash', guest_hash).maybeSingle();
    const existing = await findOrder();
    if (existing.error) return reply(503);
    if (existing.data) return reply(200, { id });

    // Cap new uploads per browser and across this small shared wardrobe.
    const since = new Date(Date.now() - 3600000).toISOString();
    const recent = () => db.from('wardrobe_orders').select('id', { count:'exact', head:true })
      .not('guest_hash', 'is', null).gte('created_at', since);
    const [all, mine] = await Promise.all([recent(), recent().eq('guest_hash', guest_hash)]);
    if (all.error || mine.error) return reply(503);
    if ((all.count || 0) >= 30 || (mine.count || 0) >= 12) return reply(429);

    const upload = await bucket.upload(image_path, await file.arrayBuffer(), {
      contentType:file.type, upsert:false, cacheControl:'0'
    });
    if (upload.error) {
      if ((await findOrder()).data) return reply(200, { id });
      return reply(503);
    }
    const { error } = await db.from('wardrobe_orders').insert({
      id, user_id:null, guest_hash, image_path, plush_id, slot, instructions,
      compartido:form.get('shared') === 'true'
    });
    if (error) {
      const check = await findOrder();
      if (!check.error && !check.data) await bucket.remove([image_path]);
      if (!check.data) return reply(503);
    }
    return reply(201, { id });
  } catch {
    return reply(503);
  }
});
