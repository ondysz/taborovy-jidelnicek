import { validateState } from '../lib/validate';
import seed from './seed.json';

/** Výchozí data: tábor 2026 (jídelníček a recepty). Lidé s omezením jsou bez jmen. */
export const createSeed = () => validateState(structuredClone(seed));
