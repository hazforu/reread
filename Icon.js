import { createElement as h } from 'react';

const PATHS = {
  person: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 21c0-4 3.5-6.5 7.5-6.5s7.5 2.5 7.5 6.5',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4.2-4.2',
  brush: 'M14 4l6 6-8 8-6-6zM6 12c-3 2-1 6-3 9 4 0 8 0 9-3',
  tag: 'M3 3h8l10 10-8 8L3 11zM7.5 7.5h.01',
  media: 'M3.5 3.5h17v17h-17zM3.5 16l5-5 4 4 3-3 5 5M8.5 8.5h.01',
  play: 'M4 5.5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM10 8.5l5.5 3.5L10 15.5z',
  playFill: 'M7 4.8a1.2 1.2 0 0 1 1.82-1.03l11.2 7.2a1.2 1.2 0 0 1 0 2.06l-11.2 7.2A1.2 1.2 0 0 1 7 19.2z',
  copy: 'M9 9h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM5 15H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v1',
  star: 'M12 3.2l2.6 5.27 5.82.85-4.21 4.1 1 5.8L12 16.48l-5.21 2.74 1-5.8-4.21-4.1 5.82-.85z',
  pin: 'M14.5 3.5l6 6-2 2-3-1-4 4 1 3-2 2-3.5-3.5-4.5 4.5 4.5-4.5L3.5 12.5l2-2 3 1 4-4-1-3z',
  link: 'M10 14l4-4M8.5 11.5l-2.8 2.8a3.5 3.5 0 0 0 5 5l2.8-2.8M15.5 12.5l2.8-2.8a3.5 3.5 0 0 0-5-5l-2.8 2.8',
  back: 'M15 5l-7 7 7 7',
  arrowLeft: 'M19 12H5M11 6l-6 6 6 6',
  more: 'M6 12h.01M12 12h.01M18 12h.01',
  left: 'M15 6l-6 6 6 6',
  right: 'M9 6l6 6-6 6',
  down: 'M6 9l6 6 6-6',
  chevronDown: 'M7 10l5 5 5-5',
  chevronRight: 'M9 6l6 6-6 6',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 7.8h.01',
  close: 'M6 6l12 12M18 6L6 18',
  folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  camera: 'M4 8a2 2 0 0 1 2-2h2l1.5-2h5L16 6h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM12 16a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  calendar: 'M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 10h16M8 2.5v3M16 2.5v3',
  external: 'M14 5h5v5M10 14L19 5M19 14v3a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h3',
  send: 'M21 3L10 14M21 3l-7 18-4-7-7-4z',
  logo: 'M12 3a9 9 0 1 1-8.48 6M3 4v5h5M12 8v4.5l3 1.8',
  trash: 'M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12',
  image: 'M4 5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 16l4.5-4.5 3.5 3.5 3-3 5 5M9 8.5h.01',
};

export default function Icon({ name, size = 22, color = '#f5f5f5', strokeWidth = 1.9, fill = 'none' }) {
  return h(
    'svg',
    {
      width: size,
      height: size,
      viewBox: '0 0 24 24',
      fill,
      stroke: color,
      strokeWidth: name === 'more' ? 2.8 : strokeWidth,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      style: { display: 'block', flexShrink: 0 },
    },
    h('path', { d: PATHS[name] }),
  );
}
