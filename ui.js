'use strict';
/* Görünüm yardımcıları: çizgi simgeler (Lucide), kapaklar, titreşim, animasyon, biçim çubuğu */
const ICON = {"a-large-small": "<path d=\"m15 16 2.536-7.328a1.02 1.02 1 0 1 1.928 0L22 16\"/><path d=\"M15.697 14h5.606\"/><path d=\"m2 16 4.039-9.69a.5.5 0 0 1 .923 0L11 16\"/><path d=\"M3.304 13h6.392\"/>", "alarm-clock": "<circle cx=\"12\" cy=\"13\" r=\"8\"/><path d=\"M12 9v4l2 2\"/><path d=\"M5 3 2 6\"/><path d=\"m22 6-3-3\"/><path d=\"M6.38 18.7 4 21\"/><path d=\"M17.64 18.67 20 21\"/>", "arrow-down": "<path d=\"M12 5v14\"/><path d=\"m19 12-7 7-7-7\"/>", "arrow-left": "<path d=\"m12 19-7-7 7-7\"/><path d=\"M19 12H5\"/>", "arrow-right": "<path d=\"M5 12h14\"/><path d=\"m12 5 7 7-7 7\"/>", "arrow-up": "<path d=\"m5 12 7-7 7 7\"/><path d=\"M12 19V5\"/>", "arrow-up-down": "<path d=\"m21 16-4 4-4-4\"/><path d=\"M17 20V4\"/><path d=\"m3 8 4-4 4 4\"/><path d=\"M7 4v16\"/>", "arrow-up-right": "<path d=\"M7 7h10v10\"/><path d=\"M7 17 17 7\"/>", "arrow-up-to-line": "<path d=\"M5 3h14\"/><path d=\"m18 13-6-6-6 6\"/><path d=\"M12 7v14\"/>", "baseline": "<path d=\"M4 20h16\"/><path d=\"m6 16 6-12 6 12\"/><path d=\"M8 12h8\"/>", "bold": "<path d=\"M6 12h9a4 4 0 0 1 0 8H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h7a4 4 0 0 1 0 8\"/>", "book-open": "<path d=\"M12 5v16\"/><path d=\"M20.001 19A2 2 0 0 0 22 17V5a2 2 0 0 0-1.999-2L16 3.002A5 5 0 0 0 12 5a5 5 0 0 0-4-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 1.999 2H8a5 5 0 0 1 4 2 5 5 0 0 1 4-2z\"/>", "calendar": "<path d=\"M8 2v3\"/><path d=\"M16 2v3\"/><rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\"/><path d=\"M3 9h18\"/>", "check": "<path d=\"M20 6 9 17l-5-5\"/>", "chevron-down": "<path d=\"m6 9 6 6 6-6\"/>", "chevron-left": "<path d=\"m15 18-6-6 6-6\"/>", "chevron-right": "<path d=\"m9 18 6-6-6-6\"/>", "circle-chevron-down": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"m16 10-4 4-4-4\"/>", "cloud": "<path d=\"M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9\"/>", "cloud-off": "<path d=\"M10.94 5.274A7 7 0 0 1 15.71 10h1.79a4.5 4.5 0 0 1 4.222 6.057\"/><path d=\"M18.796 18.81A4.5 4.5 0 0 1 17.5 19H9A7 7 0 0 1 5.79 5.78\"/><path d=\"m2 2 20 20\"/>", "code": "<path d=\"m16 18 6-6-6-6\"/><path d=\"m8 6-6 6 6 6\"/>", "columns-2": "<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/><path d=\"M12 3v18\"/>", "copy": "<rect width=\"14\" height=\"14\" x=\"8\" y=\"8\" rx=\"2\" ry=\"2\"/><path d=\"M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2\"/>", "corner-up-right": "<path d=\"m15 14 5-5-5-5\"/><path d=\"M4 20v-7a4 4 0 0 1 4-4h12\"/>", "download": "<path d=\"M12 15V3\"/><path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\"/><path d=\"m7 10 5 5 5-5\"/>", "ellipsis": "<circle cx=\"12\" cy=\"12\" r=\"1\"/><circle cx=\"19\" cy=\"12\" r=\"1\"/><circle cx=\"5\" cy=\"12\" r=\"1\"/>", "file-text": "<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\"/><path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/><path d=\"M10 9H8\"/><path d=\"M16 13H8\"/><path d=\"M16 17H8\"/>", "grip-vertical": "<circle cx=\"9\" cy=\"12\" r=\"1\"/><circle cx=\"9\" cy=\"5\" r=\"1\"/><circle cx=\"9\" cy=\"19\" r=\"1\"/><circle cx=\"15\" cy=\"12\" r=\"1\"/><circle cx=\"15\" cy=\"5\" r=\"1\"/><circle cx=\"15\" cy=\"19\" r=\"1\"/>", "hash": "<line x1=\"4\" x2=\"20\" y1=\"9\" y2=\"9\"/><line x1=\"4\" x2=\"20\" y1=\"15\" y2=\"15\"/><line x1=\"10\" x2=\"8\" y1=\"3\" y2=\"21\"/><line x1=\"16\" x2=\"14\" y1=\"3\" y2=\"21\"/>", "heading-1": "<path d=\"M4 12h8\"/><path d=\"M4 18V6\"/><path d=\"M12 18V6\"/><path d=\"m17 12 3-2v8\"/>", "heading-2": "<path d=\"M4 12h8\"/><path d=\"M4 18V6\"/><path d=\"M12 18V6\"/><path d=\"M21 18h-4c0-4 4-3 4-6 0-1.5-2-2.5-4-1\"/>", "heading-3": "<path d=\"M4 12h8\"/><path d=\"M4 18V6\"/><path d=\"M12 18V6\"/><path d=\"M17.5 10.5c1.7-1 3.5 0 3.5 1.5a2 2 0 0 1-2 2\"/><path d=\"M17 17.5c2 1.5 4 .3 4-1.5a2 2 0 0 0-2-2\"/>", "highlighter": "<path d=\"m9 11-6 6v3h9l3-3\"/><path d=\"m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4\"/>", "history": "<path d=\"M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8\"/><path d=\"M3 3v5h5\"/><path d=\"M12 7v5l4 2\"/>", "image": "<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\" ry=\"2\"/><circle cx=\"9\" cy=\"9\" r=\"2\"/><path d=\"m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21\"/>", "italic": "<line x1=\"19\" x2=\"10\" y1=\"4\" y2=\"4\"/><line x1=\"14\" x2=\"5\" y1=\"20\" y2=\"20\"/><line x1=\"15\" x2=\"9\" y1=\"4\" y2=\"20\"/>", "layout-template": "<rect width=\"18\" height=\"7\" x=\"3\" y=\"3\" rx=\"1\"/><rect width=\"9\" height=\"7\" x=\"3\" y=\"14\" rx=\"1\"/><rect width=\"5\" height=\"7\" x=\"16\" y=\"14\" rx=\"1\"/>", "lightbulb": "<path d=\"M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5\"/><path d=\"M9 18h6\"/><path d=\"M10 22h4\"/>", "link": "<path d=\"m11 6 1.5-1.5a5 5 0 0 1 8.415 3.51A5 5 0 0 1 19.5 11.5L18 13\"/><path d=\"m13 18-1.5 1.5a5 5 0 0 1-8.415-3.51A5 5 0 0 1 4.5 12.5L6 11\"/><path d=\"m9 15 6-6\"/>", "list": "<path d=\"M3 5h.01\"/><path d=\"M3 12h.01\"/><path d=\"M3 19h.01\"/><path d=\"M8 5h13\"/><path d=\"M8 12h13\"/><path d=\"M8 19h13\"/>", "list-filter": "<path d=\"M2 5h20\"/><path d=\"M6 12h12\"/><path d=\"M9 19h6\"/>", "list-ordered": "<path d=\"M11 5h10\"/><path d=\"M11 12h10\"/><path d=\"M11 19h10\"/><path d=\"M4 4h1v5\"/><path d=\"M4 9h2\"/><path d=\"M6.5 20H3.4c0-1 2.6-1.925 2.6-3.5a1.5 1.5 0 0 0-2.6-1.02\"/>", "list-todo": "<path d=\"M13 5h8\"/><path d=\"M13 12h8\"/><path d=\"M13 19h8\"/><path d=\"m3 17 2 2 4-4\"/><rect x=\"3\" y=\"4\" width=\"6\" height=\"6\" rx=\"1\"/>", "log-out": "<path d=\"m16 17 5-5-5-5\"/><path d=\"M21 12H9\"/><path d=\"M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4\"/>", "maximize-2": "<path d=\"M15 3h6v6\"/><path d=\"m21 3-7 7\"/><path d=\"m3 21 7-7\"/><path d=\"M9 21H3v-6\"/>", "message-square": "<path d=\"M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z\"/>", "minus": "<path d=\"M5 12h14\"/>", "monitor": "<rect width=\"20\" height=\"14\" x=\"2\" y=\"3\" rx=\"2\"/><line x1=\"8\" x2=\"16\" y1=\"21\" y2=\"21\"/><line x1=\"12\" x2=\"12\" y1=\"17\" y2=\"21\"/>", "moon": "<path d=\"M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401\"/>", "move-horizontal": "<path d=\"m18 8 4 4-4 4\"/><path d=\"M2 12h20\"/><path d=\"m6 8-4 4 4 4\"/>", "panel-left": "<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/><path d=\"M9 3v18\"/>", "paperclip": "<path d=\"m16 6-8.414 8.586a2 2 0 0 0 2.829 2.829l8.414-8.586a4 4 0 1 0-5.657-5.657l-8.379 8.551a6 6 0 1 0 8.485 8.485l8.379-8.551\"/>", "pencil": "<path d=\"M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z\"/><path d=\"m15 5 4 4\"/>", "play": "<path d=\"M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z\"/>", "plus": "<path d=\"M5 12h14\"/><path d=\"M12 5v14\"/>", "printer": "<path d=\"M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2\"/><path d=\"M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6\"/><rect x=\"6\" y=\"14\" width=\"12\" height=\"8\" rx=\"1\"/>", "quote": "<path d=\"M16 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z\"/><path d=\"M5 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z\"/>", "redo-2": "<path d=\"m15 14 5-5-5-5\"/><path d=\"M20 9H9.5A5.5 5.5 0 0 0 4 14.5 5.5 5.5 0 0 0 9.5 20H13\"/>", "refresh-cw": "<path d=\"M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8\"/><path d=\"M21 3v5h-5\"/><path d=\"M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16\"/><path d=\"M8 16H3v5\"/>", "remove-formatting": "<path d=\"M4 7V4h16v3\"/><path d=\"M5 20h6\"/><path d=\"M13 4 8 20\"/><path d=\"m15 15 5 5\"/><path d=\"m20 15-5 5\"/>", "search": "<path d=\"m21 21-4.34-4.34\"/><circle cx=\"11\" cy=\"11\" r=\"8\"/>", "send": "<path d=\"M10.03 15.76a3 3 0 0 0-1.8-1.8l-5.71-2.08a1 1 0 0 1 .1-1.8l17-7a1 1 0 0 1 1.3 1.3l-7 17a1 1 0 0 1-1.86-.04z\"/><path d=\"M20.7 3.3 9.34 14.66\"/>", "settings": "<path d=\"M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/>", "share-2": "<circle cx=\"18\" cy=\"5\" r=\"3\"/><circle cx=\"6\" cy=\"12\" r=\"3\"/><circle cx=\"18\" cy=\"19\" r=\"3\"/><line x1=\"8.59\" x2=\"15.42\" y1=\"13.51\" y2=\"17.49\"/><line x1=\"15.41\" x2=\"8.59\" y1=\"6.51\" y2=\"10.49\"/>", "smile-plus": "<path d=\"M13.267 2.08a10 10 0 1 0 8.653 8.653\"/><path d=\"M15 10V9\"/><path d=\"M16 5h6\"/><path d=\"M16.472 15a6 6 0 0 1-8.943 0\"/><path d=\"M19 2v6\"/><path d=\"M9 10V9\"/>", "sparkles": "<path d=\"M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z\"/><path d=\"M20 2v4\"/><path d=\"M22 4h-4\"/><circle cx=\"4\" cy=\"20\" r=\"2\"/>", "square-check": "<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/><path d=\"m16 9-5.5 5.5L8 12\"/>", "square-check-big": "<path d=\"M21 10.656V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12.344\"/><path d=\"m9 11 3 3L22 4\"/>", "square-kanban": "<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/><path d=\"M8 7v7\"/><path d=\"M12 7v4\"/><path d=\"M16 7v9\"/>", "square-pen": "<path d=\"M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7\"/><path d=\"M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z\"/>", "star": "<path d=\"M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.12 2.12 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.12 2.12 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.12 2.12 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.12 2.12 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.12 2.12 0 0 0 1.597-1.16z\"/>", "strikethrough": "<path d=\"M16 4H9a3 3 0 0 0-2.83 4\"/><path d=\"M14 12a4 4 0 0 1 0 8H6\"/><line x1=\"4\" x2=\"20\" y1=\"12\" y2=\"12\"/>", "sun": "<circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 2v2\"/><path d=\"M12 20v2\"/><path d=\"m4.93 4.93 1.41 1.41\"/><path d=\"m17.66 17.66 1.41 1.41\"/><path d=\"M2 12h2\"/><path d=\"M20 12h2\"/><path d=\"m6.34 17.66-1.41 1.41\"/><path d=\"m19.07 4.93-1.41 1.41\"/>", "table-2": "<path d=\"M3 9h18\"/><path d=\"M9 3v18\"/><rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\"/>", "trash-2": "<path d=\"M10 11v6\"/><path d=\"M14 11v6\"/><path d=\"M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6\"/><path d=\"M3 6h18\"/><path d=\"M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2\"/>", "triangle-alert": "<path d=\"m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3\"/><path d=\"M12 9v4\"/><path d=\"M12 17h.01\"/>", "type": "<path d=\"M12 4v16\"/><path d=\"M4 7V5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v2\"/><path d=\"M9 20h6\"/>", "underline": "<path d=\"M6 4v6a6 6 0 0 0 12 0V4\"/><line x1=\"4\" x2=\"20\" y1=\"20\" y2=\"20\"/>", "undo-2": "<path d=\"M9 14 4 9l5-5\"/><path d=\"M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5 5.5 5.5 0 0 1-5.5 5.5H11\"/>", "upload": "<path d=\"M12 3v12\"/><path d=\"m17 8-5-5-5 5\"/><path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\"/>", "volume-2": "<path d=\"M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z\"/><path d=\"M16 9a5 5 0 0 1 0 6\"/><path d=\"M19.364 18.364a9 9 0 0 0 0-12.728\"/>", "x": "<path d=\"M18 6 6 18\"/><path d=\"m6 6 12 12\"/>"};
const GLYPH = {"📄": "file-text", "🗃": "table-2", "🗑": "trash-2", "🔍": "search", "✨": "sparkles", "＋": "plus", "⋯": "ellipsis", "▸": "chevron-right", "▾": "chevron-down", "★": "star", "✦": "layout-template", "⧉": "copy", "↪": "corner-up-right", "⇱": "arrow-up-to-line", "💬": "message-square", "⏰": "alarm-clock", "🕘": "history", "↗": "arrow-up-right", "🖨": "printer", "⚙": "settings", "⤓": "download", "⤒": "upload", "⎋": "log-out", "☰": "panel-left", "✎": "pencil", "✓": "check", "✕": "x", "↑": "arrow-up", "↓": "arrow-down", "←": "arrow-left", "→": "arrow-right", "☑": "square-check", "📎": "paperclip", "↔": "move-horizontal", "➤": "send", "↺": "undo-2", "−": "minus", "‹": "chevron-left", "›": "chevron-right", "✍️": "pencil", "📝": "file-text", "🔤": "type", "↘": "minus", "💭": "message-square", "✅": "list-todo"};
function icon(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', 'ic');
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = ICON[name] || '';
  return s;
}
// "🗑 Sil" gibi metinlerde baştaki işareti çizgi simgeye çevirir
function glyphs(text) {
  const m = /^(\S+?)\ufe0f?(?:\s+([\s\S]*))?$/u.exec(text || '');
  const name = m && (GLYPH[m[1]] || GLYPH[m[1] + '\ufe0f']);
  if (!name) return [text];
  const i = icon(name);
  if (m[2]) i.classList.add('lead');
  return [i, ...(m[2] ? [m[2]] : [])];
}

const UI = {
  calm: matchMedia('(prefers-reduced-motion: reduce)'),
  buzz(pattern = 8) {
    if (ls.get('haptic') === false || !matchMedia('(pointer:coarse)').matches) return;
    try { navigator.vibrate?.(pattern); } catch {}
  },
  enter(node) {
    if (this.calm.matches || !node.animate) return;
    node.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 460, easing: 'cubic-bezier(.2,.8,.2,1)' });
  },
  theme(t) {
    if (t !== undefined) ls.set('theme', t);
    applyTheme();
  },

  /* kapaklar: sekiz kollu yıldızdan örülen hatâyî geometri */
  COVERS: { zumrut: ['Zümrüt', '#1d4d3c', '#2d6f57'], lacivert: ['Lacivert', '#1f3157', '#34508a'], nar: ['Nar', '#6b2430', '#96404c'], bakir: ['Bakır', '#7a4a26', '#a96f3f'], patlican: ['Patlıcan', '#41294f', '#654579'], arduvaz: ['Arduvaz', '#353b41', '#565f68'] },
  pattern(key) {
    const [, a, b] = this.COVERS[key] || this.COVERS.zumrut, pts = [];
    for (let i = 0; i < 16; i++) {
      const r = i % 2 ? 30.61 : 40, t = i * Math.PI / 8;
      pts.push((40 + r * Math.cos(t)).toFixed(2) + ',' + (40 + r * Math.sin(t)).toFixed(2));
    }
    const p = pts.join(' '), small = pts.map(q => q.split(',').map(n => (40 + (n - 40) * .52).toFixed(2)).join(',')).join(' ');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="${a}"/><polygon points="${p}" fill="${b}" fill-opacity=".45" stroke="#fff" stroke-opacity=".34"/><polygon points="${small}" fill="${a}" stroke="#fff" stroke-opacity=".22"/><path d="M0 0L11.7 11.7M80 0L68.3 11.7M0 80L11.7 68.3M80 80L68.3 68.3" stroke="#fff" stroke-opacity=".34"/></svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  },
  cover(p) {
    const c = $('#cover');
    c.hidden = !p.cover;
    c.style.backgroundImage = '';
    c.classList.toggle('photo', !!p.cover?.file);
    if (p.cover?.file) Files.url(p.cover.file).then(u => { if (u && current === p) c.style.backgroundImage = `url("${u}")`; }).catch(() => {});
    else if (p.cover) c.style.backgroundImage = this.pattern(p.cover.key);
  },
  setCover(cover) { current.cover = cover; Store.touch(current); this.page(current); },
  coverMenu(anchor) {
    openPop(anchor, [
      ...Object.entries(this.COVERS).map(([key, [name]]) => [name, () => this.setCover({ key }), { swatch: this.pattern(key) }]),
      '-',
      ['Kendi resmin', () => pickFile('image/*', async f => { const p = current, x = await Files.add(f); if (x && current === p) this.setCover({ file: x.fileId }); }), { icon: 'image' }],
      ...(current.cover ? [['✕ Kapağı kaldır', () => this.setCover(null)]] : [])
    ]);
  },
  hasIcon: p => !['📄', '🗃', ''].includes(p.icon || ''),
  page(p) {
    this.cover(p);
    const has = this.hasIcon(p);
    $('#icon').hidden = !has;
    $('#icon').textContent = p.icon;
    $('#addIcon').hidden = has;
    $('#addCover').hidden = !!p.cover;
    const page = $('#page');
    page.classList.toggle('covered', !!p.cover);
    page.classList.toggle('serif', p.font === 'serif');
    page.classList.toggle('full', !!p.full || !!p.db);
  },

  settings(anchor) {
    const t = ls.get('theme'), h = ls.get('haptic') !== false;
    openPop(anchor, [
      ['Görünüm', null, { head: true }],
      ['Sistemle aynı', () => this.theme(null), { icon: 'monitor', on: !t }],
      ['Açık', () => this.theme('light'), { icon: 'sun', on: t === 'light' }],
      ['Koyu', () => this.theme('dark'), { icon: 'moon', on: t === 'dark' }],
      '-',
      ['Dokununca titreşim', () => { ls.set('haptic', !h); this.buzz([10, 40, 10]); }, { icon: 'hash', on: h }],
      ['⚙ Gemini ayarları', () => AI.setup()],
      ['Simgesiz sayfalara simge koy', () => AI.icons(Store.live().filter(p => !p.template && !this.hasIcon(p) && !Store.pages[p.parent]?.db)), { icon: 'smile-plus' }],
      ['Yeni sayfaya kendiliğinden simge', () => { const on = ls.get('autoIcon') === false; ls.set('autoIcon', on); toast(on ? 'Açık' : 'Kapalı'); }, { icon: 'sparkles', on: !!AI.key && ls.get('autoIcon') !== false }],
      '-',
      ['Notion\'dan aktar (.zip)', () => Notion.pick(), { icon: 'download' }],
      ['⤓ Markdown içe aktar', () => $('#importBtn').click()],
      ['⤒ Yedek al', () => $('#exportBtn').click()],
      '-',
      ['Klavye kısayolları', () => Keys.help(), { icon: 'type', note: 'F1' }],
      [Sync.signedIn ? '⎋ Çıkış yap' : 'Google ile giriş yap', () => $('#account').click(), Sync.signedIn ? { note: ls.get('email') || '' } : { icon: 'cloud' }]
    ]);
  },

  /* metin seçince beliren biçim çubuğu */
  range: null,
  format() {
    const cmd = c => () => Multi.on ? Multi.format(c) : document.execCommand(c);
    const b = (name, title, fn) => { const x = el('button', { title, onclick: fn }); x.setAttribute('aria-label', title); x.append(icon(name)); return x; };
    $('#fmt').append(
      b('bold', 'Kalın (Ctrl+B)', cmd('bold')), b('italic', 'İtalik (Ctrl+I)', cmd('italic')),
      b('underline', 'Altı çizili (Ctrl+U)', cmd('underline')), b('strikethrough', 'Üstü çizili', cmd('strikeThrough')),
      b('code', 'Kod', () => Multi.on ? toast('Kod biçimi tek satırda uygulanır') : document.execCommand('insertHTML', false, '<code>' + esc(getSelection().toString()) + '</code>')),
      b('link', 'Bağlantı', async () => {
        if (Multi.on) return toast('Bağlantı tek satırda eklenir');
        const r = getSelection().getRangeAt(0).cloneRange(), url = await ask('Bağlantı adresi', 'https://');
        if (!/^(https?:|mailto:)/i.test(url || '')) return;
        const host = elementOf(r.startContainer).closest('[contenteditable]');
        host.focus(); getSelection().removeAllRanges(); getSelection().addRange(r);
        document.execCommand('createLink', false, url);
      }));
    const join = el('button', { id: 'birlestir', title: 'Seçili satırları tek paragraf yap', onclick: () => Multi.join() }, 'Satırları birleştir');
    $('#fmt').append(join);
    $('#fmt').onpointerdown = e => e.preventDefault();
    $('#fmt').onmousedown = e => e.preventDefault();
  }
};
UI.theme();

// eski WebView'lar :dir(rtl) seçicisini tanımaz; Arapça satırlar elle işaretlenir
if (!CSS.supports('selector(:dir(rtl))')) {
  const mark = e => { const r = getComputedStyle(e).direction === 'rtl'; if (e.classList.contains('rtl') !== r) e.classList.toggle('rtl', r); };
  let wait;
  const all = () => { wait = 0; document.querySelectorAll('.content,td[dir],#title').forEach(mark); };
  new MutationObserver(() => { wait ||= requestAnimationFrame(all); }).observe(document.body, { childList: true, subtree: true, characterData: true });
}
