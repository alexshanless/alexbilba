import { site } from '../../content/site';
import type { Party } from '../../audio/party';
import { createClubWorld } from '../../world/clubWorld';
import { mountDrive } from './mount';

export type PartyMode = 'drive' | 'club';

// The drive with sound: the audio clock drives the visuals once sound runs,
// and the mix follows the road. Shared by /lab/drive and the hallway hand-over.

export function mountPartyDrive(party: Party, mode: PartyMode = 'drive') {
  const mixes = site.sections.map((section) => section.mix);
  let road = 0;
  const lab = mountDrive({
    world: mode === 'club' ? createClubWorld : undefined,
    driver: party.driver,
    controls: party.controls(() => mixes[Math.round(road)]),
    onFrame: (state) => {
      road = state.road;
      // Depth 0 turns every road effect off, the club wall included.
      party.engine?.setRoad(state.road, state.params.soundDepth, mixes, state.params.soundDepth > 0 ? state.muffle : 0);
    },
    onVisibility: (visible) => party.onVisibility(visible),
    hudExtra: () => party.status(),
  });
  Object.assign((window as unknown as { __lab: object }).__lab, { party });
  return lab;
}
