import { createElement as h } from 'react';
const PATHS = {
  person: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6z',
  search: 'M10.5 18a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15zM16 16l5 5',
  brush: 'M14 4l6 6-8 8-6-6zM6 12c-3 2-1 6-3 9 4 0 8 0 9-3',
  tag: 'M3 3h8l10 10-8 8L3 11zM7.5 7.5h.01',
  media: 'M4 4h16v16H4zM4 16l5-5 4 4 3-3 4 4',
  play: 'M4 4h16v16H4zM10 8l6 4-6 4z',
  link: 'M10 14l4-4M8 12l-3 3a3.5 3.5 0 0 0 5 5l3-3M16 12l3-3a3.5 3.5 0 0 0-5-5l-3 3',
};
export default ({ name, size = 26 }) =>
  h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: '#fff', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' },
    h('path', { d: PATHS[name] }));
