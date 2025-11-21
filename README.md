# Meets XLM-ZK 🌟

Sistema de registro de eventos com provas de conhecimento zero (ZK) usando **Soroban** (Stellar) e **Noir**.

## 🎯 Visão Geral

Este projeto combina três tecnologias principais para criar um sistema de eventos privado e verificável:

1. **Noir** - Circuit para provas ZK de saldo suficiente
2. **Soroban** - Smart contracts para registro e mint de NFTs
3. **TypeScript Client** - Biblioteca para interação com o sistema

### Funcionalidades

- ✅ **Registro Privado**: Usuários provam que têm saldo suficiente sem revelar o valor exato
- ✅ **Prevenção de Fraude**: Nullifiers garantem que ninguém se registre duas vezes
- ✅ **NFTs com Raridade**: Check-in presencial resulta em NFT com raridade aleatória (50% comum → 1% lendário)
- ✅ **Privacidade**: Commitment hash esconde a identidade até o check-in

## 📋 Pré-requisitos

Instale as seguintes ferramentas:

- [Rust](https://rustup.rs/) (>= 1.70)
- [Noir/Nargo](https://noir-lang.org/docs/getting_started/installation) (>= 0.23.0)
- [Soroban CLI](https://soroban.stellar.org/docs/getting-started/setup) (>= 21.0)
- [Node.js](https://nodejs.org/) (>= 18.0)

```bash
# Instala wasm32 target
rustup target add wasm32-unknown-unknown

# Verifica instalações
make install-deps
```

## 🚀 Quick Start

### 1. Setup Inicial

```bash
# Clone o repositório
git clone https://github.com/seu-usuario/meets.xlm-zk.git
cd meets.xlm-zk

# Execute o setup automático
./scripts/setup.sh
```

### 2. Configure a Network

```bash
# Adiciona Futurenet
soroban network add futurenet \
  --rpc-url https://rpc-futurenet.stellar.org \
  --network-passphrase "Test SDF Future Network ; October 2022"

# Cria identity para deploy
soroban keys generate deployer

# Obtém endereço
soroban keys address deployer
```

### 3. Obtenha Fundos

```bash
# Futurenet Friendbot
curl "https://friendbot-futurenet.stellar.org/?addr=$(soroban keys address deployer)"

# Verifica saldo
soroban keys balance deployer --network futurenet
```

### 4. Deploy do Contrato

```bash
# Deploy automático
./scripts/deploy.sh futurenet deployer

# Ou usando Makefile
make deploy-contract DEPLOYER_SECRET=$(soroban keys show deployer) NETWORK=futurenet
```

### 5. Inicialize o Contrato

```bash
# Substitua CONTRACT_ID pelo ID obtido no deploy
CONTRACT_ID=<contract_id>

soroban contract invoke \
  --id $CONTRACT_ID \
  --source deployer \
  --network futurenet \
  -- \
  initialize \
  --organizer $(soroban keys address deployer) \
  --required_balance 10000000000 \
  --max_participants 100
```

## 📦 Estrutura do Projeto

```
meets.xlm-zk/
├── circuits/                  # Noir ZK circuits
│   ├── src/
│   │   └── main.nr           # Circuit de prova de saldo
│   └── Nargo.toml            # Configuração Noir
│
├── contracts/                 # Soroban smart contracts
│   └── event_registry/
│       ├── src/
│       │   └── lib.rs        # Contrato principal
│       └── Cargo.toml
│
├── client/                    # Cliente TypeScript
│   ├── src/
│   │   ├── app.ts            # Aplicação principal
│   │   ├── zkProof.ts        # Gerador de provas ZK
│   │   ├── stellarClient.ts  # Cliente Stellar/Soroban
│   │   ├── types.ts          # Tipos TypeScript
│   │   ├── index.ts          # Entry point
│   │   └── example.ts        # Exemplo de uso
│   ├── package.json
│   └── tsconfig.json
│
├── scripts/                   # Scripts auxiliares
│   ├── setup.sh              # Setup inicial
│   └── deploy.sh             # Deploy automático
│
├── Makefile                   # Build system
├── .gitignore
├── .env.example
└── README.md
```

## 🔧 Comandos de Build

```bash
# Compila tudo
make all

# Compila componentes individuais
make build-circuit      # Compila circuit Noir
make build-contract     # Compila contrato Soroban
make build-client       # Compila cliente TypeScript

# Testes
make test-circuit       # Testa circuit Noir
make test-contract      # Testa contrato Soroban

# Limpeza
make clean              # Remove arquivos de build
```

## 💻 Uso do Cliente TypeScript

### Instalação

```bash
cd client
npm install
npm run build
```

### Exemplo Básico

```typescript
import { EventApp, Keypair } from './dist/index';

// Configuração
const app = new EventApp({
  network: 'futurenet',
  contractId: 'YOUR_CONTRACT_ID',
});

// Cria ou carrega keypair
const keypair = Keypair.random();
// const keypair = Keypair.fromSecret('SXXX...');

// 1. Obtém informações do evento
await app.getEventInfo();

// 2. Registra para o evento
const result = await app.registerForEvent(keypair);
if (result.success) {
  console.log('Registrado! TX:', result.txHash);
}

// 3. Check-in no evento (presencialmente)
const checkIn = await app.checkInToEvent(keypair);
if (checkIn.success) {
  console.log('NFT #', checkIn.nftId);
  console.log('Raridade:', checkIn.rarity);
}
```

### Executar Exemplo

```bash
cd client

# Edite src/example.ts e adicione seu CONTRACT_ID
# Depois execute:
npx ts-node src/example.ts
```

## 🔐 Como Funciona

### Fase 1: Registro

```
┌─────────┐
│ Cliente │
└────┬────┘
     │ 1. Gera commitment = hash(publicKey + salt)
     │ 2. Gera nullifier = hash(secretKey + "nullifier")
     │ 3. Obtém saldo da blockchain
     │
     ▼
┌─────────────┐
│ Noir Circuit│
└─────┬───────┘
      │ 4. Prova ZK: "balance ≥ X AND eu controlo essa chave"
      │ 5. Output: (commitment, nullifier, true/false)
      │
      ▼
┌──────────────┐
│ Soroban      │
│ Contract     │
└──────┬───────┘
       │ 6. Verifica prova
       │ 7. Verifica nullifier não usado
       │ 8. Registra commitment
       │ 9. Reserva slot de NFT
       │
       ✅ Registrado!
```

### Fase 2: Check-in

```
┌─────────┐
│ Cliente │
└────┬────┘
     │ 1. Apresenta commitment + assina com chave privada
     │
     ▼
┌──────────────┐
│ Soroban      │
│ Contract     │
└──────┬───────┘
       │ 2. Verifica commitment registrado
       │ 3. Verifica nullifier não foi usado para claim
       │ 4. Gera raridade usando VRF on-chain
       │ 5. Minta NFT para o endereço revelado
       │ 6. Marca como claimed
       │
       🎁 NFT Mintado!
```

## 🎲 Distribuição de Raridade

Os NFTs têm raridades diferentes baseadas em randomness on-chain:

| Raridade | Probabilidade | Emoji |
|----------|--------------|-------|
| Comum | 50% | ⚪ |
| Incomum | 30% | 🟢 |
| Raro | 15% | 🔵 |
| Épico | 4% | 🟣 |
| Lendário | 1% | 🟠 |

## 🧪 Testes

### Circuit Noir

```bash
cd circuits
nargo test
```

### Contrato Soroban

```bash
cd contracts/event_registry
cargo test
```

## 🔍 Funções do Contrato

### `initialize`

Inicializa o contrato de evento.

```rust
initialize(
  organizer: Address,
  required_balance: i128,    // em stroops (1 XLM = 10^7 stroops)
  max_participants: u32
)
```

### `register_participant`

Registra um participante com prova ZK.

```rust
register_participant(
  commitment: BytesN<32>,
  nullifier: BytesN<32>,
  proof: BytesN<256>,
  balance_sufficient: bool
) -> Result<(), Error>
```

### `checkin_and_mint`

Realiza check-in e minta NFT.

```rust
checkin_and_mint(
  commitment: BytesN<32>,
  recipient: Address
) -> Result<u64, Error>  // Retorna token_id
```

### View Functions

```rust
get_config() -> EventConfig
get_participant(commitment: BytesN<32>) -> RegisteredUser
get_nft(token_id: u64) -> NFTMetadata
get_participant_count() -> u32
is_nullifier_used(nullifier: BytesN<32>) -> bool
```

## 🔒 Segurança

- ✅ **Nullifiers**: Previnem dupla inscrição
- ✅ **Commitments**: Escondem identidade até o check-in
- ✅ **Provas ZK**: Verificam saldo sem revelar valor
- ✅ **Require Auth**: Check-in requer assinatura do dono
- ⚠️ **Verificador ZK**: Atualmente simplificado - use verificador Noir completo em produção

## 🚧 TODO / Melhorias Futuras

- [ ] Integrar verificador Noir completo no Soroban
- [ ] Adicionar suporte para múltiplos eventos simultâneos
- [ ] Implementar transferência de NFTs
- [ ] Criar frontend web (React/Next.js)
- [ ] Adicionar QR Code para check-in presencial
- [ ] Implementar metadata on-chain para NFTs
- [ ] Adicionar testes de integração completos
- [ ] Deploy no mainnet

## 📚 Recursos

### Documentação

- [Stellar/Soroban Docs](https://soroban.stellar.org/)
- [Noir Language](https://noir-lang.org/)
- [Stellar SDK](https://developers.stellar.org/)

### Exemplos

- [Soroban Examples](https://github.com/stellar/soroban-examples)
- [Noir Examples](https://github.com/noir-lang/noir-examples)

## 🤝 Contribuindo

Contribuições são bem-vindas! Por favor:

1. Fork o projeto
2. Crie uma branch para sua feature (`git checkout -b feature/AmazingFeature`)
3. Commit suas mudanças (`git commit -m 'Add some AmazingFeature'`)
4. Push para a branch (`git push origin feature/AmazingFeature`)
5. Abra um Pull Request

## 📝 Licença

MIT License - veja [LICENSE](LICENSE) para detalhes.

## 👥 Autores

- Seu Nome - [@seu_twitter](https://twitter.com/seu_twitter)

## 🙏 Agradecimentos

- Stellar Development Foundation
- Noir Language Team
- Comunidade Soroban

---

**⚠️ Aviso**: Este projeto é experimental e não deve ser usado em produção sem auditoria de segurança completa.
