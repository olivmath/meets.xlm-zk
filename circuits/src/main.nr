// Circuit para provar saldo suficiente sem revelar o valor exato
// Prova: "Eu tenho >= X XLM AND controlo esta chave pública"

use dep::std;

// Constante para tag do nullifier
global NULLIFIER_TAG: Field = 0x6e756c6c6966696572; // "nullifier" em hex

fn main(
    // Inputs privados (não revelados on-chain)
    secret_key: Field,
    public_key: Field,
    balance: Field,
    salt: Field,

    // Inputs públicos (visíveis on-chain)
    commitment: pub Field,
    required_balance: pub Field,
    nullifier: pub Field
) {
    // 1. Verifica que o commitment está correto
    // commitment = hash(public_key || salt)
    let computed_commitment = std::hash::pedersen_hash([public_key, salt]);
    assert(computed_commitment == commitment, "Invalid commitment");

    // 2. Verifica ownership da chave
    // Simula verificação de keypair (em produção, use crypto apropriado)
    let derived_public = std::hash::pedersen_hash([secret_key]);
    assert(derived_public == public_key, "Invalid key ownership");

    // 3. Verifica que balance >= required_balance
    assert(balance >= required_balance, "Insufficient balance");

    // 4. Verifica que o nullifier está correto
    // nullifier = hash(secret_key || NULLIFIER_TAG)
    let computed_nullifier = std::hash::pedersen_hash([secret_key, NULLIFIER_TAG]);
    assert(computed_nullifier == nullifier, "Invalid nullifier");
}

// Função auxiliar para gerar commitment
// Usada off-chain pelo cliente
#[test]
fn test_commitment_generation() {
    let public_key: Field = 12345;
    let salt: Field = 67890;
    let commitment = std::hash::pedersen_hash([public_key, salt]);
    assert(commitment != 0);
}

// Função auxiliar para gerar nullifier
// Usada off-chain pelo cliente
#[test]
fn test_nullifier_generation() {
    let secret_key: Field = 99999;
    let nullifier = std::hash::pedersen_hash([secret_key, NULLIFIER_TAG]);
    assert(nullifier != 0);
}

// Test de integração completo
#[test]
fn test_valid_proof() {
    // Setup
    let secret_key: Field = 11111;
    let public_key = std::hash::pedersen_hash([secret_key]);
    let balance: Field = 1000;
    let required_balance: Field = 500;
    let salt: Field = 22222;

    // Gera commitment e nullifier
    let commitment = std::hash::pedersen_hash([public_key, salt]);
    let nullifier = std::hash::pedersen_hash([secret_key, NULLIFIER_TAG]);

    // Chama o circuit
    main(
        secret_key,
        public_key,
        balance,
        salt,
        commitment,
        required_balance,
        nullifier
    );
}
