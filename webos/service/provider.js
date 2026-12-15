const seriesCache = new Map();
const responseCache = new Map();
const detailRequests = new Map();

function connection(profile) {
  const url = new URL(profile.url);
  const parts = url.pathname.split('/').filter(Boolean);
  if (parts[0] !== 'playlist' || parts.length < 4) return null;
  return { origin: url.origin, username: parts[1], password: parts[2] };
}

async function request(profile, action, params = {}) {
  const config = connection(profile);
  if (!config) return null;
  const url = new URL('/player_api.php', config.origin);
  url.searchParams.set('username', config.username);
  url.searchParams.set('password', config.password);
  url.searchParams.set('action', action);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error('O fornecedor não respondeu à consulta.');
  return response.json();
}

function normalize(name) {
  return String(name || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\[[^\]]*\]/g, ' ').replace(/\bS\d{1,2}\s*E\d{1,3}\b.*$/i, '')
    .replace(/\b(?:19|20)\d{2}\b/g, ' ').replace(/\b(?:4k|uhd|fhd|hd|hdr|dublado|legendado)\b/gi, ' ')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

async function getSeriesIndex(profile) {
  if (!seriesCache.has(profile.id)) {
    const promise = request(profile, 'get_series').then(list => {
      const index = new Map();
      if (!Array.isArray(list)) throw new Error('O fornecedor não retornou as séries.');
      for (const series of list) {
        const name = normalize(series.name);
        if (!name || !series.series_id) continue;
        if (!index.has(name)) index.set(name, []);
        index.get(name).push(series);
      }
      return index;
    }).catch(error => { seriesCache.delete(profile.id); throw error; });
    seriesCache.set(profile.id, promise);
  }
  return seriesCache.get(profile.id);
}

async function details(profile, type, id, name) {
  if (!/^\d+$/.test(id) || !['filmes', 'series'].includes(type)) return null;
  let seriesId = null;
  if (type === 'series') {
    const matches = (await getSeriesIndex(profile)).get(normalize(name)) || [];
    const year = String(name).match(/\b(?:19|20)\d{2}\b/)?.[0];
    const filtered = year ? matches.filter(x => String(x.year || x.releaseDate || x.release_date || '').startsWith(year)) : matches;
    const unique = [...new Set(filtered.map(x => String(x.series_id)))];
    if (unique.length !== 1) return null;
    seriesId = unique[0];
  }
  const key = `${profile.id}:${type}:${seriesId || id}`;
  if (responseCache.has(key)) return responseCache.get(key);
  if(detailRequests.has(key))return detailRequests.get(key);
  const pending=(async()=>{
    const data = type === 'filmes'
      ? await request(profile, 'get_vod_info', { vod_id: id })
      : await request(profile, 'get_series_info', { series_id: seriesId });
    if (!data || !data.info) return null;
    const info = data.info;
    const result = { plot: String(info.plot || info.description || ''), cast: String(info.cast || info.actors || ''), director: String(info.director || ''), genre: String(info.genre || ''), year: String(info.release_date || info.releasedate || info.releaseDate || info.year || ''), rating: String(info.rating || ''), tmdbId: String(info.tmdb_id || ''), kind: type };
    responseCache.set(key, result);
    return result;
  })();
  detailRequests.set(key,pending);
  try{return await pending}finally{detailRequests.delete(key)}
}

function decode(value) {
  if (!value) return '';
  try { return Buffer.from(value, 'base64').toString('utf8'); } catch { return ''; }
}

async function epg(profile, id) {
  if (!/^\d+$/.test(id)) return [];
  const data = await request(profile, 'get_short_epg', { stream_id: id, limit: '10' });
  if (!Array.isArray(data?.epg_listings)) return [];
  return data.epg_listings.map(event => ({ title: decode(event.title), description: decode(event.description), start: Number(event.start_timestamp) || null, end: Number(event.stop_timestamp) || null, now: String(event.now_playing) === '1' }));
}

const latestCache = new Map();
function warmLatestMovies(profile) {
  let cached=latestCache.get(profile.id);
  if(!cached || Date.now()-cached.time>600000){cached={time:Date.now(),promise:request(profile,'get_vod_streams')};latestCache.set(profile.id,cached);cached.promise.catch(()=>latestCache.delete(profile.id));}
  return cached.promise;
}
async function latestMovies(profile, entries) {
  const list = await warmLatestMovies(profile);
  if (!Array.isArray(list)) return [];
  const byId = new Map();
  for (const item of entries) {
    if (item.category !== 'filmes' || /xxx|adult[oa]/i.test(item.group+' '+item.name)) continue;
    const match = item.url.match(/\/(\d+)(?:\.[^/?#]+)?(?:[?#]|$)/);
    if (match) byId.set(match[1], item);
  }
  const seen = new Set(), result = [];
  for (const movie of list.filter(x => Number(x.added)>0).sort((a,b) => Number(b.added)-Number(a.added))) {
    const item=byId.get(String(movie.stream_id)); if (!item) continue;
    const name=normalize(item.name); if (!name || seen.has(name)) continue;
    seen.add(name); result.push(item); if (result.length===10) break;
  }
  return result;
}
module.exports = { details, epg, latestMovies, warmLatestMovies };
