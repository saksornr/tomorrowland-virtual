// Every free roam system, in the order in which they see input. Security
// comes first: whoever is held can only struggle.
import {vehicles} from './vehicles.js';
import {soakers} from './soakers.js';
import {brawl} from './brawl.js';
import {heat} from './heat.js';
import {jobs} from './jobs.js';
import {island} from './island-control.js';
import {incidents} from './incidents.js';
import {crewRoom} from './crew-room.js';
import {games} from './games.js';
import {particles} from './particles.js';
import {effectsAudio} from './effects-audio.js';

// An active stall needs the action button before it can spray or punch.
export const systems=[heat,vehicles,games,soakers,brawl,jobs,island,incidents,crewRoom,particles,effectsAudio];
