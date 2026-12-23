// Every free roam system, in the order in which they see input. Security
// comes first: whoever is held can only struggle.
import {vehicles} from './vehicles.js';
import {soakers} from './soakers.js';
import {brawl} from './brawl.js';
import {heat} from './heat.js';
import {jobs} from './jobs.js';
import {games} from './games.js';
import {particles} from './particles.js';
import {effectsAudio} from './effects-audio.js';

export const systems=[heat,vehicles,soakers,brawl,jobs,games,particles,effectsAudio];
