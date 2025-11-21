/**
 * Entry point do cliente TypeScript
 */

export { EventApp } from './app';
export { ZKProofGenerator } from './zkProof';
export { StellarClient } from './stellarClient';
export * from './types';

// Re-exporta tipos do Stellar SDK para conveniência
export { Keypair } from '@stellar/stellar-sdk';
