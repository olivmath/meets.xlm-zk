/**
 * Tipos para o sistema de eventos ZK
 */

export interface UserCredentials {
  publicKey: string;
  secretKey: string;
  commitment: string;
  nullifier: string;
  salt: string;
}

export interface ZKProofData {
  proof: Uint8Array;
  publicInputs: {
    commitment: string;
    nullifier: string;
    requiredBalance: string;
  };
}

export interface EventConfig {
  requiredXlmBalance: string;
  maxParticipants: number;
  eventStartTime: number;
  organizer: string;
}

export interface RegisteredUser {
  commitment: string;
  nullifier: string;
  nftReserved: boolean;
  nftClaimed: boolean;
  registrationTimestamp: number;
}

export interface NFTMetadata {
  tokenId: number;
  rarity: number;
  mintTimestamp: number;
  owner: string;
}

export interface RegistrationResult {
  success: boolean;
  txHash?: string;
  error?: string;
}

export interface CheckInResult {
  success: boolean;
  nftId?: number;
  rarity?: number;
  txHash?: string;
  error?: string;
}

export type NetworkType = 'testnet' | 'futurenet' | 'mainnet';

export interface ClientConfig {
  network: NetworkType;
  contractId: string;
}
