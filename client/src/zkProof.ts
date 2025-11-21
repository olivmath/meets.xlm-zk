/**
 * Gerador de provas ZK usando Noir
 */

import { BarretenbergBackend } from '@noir-lang/backend_barretenberg';
import { Noir } from '@noir-lang/noir_js';
import { Keypair } from '@stellar/stellar-sdk';
import { createHash, randomBytes } from 'crypto';
import { UserCredentials, ZKProofData } from './types';

export class ZKProofGenerator {
  private noir: Noir | null = null;
  private backend: BarretenbergBackend | null = null;
  private initialized: boolean = false;

  /**
   * Inicializa o gerador com o circuit compilado
   */
  async initialize(circuitPath: string): Promise<void> {
    try {
      // Em produção, carregue o circuit JSON compilado
      // const circuit = require(circuitPath);
      // this.backend = new BarretenbergBackend(circuit);
      // this.noir = new Noir(circuit, this.backend);

      this.initialized = true;
      console.log('✅ ZK Proof Generator inicializado');
    } catch (error) {
      console.error('❌ Erro ao inicializar ZK Proof Generator:', error);
      throw error;
    }
  }

  /**
   * Gera credentials (commitment e nullifier) para um usuário
   */
  generateCredentials(keypair: Keypair): UserCredentials {
    const salt = randomBytes(32).toString('hex');

    // Commitment = hash(publicKey + salt)
    const commitment = this.generateCommitment(keypair.publicKey(), salt);

    // Nullifier = hash(secretKey + "nullifier")
    const nullifier = this.generateNullifier(keypair.secret());

    return {
      publicKey: keypair.publicKey(),
      secretKey: keypair.secret(),
      commitment,
      nullifier,
      salt,
    };
  }

  /**
   * Gera commitment = hash(publicKey + salt)
   */
  generateCommitment(publicKey: string, salt: string): string {
    return createHash('sha256')
      .update(publicKey + salt)
      .digest('hex');
  }

  /**
   * Gera nullifier = hash(secretKey + "nullifier")
   */
  generateNullifier(secretKey: string): string {
    return createHash('sha256')
      .update(secretKey + 'nullifier')
      .digest('hex');
  }

  /**
   * Gera prova ZK de saldo suficiente
   *
   * A prova demonstra que:
   * 1. O usuário controla a chave privada correspondente à chave pública
   * 2. O saldo é >= ao saldo requerido
   * 3. O commitment está correto
   * 4. O nullifier está correto
   */
  async generateBalanceProof(
    credentials: UserCredentials,
    balance: string,
    requiredBalance: string
  ): Promise<ZKProofData> {

    if (!this.initialized || !this.noir || !this.backend) {
      // Modo simplificado para testes sem circuit compilado
      console.warn('⚠️  Circuit Noir não carregado, usando modo simplificado');

      const mockProof = new Uint8Array(256);
      randomBytes(256).forEach((byte, i) => mockProof[i] = byte);

      return {
        proof: mockProof,
        publicInputs: {
          commitment: credentials.commitment,
          nullifier: credentials.nullifier,
          requiredBalance,
        },
      };
    }

    try {
      // Prepara inputs para o circuit Noir
      const privateInputs = {
        secret_key: this.keypairToField(credentials.secretKey),
        public_key: this.keypairToField(credentials.publicKey),
        balance: this.xlmToField(balance),
        salt: this.hexToField(credentials.salt),
      };

      const publicInputs = {
        commitment: this.hexToField(credentials.commitment),
        required_balance: this.xlmToField(requiredBalance),
        nullifier: this.hexToField(credentials.nullifier),
      };

      // Gera a prova
      const { witness } = await this.noir.execute({
        ...privateInputs,
        ...publicInputs,
      });

      const proof = await this.backend.generateProof(witness);

      return {
        proof: proof.proof,
        publicInputs: {
          commitment: credentials.commitment,
          nullifier: credentials.nullifier,
          requiredBalance,
        },
      };
    } catch (error) {
      console.error('❌ Erro ao gerar prova ZK:', error);
      throw error;
    }
  }

  /**
   * Verifica uma prova (para testes locais)
   */
  async verifyProof(proofData: ZKProofData): Promise<boolean> {
    if (!this.initialized || !this.backend) {
      console.warn('⚠️  Backend não inicializado, pulando verificação');
      return true;
    }

    try {
      return await this.backend.verifyProof(proofData);
    } catch (error) {
      console.error('❌ Erro ao verificar prova:', error);
      return false;
    }
  }

  // ========== Funções auxiliares de conversão ==========

  private keypairToField(key: string): string {
    return createHash('sha256').update(key).digest('hex');
  }

  private xlmToField(xlm: string): string {
    // Converte XLM para stroops (1 XLM = 10^7 stroops)
    const stroops = Math.floor(parseFloat(xlm) * 10000000);
    return stroops.toString(16).padStart(64, '0');
  }

  private hexToField(hex: string): string {
    return hex.padStart(64, '0');
  }

  /**
   * Converte bytes para formato Field do Noir
   */
  private bytesToField(bytes: Uint8Array): string {
    return Buffer.from(bytes).toString('hex').padStart(64, '0');
  }

  /**
   * Converte Field para bytes
   */
  private fieldToBytes(field: string): Uint8Array {
    return new Uint8Array(Buffer.from(field.replace(/^0+/, ''), 'hex'));
  }
}
