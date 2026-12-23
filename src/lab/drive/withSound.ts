import { site } from '../../content/site';
import type { Party } from '../../audio/party';
import { mountDrive } from './mount';

// The drive with sound: the audio clock drives the visuals once sound runs,
// and the mix follows the road. Shared by /lab/drive and the hallway hand-over.

export function mountPartyDrive(party: Party) {
  const mixes = site.sections.map((section) => section.mix);
  let road = 0;
  const lab = mountDrive({
    driver: party.driver,
    controls: party.controls(() => mixes[Math.round(road)]),
    onFrame: (state) => {
      road = state.road;
      party.engine?.setRoad(state.road, state.params.soundDepth, mixes);
    },
    onVisibility: (visible) => party.onVisibility(visible),
    hudExtra: () => party.status(),
  });
  Object.assign((window as unknown as { __lab: object }).__lab, { party });
  return lab;
}
