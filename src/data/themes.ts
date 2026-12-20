import type { ThemeId } from '../types/play';

export interface ThemeOption {
  id: Exclude<ThemeId, 'system'>;
  name: string;
  description: string;
  mode: 'dark' | 'light';
  swatches: [string, string, string]; // [bg-app, bg-panel, accent]
}

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'dark',
    name: 'Nit teatral',
    description: 'Blau nit profund i blau clar',
    mode: 'dark',
    swatches: ['#0f141d', '#18202e', '#4a86e8'],
  },
  {
    id: 'fog',
    name: 'Nit de boira',
    description: 'Gris fosc tranquil i boira platejada',
    mode: 'dark',
    swatches: ['#141517', '#1f2226', '#7f97b2'],
  },
  {
    id: 'espresso',
    name: 'Teatre càlid',
    description: 'Cafè fosc i ambre daurat',
    mode: 'dark',
    swatches: ['#181310', '#241c17', '#d4914a'],
  },
  {
    id: 'light',
    name: 'Paper clar',
    description: 'Blau suau i lluminós',
    mode: 'light',
    swatches: ['#f1f4f9', '#ffffff', '#2f6fdb'],
  },
  {
    id: 'sepia',
    name: 'Pergamí',
    description: 'Crema antic i bordeus',
    mode: 'light',
    swatches: ['#f4efe6', '#fcf9f2', '#9e4747'],
  },
  {
    id: 'nord',
    name: 'Boira nòrdica',
    description: 'Blau pissarra clar i serè',
    mode: 'light',
    swatches: ['#eef2f6', '#fafcfe', '#3b6ea5'],
  },
  {
    id: 'glaciar',
    name: 'Clar nòrdic',
    description: 'Boira nòrdica més clara i nítida',
    mode: 'light',
    swatches: ['#f7f9fc', '#ffffff', '#2e73b8'],
  },
];

export function isLightTheme(theme: ThemeId): boolean {
  return theme === 'light' || theme === 'sepia' || theme === 'nord' || theme === 'glaciar';
}
