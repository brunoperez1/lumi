const crypto = require('crypto');

function parseEpisode(name) {
  const match = String(name).match(/^(.*?)\s+([ST])(\d{1,3})\s*E(\d{1,4})(?:\b|\s|$)[\s:._-]*(.*)$/i);
  if (!match || !match[1].trim()) return null;
  return { title: match[1].trim().replace(/[\s:._-]+$/, ''), season: Number(match[3]), episode: Number(match[4]), episodeTitle: match[5].trim() };
}

function organize(entries) {
  const result = [], seriesByKey = new Map(), episodesByKey = new Map(), posterOwners = new Map();
  for (const item of entries) {
    if (item.category !== 'series') { result.push(item); continue; }
    const episode = parseEpisode(item.name);
    // Names without a recognizable episode marker remain individually accessible.
    if (!episode) { result.push(item); continue; }
    const identity = JSON.stringify([item.group, episode.title.toLocaleLowerCase('pt-BR')]);
    let series = seriesByKey.get(identity);
    if (!series) {
      const seriesKey = crypto.createHash('sha256').update(identity).digest('hex').slice(0, 24);
      series = { ...item, name: episode.title, seriesKey };
      if (series.logo) {
        const name = series.name.toLocaleLowerCase('pt-BR'), owner = posterOwners.get(series.logo);
        if (!owner) posterOwners.set(series.logo, {name, items:[series], shared:false});
        else if (owner.shared || owner.name !== name) { if (!owner.shared) { owner.items.forEach(x => { x.logo=''; x.needsPoster=true; }); owner.items=[]; owner.shared=true; } series.logo=''; series.needsPoster=true; }
        else owner.items.push(series);
      } else series.needsPoster=true;
      seriesByKey.set(identity, series);
      episodesByKey.set(seriesKey, []);
      result.push(series);
    }
    episodesByKey.get(series.seriesKey).push({ ...item, season: episode.season, episode: episode.episode, episodeTitle: episode.episodeTitle });
  }
  for (const episodes of episodesByKey.values()) episodes.sort((a,b) => a.season - b.season || a.episode - b.episode);
  return { entries: result, episodesByKey };
}

module.exports = { parseEpisode, organize };
