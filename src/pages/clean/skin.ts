import { applySkinCss, getSkin, loadSkinId } from '../../skins';

// /clean inherits the skin chosen in party mode. Runs in the head before the
// first paint; without JavaScript or storage the page stays Cobalt.
applySkinCss(document.documentElement, getSkin(loadSkinId()));
