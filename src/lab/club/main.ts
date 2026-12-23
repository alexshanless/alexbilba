import { createParty } from '../../audio/party';
import { mountParty } from '../../party';

// /lab/club: the party opened straight, without the hallway. The fake clock
// drives the visuals until "Sound on" is pressed. Add ?debug for the readout.
mountParty(createParty());
