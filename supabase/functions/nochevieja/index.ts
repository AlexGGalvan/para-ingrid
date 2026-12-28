import { createClient } from 'npm:@supabase/supabase-js@2.121.0';

const secrets = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}');
const db = createClient(Deno.env.get('SUPABASE_URL')!, secrets.default || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession:false, autoRefreshToken:false, detectSessionInUrl:false }
});
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const targets = ['ingrid','alejandro','ethan','ringo','cena'];
const dishes = ['aguachile','costillas','pastel','sushi','salmon','crema','caprese','bruschettas','queso'];

function valid(target: string, value: unknown) {
  if (target === 'cena') return Array.isArray(value) && value.length <= dishes.length &&
      new Set(value).size === value.length && value.every(d => dishes.includes(d));
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const look = value as Record<string, unknown>;
  const between = (n: unknown, lo: number, hi: number) => typeof n === 'number' && n >= lo && n <= hi;
  const validSet = ['base','gala','invierno'].includes(look.set as string) ||
    (target === 'ingrid' && look.set === 'zafiro') ||
    (target === 'ethan' && look.set === 'cuadros') ||
    (target === 'alejandro' && look.set === 'celeste');
  return Object.keys(look).length === 6 && validSet &&
    ['none','lazo','flor','estrella'].includes(look.pin as string) &&
    between(look.x,10,90) && between(look.y,8,92) && between(look.size,11,42) &&
    typeof look.personal === 'boolean' && (!look.personal || ['ingrid','alejandro'].includes(target));
}

Deno.serve(async req => {
  const origin = req.headers.get('origin') || '';
  if (!['','null','https://alexggalvan.github.io'].includes(origin) &&
      !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return new Response(null, { status:403 });
  const headers = {
    'Access-Control-Allow-Origin':origin || '*', 'Access-Control-Allow-Methods':'POST, OPTIONS',
    'Access-Control-Allow-Headers':'content-type, apikey, x-wardrobe-key',
    'Cache-Control':'no-store', 'Vary':'Origin'
  };
  const reply = (status: number, data: unknown = {}) => Response.json(data, {status, headers});
  if (req.method === 'OPTIONS') return new Response(null, {status:204, headers});
  if (req.method !== 'POST') return reply(405);
  const key = req.headers.get('x-wardrobe-key');
  if (!key || !uuid.test(key)) return reply(401);
  if (req.headers.get('content-type')?.split(';')[0] !== 'application/json') return reply(415);
  if (Number(req.headers.get('content-length')) > 4096) return reply(413);
  const raw = await req.text();
  if (raw.length > 4096) return reply(413);
  let body;
  try { body = JSON.parse(raw); } catch { return reply(400); }
  if (!body || typeof body !== 'object') return reply(400);

  // La clave identifica reintentos y límites de envío, no una sala distinta.
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
  const guest = Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, '0')).join('');
  const since = new Date(Date.now() - 3600000).toISOString();
  try {
    if (body.action === 'load') {
      const {data,error} = await db.from('casa_compartida').select('destino,seleccion,version');
      return error ? reply(503) : reply(200,data);
    }
    if (body.action === 'requests') {
      const {data,error} = await db.from('antojos').select('id,platillo,enviado')
        .eq('compartido',true).order('enviado',{ascending:false}).limit(100);
      return error ? reply(503) : reply(200,data);
    }
    if (body.action === 'request') {
      const {id, text} = body;
      if (typeof id !== 'string' || !uuid.test(id) || typeof text !== 'string' ||
        !text.trim() || text.length > 500 || text.includes('\0')) return reply(400);
      const prior = await db.from('antojos').select('platillo').eq('guest_hash',guest).eq('id',id).maybeSingle();
      if (prior.error) return reply(503);
      if (prior.data) return prior.data.platillo === text.trim() ? reply(200,{id}) : reply(409);

      const recent = () => db.from('antojos').select('id',{count:'exact',head:true}).gte('enviado',since);
      const [all, mine] = await Promise.all([recent(),recent().eq('guest_hash',guest)]);
      if (all.error || mine.error) return reply(503);
      if ((all.count || 0) >= 60 || (mine.count || 0) >= 12) return reply(429);
      const {error} = await db.from('antojos').insert({
        id,guest_hash:guest,platillo:text.trim(),compartido:body.shared === true
      });
      return error ? reply(503) : reply(201,{id});
    }
    const {target, value, revision} = body;
    if (body.action !== 'save' || !targets.includes(target) || !valid(target,value) ||
        !Number.isSafeInteger(revision) || revision <= 0) return reply(400);
    const {count,error} = await db.from('elecciones').select('destino',{count:'exact',head:true}).gte('actualizado',since);
    if (error) return reply(503);
    if ((count || 0) >= 300) {
      const existing = await db.from('elecciones').select('destino').eq('guest_hash',guest).eq('destino',target).maybeSingle();
      if (!existing.data) return reply(429);
    }
    const result = await db.rpc('guardar_eleccion',{
      p_guest:guest,p_destino:target,p_seleccion:value,p_revision:revision
    });
    if (result.error) return reply(503);
    const {data:current,error:readError} = await db.from('casa_compartida')
      .select('destino,seleccion,version').eq('destino',target).single();
    return readError ? reply(503) : reply(200,{target,revision,current});
  } catch {
    return reply(503);
  }
});
