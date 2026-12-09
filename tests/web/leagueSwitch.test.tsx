// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, applyConfig, setMyLeagues } from '../../web/src/lib/i18n';
import { LeagueSwitch, MyLeagues } from '../../web/src/screens/LeaguePicker';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let el: HTMLDivElement;
let root: Root;
beforeEach(() => {
  el = document.createElement('div');
  document.body.appendChild(el);
  root = createRoot(el);
});
afterEach(() => {
  act(() => root.unmount());
  el.remove();
  applyConfig(DEFAULT_CONFIG);
  setMyLeagues(null);
});

describe('my leagues (profile)', () => {
  it('one chip per league of the group; the last one ticked can\'t be unticked', () => {
    applyConfig({ ...DEFAULT_CONFIG, league: 'nfl', leagues: ['nfl', 'nba', 'nhl'] });
    let value = ['nfl', 'nhl'] as ('nfl' | 'nba' | 'nhl')[];
    const onChange = (ids: typeof value) => (value = ids);
    act(() => root.render(<MyLeagues value={value} onChange={onChange} />));
    const chips = [...el.querySelectorAll<HTMLButtonElement>('.league-chip')];
    expect(chips.map((c) => [c.textContent, c.getAttribute('aria-pressed')])).toEqual([
      ['NFL', 'true'],
      ['NBA', 'false'],
      ['NHL', 'true']
    ]);
    act(() => chips[1].click());
    expect(value).toEqual(['nfl', 'nba', 'nhl']);
    act(() => root.render(<MyLeagues value={['nba']} onChange={onChange} />));
    expect([...el.querySelectorAll<HTMLButtonElement>('.league-chip')].map((c) => c.disabled)).toEqual([false, true, false]);
  });
});

describe('league switch in the headers', () => {
  it('a logo that fails to load: the name alone', () => {
    applyConfig({ ...DEFAULT_CONFIG, league: 'nba', leagues: ['nfl', 'nba'] });
    act(() => root.render(<LeagueSwitch />));
    act(() => void el.querySelector('img')!.dispatchEvent(new Event('error')));
    expect(el.querySelector('.league-switch img')).toBeNull();
    expect(el.querySelector('.league-switch')!.textContent).toBe('NBA');
  });

  it('a group playing one league: nothing shown', () => {
    applyConfig(DEFAULT_CONFIG);
    act(() => root.render(<LeagueSwitch />));
    expect(el.querySelector('.league-switch')).toBeNull();
  });

  it('several leagues: the league in use, which opens a sheet with the group\'s leagues', () => {
    applyConfig({ ...DEFAULT_CONFIG, league: 'nba', leagues: ['nfl', 'nba'] });
    act(() => root.render(<LeagueSwitch />));
    const pill = el.querySelector<HTMLButtonElement>('.league-switch')!;
    expect(pill.textContent).toBe('NBA');
    // The league's logo, light and dark (the theme shows one).
    expect([...pill.querySelectorAll('img')].map((i) => i.getAttribute('src'))).toEqual(['/logos/leagues/nba.png', '/logos/leagues/nba-dark.png']);
    expect(el.querySelector('.league-option')).toBeNull();
    act(() => pill.click());
    expect(el.textContent).toContain('Changer de ligue');
    const options = [...el.querySelectorAll('.league-option')];
    expect(options.map((b) => [b.querySelector('.league-option-name')!.textContent, b.getAttribute('aria-pressed')])).toEqual([
      ['NFL', 'false'],
      ['NBA', 'true']
    ]);
    // The league in use: the sheet just closes.
    act(() => (options[1] as HTMLButtonElement).click());
    expect(el.querySelector('.league-option')).toBeNull();
  });
});
