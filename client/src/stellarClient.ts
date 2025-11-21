/**
 * Cliente para interação com Stellar/Soroban
 */

import {
  Keypair,
  Networks,
  SorobanRpc,
  TransactionBuilder,
  Operation,
  Asset,
  Contract,
  Address,
  xdr,
  scValToNative,
  nativeToScVal,
} from '@stellar/stellar-sdk';
import { NetworkType, EventConfig, RegisteredUser, NFTMetadata } from './types';

export class StellarClient {
  private server: SorobanRpc.Server;
  private networkPassphrase: string;
  private network: NetworkType;

  constructor(network: NetworkType = 'futurenet') {
    this.network = network;

    // Configura servidor Horizon/Soroban RPC
    const serverUrl = this.getServerUrl(network);
    this.server = new SorobanRpc.Server(serverUrl);

    // Configura network passphrase
    this.networkPassphrase = this.getNetworkPassphrase(network);

    console.log(`🌐 Stellar Client conectado à ${network}`);
  }

  /**
   * Obtém URL do servidor baseado na network
   */
  private getServerUrl(network: NetworkType): string {
    switch (network) {
      case 'testnet':
        return 'https://soroban-testnet.stellar.org';
      case 'futurenet':
        return 'https://rpc-futurenet.stellar.org';
      case 'mainnet':
        return 'https://soroban-rpc.mainnet.stellar.gateway.fm';
      default:
        return 'https://rpc-futurenet.stellar.org';
    }
  }

  /**
   * Obtém network passphrase
   */
  private getNetworkPassphrase(network: NetworkType): string {
    switch (network) {
      case 'testnet':
        return Networks.TESTNET;
      case 'futurenet':
        return Networks.FUTURENET;
      case 'mainnet':
        return Networks.PUBLIC;
      default:
        return Networks.FUTURENET;
    }
  }

  /**
   * Obtém saldo de XLM de uma conta
   */
  async getXLMBalance(publicKey: string): Promise<string> {
    try {
      const account = await this.server.getAccount(publicKey);
      const xlmBalance = account.balances.find(
        (balance: any) => balance.asset_type === 'native'
      );

      return xlmBalance?.balance || '0';
    } catch (error) {
      console.error('❌ Erro ao obter saldo:', error);
      return '0';
    }
  }

  /**
   * Submete transação de registro para o contrato
   */
  async submitRegistration(
    keypair: Keypair,
    contractId: string,
    commitment: string,
    nullifier: string,
    proof: Uint8Array
  ): Promise<string> {
    try {
      const account = await this.server.getAccount(keypair.publicKey());
      const contract = new Contract(contractId);

      // Converte dados para ScVal
      const commitmentBytes = Buffer.from(commitment, 'hex');
      const nullifierBytes = Buffer.from(nullifier, 'hex');

      // Constrói a operação de invocação do contrato
      const operation = contract.call(
        'register_participant',
        nativeToScVal(commitmentBytes, { type: 'bytes' }),
        nativeToScVal(nullifierBytes, { type: 'bytes' }),
        nativeToScVal(proof, { type: 'bytes' }),
        nativeToScVal(true, { type: 'bool' })
      );

      // Constrói e submete transação
      let transaction = new TransactionBuilder(account, {
        fee: '1000000',
        networkPassphrase: this.networkPassphrase,
      })
        .addOperation(operation)
        .setTimeout(30)
        .build();

      // Simula transação para obter recursos necessários
      transaction = await this.server.prepareTransaction(transaction);

      // Assina transação
      transaction.sign(keypair);

      // Submete transação
      const response = await this.server.sendTransaction(transaction);

      if (response.status === 'ERROR') {
        throw new Error(`Transaction failed: ${JSON.stringify(response)}`);
      }

      // Aguarda confirmação
      let txResponse = await this.server.getTransaction(response.hash);

      while (txResponse.status === SorobanRpc.Api.GetTransactionStatus.NOT_FOUND) {
        await new Promise(resolve => setTimeout(resolve, 1000));
        txResponse = await this.server.getTransaction(response.hash);
      }

      if (txResponse.status === SorobanRpc.Api.GetTransactionStatus.SUCCESS) {
        console.log('✅ Registro submetido com sucesso');
        return response.hash;
      } else {
        throw new Error(`Transaction failed: ${JSON.stringify(txResponse)}`);
      }

    } catch (error) {
      console.error('❌ Erro ao submeter registro:', error);
      throw error;
    }
  }

  /**
   * Submete check-in para mint de NFT
   */
  async submitCheckIn(
    keypair: Keypair,
    contractId: string,
    commitment: string
  ): Promise<string> {
    try {
      const account = await this.server.getAccount(keypair.publicKey());
      const contract = new Contract(contractId);

      // Converte commitment para bytes
      const commitmentBytes = Buffer.from(commitment, 'hex');

      // Constrói operação
      const operation = contract.call(
        'checkin_and_mint',
        nativeToScVal(commitmentBytes, { type: 'bytes' }),
        new Address(keypair.publicKey()).toScVal()
      );

      // Constrói e submete transação
      let transaction = new TransactionBuilder(account, {
        fee: '1000000',
        networkPassphrase: this.networkPassphrase,
      })
        .addOperation(operation)
        .setTimeout(30)
        .build();

      transaction = await this.server.prepareTransaction(transaction);
      transaction.sign(keypair);

      const response = await this.server.sendTransaction(transaction);

      if (response.status === 'ERROR') {
        throw new Error(`Transaction failed: ${JSON.stringify(response)}`);
      }

      // Aguarda confirmação
      let txResponse = await this.server.getTransaction(response.hash);

      while (txResponse.status === SorobanRpc.Api.GetTransactionStatus.NOT_FOUND) {
        await new Promise(resolve => setTimeout(resolve, 1000));
        txResponse = await this.server.getTransaction(response.hash);
      }

      if (txResponse.status === SorobanRpc.Api.GetTransactionStatus.SUCCESS) {
        console.log('✅ Check-in realizado com sucesso');
        return response.hash;
      } else {
        throw new Error(`Transaction failed: ${JSON.stringify(txResponse)}`);
      }

    } catch (error) {
      console.error('❌ Erro ao realizar check-in:', error);
      throw error;
    }
  }

  /**
   * Obtém configuração do evento
   */
  async getEventConfig(contractId: string): Promise<EventConfig> {
    try {
      const contract = new Contract(contractId);

      const result = await this.server.simulateTransaction(
        new TransactionBuilder(
          await this.server.getAccount(Keypair.random().publicKey()),
          { fee: '100', networkPassphrase: this.networkPassphrase }
        )
        .addOperation(contract.call('get_config'))
        .setTimeout(30)
        .build()
      );

      // Parse resultado
      const configData = scValToNative(result.results![0].retval);

      return {
        requiredXlmBalance: configData.required_xlm_balance.toString(),
        maxParticipants: configData.max_participants,
        eventStartTime: configData.event_start_time,
        organizer: configData.organizer,
      };
    } catch (error) {
      console.error('❌ Erro ao obter configuração:', error);
      throw error;
    }
  }

  /**
   * Obtém dados de um participante
   */
  async getParticipant(
    contractId: string,
    commitment: string
  ): Promise<RegisteredUser | null> {
    try {
      const contract = new Contract(contractId);
      const commitmentBytes = Buffer.from(commitment, 'hex');

      const result = await this.server.simulateTransaction(
        new TransactionBuilder(
          await this.server.getAccount(Keypair.random().publicKey()),
          { fee: '100', networkPassphrase: this.networkPassphrase }
        )
        .addOperation(
          contract.call('get_participant', nativeToScVal(commitmentBytes, { type: 'bytes' }))
        )
        .setTimeout(30)
        .build()
      );

      const userData = scValToNative(result.results![0].retval);

      return {
        commitment: userData.commitment.toString('hex'),
        nullifier: userData.nullifier.toString('hex'),
        nftReserved: userData.nft_reserved,
        nftClaimed: userData.nft_claimed,
        registrationTimestamp: userData.registration_timestamp,
      };
    } catch (error) {
      console.error('❌ Erro ao obter participante:', error);
      return null;
    }
  }

  /**
   * Obtém NFT metadata
   */
  async getNFT(contractId: string, tokenId: number): Promise<NFTMetadata | null> {
    try {
      const contract = new Contract(contractId);

      const result = await this.server.simulateTransaction(
        new TransactionBuilder(
          await this.server.getAccount(Keypair.random().publicKey()),
          { fee: '100', networkPassphrase: this.networkPassphrase }
        )
        .addOperation(
          contract.call('get_nft', nativeToScVal(tokenId, { type: 'u64' }))
        )
        .setTimeout(30)
        .build()
      );

      const nftData = scValToNative(result.results![0].retval);

      if (!nftData) return null;

      return {
        tokenId: nftData.token_id,
        rarity: nftData.rarity,
        mintTimestamp: nftData.mint_timestamp,
        owner: nftData.owner,
      };
    } catch (error) {
      console.error('❌ Erro ao obter NFT:', error);
      return null;
    }
  }

  /**
   * Obtém contagem de participantes
   */
  async getParticipantCount(contractId: string): Promise<number> {
    try {
      const contract = new Contract(contractId);

      const result = await this.server.simulateTransaction(
        new TransactionBuilder(
          await this.server.getAccount(Keypair.random().publicKey()),
          { fee: '100', networkPassphrase: this.networkPassphrase }
        )
        .addOperation(contract.call('get_participant_count'))
        .setTimeout(30)
        .build()
      );

      return scValToNative(result.results![0].retval);
    } catch (error) {
      console.error('❌ Erro ao obter contagem:', error);
      return 0;
    }
  }
}
