// What Jellyfin knows about the films in a library: what is in each file, and whether a browser can play it as it is.
import { posix } from 'node:path';
import { jellyfin, matchLibraries } from './queue.js';

const NAMES = { mpeg2video: 'MPEG-2', mpeg1video: 'MPEG-1', mpeg4: 'MPEG-4', h264: 'H.264', hevc: 'H.265', vc1: 'VC-1', ac3: 'Dolby Digital', eac3: 'Dolby Digital Plus', dts: 'DTS', truehd: 'TrueHD', flac: 'FLAC', mp2: 'MP2', opus: 'Opus', vorbis: 'Vorbis' };
const name = (codec) => NAMES[codec] ?? String(codec ?? 'unknown').toUpperCase();

// 'plays': as it is. 'quick': the picture can be copied, and only the sound or the kind of file is changed. 'convert': the picture too.
// It goes by what Chrome, Edge and Safari can all do, so some browsers play more.
export function judge({ Path, MediaStreams = [] }) {
  const ext = posix.extname(String(Path)).slice(1).toLowerCase();
  const streams = MediaStreams.filter((s) => !s.IsExternal);
  const video = streams.find((s) => s.Type === 'Video');
  if (!video) return null; // Jellyfin has not looked inside it
  const codec = String(video.Codec).toLowerCase();
  const sounds = streams.filter((s) => s.Type === 'Audio');
  const sound = sounds.find((s) => s.IsDefault) ?? sounds[0];
  const heard = (s) => ['aac', 'mp3'].includes(String(s.Codec).toLowerCase());
  const plain = codec === 'h264' && !video.IsInterlaced && (video.BitDepth ?? 8) <= 8 && (video.PixelFormat ? ['yuv420p', 'yuvj420p'].includes(video.PixelFormat) : true);
  // What this was not made for: pictures larger than on a DVD that must be converted, strong colours, and subtitles from a Blu-ray.
  const pgs = streams.some((s) => s.Type === 'Subtitle' && /pgs/i.test(s.Codec));
  const large = pgs || (!plain && (video.Width > 1024 || video.Height > 576)) || (video.VideoRange === 'HDR');
  if (ext === 'webm' && ['vp8', 'vp9'].includes(codec)) return { state: 'plays', why: '', large: false };
  if (!plain) return { state: 'convert', why: `${name(codec)} video${codec === 'h264' ? video.IsInterlaced ? ', interlaced' : ', 10 bit' : ''}`, large };
  const box = ['mp4', 'm4v'].includes(ext);
  if (box && (!sound || heard(sound))) return { state: 'plays', why: '', large: false };
  return { state: 'quick', why: sound && !heard(sound) ? `${name(String(sound.Codec).toLowerCase())} audio` : `${ext.toUpperCase()} file`, large };
}

// How a path in Jellyfin becomes one of ours. The same folder may have another name there, for example when Jellyfin runs in a container.
export function translate(folders, library) {
  const apart = folders.filter((f) => f.ItemId).flatMap((f) => (f.Locations ?? []).map((l) => ({ ItemId: f.ItemId, Name: f.Name, Locations: [l] })));
  const found = matchLibraries(apart, library);
  const clean = (p) => String(p).replace(/\\/g, '/').replace(/(.)\/+$/, '$1');
  if (new Set(found.map((f) => clean(f.Locations[0]))).size !== 1) return null; // none, or it cannot be told which one
  const theirs = clean(found[0].Locations[0]);
  const ours = clean(library.path);
  const inside = (path, dir) => path === dir || path.startsWith(dir === '/' ? '/' : `${dir}/`);
  // One around ours has the same paths, and more than we ask for.
  const from = inside(ours, theirs) || inside(theirs, ours) ? ours : theirs;
  return { id: found[0].ItemId, path: (p) => { const c = clean(p); return inside(c, from) ? posix.join(ours, c.slice(from.length)) : null; } };
}

// Every film and episode, with its files. Several pages, as Jellyfin has to look each one up.
export async function readLibrary(settings, library) {
  const folders = await (await jellyfin(settings, '/Library/VirtualFolders')).json();
  const map = translate(folders, library);
  if (!map) throw new Error('This library was not found in Jellyfin');
  const PAGE = 200;
  const all = [];
  for (let at = 0; ; at += PAGE) {
    const { Items } = await (await jellyfin(settings, `/Items?parentId=${encodeURIComponent(map.id)}&recursive=true&includeItemTypes=Movie,Episode,Video&fields=Path,MediaSources&collapseBoxSetItems=false&enableUserData=false&enableTotalRecordCount=false&sortBy=SortName&startIndex=${at}&limit=${PAGE}`, 'GET', 60000)).json();
    all.push(...Items);
    if (Items.length < PAGE) break;
  }
  return all.filter((i) => i.Path && i.LocationType !== 'Virtual').map((i) => {
    const sources = (i.MediaSources?.length ? i.MediaSources : [{ Path: i.Path }]).filter((s) => s.Path).map((s) => ({ path: map.path(s.Path), size: s.Size ?? 0, ...judge(s) })).filter((s) => s.path);
    const own = map.path(i.Path);
    const show = i.Type === 'Episode' && i.SeriesId;
    const folder = own?.slice(library.path.length).split('/').filter(Boolean)[0] ?? '';
    return { own, sources, title: { id: show ? i.SeriesId : i.Id, name: show ? i.SeriesName : i.Name, year: show ? Number(/\((\d{4})\)/.exec(folder)?.[1]) || null : i.ProductionYear ?? null, poster: Boolean(show || i.ImageTags?.Primary) },
      season: show ? i.ParentIndexNumber ?? null : null, episode: show ? i.IndexNumber ?? null : null, label: i.Name };
  }).filter((i) => i.own && i.sources.length);
}
