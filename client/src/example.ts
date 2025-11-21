/**
 * Exemplo de uso da biblioteca
 */

import { EventApp, Keypair } from './index';

async function main() {
  // Configuração
  const config = {
    network: 'futurenet' as const,
    contractId: 'SEU_CONTRACT_ID_AQUI',
  };

  // Cria instância da aplicação
  const app = new EventApp(config);

  // Cria ou carrega keypair do usuário
  const keypair = Keypair.random();
  // const keypair = Keypair.fromSecret('SXXX...');

  console.log('🔑 Public Key:', keypair.publicKey());

  // ========== Exemplo 1: Obter informações do evento ==========
  console.log('\n=== Informações do Evento ===');
  await app.getEventInfo();

  // ========== Exemplo 2: Registro ==========
  console.log('\n=== Registro ===');
  const registrationResult = await app.registerForEvent(keypair);

  if (registrationResult.success) {
    console.log('✅ Registro realizado com sucesso!');
    console.log('TX Hash:', registrationResult.txHash);
  } else {
    console.error('❌ Erro no registro:', registrationResult.error);
    return;
  }

  // ========== Exemplo 3: Verificar status ==========
  console.log('\n=== Status do Usuário ===');
  await app.checkUserStatus(keypair.publicKey());

  // ========== Exemplo 4: Check-in (simula chegada ao evento) ==========
  console.log('\n=== Check-in ===');
  const checkInResult = await app.checkInToEvent(keypair);

  if (checkInResult.success) {
    console.log('✅ Check-in realizado com sucesso!');
    console.log('NFT ID:', checkInResult.nftId);
    console.log('Raridade:', checkInResult.rarity);
    console.log('TX Hash:', checkInResult.txHash);
  } else {
    console.error('❌ Erro no check-in:', checkInResult.error);
  }
}

// Executa exemplo
if (require.main === module) {
  main().catch(console.error);
}
