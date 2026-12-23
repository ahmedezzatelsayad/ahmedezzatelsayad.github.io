(function () {
  'use strict';
  const slot = document.querySelector('footer .footer-social');
  if (!slot) return;
  const platforms = {
    youtube: ['YouTube',['youtube.com','www.youtube.com','m.youtube.com'],'M21 7c-.2-1-1-1.7-2-1.9C17 4.8 12 4.8 12 4.8s-5 0-7 .3C4 5.3 3.2 6 3 7c-.3 1.3-.4 3.1-.4 5s.1 3.7.4 5c.2 1 1 1.7 2 1.9 2 .3 7 .3 7 .3s5 0 7-.3c1-.2 1.8-.9 2-1.9.3-1.3.4-3.1.4-5s-.1-3.7-.4-5ZM10 8.7l5.6 3.3L10 15.3V8.7Z'],
    instagram: ['Instagram',['instagram.com','www.instagram.com'],'M7.5 3h9A4.5 4.5 0 0 1 21 7.5v9a4.5 4.5 0 0 1-4.5 4.5h-9A4.5 4.5 0 0 1 3 16.5v-9A4.5 4.5 0 0 1 7.5 3ZM5 7.5v9A2.5 2.5 0 0 0 7.5 19h9a2.5 2.5 0 0 0 2.5-2.5v-9A2.5 2.5 0 0 0 16.5 5h-9A2.5 2.5 0 0 0 5 7.5ZM12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8Zm0 2a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm4.7-3a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z'],
    tiktok: ['TikTok',['tiktok.com','www.tiktok.com'],'M14 3h3c.2 2 1.4 3.3 3.5 3.7v3A8.2 8.2 0 0 1 17 8.5v7.4a5.6 5.6 0 1 1-5.6-5.6v3a2.6 2.6 0 1 0 2.6 2.6V3Z'],
    x: ['X',['x.com','www.x.com','twitter.com','www.twitter.com'],'M4 3h4.7l4.2 5.6L17.8 3h2.5L14 10.3 21 21h-4.7l-4.7-6.4L6 21H3.5l6.9-8.1L4 3Zm3.5 2 9.8 14h1.2L7.9 5h-.4Z'],
    snapchat: ['Snapchat',['snapchat.com','www.snapchat.com'],'M12 3c-3 0-4.7 2.1-4.7 5.1v1.7c-.7 0-1.5-.4-2-.1-.7.4-.3 1.3.2 1.5l1.3.6c.6.3.1 1-.3 1.5-.8 1.1-1.9 1.9-3.3 2.4-.8.3-1.2 1.1-.3 1.5l2.3.5c.3.1.5.4.6.7l.2.6c.2.5.8.5 1.3.4l1.7-.2c1 .1 1.7 1.8 3 1.8s2-1.7 3-1.8l1.7.2c.5.1 1.1.1 1.3-.4l.2-.6c.1-.3.3-.6.6-.7l2.3-.5c.9-.4.5-1.2-.3-1.5-1.4-.5-2.5-1.3-3.3-2.4-.4-.5-.9-1.2-.3-1.5l1.3-.6c.5-.2.9-1.1.2-1.5-.5-.3-1.3.1-2 .1V8.1C16.7 5.1 15 3 12 3Z']
  };
  const NS = 'http://www.w3.org/2000/svg';
  fetch('https://wasalha-api.awn-chat-eg.workers.dev/api/store/social-links', { credentials: 'omit', cache: 'no-store' })
    .then((r) => r.ok ? r.json() : null)
    .then((data) => {
      if (!data || !data.links || typeof data.links !== 'object') return;
      for (const [key, [label, hosts, svgPath]] of Object.entries(platforms)) {
        if (typeof data.links[key] !== 'string' || !data.links[key]) continue;
        try {
          const u = new URL(data.links[key]);
          if (u.protocol !== 'https:' || u.username || u.password || u.port || !hosts.includes(u.hostname)) continue;
          const a = document.createElement('a');
          a.href = u.href; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.setAttribute('aria-label', label); a.title = label;
          const svg = document.createElementNS(NS,'svg'); svg.setAttribute('viewBox','0 0 24 24'); svg.setAttribute('aria-hidden','true'); svg.setAttribute('focusable','false');
          const path = document.createElementNS(NS,'path'); path.setAttribute('d',svgPath); path.setAttribute('fill-rule','evenodd'); svg.append(path); a.append(svg); slot.append(a);
        } catch (_) {}
      }
      slot.hidden = !slot.childElementCount;
    }).catch(() => {});
})();
