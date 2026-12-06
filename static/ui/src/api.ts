import { invoke } from '@forge/bridge';
import type { CaseResponse, CasesResponse } from '../../../src/resolvers/types';

/** Typed calls to the resolver functions defined in src/resolvers/index.ts. */
export const getCases = () => invoke('getCases') as Promise<CasesResponse>;
export const getCase = (id: string) => invoke('getCase', { id }) as Promise<CaseResponse>;
