import { createParty } from '../../audio/party';
import { mountPartyDrive } from './withSound';

// /lab/drive opened directly: the fake clock drives the visuals until
// "Sound on" is pressed. /lab/hallway mounts the same drive after the drop.
mountPartyDrive(createParty());
