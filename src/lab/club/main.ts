import { createParty } from '../../audio/party';
import { mountPartyDrive } from '../drive/withSound';

// /lab/club: the club-only mode. All six sections, each a camera position in
// the room, with the same scroll, text and stem mixes as the drive.
mountPartyDrive(createParty(), 'club');
