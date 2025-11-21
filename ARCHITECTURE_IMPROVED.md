# Arquitetura Melhorada - Sem Chave Privada no Circuit

## ❌ Problema do Design Original

```
Cliente → Circuit Noir (recebe secret_key) → Gera prova
```

**Problemas:**
1. Desconforto de passar chave privada (mesmo que seja local)
2. Duplicação de funcionalidade (Stellar já tem assinaturas)
3. Circuit mais complexo que o necessário

## ✅ Solução: Separação de Responsabilidades

```
┌─────────────────────────────────────────────────────┐
│ CIRCUIT NOIR                                        │
│ Responsabilidade: Apenas provar saldo suficiente    │
│                                                      │
│ Input Privado: balance, salt                        │
│ Input Público: required_balance, commitment         │
│                                                      │
│ Prova: balance >= required_balance                  │
└─────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────┐
│ STELLAR SIGNATURE                                   │
│ Responsabilidade: Provar controle da chave          │
│                                                      │
│ Usa: keypair.sign() nativo do Stellar              │
│ Verifica: recipient.require_auth() no Soroban      │
└─────────────────────────────────────────────────────┘
```

## 🔄 Novo Fluxo

### Fase 1: Registro

```typescript
// 1. Cliente gera commitment (SEM usar chave privada no circuit)
const salt = randomBytes(32);
const commitment = hash(publicKey + salt);

// 2. Gera nullifier (baseado em ENDEREÇO PÚBLICO, não privado)
const nullifier = hash(publicKey + salt + "nullifier");

// 3. Obtém saldo via Horizon API
const balance = await horizon.getBalance(publicKey);

// 4. Circuit APENAS prova o saldo (sem tocar na chave privada)
const proof = await noir.prove({
    // Privado
    balance: balance,
    salt: salt,

    // Público
    required_balance: 1000,
    commitment: commitment
});

// 5. Assina a transação com Stellar (prova controle da chave)
const tx = buildTransaction(...);
tx.sign(keypair);  // ← Chave privada usada AQUI, não no circuit

// 6. Submete para o contrato
await submitRegistration(commitment, nullifier, proof, signature);
```

### Fase 2: Check-in

```typescript
// 1. Recupera commitment e salt salvos
const { commitment, salt } = loadCredentials(publicKey);

// 2. Assina a transação de check-in (prova controle)
const tx = buildCheckInTx(commitment);
tx.sign(keypair);  // ← Stellar cuida da autenticação

// 3. Contrato verifica:
//    - Assinatura válida (require_auth)
//    - Commitment registrado
//    - Nullifier não usado
```

## 🆚 Comparação

### Design Original

```noir
fn main(
    secret_key: Field,      // ⚠️ Chave privada no circuit
    public_key: Field,
    balance: Field,
    salt: Field,
    ...
) {
    // Prova controle da chave
    assert(hash(secret_key) == public_key);

    // Prova saldo
    assert(balance >= required);

    // Gera nullifier
    nullifier = hash(secret_key + "null");
}
```

**Desvantagens:**
- ⚠️ Usuário desconfortável em passar chave privada
- 🔁 Duplica funcionalidade do Stellar
- 📈 Circuit mais complexo

### Design Melhorado

```noir
fn main(
    balance: Field,         // ✅ Apenas dados necessários
    salt: Field,

    required_balance: pub Field,
    commitment: pub Field
) {
    // APENAS prova saldo
    assert(balance >= required_balance);

    // Commitment validado
    assert(hash(salt) == commitment);
}
```

**Vantagens:**
- ✅ Chave privada NUNCA entra no circuit
- ✅ Circuit focado em uma coisa: provar saldo
- ✅ Autenticação via Stellar (já auditado)
- ✅ Mais simples e seguro

## 🔐 Como Garantir Segurança?

### 1. Nullifier Melhorado

Em vez de `hash(secret_key)`, usamos:

```typescript
// Nullifier determinístico mas sem chave privada
const nullifier = hash(publicKey + salt + eventId + "nullifier");
```

**Por quê funciona:**
- Único por usuário (publicKey)
- Único por registro (salt)
- Único por evento (eventId)
- Não pode ser adivinhado
- Não expõe chave privada

### 2. Binding Commitment ↔ Usuário

No check-in, o usuário precisa:

```rust
// Soroban contract
pub fn checkin_and_mint(
    env: Env,
    commitment: BytesN<32>,
    recipient: Address,  // ← Quem recebe o NFT
) {
    // 1. Verifica assinatura (Stellar cuida disso)
    recipient.require_auth();

    // 2. Verifica commitment está registrado
    let user = get_participant(commitment);

    // 3. O recipient PROVA que é dono do commitment
    //    apresentando salt + publicKey
    //    Verifica: hash(publicKey + salt) == commitment

    // 4. Minta NFT
    mint_nft(recipient, ...);
}
```

### 3. Opção: Oracle de Saldo

Para máxima simplicidade:

```
┌──────────┐
│ Horizon  │ ← API oficial da Stellar
│ (Oracle) │
└────┬─────┘
     │ Assina: "Endereço X tem >= 1000 XLM"
     │
     ▼
┌──────────────┐
│ Circuit Noir │ ← Verifica assinatura do oracle
└──────┬───────┘
       │ Gera prova ZK
       │
       ▼
┌────────────┐
│ Soroban    │ ← Verifica prova
└────────────┘
```

## 🎯 Recomendação Final

### Para MVP/Testnet:

Use o **design melhorado simples**:

```noir
fn main(
    balance: Field,
    salt: Field,
    required_balance: pub Field,
    commitment: pub Field
) {
    assert(balance >= required_balance);
}
```

### Para Produção:

Use **Merkle proof do ledger** ou **Oracle assinado**:

```noir
fn main(
    balance: Field,
    merkle_proof: [Field; 8],
    merkle_root: pub Field,
    required_balance: pub Field
) {
    // Prova que esse saldo existe no ledger Stellar
    assert(verify_merkle_proof(balance, merkle_proof, merkle_root));
    assert(balance >= required_balance);
}
```

## 📝 Resumo

| Aspecto | Original | Melhorado |
|---------|----------|-----------|
| Chave privada no circuit | ❌ Sim | ✅ Não |
| Autenticação | Circuit | Stellar nativo |
| Nullifier | `hash(secret_key)` | `hash(publicKey+salt)` |
| Complexidade circuit | Alta | Baixa |
| Segurança | Boa | Melhor |
| UX do usuário | ⚠️ Desconfortável | ✅ Confortável |

## 🚀 Migração

Para migrar o código atual:

1. ✅ Simplifique o circuit (remova secret_key)
2. ✅ Mude geração de nullifier no cliente
3. ✅ Use `require_auth()` do Soroban
4. ✅ Atualize testes

Quer que eu implemente essa versão melhorada?
