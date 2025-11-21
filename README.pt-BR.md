# Meets XLM-ZK 🌟

Sistema de registro de eventos com provas de conhecimento zero (ZK) usando **Soroban** (Stellar) e **Noir**.

[English](README.md) | **Português**

## 🎯 O Que É Este Projeto?

Um sistema completo para gerenciar eventos onde participantes precisam provar que têm saldo mínimo de XLM **sem revelar quanto têm exatamente**. Após o check-in presencial, cada participante recebe um NFT com raridade aleatória.

### Por Que Usar ZK (Zero Knowledge)?

**Problema**: Eventos exclusivos querem garantir que participantes tenham recursos mínimos, mas usuários não querem revelar seu saldo exato.

**Solução**: Provas ZK permitem provar "tenho >= 1000 XLM" sem revelar se você tem 1000, 10000 ou 1000000 XLM.

### Fluxo do Usuário

1. **Registro Online**
   - Usuário prova ter saldo mínimo (ex: 1000 XLM)
   - Sistema registra um "commitment" (hash) sem saber quem é
   - Privacidade total: ninguém sabe quem se registrou

2. **Check-in Presencial**
   - Usuário apresenta QR code com seu commitment
   - Revela sua identidade para receber NFT
   - NFT tem raridade aleatória (1-5 estrelas)

3. **Coleção de NFTs**
   - NFT prova presença no evento
   - Raridade torna NFTs colecionáveis
   - Pode ser usado para benefícios futuros

## 🏗️ Arquitetura Técnica

### 3 Camadas Principais

```
┌─────────────────────────────────────────────┐
│  NOIR CIRCUIT                               │
│  - Gera provas ZK de saldo                  │
│  - Roda no navegador do usuário             │
│  - Nunca expõe dados privados               │
└──────────────────┬──────────────────────────┘
                   │ Prova ZK (256 bytes)
                   ▼
┌─────────────────────────────────────────────┐
│  SOROBAN SMART CONTRACT                     │
│  - Verifica provas ZK                       │
│  - Gerencia registros                       │
│  - Minta NFTs no check-in                   │
│  - Usa VRF para raridade                    │
└──────────────────┬──────────────────────────┘
                   │ Transações Stellar
                   ▼
┌─────────────────────────────────────────────┐
│  TYPESCRIPT CLIENT                          │
│  - Interface amigável                       │
│  - Gerencia credentials localmente          │
│  - Integra Noir + Soroban                   │
└─────────────────────────────────────────────┘
```

## 📋 Requisitos

### Ferramentas Necessárias

```bash
# 1. Rust (para compilar Soroban)
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
rustup target add wasm32-unknown-unknown

# 2. Soroban CLI
cargo install --locked soroban-cli

# 3. Noir/Nargo (para ZK circuits)
curl -L https://raw.githubusercontent.com/noir-lang/noirup/main/install | bash
noirup

# 4. Node.js (para cliente)
# Baixe em: https://nodejs.org/
```

### Verificar Instalação

```bash
make install-deps
```

## 🚀 Guia Passo a Passo

### 1️⃣ Setup do Projeto

```bash
# Clone
git clone https://github.com/seu-usuario/meets.xlm-zk.git
cd meets.xlm-zk

# Setup automático (instala dependências e compila tudo)
./scripts/setup.sh
```

### 2️⃣ Configure Stellar

```bash
# Adiciona rede Futurenet (testnet da Stellar)
soroban network add futurenet \
  --rpc-url https://rpc-futurenet.stellar.org \
  --network-passphrase "Test SDF Future Network ; October 2022"

# Cria uma identidade para fazer deploy
soroban keys generate minha-identidade

# Vê o endereço público
soroban keys address minha-identidade
```

### 3️⃣ Obtenha XLM de Teste

```bash
# Friendbot dá XLM grátis na testnet
curl "https://friendbot-futurenet.stellar.org/?addr=$(soroban keys address minha-identidade)"

# Espere 10 segundos e verifique o saldo
soroban keys balance minha-identidade --network futurenet
```

### 4️⃣ Deploy do Contrato

```bash
# Deploy automático
./scripts/deploy.sh futurenet minha-identidade

# O script vai:
# 1. Compilar o contrato
# 2. Otimizar o WASM
# 3. Fazer deploy na blockchain
# 4. Mostrar o CONTRACT_ID
```

### 5️⃣ Inicialize o Contrato

```bash
# Substitua CONTRACT_ID pelo ID que apareceu no passo anterior
CONTRACT_ID=CXXXXXXXXXXXXXXXXXXXXXXXXXXXXX

soroban contract invoke \
  --id $CONTRACT_ID \
  --source minha-identidade \
  --network futurenet \
  -- \
  initialize \
  --organizer $(soroban keys address minha-identidade) \
  --required_balance 10000000000 \
  --max_participants 100

# Parâmetros:
# - organizer: quem controla o evento
# - required_balance: 10000000000 stroops = 1000 XLM
# - max_participants: 100 pessoas
```

### 6️⃣ Use o Cliente TypeScript

```bash
cd client

# Instala dependências
npm install

# Edita o exemplo
nano src/example.ts
# Mude: contractId: 'SEU_CONTRACT_ID_AQUI'

# Executa
npx ts-node src/example.ts
```

## 💡 Exemplos de Código

### Exemplo 1: Info do Evento

```typescript
import { EventApp, Keypair } from './dist/index';

const app = new EventApp({
  network: 'futurenet',
  contractId: 'CXXXXX...',
});

// Mostra informações do evento
await app.getEventInfo();
// Output:
// 📊 Informações do Evento
//    Organizador: GXXXXX...
//    Saldo requerido: 1000 XLM
//    Capacidade máxima: 100 participantes
//    Participantes registrados: 5
//    Vagas restantes: 95
```

### Exemplo 2: Registro

```typescript
// Cria nova carteira
const meuKeypair = Keypair.random();
console.log('Minha chave pública:', meuKeypair.publicKey());

// IMPORTANTE: Antes de registrar, você precisa ter XLM nessa conta!
// Use o Friendbot: curl "https://friendbot-futurenet.stellar.org/?addr=GXXX"

// Registra para o evento
const resultado = await app.registerForEvent(meuKeypair);

if (resultado.success) {
  console.log('✅ Registrado com sucesso!');
  console.log('Hash da transação:', resultado.txHash);
  // Credentials foram salvos automaticamente
} else {
  console.error('❌ Erro:', resultado.error);
}
```

### Exemplo 3: Check-in

```typescript
// Carrega o mesmo keypair usado no registro
const meuKeypair = Keypair.fromSecret('SXXXXX...');

// Faz check-in (normalmente feito no evento presencial)
const checkIn = await app.checkInToEvent(meuKeypair);

if (checkIn.success) {
  console.log('🎉 Check-in realizado!');
  console.log('NFT ID:', checkIn.nftId);
  console.log('Raridade:', checkIn.rarity);

  // Raridade:
  // 1 = ⚪ Comum (50%)
  // 2 = 🟢 Incomum (30%)
  // 3 = 🔵 Raro (15%)
  // 4 = 🟣 Épico (4%)
  // 5 = 🟠 Lendário (1%)
}
```

### Exemplo 4: Verificar Status

```typescript
// Verifica status de um usuário
await app.checkUserStatus(meuKeypair.publicKey());

// Output:
// 👤 Status do Usuário
//    Status: Registrado
//    Commitment: a3f4e2d1b5c6...
//    NFT Reservado: Sim
//    NFT Reivindicado: Não
//    Data de registro: 21/01/2025 14:30:00
```

## 🔐 Detalhes Técnicos

### O Que É Um Commitment?

```javascript
// Commitment = hash(chave_pública + salt)
const commitment = hash(publicKey + randomSalt);

// Por que isso é seguro?
// 1. Hash é irreversível (não dá pra recuperar a chave)
// 2. Salt garante que mesmo chaves iguais têm commits diferentes
// 3. Só quem tem o salt pode provar que é dono do commitment
```

### O Que É Um Nullifier?

```javascript
// Nullifier = hash(chave_secreta + "nullifier")
const nullifier = hash(secretKey + "nullifier");

// Por que usar?
// 1. Único por carteira
// 2. Não revela a chave secreta
// 3. Sistema pode verificar se já foi usado
// 4. Previne que alguém se registre 2x
```

### Como a Prova ZK Funciona?

```noir
// Noir Circuit (simplificado)
fn main(
    // Privado (não é revelado)
    secret_key: Field,
    balance: Field,
    salt: Field,

    // Público (todos veem)
    commitment: Field,
    required_balance: Field
) {
    // 1. Prova que sabe a chave secreta
    assert(hash(secret_key) == public_key);

    // 2. Prova que commitment está correto
    assert(hash(public_key + salt) == commitment);

    // 3. Prova que tem saldo suficiente
    assert(balance >= required_balance);

    // Se todas verificações passam, prova é válida!
    // Mas ninguém vê balance, secret_key ou salt
}
```

## 🎲 Sistema de Raridade

Os NFTs têm raridades diferentes para torná-los colecionáveis:

| Emoji | Raridade | Chance | Descrição |
|-------|----------|--------|-----------|
| ⚪ | Comum | 50% | Metade dos participantes recebe |
| 🟢 | Incomum | 30% | Menos comum, mas ainda frequente |
| 🔵 | Raro | 15% | 15 em cada 100 pessoas |
| 🟣 | Épico | 4% | 4 em cada 100 pessoas |
| 🟠 | Lendário | 1% | 1 em cada 100 pessoas! |

### Como é Gerado?

```rust
// Soroban usa VRF (Verifiable Random Function)
let random = env.prng().gen::<[u8; 32]>();
let roll = random % 100;

match roll {
    0..=49 => 1,   // 50% comum
    50..=79 => 2,  // 30% incomum
    80..=94 => 3,  // 15% raro
    95..=98 => 4,  // 4% épico
    99 => 5,       // 1% lendário
}
```

## 🧪 Testando

### Testa o Circuit Noir

```bash
cd circuits
nargo test

# Output:
# [test_commitment_generation] PASS
# [test_nullifier_generation] PASS
# [test_valid_proof] PASS
```

### Testa o Contrato Soroban

```bash
cd contracts/event_registry
cargo test

# Output:
# test_initialize ... ok
# test_register_participant ... ok
# test_prevent_duplicate_registration ... ok
# test_checkin_and_mint ... ok
# test_prevent_double_claim ... ok
# test_rarity_distribution ... ok
```

## 🔧 Comandos Úteis

```bash
# Ver ajuda
make help

# Compilar tudo
make all

# Compilar partes específicas
make build-circuit   # Só o circuit Noir
make build-contract  # Só o contrato Soroban
make build-client    # Só o cliente TypeScript

# Testes
make test-circuit
make test-contract

# Limpar
make clean
```

## 🐛 Troubleshooting

### Erro: "Rust not found"

```bash
# Instala Rust
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source $HOME/.cargo/env
```

### Erro: "nargo: command not found"

```bash
# Instala Noir
curl -L https://raw.githubusercontent.com/noir-lang/noirup/main/install | bash
noirup
```

### Erro: "Insufficient balance"

```bash
# Obtém mais XLM do Friendbot
curl "https://friendbot-futurenet.stellar.org/?addr=$(soroban keys address sua-identidade)"
```

### Erro: "Transaction failed"

```bash
# Verifica se tem XLM suficiente
soroban keys balance sua-identidade --network futurenet

# Se tiver, pode ser problema de taxa. Tente de novo após alguns segundos.
```

### Erro: "Contract not found"

```bash
# Verifica se o CONTRACT_ID está correto
cat .contract_id

# Se estiver errado, faça deploy de novo
./scripts/deploy.sh futurenet sua-identidade
```

## 💡 Casos de Uso

### 1. Eventos Exclusivos

Organizadores querem garantir que participantes tenham recursos, mas sem constrangê-los pedindo extratos bancários.

### 2. DAOs e Governança

Votos podem exigir saldo mínimo de tokens, mas mantendo privacidade dos membros.

### 3. Airdrops Seletivos

Distribuir tokens apenas para quem tem saldo mínimo, sem criar listas públicas de endereços elegíveis.

### 4. Clubes VIP

Membros provam elegibilidade sem revelar patrimônio exato.

## 🗺️ Roadmap

### Fase 1: MVP ✅ (Atual)
- [x] Circuit Noir básico
- [x] Contrato Soroban com registro e mint
- [x] Cliente TypeScript funcional
- [x] Testes unitários

### Fase 2: Produção 🚧
- [ ] Integrar verificador Noir completo
- [ ] Frontend web (React/Next.js)
- [ ] QR Code para check-in
- [ ] Metadata visual para NFTs
- [ ] Testes de integração E2E

### Fase 3: Escala 📋
- [ ] Suporte multi-eventos
- [ ] Marketplace de NFTs
- [ ] Sistema de reputação
- [ ] Mobile app (React Native)

## 📚 Recursos de Aprendizado

### Stellar & Soroban
- [Soroban Docs](https://soroban.stellar.org/)
- [Stellar Quest (Tutorial Interativo)](https://quest.stellar.org/)
- [Soroban Examples](https://github.com/stellar/soroban-examples)

### Zero Knowledge
- [Noir Language](https://noir-lang.org/)
- [ZK Basics (YouTube)](https://www.youtube.com/watch?v=fOGdb1CTu5c)
- [Noir Examples](https://github.com/noir-lang/noir-examples)

### TypeScript & Stellar SDK
- [Stellar SDK Docs](https://stellar.github.io/js-stellar-sdk/)
- [TypeScript Handbook](https://www.typescriptlang.org/docs/)

## ❓ FAQ

### P: Quanto custa fazer deploy?

**R:** Na futurenet (testnet) é grátis. No mainnet, custaria alguns XLM (< $1 USD).

### P: As provas ZK são realmente privadas?

**R:** Sim! A prova revela apenas "verdadeiro ou falso", nunca o valor do saldo.

### P: Posso transferir meu NFT para outra pessoa?

**R:** Atualmente não, mas é fácil adicionar essa funcionalidade.

### P: O que acontece se eu perder meu keypair?

**R:** Você perde acesso ao NFT. SEMPRE faça backup do seu secret key!

### P: Posso mudar a raridade do meu NFT?

**R:** Não, a raridade é determinada aleatoriamente no momento do mint e é imutável.

### P: Quantos XLM preciso ter para participar?

**R:** Depende da configuração do evento. O default é 1000 XLM, mas o organizador pode definir qualquer valor.

## 🤝 Contribuindo

Adoramos contribuições! Veja como ajudar:

1. 🍴 Fork o projeto
2. 🌿 Crie uma branch (`git checkout -b feature/MinhaFeature`)
3. ✍️ Commit suas mudanças (`git commit -m 'Add: minha feature incrível'`)
4. 📤 Push para a branch (`git push origin feature/MinhaFeature`)
5. 🎉 Abra um Pull Request

### Áreas que Precisam de Ajuda

- 🎨 Design de UI/UX
- 📱 App mobile
- 🔒 Auditoria de segurança
- 📖 Documentação
- 🌍 Traduções

## 📞 Contato

- 🐦 Twitter: [@seu_twitter](https://twitter.com/seu_twitter)
- 💬 Discord: [Link do servidor]
- 📧 Email: seu@email.com

## ⚠️ Aviso Legal

Este projeto é **experimental** e **educacional**.

**NÃO USE EM PRODUÇÃO sem:**
- ✅ Auditoria de segurança completa
- ✅ Integração do verificador Noir real
- ✅ Testes extensivos
- ✅ Revisão de código por especialistas

**Use por sua conta e risco!**

## 📄 Licença

MIT License - veja [LICENSE](LICENSE) para detalhes.

---

⭐ **Se este projeto foi útil, deixe uma estrela no GitHub!** ⭐

---

Feito com ❤️ pela comunidade Stellar + Noir
