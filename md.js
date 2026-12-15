// A small Markdown renderer for journal posts and trip write-ups.
// Handles: # headings, paragraphs, **bold**, *italic*, `code`, [links](url), ![images](src "caption"),
// > quotes, - lists, 1. lists, --- rules, and {{video URL}} for YouTube / Vimeo / .mp4 embeds.
window.md = (function(){
  const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  function inline(s, base){
    s = esc(s);
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;([^&]*)&quot;)?\)/g, (_, alt, src, cap) =>
      `<figure class="mdimg"><button class="ph" type="button" data-full="${fix(src,base)}"><img src="${fix(src,base)}" alt="${alt}" loading="lazy"></button>${cap?`<figcaption>${cap}</figcaption>`:""}</figure>`);
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => `<a href="${u}"${/^https?:/.test(u)?' target="_blank" rel="noopener"':""}>${t}</a>`);
    s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>").replace(/`([^`]+)`/g, "<code>$1</code>");
    return s;
  }
  function fix(src, base){ return /^(https?:|\/|data:)/.test(src) ? src : (base||"") + src; }
  function video(u){
    let m = u.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{6,})/);
    if (m) return `<div class="vid"><iframe src="https://www.youtube-nocookie.com/embed/${m[1]}" title="Video" allow="fullscreen; picture-in-picture" loading="lazy"></iframe></div>`;
    m = u.match(/vimeo\.com\/(\d+)/);
    if (m) return `<div class="vid"><iframe src="https://player.vimeo.com/video/${m[1]}" title="Video" allow="fullscreen; picture-in-picture" loading="lazy"></iframe></div>`;
    return `<video class="vidf" controls playsinline preload="metadata" src="${esc(u)}"></video>`;
  }
  return function render(text, base){
    const lines = String(text||"").replace(/\r/g,"").split("\n"), out = [];
    let para = [], list = null;
    const flush = () => { if (para.length){ const t = para.join(" ").trim(); out.push(/^<figure/.test(inline(t,base)) && !/\S/.test(inline(t,base).replace(/<figure[\s\S]*?<\/figure>/g,"")) ? inline(t,base) : `<p>${inline(t,base)}</p>`); para = []; }
      if (list){ out.push(`<${list.tag}>${list.items.map(i=>`<li>${inline(i,base)}</li>`).join("")}</${list.tag}>`); list = null; } };
    for (const raw of lines){
      const l = raw.trimEnd();
      let m;
      if (!l.trim()){ flush(); continue; }
      if ((m = l.match(/^\{\{\s*video\s+(\S+)\s*\}\}$/))){ flush(); out.push(video(m[1])); continue; }
      if ((m = l.match(/^(#{1,3})\s+(.*)/))){ flush(); const n = m[1].length + 1; out.push(`<h${n}>${inline(m[2],base)}</h${n}>`); continue; }
      if (/^(-{3,}|\*{3,})$/.test(l.trim())){ flush(); out.push("<hr>"); continue; }
      if ((m = l.match(/^>\s?(.*)/))){ flush(); out.push(`<blockquote>${inline(m[1],base)}</blockquote>`); continue; }
      if ((m = l.match(/^\s*[-*]\s+(.*)/))){ if (para.length) flush(); if (!list || list.tag!=="ul"){ flush(); list = {tag:"ul",items:[]}; } list.items.push(m[1]); continue; }
      if ((m = l.match(/^\s*\d+[.)]\s+(.*)/))){ if (para.length) flush(); if (!list || list.tag!=="ol"){ flush(); list = {tag:"ol",items:[]}; } list.items.push(m[1]); continue; }
      if (list) flush();
      para.push(l.trim());
    }
    flush();
    return out.join("\n");
  };
})();
// Reads the --- front matter --- at the top of a post: title, date, summary, cover, tags.
window.frontMatter = function(text){
  const m = String(text).match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) return {meta:{}, body:text};
  const meta = {};
  for (const line of m[1].split("\n")){ const i = line.indexOf(":"); if (i>0) meta[line.slice(0,i).trim()] = line.slice(i+1).trim().replace(/^["']|["']$/g,""); }
  return {meta, body:text.slice(m[0].length)};
};
