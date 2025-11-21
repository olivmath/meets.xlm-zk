/**
 * Aplicação principal que integra ZK proofs e Soroban
 */

import { Keypair } from '@stellar/stellar-sdk';
import { ZKProofGenerator } from './zkProof';
import { StellarClient } from './stellarClient';
import {
  UserCredentials,
  NetworkType,
  RegistrationResult,
  CheckInResult,
  ClientConfig,
} from './types';

export class EventApp {
  private zkGenerator: ZKProofGenerator;
  private stellarClient: StellarClient;
  private contractId: string;
  private network: NetworkType;

  constructor(config: ClientConfig) {
    this.zkGenerator = new ZKProofGenerator();
    this.stellarClient = new StellarClient(config.network);
    this.contractId = config.contractId;
    this.network = config.network;

    console.log(`🚀 Event App inicializado`);
    console.log(`   Network: ${config.network}`);
    console.log(`   Contract: ${config.contractId}`);
  }

  /**
   * Inicializa o gerador ZK com o circuit compilado
   */
  async initialize(circuitPath?: string): Promise<void> {
    if (circuitPath) {
      await this.zkGenerator.initialize(circuitPath);
    }
  }

  /**
   * Fluxo completo de registro para o evento
   *
   * Passos:
   * 1. Obtém saldo atual do usuário
   * 2. Verifica se tem saldo suficiente
   * 3. Gera credentials (commitment e nullifier)
   * 4. Gera prova ZK
   * 5. Verifica prova localmente
   * 6. Submete registro para o contrato
   * 7. Salva credentials localmente
   */
  async registerForEvent(
    keypair: Keypair,
    requiredBalance?: string
  ): Promise<RegistrationResult> {
    try {
      console.log('\n📝 Iniciando registro para evento...\n');

      // 1. Obtém configuração do evento se necessário
      if (!requiredBalance) {
        console.log('📊 Obtendo configuração do evento...');
        const config = await this.stellarClient.getEventConfig(this.contractId);
        requiredBalance = (parseInt(config.requiredXlmBalance) / 10000000).toString();
        console.log(`   Saldo requerido: ${requiredBalance} XLM`);
      }

      // 2. Obtém saldo atual
      console.log('💰 Obtendo saldo...');
      const balance = await this.stellarClient.getXLMBalance(keypair.publicKey());
      console.log(`   Saldo atual: ${balance} XLM`);

      // 3. Verifica se tem saldo suficiente
      if (parseFloat(balance) < parseFloat(requiredBalance)) {
        return {
          success: false,
          error: `Saldo insuficiente. Necessário: ${requiredBalance} XLM, Atual: ${balance} XLM`,
        };
      }

      // 4. Gera credentials (commitment e nullifier)
      console.log('🔐 Gerando credentials...');
      const credentials = this.zkGenerator.generateCredentials(keypair);
      console.log(`   Commitment: ${credentials.commitment.slice(0, 16)}...`);
      console.log(`   Nullifier: ${credentials.nullifier.slice(0, 16)}...`);

      // 5. Gera prova ZK
      console.log('🧮 Gerando prova ZK...');
      const proofData = await this.zkGenerator.generateBalanceProof(
        credentials,
        balance,
        requiredBalance
      );
      console.log(`   Prova gerada: ${proofData.proof.length} bytes`);

      // 6. Verifica prova localmente (opcional)
      console.log('✅ Verificando prova...');
      const isValid = await this.zkGenerator.verifyProof(proofData);

      if (!isValid) {
        return {
          success: false,
          error: 'Prova ZK inválida',
        };
      }
      console.log('   Prova válida ✓');

      // 7. Submete registro para o contrato
      console.log('📤 Submetendo registro para o contrato...');
      const txHash = await this.stellarClient.submitRegistration(
        keypair,
        this.contractId,
        credentials.commitment,
        credentials.nullifier,
        proofData.proof
      );
      console.log(`   TX Hash: ${txHash}`);

      // 8. Salva credentials localmente (para check-in posterior)
      this.saveCredentials(credentials);
      console.log('💾 Credentials salvos localmente');

      console.log('\n✨ Registro concluído com sucesso!\n');

      return {
        success: true,
        txHash,
      };

    } catch (error: any) {
      console.error('\n❌ Erro no registro:', error.message);
      return {
        success: false,
        error: error.message,
      };
    }
  }

  /**
   * Fluxo completo de check-in no evento
   *
   * Passos:
   * 1. Recupera credentials salvos
   * 2. Verifica que usuário está registrado
   * 3. Submete check-in para o contrato
   * 4. Aguarda e obtém dados do NFT mintado
   */
  async checkInToEvent(keypair: Keypair): Promise<CheckInResult> {
    try {
      console.log('\n📍 Iniciando check-in...\n');

      // 1. Recupera credentials salvos
      console.log('🔍 Recuperando credentials...');
      const credentials = this.loadCredentials(keypair.publicKey());

      if (!credentials) {
        return {
          success: false,
          error: 'Usuário não registrado. Execute registerForEvent() primeiro.',
        };
      }
      console.log(`   Commitment: ${credentials.commitment.slice(0, 16)}...`);

      // 2. Verifica que usuário está registrado
      console.log('🔎 Verificando registro...');
      const participant = await this.stellarClient.getParticipant(
        this.contractId,
        credentials.commitment
      );

      if (!participant) {
        return {
          success: false,
          error: 'Usuário não encontrado no contrato',
        };
      }

      if (participant.nftClaimed) {
        return {
          success: false,
          error: 'NFT já foi reivindicado anteriormente',
        };
      }
      console.log('   Registro confirmado ✓');

      // 3. Submete check-in
      console.log('📍 Realizando check-in...');
      const txHash = await this.stellarClient.submitCheckIn(
        keypair,
        this.contractId,
        credentials.commitment
      );
      console.log(`   TX Hash: ${txHash}`);

      // 4. Aguarda e obtém dados do NFT (query após transação)
      console.log('🎁 Obtendo dados do NFT...');
      await new Promise(resolve => setTimeout(resolve, 2000));

      // Obtém contagem atual de NFTs
      const count = await this.stellarClient.getParticipantCount(this.contractId);
      const nft = await this.stellarClient.getNFT(this.contractId, count);

      console.log('\n✨ Check-in concluído com sucesso!');

      if (nft) {
        console.log(`   NFT ID: #${nft.tokenId}`);
        console.log(`   Raridade: ${this.getRarityName(nft.rarity)}`);
        console.log(`   Owner: ${nft.owner}\n`);

        return {
          success: true,
          nftId: nft.tokenId,
          rarity: nft.rarity,
          txHash,
        };
      }

      return {
        success: true,
        txHash,
      };

    } catch (error: any) {
      console.error('\n❌ Erro no check-in:', error.message);
      return {
        success: false,
        error: error.message,
      };
    }
  }

  /**
   * Obtém informações sobre o evento
   */
  async getEventInfo(): Promise<void> {
    try {
      console.log('\n📊 Informações do Evento\n');

      const config = await this.stellarClient.getEventConfig(this.contractId);
      const count = await this.stellarClient.getParticipantCount(this.contractId);

      console.log(`   Organizador: ${config.organizer}`);
      console.log(`   Saldo requerido: ${parseInt(config.requiredXlmBalance) / 10000000} XLM`);
      console.log(`   Capacidade máxima: ${config.maxParticipants} participantes`);
      console.log(`   Participantes registrados: ${count}`);
      console.log(`   Vagas restantes: ${config.maxParticipants - count}`);
      console.log(`   Data de início: ${new Date(config.eventStartTime * 1000).toLocaleString()}\n`);

    } catch (error: any) {
      console.error('❌ Erro ao obter informações:', error.message);
    }
  }

  /**
   * Verifica status de um usuário
   */
  async checkUserStatus(publicKey: string): Promise<void> {
    try {
      console.log('\n👤 Status do Usuário\n');

      const credentials = this.loadCredentials(publicKey);

      if (!credentials) {
        console.log('   Status: Não registrado\n');
        return;
      }

      const participant = await this.stellarClient.getParticipant(
        this.contractId,
        credentials.commitment
      );

      if (!participant) {
        console.log('   Status: Credentials locais encontrados, mas não registrado no contrato\n');
        return;
      }

      console.log(`   Status: Registrado`);
      console.log(`   Commitment: ${participant.commitment.slice(0, 16)}...`);
      console.log(`   NFT Reservado: ${participant.nftReserved ? 'Sim' : 'Não'}`);
      console.log(`   NFT Reivindicado: ${participant.nftClaimed ? 'Sim' : 'Não'}`);
      console.log(`   Data de registro: ${new Date(participant.registrationTimestamp * 1000).toLocaleString()}\n`);

    } catch (error: any) {
      console.error('❌ Erro ao verificar status:', error.message);
    }
  }

  // ========== Funções auxiliares ==========

  /**
   * Salva credentials no localStorage (browser) ou arquivo (node)
   */
  private saveCredentials(credentials: UserCredentials): void {
    const key = `event_credentials_${credentials.publicKey}`;

    if (typeof window !== 'undefined' && window.localStorage) {
      // Browser
      localStorage.setItem(key, JSON.stringify(credentials));
    } else {
      // Node.js - salva em arquivo
      const fs = require('fs');
      const path = require('path');
      const credentialsDir = path.join(process.cwd(), '.credentials');

      if (!fs.existsSync(credentialsDir)) {
        fs.mkdirSync(credentialsDir, { recursive: true });
      }

      const filePath = path.join(credentialsDir, `${credentials.publicKey}.json`);
      fs.writeFileSync(filePath, JSON.stringify(credentials, null, 2));
    }
  }

  /**
   * Carrega credentials salvos
   */
  private loadCredentials(publicKey: string): UserCredentials | null {
    const key = `event_credentials_${publicKey}`;

    if (typeof window !== 'undefined' && window.localStorage) {
      // Browser
      const stored = localStorage.getItem(key);
      return stored ? JSON.parse(stored) : null;
    } else {
      // Node.js - lê de arquivo
      try {
        const fs = require('fs');
        const path = require('path');
        const filePath = path.join(process.cwd(), '.credentials', `${publicKey}.json`);

        if (fs.existsSync(filePath)) {
          const data = fs.readFileSync(filePath, 'utf-8');
          return JSON.parse(data);
        }
      } catch (error) {
        // Arquivo não existe
      }
      return null;
    }
  }

  /**
   * Obtém nome da raridade
   */
  private getRarityName(rarity: number): string {
    switch (rarity) {
      case 1: return '⚪ Comum (50%)';
      case 2: return '🟢 Incomum (30%)';
      case 3: return '🔵 Raro (15%)';
      case 4: return '🟣 Épico (4%)';
      case 5: return '🟠 Lendário (1%)';
      default: return 'Desconhecido';
    }
  }
}
